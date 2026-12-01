import Phaser from 'phaser'
import {
  CUSTOMER_TEXTURE,
  PLACEHOLDER_TINT,
  SHADOW_ANCHOR,
  SIDE_BY_ARM,
  assetList,
  groundTexture,
  shadowTexture,
  shopTexture,
  spriteAnchor,
} from './assets'
import {
  HALF_H,
  HALF_W,
  apexPoint,
  basePoint,
  canPlace,
  cellDiamond,
  cellToSlot,
  footprintCenter,
  footprintOutline,
  groundSize,
  lanePoint,
  occupiedCells,
  pickCell,
  planMove,
} from '../economy/board'
import {
  ART_LIFT,
  ZOOM_STEP,
  clampCenter,
  clampZoom,
  fitZoom,
  initialZoom,
  islandBox,
  zoomBounds,
} from './camera'
import type { Point } from './camera'
import { SHOP_BY_ID } from '../economy/catalog'
import type { Engine } from '../economy/engine'
import type { ArmId, Building, ShopTypeId } from '../tycoon.types'

export type SceneBridge = {
  getBuildType: () => ShopTypeId | null
  onCell: (cell: { arm: ArmId; slot: number }) => void
  onBuilding: (id: string) => void
}

/** Fingers have to travel this far before a press counts as a pan instead of a tap. */
const DRAG_SLOP = 9
/** A press held longer than this is not a tap, so resting a finger never builds. */
const TAP_MS = 550

// Palette of the pixel UI kit, so the map highlights match the HUD buttons.
const CREAM = 0xf8f1dc
const RUST = 0xe0575b
const GREEN = 0x6cbf5a

/** Animating selection frames from the kit: one footprint, two alternating dash frames. */
const SELECTION_SRC = '/assets/UI/selection'
type SelectionVariant = '1x1' | '1x2' | '2x1'
const SELECTION_VARIANTS: SelectionVariant[] = ['1x1', '1x2', '2x1']
const selectionTexture = (variant: SelectionVariant, frame: number) => `sel-${variant}-${frame}`

export class TycoonScene extends Phaser.Scene {
  private engine: Engine | null = null
  private bridge: SceneBridge | null = null
  private ground: Phaser.GameObjects.Image | null = null
  private markers: Phaser.GameObjects.Graphics | null = null
  /** Selection frames drawn above the shops, so they are never hidden behind the building. */
  private selectionArt: Phaser.GameObjects.Image[] = []
  private selFrame = 0
  private buildings: Phaser.GameObjects.Image[] = []
  private popupLayer: Phaser.GameObjects.Container | null = null
  private walkers = new Map<number, Phaser.GameObjects.Image>()
  private popups = new Map<number, Phaser.GameObjects.Text>()
  private lastRevision = -1
  private lastTier = 0
  private hover: { arm: ArmId; slot: number } | null = null
  /** Zoom the island opens with; the limits for pinch and wheel hang off it. */
  private fitZoom = 1
  /** True once the player zoomed or panned by hand, so a resize keeps their view. */
  private userZoom = false
  private focus: Point = { x: 0, y: 0 }
  private drag: { id: number; x: number; y: number; startX: number; startY: number; moved: boolean; at: number } | null = null
  private pinch: { distance: number; zoom: number; midX: number; midY: number } | null = null
  /** Building the finger landed on; only a tap (not a drag) opens it. */
  private pressed: string | null = null

  constructor() {
    super('tycoon')
  }

  setEngine(engine: Engine) {
    this.engine = engine
  }

  setBridge(bridge: SceneBridge) {
    this.bridge = bridge
  }

  preload() {
    for (const asset of assetList()) this.load.image(asset.key, asset.url)
    for (const variant of SELECTION_VARIANTS) {
      for (const frame of [0, 1]) {
        this.load.image(selectionTexture(variant, frame), `${SELECTION_SRC}/selection_${variant}_${frame === 0 ? 'a' : 'b'}.png`)
      }
    }
  }

