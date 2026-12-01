// Shared vocabulary for the tycoon game layer (v5 — local sandbox).
export type ShopTypeId =
  | 'minimarket'
  | 'coffee'
  | 'barber'
  | 'books'
  | 'flower'
  | 'icecream'
  | 'pizza'
  | 'ramen'
  | 'sushi'
  | 'electronics'
  | 'toys'
  | 'game'
  | 'gold'
  | 'bank'

export type ShopClass = 'fast' | 'balanced' | 'premium'
export type ShopTag = 'retail' | 'cafe' | 'service' | 'fun' | 'food' | 'luxury'
export type Level = 1 | 2 | 3
export type ArmId = 0 | 1
export type PlotTier = 1 | 2 | 3
export type Timescale = 0 | 0.5 | 1 | 2

export type Building = {
  id: string
  type: ShopTypeId
  level: Level
  arm: ArmId
  /** First cell the building stands on. A Lv3 covers `slot` and `slot + 1`. */
  slot: number
  /** Money this building has brought in so far (kept across upgrades and moves). */
  earned?: number
  /** Customers this building has served itself, not the whole type. */
  served?: number
}

export type WalkState = 'walking' | 'inside'

export type Walker = {
  id: number
  cardId: string
  x: number
  y: number
  state: WalkState
  /** Index of the next point in the walking path. */
  leg: number
  /** Milliseconds the customer still spends inside the current shop. */
  serveLeft: number
  buildingId: string | null
  tint: number
}

export type ShopView = {
  id: ShopTypeId
  name: string
  kind: ShopClass
  tags: ShopTag[]
  unlock: number
  /** Total customers the island has met, 0..1 toward the unlock threshold. */
  unlockProgress: number
  locked: boolean
  buy: number
  upgrade: number
  income: [number, number, number]
  effective: [number, number, number]
  seats: [number, number, number]
  serve: [number, number, number]
  capture: [number, number, number]
  /** Cells used by this type island-wide, against the 4-cell budget. */
  cells: number
  maxCells: number
  buildings: number
  served: number
  /** Served customers needed for the Lv2 gate on this type. */
  gate: number
}

export type Toast = { id: number; kind: 'ok' | 'bad' | 'info'; text: string; ttl: number }

export type Snapshot = {
  money: number
  /** Customers met — the currency that unlocks shop types. */
  arrived: number
  /** Customers actually served — the currency that unlocks upgrades. */
  served: number
  voided: number
  parking: number
  capacity: number
  plotTier: PlotTier
  armCells: number
  timescale: Timescale
  progress: number
  total: number
  buildings: Building[]
  shops: ShopView[]
  types: number
  cellsUsed: number
  cellsTotal: number
  selectedId: string | null
  mergeFrom: string | null
  /** Building armed for relocation; the canvas then treats taps as destinations. */
  moveFrom: string | null
  nextCards: { id: string; name: string; tint: number }[]
  lastIncome: { id: number; amount: number; x: number; y: number }[]
  toasts: Toast[]
  plotCost: number
  plotGate: number
  canUpgradePlot: boolean
  revision: number
}
