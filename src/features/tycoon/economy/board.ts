import { MAX_CELLS_PER_TYPE, cellsOf } from './catalog'
import type { ArmId, Building, Level, ShopTypeId } from '../tycoon.types'

// Geometry is measured from the art, not guessed:
//   * the island canvas grows +64 x +32 for every extra cell on each wing, so one
//     isometric cell is 64 x 32 px and one step along a wing is (+-32, +16);
//   * the content of tier 1 starts at (40, 91) inside a 400x288 canvas and the
//     top edge spans armCells + 1 tiles: one apex tile that can never be built on;
//   * the brick pads are the islands' two top wings and every pad is one full cell
//     diamond: the first pad of wing 0 is centred at apex + (32, 0), not apex + (32, 16),
//     so the grid origin sits half a cell ABOVE the apex vertex.
export const CELL_W = 64
export const CELL_H = 32
export const HALF_W = CELL_W / 2
export const HALF_H = CELL_H / 2
export const PAD_X = 40
export const PAD_TOP = 91

/** Pixel size of the ground layer for a plot tier. */
export function groundSize(armCells: number) {
  return { w: PAD_X * 2 + (armCells + 1) * CELL_W, h: 160 + armCells * CELL_H }
}

export function apexPoint(armCells: number) {
  return { x: PAD_X + (armCells + 1) * HALF_W, y: PAD_TOP + HALF_H }
}

/** Lattice origin: half a cell above the apex vertex, i.e. the centre of the apex tile. */
export function gridOrigin(armCells: number) {
  const apex = apexPoint(armCells)
  return { x: apex.x, y: apex.y - HALF_H }
}

/** Centre of the cell at (wing step a, wing step b). a grows right, b grows left. */
export function cellPoint(a: number, b: number, armCells: number) {
  const origin = gridOrigin(armCells)
  return { x: origin.x + (a - b) * HALF_W, y: origin.y + (a + b) * HALF_H }
}

export function slotPoint(arm: ArmId, slot: number, armCells: number) {
  return arm === 0 ? cellPoint(slot + 1, 0, armCells) : cellPoint(0, slot + 1, armCells)
}

/** Where a walker stands while browsing this cell - on the pavement in front of the pad. */
export function lanePoint(arm: ArmId, slot: number, armCells: number) {
  const point = slotPoint(arm, slot, armCells)
  return { x: point.x, y: point.y + 24 }
}

/**
 * Base of a building: the front-bottom vertex of its footprint. Two stacked cells make a
 * hexagon, not a wider diamond, so the shared corner the art stands on is the bottom vertex
 * of the cell nearest the camera - the last one on the wing - never the footprint's middle.
 */
export function basePoint(building: Building, armCells: number) {
  const last = slotPoint(building.arm, building.slot + cellsOf(building.level) - 1, armCells)
  return { x: last.x, y: last.y + HALF_H }
}

export type Waypoint = {
  x: number
  y: number
  /** Set when the waypoint is a shop the customer can enter. */
  stop?: { arm: ArmId; slot: number }
}

/**
 * Walking order: entrance at the bottom of the lot, up wing 0 slot by slot, across the
 * bottom, then back up wing 1. Customers also leave through the entrance.
 */
export function walkingPath(armCells: number): Waypoint[] {
  const apex = apexPoint(armCells)
  const entrance = { x: apex.x, y: apex.y + armCells * HALF_H + 36 }
  const points: Waypoint[] = [entrance]
  for (let slot = 0; slot < armCells; slot++) {
    const lane = lanePoint(0, slot, armCells)
    points.push({ x: lane.x, y: lane.y, stop: { arm: 0, slot } })
  }
  const lastLane = lanePoint(0, armCells - 1, armCells)
  points.push({ x: apex.x, y: lastLane.y + 26 })
  for (let slot = armCells - 1; slot >= 0; slot--) {
    const lane = lanePoint(1, slot, armCells)
    points.push({ x: lane.x, y: lane.y, stop: { arm: 1, slot } })
  }
  points.push(entrance)
  return points
}

