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
  CELL_H,
  CELL_W,
  HALF_H,
  HALF_W,
  apexPoint,
  basePoint,
  canPlace,
  cellDiamond,
  cellToSlot,
  groundSize,
  lanePoint,
  occupiedCells,
  pickCell,
} from '../economy/board'
import { SHOP_BY_ID, cellsOf } from '../economy/catalog'
import type { Engine } from '../economy/engine'
import type { ArmId, Building, ShopTypeId } from '../tycoon.types'

export type SceneBridge = {
  getBuildType: () => ShopTypeId | null
  onCell: (cell: { arm: ArmId; slot: number }) => void
  onBuilding: (id: string) => void
}

const CREAM = 0xf3e3c3
const TEAL = 0x2f4a5a
const GOLD = 0xf6bd60
const RUST = 0xd9664f
const GREEN = 0x7fc78a

export class TycoonScene extends Phaser.Scene {
  private engine: Engine | null = null
  private bridge: SceneBridge | null = null
  private ground: Phaser.GameObjects.Image | null = null
  private markers: Phaser.GameObjects.Graphics | null = null
  /** Selection ring drawn above the shops, so it is never hidden behind the building. */
  private selection: Phaser.GameObjects.Graphics | null = null
  private buildings: Phaser.GameObjects.Image[] = []
  private popupLayer: Phaser.GameObjects.Container | null = null
  private walkers = new Map<number, Phaser.GameObjects.Image>()
  private popups = new Map<number, Phaser.GameObjects.Text>()
  private lastRevision = -1
  private lastTier = 0
  private hover: { arm: ArmId; slot: number } | null = null
  private pickedBuilding = false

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
  }

  create() {
    this.cameras.main.setBackgroundColor(0x1b2733)
    this.markers = this.add.graphics().setDepth(1)
    this.selection = this.add.graphics().setDepth(2950)
    this.popupLayer = this.add.container(0, 0).setDepth(4000)

    this.cameras.main.setRoundPixels(true)
    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => this.handlePointer(pointer))
    this.input.on('pointermove', (pointer: Phaser.Input.Pointer) => this.handleHover(pointer))
    this.input.on('pointerout', () => {
      this.hover = null
    })

    this.scale.on('resize', () => this.fitCamera())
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

  private fitCamera() {
    const engine = this.engine
    if (!engine || !this.ground) return
    const cam = this.cameras.main
    // The ground canvas carries transparent padding, so fit the island's diamond itself:
    // (armCells + 1) cells across and down. Whole-number zoom keeps the pixel art crisp,
    // and the island fills the screen instead of floating in the middle of it.
    const cells = this.armCells + 1
    const artW = cells * CELL_W
    const artH = cells * CELL_H
    const fit = Math.min(cam.width / artW, cam.height / artH) * 0.92
    // Small screens get a fractional zoom so the island still fills the width; big screens
    // keep whole-number steps, which renders the pixel art without uneven pixels.
    const zoom = fit >= 2 ? Math.min(4, Math.floor(fit)) : fit
    cam.setZoom(zoom)
    const apex = apexPoint(this.armCells)
    cam.centerOn(apex.x, apex.y + this.armCells * HALF_H)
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
        // Land the shadow blob on the ground under the footprint, not on the canvas edge.
        const anchor = SHADOW_ANCHOR[building.level]
        const shadow = this.add
          .image(base.x - anchor.dx, base.y - HALF_H + 4 + anchor.dy, shadowKey)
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
      sprite.on('pointerdown', () => {
        this.pickedBuilding = true
        this.bridge?.onBuilding(id)
      })
      // Depth is the footprint base, so the shops nearest the apex corner stay behind the
      // ones closer to the camera. Sprite images live on the display list, which sorts by depth.
      sprite.setDepth(base.y)
      this.buildings.push(sprite)
    }
  }

  private handleHover(pointer: Phaser.Input.Pointer) {
    const cell = this.cellAt(pointer)
    this.hover = cell
  }

  private cellAt(pointer: Phaser.Input.Pointer) {
    const world = this.cameras.main.getWorldPoint(pointer.x, pointer.y)
    const found = pickCell(world.x, world.y, this.armCells)
    if (!found) return null
    return cellToSlot(found.a, found.b, this.armCells)
  }

  private handlePointer(pointer: Phaser.Input.Pointer) {
    const engine = this.engine
    if (!engine || !this.bridge) return
    // A sprite handled this click already; the tile underneath must not steal it.
    if (this.pickedBuilding) {
      this.pickedBuilding = false
      return
    }
    // Clicking empty ground never dismisses the info sheet: only its own close button does.
    const cell = this.cellAt(pointer)
    if (!cell) return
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

    for (const arm of [0, 1] as ArmId[]) {
      for (let slot = 0; slot < engine.armCells; slot++) {
        if (taken.has(`${arm}:${slot}`)) continue
        const points = cellDiamond(arm, slot, engine.armCells)
        const hovered = this.hover?.arm === arm && this.hover?.slot === slot
        g.lineStyle(1, hovered ? CREAM : 0x9db4c0, hovered ? 0.95 : 0.35)
        g.beginPath()
        g.moveTo(points[0].x, points[0].y)
        for (let i = 1; i < points.length; i++) g.lineTo(points[i].x, points[i].y)
        g.closePath()
        g.strokePath()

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

    const ring = this.selection
    ring?.clear()
    if (!ring) return
    for (const building of engine.buildings) {
      if (building.id !== selected) continue
      const span = cellsOf(building.level)
      for (let i = 0; i < span; i++) {
        const points = cellDiamond(building.arm, building.slot + i, engine.armCells)
        // Dark halo first: the gold ring must read on brick, pavement and shopfront alike.
        for (const [width, color, alpha] of [[4, 0x101820, 0.55], [2, GOLD, 1]] as const) {
          ring.lineStyle(width, color, alpha)
          ring.beginPath()
          ring.moveTo(points[0].x, points[0].y)
          for (let j = 1; j < points.length; j++) ring.lineTo(points[j].x, points[j].y)
          ring.closePath()
          ring.strokePath()
        }
      }
    }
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
          fontFamily: 'Courier New, monospace',
          fontSize: '11px',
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
