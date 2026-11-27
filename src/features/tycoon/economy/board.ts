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

/** Base of a building: the front-bottom vertex of its footprint. */
export function basePoint(building: Building, armCells: number) {
  const first = slotPoint(building.arm, building.slot, armCells)
  if (building.level !== 3) return { x: first.x, y: first.y + HALF_H }
  // Two stacked cells merge into a 96 x 48 diamond, whose front vertex is 24 px below its centre.
  const second = slotPoint(building.arm, building.slot + 1, armCells)
  return { x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 + HALF_H + 8 }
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
  | 'merge-needs-pair'
  | 'merge-needs-two'
  | 'merge-needs-level2'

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

/** Two Lv2 of the same type merge into one Lv3 that needs two adjacent free cells in one wing. */
export function mergeCheck(
  buildings: Building[],
  a: Building,
  b: Building,
  armCells: number,
): { ok: true; arm: ArmId; slot: number } | { ok: false; reason: PlacementError } {
  if (a.id === b.id) return { ok: false, reason: 'merge-needs-two' }
  if (a.type !== b.type) return { ok: false, reason: 'merge-needs-two' }
  if (a.level !== 2 || b.level !== 2) return { ok: false, reason: 'merge-needs-level2' }
  const rest = buildings.filter((building) => building.id !== a.id && building.id !== b.id)
  const pair = findFreePair(rest, armCells)
  if (!pair) return { ok: false, reason: 'merge-needs-pair' }
  return { ok: true, arm: pair.arm, slot: pair.slot }
}

export function findFreePair(buildings: Building[], armCells: number) {
  const taken = occupiedCells(buildings)
  for (const arm of [0, 1] as ArmId[]) {
    for (let slot = 0; slot + 1 < armCells; slot++) {
      if (!taken.has(`${arm}:${slot}`) && !taken.has(`${arm}:${slot + 1}`)) {
        return { arm, slot }
      }
    }
  }
  return null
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