export function cellsUsedBy(buildings: Building[]): Map<ShopTypeId, number> {
  const used = new Map<ShopTypeId, number>()
  for (const building of buildings) {
    used.set(building.type, (used.get(building.type) ?? 0) + cellsOf(building.level))
  }
  return used
}

export function occupiedCells(buildings: Building[]): Map<string, Building> {
  const map = new Map<string, Building>()
  for (const building of buildings) {
    for (let i = 0; i < cellsOf(building.level); i++) {
      map.set(`${building.arm}:${building.slot + i}`, building)
    }
  }
  return map
}

export type PlacementError =
  | 'slot'
  | 'occupied'
  | 'budget'
  | 'merge-needs-adjacent'
  | 'merge-needs-two'
  | 'merge-needs-level2'
  | 'missing'
  | 'move-self'
  | 'move-apart'
  | 'move-block'

export type PlacementCheck = { ok: true } | { ok: false; reason: PlacementError }

export function canPlace(
  buildings: Building[],
  type: ShopTypeId,
  arm: ArmId,
  slot: number,
  level: Level,
  armCells: number,
): PlacementCheck {
  const need = cellsOf(level)
  if (slot < 0 || slot + need > armCells) return { ok: false, reason: 'slot' }
  const taken = occupiedCells(buildings)
  for (let i = 0; i < need; i++) {
    if (taken.has(`${arm}:${slot + i}`)) return { ok: false, reason: 'occupied' }
  }
  const used = cellsUsedBy(buildings).get(type) ?? 0
  if (used + need > MAX_CELLS_PER_TYPE) return { ok: false, reason: 'budget' }
  return { ok: true }
}

/**
 * Two Lv2 of the same type merge into one Lv3 that stands on exactly the two cells they
 * already hold: the pair has to be side by side in one wing, and the Lv3 keeps their ground
 * instead of hunting for the first free pair somewhere else on the island.
 */
export function mergeCheck(
  a: Building,
  b: Building,
): { ok: true; arm: ArmId; slot: number } | { ok: false; reason: PlacementError } {
  if (a.id === b.id) return { ok: false, reason: 'merge-needs-two' }
  if (a.type !== b.type) return { ok: false, reason: 'merge-needs-two' }
  if (a.level !== 2 || b.level !== 2) return { ok: false, reason: 'merge-needs-level2' }
  if (a.arm !== b.arm || Math.abs(a.slot - b.slot) !== 1) {
    return { ok: false, reason: 'merge-needs-adjacent' }
  }
  return { ok: true, arm: a.arm, slot: Math.min(a.slot, b.slot) }
}

/** Pointer position (world px) to the cell under it, or null when off the grid. */
export function pickCell(x: number, y: number, armCells: number): { a: number; b: number } | null {
  const origin = gridOrigin(armCells)
  const dx = x - origin.x
  const dy = y - origin.y
  const u = dx / HALF_W
  const v = dy / HALF_H
  // One cell is the unit square around its lattice point, which is a 64 x 32 diamond on
  // screen, so plain rounding lands on the right cell everywhere inside it.
  const a = Math.round((u + v) / 2)
  const b = Math.round((v - u) / 2)
  // The lattice only exists between the wings and the apex: anything outside is off-island.
  if (a < 0 || b < 0 || a > armCells || b > armCells) return null
  return { a, b }
}

export type CellRef = { arm: ArmId; slot: number }

/** A buildable cell back to its wing/slot, or null for the apex tile and the lot. */
export function cellToSlot(a: number, b: number, armCells: number): CellRef | null {
  if (b === 0 && a >= 1 && a <= armCells) return { arm: 0, slot: a - 1 }
  if (a === 0 && b >= 1 && b <= armCells) return { arm: 1, slot: b - 1 }
  return null
}

export function slotToCell(arm: ArmId, slot: number) {
  return arm === 0 ? { a: slot + 1, b: 0 } : { a: 0, b: slot + 1 }
}

export type Point = { x: number; y: number }

