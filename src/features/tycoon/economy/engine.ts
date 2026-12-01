import { CARD_BY_ID, buildDeck, multiplier, type Card, type MultContext } from './deck'
import {
  CEILING,
  GATE_UP2,
  PLOT_BY_TIER,
  SELL_REFUND,
  SHOPS,
  SHOP_BY_ID,
  captureAt,
  cellsOf,
  effectiveAt,
} from './catalog'
import {
  basePoint,
  canPlace,
  cellsUsedBy,
  mergeCheck,
  occupiedCells,
  planMove,
  walkingPath,
  type CellRef,
  type Waypoint,
} from './board'
import type {
  ArmId,
  Building,
  Level,
  PlotTier,
  ShopTypeId,
  ShopView,
  Snapshot,
  Timescale,
  Toast,
  Walker,
} from '../tycoon.types'

export type Popup = { id: number; x: number; y: number; amount: number; ttl: number }

const WALK_SPEED = 46
const ARRIVAL_PER_SEC = 1
const START_MONEY = 1_000_000

type Options = { onSnapshot?: (snapshot: Snapshot) => void }

export class Engine {
  money = START_MONEY
  arrived = 0
  served = 0
  voided = 0
  plotTier: PlotTier = 1
  timescale: Timescale = 1
  elapsed = 0

  buildings: Building[] = []
  walkers: Walker[] = []
  popups: Popup[] = []
  toasts: Toast[] = []

  selectedId: string | null = null
  mergeFrom: string | null = null
  /** Building waiting for a destination tap; the sheet shows the move button while it is set. */
  moveFrom: string | null = null

  revision = 0

  private nextId = 1
  private nextUserId = 1
  private deck = buildDeck()
  private deckPos = 0
  private seatsInside = new Map<string, number>()
  private typeServed = new Map<ShopTypeId, number>()
  private arriveAcc = 0
  private emitAcc = 0
  private path: Waypoint[]
  private options: Options

  constructor(options: Options = {}) {
    this.options = options
    this.path = walkingPath(this.armCells)
  }

  get plot() {
    return PLOT_BY_TIER[this.plotTier]
  }

  get armCells() {
    return this.plot.armCells
  }

  get capacity() {
    return this.plot.capacity
  }

  step(dtMs: number) {
    const dt = Math.min(dtMs, 250) / 1000
    this.elapsed += dt
    const speed = this.timescale === 0 ? 0 : this.timescale

    this.arriveAcc += dt * (this.timescale === 0 ? 1 : this.timescale) * ARRIVAL_PER_SEC
    while (this.arriveAcc >= 1) {
      this.arriveAcc -= 1
      this.spawn()
    }

    for (const popup of this.popups) popup.ttl -= dtMs
    this.popups = this.popups.filter((popup) => popup.ttl > 0)
    for (const toast of this.toasts) toast.ttl -= dtMs
    this.toasts = this.toasts.filter((toast) => toast.ttl > 0)

    if (speed <= 0) {
      this.emitThrottled(dtMs)
      return
    }

    const taken = occupiedCells(this.buildings)
    const contexts = this.contexts()

    for (const walker of this.walkers) {
      if (walker.state === 'inside') {
        walker.serveLeft -= dtMs * speed
        if (walker.serveLeft <= 0) this.finishService(walker, contexts)
        continue
      }

      const target = this.path[walker.leg]
      if (!target) continue
      const dx = target.x - walker.x
      const dy = target.y - walker.y
      const distance = Math.hypot(dx, dy)
      const travel = WALK_SPEED * speed * (dtMs / 1000)

      if (distance <= travel) {
        walker.x = target.x
        walker.y = target.y
        this.handleStop(walker, target, taken)
      } else {
        walker.x += (dx / distance) * travel
        walker.y += (dy / distance) * travel
      }
    }

    this.walkers = this.walkers.filter(
      (walker) => walker.state === 'inside' || walker.leg < this.path.length,
    )
    this.emitThrottled(dtMs)
  }

  private spawn() {
    this.arrived += 1
    if (this.walkers.length >= this.capacity) {
      this.voided += 1
      return
    }
    const cardId = this.deck[this.deckPos % this.deck.length]
    this.deckPos += 1
    const card = CARD_BY_ID[cardId]
    const start = this.path[0]
    this.walkers.push({
      id: this.nextUserId++,
      cardId,
      x: start.x + (Math.random() * 26 - 13),
      y: start.y + (Math.random() * 10 - 5),
      state: 'walking',
      leg: 1,
      serveLeft: 0,
      buildingId: null,
      tint: card?.tint ?? 0xf3e3c3,
    })
  }