  create() {
    this.markers = this.add.graphics().setDepth(1)
    // Two slots: the selected shop and the one being relocated.
    this.selectionArt = [0, 1].map(() =>
      this.add.image(0, 0, selectionTexture('1x1', 0)).setOrigin(0, 0).setDepth(2950).setVisible(false),
    )
    // The kit ships two dash frames; flipping them every 500ms animates the outline.
    this.time.addEvent({
      delay: 500,
      loop: true,
      callback: () => {
        this.selFrame = this.selFrame === 0 ? 1 : 0
        for (const art of this.selectionArt) {
          if (art.visible) art.setTexture(selectionTexture(art.getData('variant') as SelectionVariant, this.selFrame))
        }
      },
    })
    this.popupLayer = this.add.container(0, 0).setDepth(4000)

    this.cameras.main.setRoundPixels(true)
    // Mouse plus two fingers, so a phone can pinch while the island is being panned.
    this.input.addPointer(2)
    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => this.onDown(pointer))
    this.input.on('pointermove', (pointer: Phaser.Input.Pointer) => this.onMove(pointer))
    this.input.on('pointerup', (pointer: Phaser.Input.Pointer) => this.onUp(pointer))
    this.input.on('wheel', (pointer: Phaser.Input.Pointer, _over: unknown, _dx: number, dy: number) => {
      const factor = dy > 0 ? 1 / ZOOM_STEP : ZOOM_STEP
      this.zoomAt(this.cameras.main.zoom * factor, pointer.x, pointer.y)
    })
    this.input.on('pointerout', () => {
      this.hover = null
    })