/** Convex hull (counter-clockwise) of a point cloud; used to fuse two cell diamonds. */
export function convexHull(points: Point[]): Point[] {
  const sorted = [...points].sort((a, b) => a.x - b.x || a.y - b.y)
  const cross = (o: Point, a: Point, b: Point) =>
    (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x)
  const half = (source: Point[]) => {
    const stack: Point[] = []
    for (const point of source) {
      while (
        stack.length >= 2 &&
        cross(stack[stack.length - 2], stack[stack.length - 1], point) <= 0
      ) {
        stack.pop()
      }
      stack.push(point)
    }
    stack.pop()
    return stack
  }
  return [...half(sorted), ...half([...sorted].reverse())]
}

/**
 * Outline of a whole footprint: one diamond for a single cell and the merged hexagon for a
 * Lv3 that covers two cells - the player sees one 1x2 rectangle, not two loose tiles.
 */
export function footprintOutline(building: Building, armCells: number) {
  const span = cellsOf(building.level)
  if (span === 1) return cellDiamond(building.arm, building.slot, armCells)
  const corners: Point[] = []
  for (let index = 0; index < span; index++) {
    corners.push(...cellDiamond(building.arm, building.slot + index, armCells))
  }
  return convexHull(corners)
}

/** Cells a building covers, first to last along its wing. */
export function cellsOfBuilding(building: Building, armCells: number): CellRef[] {
  const span = cellsOf(building.level)
  return Array.from({ length: span }, (_, index) => ({
    arm: building.arm,
    slot: Math.min(building.slot + index, armCells - 1),
  }))
}

/** Middle of the whole footprint on the ground plane - where a shadow blob belongs. */
export function footprintCenter(building: Building, armCells: number) {
  const cells = cellsOfBuilding(building, armCells)
  const first = slotPoint(cells[0].arm, cells[0].slot, armCells)
  const last = slotPoint(cells[cells.length - 1].arm, cells[cells.length - 1].slot, armCells)
  return { x: (first.x + last.x) / 2, y: (first.y + last.y) / 2 }
}

/**
 * Swap a Lv3 with the shop on one of its ends: the big building slides onto the shop's cell
 * and keeps the one it already had, so the shop lands on the strip's far end. Slot order is
 * the same on both wings - only the screen direction of 'far end' flips.
 */
function stripSwap(big: Building, shop: Building): MovePlan {
  const shopIsFurther = shop.slot > big.slot
  const slot = shopIsFurther ? big.slot + 1 : big.slot - 1
  return {
    ok: true,
    updates: [
      { id: big.id, arm: big.arm, slot },
      { id: shop.id, arm: big.arm, slot: shopIsFurther ? big.slot : big.slot + 1 },
    ],
    target: [
      { arm: big.arm, slot },
      { arm: big.arm, slot: slot + 1 },
    ],
  }
}

export type MoveUpdate = { id: string; arm: ArmId; slot: number }

export type MovePlan =
  | { ok: true; updates: MoveUpdate[]; target: CellRef[] }
  | { ok: false; reason: PlacementError }

/**
 * Where every building ends up when the player moves `id` onto `cell`.
 *
 * The rules the island plays by:
 *   * tapping another Lv3 - whichever half - swaps the two footprints outright;
 *   * a Lv1/2 may only meet a Lv3 at the edge of a 1x3 strip: the Lv3 slides towards it and
 *     the small shop takes the far cell, so [small][Lv3][Lv3] becomes [Lv3][Lv3][small];
 *   * a Lv3 landing on a free cell or on a Lv1/2 takes the tapped cell plus the one on its
 *     right as the PLAYER sees it - slots grow leftwards on wing 1, so that neighbour is
 *     slot - 1 there - and whatever stood there moves into the cells it left behind;
 *   * a Lv3 may never start on half of another Lv3: that would break both footprints.
 */