  private handleStop(walker: Walker, target: Waypoint, taken: Map<string, Building>) {
    walker.leg += 1
    if (!target.stop) return
    const building = taken.get(`${target.stop.arm}:${target.stop.slot}`)
    if (!building) return
    const shop = SHOP_BY_ID[building.type]
    const inside = this.seatsInside.get(building.id) ?? 0
    if (inside >= shop.seats[building.level - 1]) return
    this.seatsInside.set(building.id, inside + 1)
    walker.state = 'inside'
    walker.buildingId = building.id
    walker.serveLeft = shop.serve[building.level - 1] * 1000
  }

  private finishService(walker: Walker, contexts: Map<string, MultContext>) {
    const building = this.buildings.find((entry) => entry.id === walker.buildingId)
    if (!building) {
      walker.state = 'walking'
      walker.buildingId = null
      return
    }
    const shop = SHOP_BY_ID[building.type]
    const card = CARD_BY_ID[walker.cardId]
    const ctx = contexts.get(building.id)
    const mult = ctx && card ? multiplier(card, ctx) : 1
    const amount = Math.round(shop.income[building.level - 1] * mult)
    this.money += amount
    this.served += 1
    this.typeServed.set(building.type, (this.typeServed.get(building.type) ?? 0) + 1)
    // Per-building tallies feed the info card: money earned and customers served here.
    this.buildings = this.buildings.map((entry) =>
      entry.id === building.id
        ? { ...entry, earned: (entry.earned ?? 0) + amount, served: (entry.served ?? 0) + 1 }
        : entry,
    )
    this.seatsInside.set(building.id, Math.max(0, (this.seatsInside.get(building.id) ?? 1) - 1))

    const base = basePoint(building, this.armCells)
    this.popups.push({ id: this.nextId++, x: base.x, y: base.y - 40, amount, ttl: 1100 })

    walker.state = 'walking'
    walker.buildingId = null
  }

  private contexts() {
    const map = new Map<string, MultContext>()
    const rank = new Map<string, number>()
    let index = 0
    for (const waypoint of this.path) {
      if (!waypoint.stop) continue
      rank.set(`${waypoint.stop.arm}:${waypoint.stop.slot}`, index)
      index += 1
    }
    const islandCells = this.cellsUsed()
    for (const building of this.buildings) {
      const shop = SHOP_BY_ID[building.type]
      map.set(building.id, {
        type: building.type,
        kind: shop.kind,
        tags: shop.tags,
        level: building.level,
        rank: rank.get(`${building.arm}:${building.slot}`) ?? 99,
        islandCells,
      })
    }
    return map
  }

  private emitThrottled(dtMs: number) {
    this.emitAcc += dtMs
    if (this.emitAcc < 90) return
    this.emitAcc = 0
    this.emit()
  }

  emit() {
    this.options.onSnapshot?.(this.snapshot())
  }

  build(type: ShopTypeId, arm: ArmId, slot: number): boolean {
    const shop = SHOP_BY_ID[type]
    if (this.arrived < shop.unlock) return this.fail(`${shop.name} terbuka di ${shop.unlock} pelanggan`)
    if (this.money < shop.buy) return this.fail('Uang tidak cukup')
    const check = canPlace(this.buildings, type, arm, slot, 1, this.armCells)
    if (!check.ok) return this.fail(placementMessage(check.reason))
    this.money -= shop.buy
    this.buildings = [
      ...this.buildings,
      { id: `b${this.nextId++}`, type, level: 1, arm, slot, earned: 0, served: 0 },
    ]
    return this.ok(`${shop.name} dibangun`)
  }

  upgrade(id: string): boolean {
    const building = this.buildings.find((entry) => entry.id === id)
    if (!building) return this.fail('Bangunan tidak ditemukan')
    const shop = SHOP_BY_ID[building.type]
    if (building.level >= 2) return this.fail('Level 3 hanya lewat merge')
    const served = this.typeServed.get(building.type) ?? 0
    if (served < GATE_UP2) return this.fail(`Butuh ${GATE_UP2 - served} pelanggan lagi di ${shop.name}`)
    if (this.money < shop.upgrade) return this.fail('Uang tidak cukup')
    this.money -= shop.upgrade
    this.buildings = this.buildings.map((entry) =>
      entry.id === id ? { ...entry, level: 2 as Level } : entry,
    )
    this.touch()
    return this.ok(`${shop.name} naik ke Lv2`)
  }