    const onResize = () => this.onResize()
    this.scale.on('resize', onResize)
    // iOS cancels pointers whenever it steals a gesture; a stuck press would eat the next tap.
    const cancel = () => this.resetGestures()
    // A press released over an open panel never reaches the canvas; drop it instead of
    // leaving a phantom drag behind (which would swallow the next tap).
    const release = (event: PointerEvent) => {
      if (event.target === this.game.canvas) return
      this.resetGestures()
    }
    window.addEventListener('pointercancel', cancel)
    window.addEventListener('pointerup', release)
    window.addEventListener('blur', cancel)
    this.events.once('shutdown', () => {
      this.scale.off('resize', onResize)
      window.removeEventListener('pointercancel', cancel)
      window.removeEventListener('pointerup', release)
      window.removeEventListener('blur', cancel)
    })
    if (this.engine) {
      this.buildGround()
      this.fitCamera()
    }
  }

  private get armCells() {
    return this.engine?.armCells ?? 4
  }

  private buildGround() {
    const engine = this.engine
    if (!engine) return
    const key = groundTexture(engine.plotTier, false)
    if (!this.textures.exists(key)) return
    if (!this.ground) {
      this.ground = this.add.image(0, 0, key).setOrigin(0, 0).setDepth(-1000)
    } else {
      this.ground.setTexture(key)
    }
    this.lastTier = engine.plotTier
    this.rebuildBuildings()
  }

  /**
   * Frame the island: fit its diamond (the ground canvas carries transparent padding),
   * then land the camera on the middle of that diamond.
   */
  private fitCamera() {
    const engine = this.engine
    if (!engine || !this.ground) return
    const cam = this.cameras.main
    this.fitZoom = fitZoom(cam.width, cam.height, engine.armCells)
    const box = islandBox(engine.armCells)
    this.focus = { x: (box.left + box.right) / 2, y: (box.top + box.bottom) / 2 }
    cam.setZoom(this.userZoom ? clampZoom(cam.zoom, zoomBounds(this.fitZoom)) : initialZoom(this.fitZoom))
    this.applyFocus()
  }

  private onResize() {
    const cam = this.cameras.main
    this.fitZoom = fitZoom(cam.width, cam.height, this.armCells)
    if (this.userZoom) {
      cam.setZoom(clampZoom(cam.zoom, zoomBounds(this.fitZoom)))
    } else {
      const box = islandBox(this.armCells)
      this.focus = { x: (box.left + box.right) / 2, y: (box.top + box.bottom) / 2 }
      cam.setZoom(initialZoom(this.fitZoom))
    }
    this.applyFocus()
  }

  /** Push the tracked centre to Phaser, after clamping it back onto the island. */
  private applyFocus() {
    const cam = this.cameras.main
    this.focus = clampCenter(this.focus, cam.zoom, cam.width, cam.height, islandBox(this.armCells), ART_LIFT)
    cam.centerOn(this.focus.x, this.focus.y)
  }

  /** Drag the map: the island travels with the finger, so the camera centre goes the other way. */
  private panBy(screenDx: number, screenDy: number) {
    const cam = this.cameras.main
    this.focus = { x: this.focus.x - screenDx / cam.zoom, y: this.focus.y - screenDy / cam.zoom }
    this.applyFocus()
  }

  /** Zoom while keeping the world point under (screenX, screenY) exactly where it is. */
  private zoomAt(target: number, screenX: number, screenY: number) {
    const cam = this.cameras.main
    const zoom = clampZoom(target, zoomBounds(this.fitZoom))
    if (Math.abs(zoom - cam.zoom) < 0.001) return
    const worldX = this.focus.x + (screenX - cam.width / 2) / cam.zoom
    const worldY = this.focus.y + (screenY - cam.height / 2) / cam.zoom
    this.userZoom = true
    cam.setZoom(zoom)
    this.focus = {
      x: worldX - (screenX - cam.width / 2) / zoom,
      y: worldY - (screenY - cam.height / 2) / zoom,
    }
    this.applyFocus()
  }

  private rebuildBuildings() {
    const engine = this.engine
    if (!engine) return
    for (const object of this.buildings) object.destroy()
    this.buildings = []
    const armCells = engine.armCells

    for (const building of engine.buildings) {
      const base = basePoint(building, armCells)
      const side = SIDE_BY_ARM[building.arm]
      const shadowKey = shadowTexture(building.type, building.level, side)
      if (this.textures.exists(shadowKey)) {
        // Land the shadow blob on the ground under the footprint, not on the canvas edge:
        // SHADOW_ANCHOR measures the blob inside its canvas, so it rides the footprint centre.
        const anchor = SHADOW_ANCHOR[building.level]
        const centre = footprintCenter(building, armCells)
        const shadow = this.add
          .image(centre.x - anchor.dx, centre.y + 4 + anchor.dy, shadowKey)
          .setOrigin(0.5, 1)
        shadow.setAlpha(0.5)
        shadow.setDepth(base.y - 1)
        this.buildings.push(shadow)
      }
      // Anchor the art's measured ground vertex on the footprint: nothing floats, nothing sinks.
      const anchor = spriteAnchor(building.type, building.level, side)
      const key = shopTexture(building.type, building.level, side)
      const sprite = this.add
        .image(base.x - anchor.dx, base.y + anchor.dy, key)
        .setOrigin(0.5, 1)
      const tint = PLACEHOLDER_TINT[building.type]
      if (tint) sprite.setTint(tint)
      // Clicking the building itself must win over the tile it covers, so the art gets
      // a pixel-perfect hit area; Phaser tests the topmost sprite first.
      const id = building.id
      sprite.setInteractive({ pixelPerfect: true, useHandCursor: true })
      // Only remember the press: a drag that starts on a shop has to pan the map instead.
      sprite.on('pointerdown', () => {
        this.pressed = id
      })
      // Depth is the footprint base, so the shops nearest the apex corner stay behind the
      // ones closer to the camera. Sprite images live on the display list, which sorts by depth.
      sprite.setDepth(base.y)
      this.buildings.push(sprite)
    }
  }

  private handleHover(pointer: Phaser.Input.Pointer) {
    // Hover feedback is a mouse idea; on a phone the tile only lights up on touch.
    if (pointer.wasTouch) return
    this.hover = this.cellAt(pointer)
  }

  private cellAt(pointer: Phaser.Input.Pointer) {
    const world = this.cameras.main.getWorldPoint(pointer.x, pointer.y)
    const found = pickCell(world.x, world.y, this.armCells)
    if (!found) return null
    return cellToSlot(found.a, found.b, this.armCells)
  }

  /** Pointers currently down, used to tell a tap apart from a pinch. */
  private touches() {
    return this.input.manager.pointers.filter((pointer) => pointer.isDown)
  }

  private onDown(pointer: Phaser.Input.Pointer) {
    const touches = this.touches()
    if (touches.length > 1) {
      this.startPinch(touches)
      return
    }
    this.drag = {
      id: pointer.id,
      x: pointer.x,
      y: pointer.y,
      startX: pointer.x,
      startY: pointer.y,
      moved: false,
      at: this.time.now,
    }
  }

  private onMove(pointer: Phaser.Input.Pointer) {
    const touches = this.touches()
    if (touches.length > 1) {
      if (!this.pinch) this.startPinch(touches)
      this.updatePinch(touches)
      return
    }
    const drag = this.drag
    if (!drag || drag.id !== pointer.id) {
      this.handleHover(pointer)
      return
    }
    const dx = pointer.x - drag.x
    const dy = pointer.y - drag.y
    drag.x = pointer.x
    drag.y = pointer.y
    if (!drag.moved && Math.hypot(pointer.x - drag.startX, pointer.y - drag.startY) > DRAG_SLOP) {
      drag.moved = true
      this.pressed = null
      this.hover = null
    }
    if (drag.moved) this.panBy(dx, dy)
  }

  private onUp(pointer: Phaser.Input.Pointer) {
    if (this.pinch) {
      if (this.touches().length < 2) this.pinch = null
      this.drag = null
      this.pressed = null
      return
    }
    const drag = this.drag
    this.drag = null
    if (!drag || drag.id !== pointer.id) return
    const pressed = this.pressed
    this.pressed = null
    if (drag.moved || this.time.now - drag.at > TAP_MS) return
    // While a building is armed for moving, every tap means "put it here", even on a shop.
    if (pressed && !this.engine?.moveFrom) {
      this.bridge?.onBuilding(pressed)
      return
    }
    this.tapCell(pointer)
  }

  private resetGestures() {
    this.drag = null
    this.pinch = null
    this.pressed = null
    this.hover = null
  }

  private startPinch(touches: Phaser.Input.Pointer[]) {
    const [a, b] = touches
    this.pinch = {
      distance: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)),
      zoom: this.cameras.main.zoom,
      midX: (a.x + b.x) / 2,
      midY: (a.y + b.y) / 2,
    }
    this.drag = null
    this.pressed = null
  }

  private updatePinch(touches: Phaser.Input.Pointer[]) {
    const pinch = this.pinch
    if (!pinch) return
    const [a, b] = touches
    const midX = (a.x + b.x) / 2
    const midY = (a.y + b.y) / 2
    // Two fingers also drag the map: panning first keeps the pinch anchored where it started.
    this.panBy(midX - pinch.midX, midY - pinch.midY)
    pinch.midX = midX
    pinch.midY = midY
    const spread = Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)) / pinch.distance
    this.zoomAt(pinch.zoom * spread, midX, midY)
  }

  private tapCell(pointer: Phaser.Input.Pointer) {
    const engine = this.engine
    if (!engine || !this.bridge) return
    // Tapping empty ground never dismisses the info sheet: only its own close button does.
    const cell = this.cellAt(pointer)
    if (!cell) return
    if (engine.moveFrom) {
      this.bridge.onCell(cell)
      return
    }
    const taken = occupiedCells(engine.buildings).get(`${cell.arm}:${cell.slot}`)
    if (taken) {
      this.bridge.onBuilding(taken.id)
      return
    }
    this.bridge.onCell(cell)
  }

  private drawMarkers() {
    const engine = this.engine
    const g = this.markers
    if (!engine || !g) return
    g.clear()
    const taken = occupiedCells(engine.buildings)
    const buildType = this.bridge?.getBuildType() ?? null
    const selected = engine.selectedId
    const moveFrom = engine.moveFrom
    const moving = moveFrom ? engine.buildings.find((entry) => entry.id === moveFrom) ?? null : null
    // Every cell the armed building could land on, so the player never guesses a hidden rule.
    const moveTargets = new Set<string>()
    if (moving) {
      for (const arm of [0, 1] as ArmId[]) {
        for (let slot = 0; slot < engine.armCells; slot++) {
          const plan = planMove(engine.buildings, moving.id, { arm, slot }, engine.armCells)
          if (!plan.ok) continue
          for (const spot of plan.target) moveTargets.add(`${spot.arm}:${spot.slot}`)
        }
      }
    }

    for (const arm of [0, 1] as ArmId[]) {
      for (let slot = 0; slot < engine.armCells; slot++) {
        if (taken.has(`${arm}:${slot}`)) continue
        const points = cellDiamond(arm, slot, engine.armCells)
        const hovered = this.hover?.arm === arm && this.hover?.slot === slot
        const droppable = moveTargets.has(`${arm}:${slot}`)
        g.lineStyle(1, hovered || droppable ? CREAM : 0x9db4c0, hovered ? 0.95 : 0.35)
        g.beginPath()
        g.moveTo(points[0].x, points[0].y)
        for (let i = 1; i < points.length; i++) g.lineTo(points[i].x, points[i].y)
        g.closePath()
        g.strokePath()

        if (moving) {
          if (droppable) {
            g.fillStyle(GREEN, hovered ? 0.46 : 0.2)
            g.fillPoints(points.map((point) => new Phaser.Geom.Point(point.x, point.y)), true)
          }
          continue
        }

        if (buildType) {
          const def = SHOP_BY_ID[buildType]
          const check = canPlace(engine.buildings, buildType, arm, slot, 1, engine.armCells)
          const ready = check.ok && engine.money >= def.buy && engine.arrived >= def.unlock
          const color = ready ? GREEN : RUST
          g.fillStyle(color, hovered ? 0.4 : 0.16)
          g.fillPoints(points.map((point) => new Phaser.Geom.Point(point.x, point.y)), true)
        }

        if (hovered && !buildType) {
          g.fillStyle(CREAM, 0.14)
          g.fillPoints(points.map((point) => new Phaser.Geom.Point(point.x, point.y)), true)
        }
      }
    }

    // Selection and relocation both wear the kit's marching-dash footprint frame.
    let slot = 0
    for (const building of engine.buildings) {
      if (building.id !== selected && building.id !== moveFrom) continue
      const art = this.selectionArt[slot++]
      if (!art) continue
      // The frame is the bounding box of the whole footprint, so a Lv3 reads as one 1x2
      // rhombus and never as two tiles. Wing 0 grows down-right (2x1), wing 1 down-left (1x2).
      const outline = footprintOutline(building, engine.armCells)
      const variant: SelectionVariant =
        building.level !== 3 ? '1x1' : building.arm === 0 ? '2x1' : '1x2'
      const minX = Math.min(...outline.map((point) => point.x))
      const minY = Math.min(...outline.map((point) => point.y))
      art
        .setData('variant', variant)
        .setTexture(selectionTexture(variant, this.selFrame))
        .setPosition(minX, minY)
        .setVisible(true)
        .setAlpha(building.id === moveFrom ? 0.85 : 1)
    }
    for (; slot < this.selectionArt.length; slot++) this.selectionArt[slot].setVisible(false)
  }

  private syncWalkers() {
    const engine = this.engine
    if (!engine) return
    const alive = new Set<number>()
    for (const walker of engine.walkers) {
      alive.add(walker.id)
      let sprite = this.walkers.get(walker.id)
      if (!sprite) {
        sprite = this.add.image(walker.x, walker.y, CUSTOMER_TEXTURE)
        sprite.setOrigin(0.5, 1)
        sprite.setTint(walker.tint)
        this.walkers.set(walker.id, sprite)
      }
      const bob = walker.state === 'inside' ? 0 : Math.sin(engine.elapsed * 9 + walker.id) * 1.2
      sprite.setPosition(Math.round(walker.x), Math.round(walker.y - 6 + bob))
      sprite.setDepth(3000 + walker.y)
      sprite.setAlpha(walker.state === 'inside' ? 0.55 : 1)
    }
    for (const [id, sprite] of this.walkers) {
      if (alive.has(id)) continue
      sprite.destroy()
      this.walkers.delete(id)
    }
  }

  private syncPopups() {
    const engine = this.engine
    if (!engine || !this.popupLayer) return
    const alive = new Set<number>()
    for (const popup of engine.popups) {
      alive.add(popup.id)
      let text = this.popups.get(popup.id)
      if (!text) {
        text = this.add.text(popup.x, popup.y, `+${popup.amount.toLocaleString('id-ID')}`, {
          fontFamily: '"PixelMplus12", monospace',
          fontSize: '12px',
          color: '#f6bd60',
          stroke: '#1b2733',
          strokeThickness: 3,
        })
        text.setOrigin(0.5, 1)
        this.popupLayer.add(text)
        this.popups.set(popup.id, text)
      }
      const rise = (1100 - popup.ttl) / 42
      text.setPosition(Math.round(popup.x), Math.round(popup.y - rise))
      text.setAlpha(Math.max(0, popup.ttl / 700))
    }
    for (const [id, text] of this.popups) {
      if (alive.has(id)) continue
      text.destroy()
      this.popups.delete(id)
    }
  }

  update(_time: number, delta: number) {
    const engine = this.engine
    if (!engine) return
    engine.step(delta)

    if (this.lastTier !== engine.plotTier) {
      // A bigger island deserves a fresh fit, so drop any hand-made zoom.
      this.userZoom = false
      this.buildGround()
      this.fitCamera()
    }
    if (this.lastRevision !== engine.revision) {
      this.lastRevision = engine.revision
      this.rebuildBuildings()
    }
    this.drawMarkers()
    this.syncWalkers()
    this.syncPopups()
  }

  /** Kept for the HUD: the walking lane of a shop, used by the preview strip. */
  lane(slot: number, arm: ArmId = 0) {
    return lanePoint(arm, slot, this.armCells)
  }
}

export { HALF_H, HALF_W }