export function planMove(
  buildings: Building[],
  id: string,
  cell: CellRef,
  armCells: number,
): MovePlan {
  const src = buildings.find((entry) => entry.id === id)
  if (!src) return { ok: false, reason: 'missing' }
  if (cell.slot < 0 || cell.slot >= armCells) return { ok: false, reason: 'slot' }
  const taken = occupiedCells(buildings)
  const key = (spot: CellRef) => `${spot.arm}:${spot.slot}`
  const hit = taken.get(key(cell)) ?? null
  if (hit && hit.id === src.id) return { ok: false, reason: 'move-self' }
  const span = cellsOf(src.level)

  // Two Lv3 trade places, whichever of the four cells was tapped.
  if (span === 2 && hit && cellsOf(hit.level) === 2) {
    return {
      ok: true,
      updates: [
        { id: hit.id, arm: src.arm, slot: src.slot },
        { id: src.id, arm: hit.arm, slot: hit.slot },
      ],
      target: cellsOfBuilding(hit, armCells),
    }
  }

  // A shop and a Lv3 never stand on top of each other: the pair turns the 1x3 strip around,
  // so [shop][Lv3][Lv3] becomes [Lv3][Lv3][shop] from either side of the swap.
  const endsOf = (big: Building) => [big.slot - 1, big.slot + 2]
  if (span === 1 && hit && cellsOf(hit.level) === 2) {
    if (hit.arm !== src.arm || !endsOf(hit).includes(src.slot)) {
      return { ok: false, reason: 'move-apart' }
    }
    return stripSwap(hit, src)
  }
  if (span === 2 && hit && cellsOf(hit.level) === 1) {
    // A shop further down the wing is no strip partner: the Lv3 lands past it and shunts it
    // into a cell it frees up, which the window rule below already covers.
    if (hit.arm === src.arm && endsOf(src).includes(hit.slot)) return stripSwap(src, hit)
  }

  // Screen-right is +1 slot on wing 0 and -1 slot on wing 1: never trust the wing's own axis.
  const step = cell.arm === 0 ? 1 : -1
  const windowStart = Math.min(cell.slot, cell.slot + step)
  const target: CellRef[] =
    span === 2
      ? [
          { arm: cell.arm, slot: windowStart },
          { arm: cell.arm, slot: windowStart + 1 },
        ]
      : [{ arm: cell.arm, slot: cell.slot }]
  if (target.some((entry) => entry.slot < 0 || entry.slot >= armCells)) {
    return { ok: false, reason: 'slot' }
  }
  const occupants = target.map((entry) => taken.get(key(entry)) ?? null)
  // The right-hand cell of a Lv3 footprint must not be half of a different Lv3.
  if (occupants.some((entry) => entry !== null && entry.id !== src.id && cellsOf(entry.level) === 2)) {
    return { ok: false, reason: 'move-block' }
  }

  const displaced = occupants.filter(
    (entry): entry is Building => entry !== null && entry.id !== src.id,
  )
  const vacated: CellRef[] = []
  for (let index = 0; index < span; index++) {
    const entry = { arm: src.arm, slot: src.slot + index }
    if (!target.some((spot) => spot.arm === entry.arm && spot.slot === entry.slot)) {
      vacated.push(entry)
    }
  }
  // Fill the cells nearest the destination first, so a small shop keeps its side of the island.
  // Same screen frame: on wing 1 a smaller slot is further to the right.
  const movingRight = cell.arm === src.arm && (cell.slot - src.slot) * step > 0
  const from = [...displaced].sort((a, b) => a.slot - b.slot)
  const into = [...vacated].sort((a, b) => (movingRight ? b.slot - a.slot : a.slot - b.slot))

  const updates: MoveUpdate[] = [
    { id: src.id, arm: target[0].arm, slot: target[0].slot },
    ...from.map((entry, index) => ({
      id: entry.id,
      arm: into[index].arm,
      slot: into[index].slot,
    })),
  ]
  return { ok: true, updates, target }
}
/** Diamond outline of one cell, for the empty-plot markers. */
export function cellDiamond(arm: ArmId, slot: number, armCells: number) {
  const center = slotPoint(arm, slot, armCells)
  return [
    { x: center.x, y: center.y - HALF_H },
    { x: center.x + HALF_W, y: center.y },
    { x: center.x, y: center.y + HALF_H },
    { x: center.x - HALF_W, y: center.y },
  ]
}