  startMerge(id: string): boolean {
    const building = this.buildings.find((entry) => entry.id === id)
    if (!building) return this.fail('Bangunan tidak ditemukan')
    if (building.level !== 2) return this.fail('Merge hanya untuk dua Lv2')
    this.mergeFrom = id
    this.emit()
    return true
  }

  cancelMerge() {
    this.mergeFrom = null
    this.emit()
  }

  merge(id: string): boolean {
    const from = this.buildings.find((entry) => entry.id === this.mergeFrom)
    const target = this.buildings.find((entry) => entry.id === id)
    if (!from || !target) return this.fail('Pilih dua Lv2 yang sama')
    const check = mergeCheck(from, target)
    if (!check.ok) return this.fail(placementMessage(check.reason))
    const shop = SHOP_BY_ID[from.type]
    const earned = (from.earned ?? 0) + (target.earned ?? 0)
    const served = (from.served ?? 0) + (target.served ?? 0)
    this.buildings = this.buildings.filter((entry) => entry.id !== from.id && entry.id !== target.id)
    this.buildings = [
      ...this.buildings,
      {
        id: `b${this.nextId++}`,
        type: from.type,
        level: 3,
        arm: check.arm,
        slot: check.slot,
        earned,
        served,
      },
    ]
    this.seatsInside.delete(from.id)
    this.seatsInside.delete(target.id)
    this.mergeFrom = null
    if (this.moveFrom === from.id || this.moveFrom === target.id) this.moveFrom = null
    this.touch()
    return this.ok(`${shop.name} Lv3 - merge selesai`)
  }

  sell(id: string): boolean {
    const building = this.buildings.find((entry) => entry.id === id)
    if (!building) return false
    const shop = SHOP_BY_ID[building.type]
    let paid = shop.buy
    if (building.level >= 2) paid += shop.upgrade
    this.money += Math.round(paid * SELL_REFUND)
    this.buildings = this.buildings.filter((entry) => entry.id !== id)
    this.seatsInside.delete(id)
    if (this.selectedId === id) this.selectedId = null
    if (this.mergeFrom === id) this.mergeFrom = null
    if (this.moveFrom === id) this.moveFrom = null
    this.touch()
    return this.ok(`${shop.name} dijual`)
  }

  upgradePlot(): boolean {
    const next = PLOT_BY_TIER[(this.plotTier + 1) as PlotTier]
    if (!next) return this.fail('Lahan sudah maksimum')
    if (this.served < next.unlockServed) {
      return this.fail(`Butuh ${next.unlockServed - this.served} pelanggan terlayani lagi`)
    }
    if (this.money < next.cost) return this.fail('Uang tidak cukup')
    this.money -= next.cost
    this.plotTier = next.tier
    this.path = walkingPath(this.armCells)
    this.touch()
    return this.ok(`Lahan naik ke tier ${next.tier}`)
  }

  setTimescale(value: Timescale) {
    this.timescale = value
    this.emit()
  }

  select(id: string | null) {
    this.selectedId = id
    // Closing the sheet also drops a half-finished move: no hidden mode without its button.
    if (!id) this.moveFrom = null
    this.emit()
  }

  startMove(id: string): boolean {
    const building = this.buildings.find((entry) => entry.id === id)
    if (!building) return this.fail('Bangunan tidak ditemukan')
    this.moveFrom = this.moveFrom === id ? null : id
    this.mergeFrom = null
    this.selectedId = id
    this.emit()
    return true
  }

  cancelMove() {
    this.moveFrom = null
    this.emit()
  }

  /** Tap on a destination cell while a building is armed for moving. */
  moveTo(cell: CellRef): boolean {
    const id = this.moveFrom
    if (!id) return this.fail('Pilih bangunan yang mau dipindah')
    const plan = planMove(this.buildings, id, cell, this.armCells)
    if (!plan.ok) return this.fail(placementMessage(plan.reason))
    const spots = new Map(plan.updates.map((update) => [update.id, update]))
    this.buildings = this.buildings.map((entry) => {
      const spot = spots.get(entry.id)
      return spot ? { ...entry, arm: spot.arm, slot: spot.slot } : entry
    })
    this.moveFrom = null
    this.selectedId = id
    this.touch()
    return this.ok('Bangunan dipindah')
  }

  cellsUsed() {
    let total = 0
    for (const building of this.buildings) total += cellsOf(building.level)
    return total
  }

  effectiveTotal() {
    let total = 0
    for (const building of this.buildings) {
      total += effectiveAt(SHOP_BY_ID[building.type], building.level)
    }
    return total
  }

  private touch() {
    this.revision += 1
    this.emit()
  }

  private ok(text: string) {
    this.pushToast('ok', text)
    this.touch()
    return true
  }

  private fail(text: string) {
    this.pushToast('bad', text)
    this.emit()
    return false
  }

  private pushToast(kind: Toast['kind'], text: string) {
    this.toasts = [...this.toasts.slice(-3), { id: this.nextId++, kind, text, ttl: 2600 }]
  }

  shops(): ShopView[] {
    const used = cellsUsedBy(this.buildings)
    return SHOPS.map((shop) => {
      const cells = used.get(shop.id) ?? 0
      const served = this.typeServed.get(shop.id) ?? 0
      return {
        id: shop.id,
        name: shop.name,
        kind: shop.kind,
        tags: shop.tags,
        unlock: shop.unlock,
        unlockProgress: Math.min(1, this.arrived / Math.max(1, shop.unlock)),
        locked: this.arrived < shop.unlock,
        buy: shop.buy,
        upgrade: shop.upgrade,
        income: shop.income,
        effective: [effectiveAt(shop, 1), effectiveAt(shop, 2), effectiveAt(shop, 3)],
        seats: shop.seats,
        serve: shop.serve,
        capture: [
          captureAt(shop, 1),
          captureAt(shop, 2),
          captureAt(shop, 3),
        ] as [number, number, number],
        cells,
        maxCells: 4,
        buildings: this.buildings.filter((entry) => entry.type === shop.id).length,
        served,
        gate: GATE_UP2,
      }
    })
  }

  nextCards(count = 8) {
    const out: { id: string; name: string; tint: number }[] = []
    for (let i = 0; i < count; i++) {
      const card: Card | undefined = CARD_BY_ID[this.deck[(this.deckPos + i) % this.deck.length]]
      if (card) out.push({ id: card.id, name: card.name, tint: card.tint })
    }
    return out
  }

  snapshot(): Snapshot {
    const total = this.effectiveTotal()
    const plot = this.plot
    const nextPlot = PLOT_BY_TIER[(this.plotTier + 1) as PlotTier] ?? null
    return {
      money: Math.round(this.money),
      arrived: this.arrived,
      served: this.served,
      voided: this.voided,
      parking: this.walkers.length,
      capacity: this.capacity,
      plotTier: this.plotTier,
      armCells: plot.armCells,
      timescale: this.timescale,
      progress: total / CEILING,
      total,
      buildings: this.buildings.map((building) => ({ ...building })),
      shops: this.shops(),
      types: new Set(this.buildings.map((building) => building.type)).size,
      cellsUsed: this.cellsUsed(),
      cellsTotal: plot.armCells * 2,
      selectedId: this.selectedId,
      mergeFrom: this.mergeFrom,
      moveFrom: this.moveFrom,
      nextCards: this.nextCards(),
      lastIncome: this.popups.map((popup) => ({ id: popup.id, amount: popup.amount, x: popup.x, y: popup.y })),
      toasts: this.toasts.map((toast) => ({ ...toast })),
      plotCost: nextPlot?.cost ?? 0,
      plotGate: nextPlot?.unlockServed ?? 0,
      canUpgradePlot: Boolean(
        nextPlot && this.served >= nextPlot.unlockServed && this.money >= nextPlot.cost,
      ),
      revision: this.revision,
    }
  }
}

export function placementMessage(reason: string): string {
  switch (reason) {
    case 'slot':
      return 'Petak tidak valid'
    case 'occupied':
      return 'Petak sudah terisi'
    case 'budget':
      return 'Batas 4 petak per jenis toko'
    case 'merge-needs-adjacent':
      return 'Dua Lv2 harus bersebelahan - geser salah satunya lewat tombol Pindah'
    case 'merge-needs-two':
      return 'Merge harus dua toko sejenis'
    case 'merge-needs-level2':
      return 'Merge hanya untuk dua Lv2'
    case 'missing':
      return 'Bangunan tidak ditemukan'
    case 'move-self':
      return 'Bangunan itu sudah di situ'
    case 'move-apart':
      return 'Toko hanya bisa menukar tempat dengan Lv3 yang bersebelahan'
    case 'move-block':
      return 'Sebelah kanan petak itu bagian Lv3 lain'
    default:
      return 'Tidak bisa'
  }
}
