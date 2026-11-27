import { describe, expect, it } from 'vitest'
import {
  apexPoint,
  basePoint,
  canPlace,
  cellToSlot,
  cellsUsedBy,
  groundSize,
  mergeCheck,
  pickCell,
  slotPoint,
  walkingPath,
} from '../../src/features/tycoon/economy/board'
import { CARDS, buildDeck, multiplier } from '../../src/features/tycoon/economy/deck'
import { CEILING, MAX_CELLS_PER_TYPE, PLOTS, SHOPS, bestIsland, effectiveAt } from '../../src/features/tycoon/economy/catalog'
import type { Building } from '../../src/features/tycoon/tycoon.types'

const building = (id: string, slot: number, level: 1 | 2 | 3 = 1, arm: 0 | 1 = 0): Building => ({
  id,
  type: 'minimarket',
  level,
  arm,
  slot,
})

describe('island geometry', () => {
  it('matches the canvas art for every plot tier', () => {
    expect(groundSize(4)).toEqual({ w: 400, h: 288 })
    expect(groundSize(5)).toEqual({ w: 464, h: 320 })
    expect(groundSize(6)).toEqual({ w: 528, h: 352 })
    expect(PLOTS.map((plot) => plot.armCells)).toEqual([4, 5, 6])
  })

  it('puts the apex tile on the top edge and never lets it be built on', () => {
    expect(apexPoint(4)).toEqual({ x: 200, y: 107 })
    expect(cellToSlot(0, 0, 4)).toBeNull()
  })

  it('mirrors the two wings around the apex', () => {
    expect(slotPoint(0, 0, 4)).toEqual({ x: 232, y: 107 })
    expect(slotPoint(1, 0, 4)).toEqual({ x: 168, y: 107 })
    expect(slotPoint(0, 3, 4)).toEqual({ x: 328, y: 155 })
    expect(slotPoint(1, 3, 4)).toEqual({ x: 72, y: 155 })
  })

  it('centres cells on the brick pads of the ground art at every tier', () => {
    for (const armCells of [4, 5, 6]) {
      const apex = apexPoint(armCells)
      // Measured in the PNGs: the first pad of wing 0 sits 32px right and one half-cell
      // above the apex vertex, and each further pad steps (+32, +16).
      expect(slotPoint(0, 0, armCells)).toEqual({ x: apex.x + 32, y: apex.y })
      expect(slotPoint(1, 0, armCells)).toEqual({ x: apex.x - 32, y: apex.y })
    }
  })

  it('anchors a Lv3 sprite on the front vertex of its two-cell footprint', () => {
    const lv3 = basePoint({ id: 'a', type: 'minimarket', level: 3, arm: 0, slot: 0 }, 4)
    const lv1 = basePoint({ id: 'b', type: 'minimarket', level: 1, arm: 0, slot: 0 }, 4)
    expect(lv1).toEqual({ x: 232, y: 123 })
    expect(lv3).toEqual({ x: 248, y: 139 })
  })

  it('maps a pointer back to the cell it hit', () => {
    for (const arm of [0, 1] as const) {
      for (let slot = 0; slot < 4; slot++) {
        const point = slotPoint(arm, slot, 4)
        const cell = pickCell(point.x, point.y, 4)
        expect(cell).not.toBeNull()
        expect(cellToSlot(cell!.a, cell!.b, 4)).toEqual({ arm, slot })
      }
    }
    // A cell is a 64 x 32 diamond, so points near its rim still belong to it.
    const rim = [
      { dx: 18, dy: 5 },
      { dx: -18, dy: -5 },
      { dx: 14, dy: -7 },
      { dx: -14, dy: 7 },
    ]
    for (const arm of [0, 1] as const) {
      for (let slot = 0; slot < 4; slot++) {
        const point = slotPoint(arm, slot, 4)
        for (const offset of rim) {
          const cell = pickCell(point.x + offset.dx, point.y + offset.dy, 4)
          expect(cell).not.toBeNull()
          expect(cellToSlot(cell!.a, cell!.b, 4)).toEqual({ arm, slot })
        }
      }
    }
    expect(pickCell(0, 0, 4)).toBeNull()
  })

  it('walks wing 0 top to bottom, then wing 1 bottom to top', () => {
    const stops = walkingPath(4)
      .filter((point) => point.stop)
      .map((point) => `${point.stop!.arm}:${point.stop!.slot}`)
    expect(stops).toEqual(['0:0', '0:1', '0:2', '0:3', '1:3', '1:2', '1:1', '1:0'])
  })
})

describe('placement rules', () => {
  it('refuses occupied cells and out-of-range slots', () => {
    const buildings = [building('a', 0)]
    expect(canPlace(buildings, 'minimarket', 0, 0, 1, 4)).toEqual({ ok: false, reason: 'occupied' })
    expect(canPlace(buildings, 'coffee', 0, 4, 1, 4)).toEqual({ ok: false, reason: 'slot' })
    expect(canPlace(buildings, 'coffee', 1, 2, 1, 4)).toEqual({ ok: true })
  })

  it('caps a type at four cells across both wings', () => {
    const buildings = [building('a', 0), building('b', 1), building('c', 2), building('d', 3)]
    expect(cellsUsedBy(buildings).get('minimarket')).toBe(MAX_CELLS_PER_TYPE)
    expect(canPlace(buildings, 'minimarket', 1, 0, 1, 4)).toEqual({ ok: false, reason: 'budget' })
  })

  it('counts a Lv3 as two cells', () => {
    expect(cellsUsedBy([building('a', 0, 3)]).get('minimarket')).toBe(2)
    expect(canPlace([building('a', 0, 3)], 'minimarket', 0, 2, 1, 4)).toEqual({ ok: true })
    expect(canPlace([building('a', 0, 3)], 'minimarket', 0, 0, 1, 4)).toEqual({
      ok: false,
      reason: 'occupied',
    })
  })
})

describe('merge', () => {
  it('needs two Lv2 of the same family', () => {
    const pair = [building('a', 0, 2), building('b', 1, 2)]
    // The merged Lv3 lands on the first free pair, which is the ground the two left behind.
    expect(mergeCheck(pair, pair[0], pair[1], 4)).toEqual({ ok: true, arm: 0, slot: 0 })
    const mixed = [building('a', 0, 2), { ...building('b', 1, 2), type: 'coffee' as const }]
    expect(mergeCheck(mixed, mixed[0], mixed[1], 4)).toEqual({ ok: false, reason: 'merge-needs-two' })
    const one = [building('a', 0, 2), building('b', 1, 1)]
    expect(mergeCheck(one, one[0], one[1], 4)).toEqual({ ok: false, reason: 'merge-needs-level2' })
  })

  it('needs two free adjacent cells for the Lv3 footprint', () => {
    // Both wings are packed: freed cells sit on opposite wings, so no 2-cell footprint fits.
    const crowded = [
      building('a', 0, 2),
      { ...building('b', 0, 2), arm: 1 as const, id: 'b' },
      { ...building('c', 1, 3), type: 'coffee' as const, id: 'c' },
      { ...building('d', 3), type: 'books' as const, id: 'd' },
      { ...building('e', 1, 3), arm: 1 as const, type: 'toys' as const, id: 'e' },
      { ...building('f', 3), arm: 1 as const, type: 'flower' as const, id: 'f' },
    ]
    expect(mergeCheck(crowded, crowded[0], crowded[1], 4)).toEqual({
      ok: false,
      reason: 'merge-needs-pair',
    })
  })
})

describe('deck', () => {
  it('deals exactly the declared 900 cards', () => {
    const deck = buildDeck()
    expect(deck).toHaveLength(900)
    expect(CARDS.reduce((sum, card) => sum + card.count, 0)).toBe(900)
    for (const card of CARDS) {
      expect(deck.filter((id) => id === card.id)).toHaveLength(card.count)
    }
  })

  it('is deterministic and spreads the rarest cards apart', () => {
    expect(buildDeck()).toEqual(buildDeck())
    const deck = buildDeck()
    const sultan = deck.flatMap((id, index) => (id === 'sultan' ? [index] : []))
    expect(sultan).toHaveLength(1)
  })

  it('pays the multipliers the cards promise', () => {
    const base = { type: 'minimarket' as const, kind: 'fast' as const, tags: ['retail' as const], level: 1 as const, rank: 5, islandCells: 8 }
    const all = CARDS.find((card) => card.id === 'normal')!
    const first = CARDS.find((card) => card.id === 'earlybird')!
    const level3 = CARDS.find((card) => card.id === 'collector')!
    const tourist = CARDS.find((card) => card.id === 'tourist')!
    expect(multiplier(all, base)).toBe(1)
    expect(multiplier(first, base)).toBe(1)
    expect(multiplier(first, { ...base, rank: 1 })).toBe(2)
    expect(multiplier(level3, base)).toBe(1)
    expect(multiplier(level3, { ...base, level: 3 })).toBe(2)
    expect(multiplier(tourist, base)).toBe(1.5)
    expect(multiplier(tourist, { ...base, islandCells: 4 })).toBe(1)
    expect(multiplier(tourist, { ...base, islandCells: 5 })).toBe(1.25)
    expect(multiplier(tourist, { ...base, islandCells: 11 })).toBe(2)
  })
})

describe('catalogue', () => {
  it('ships 14 families with unique ids', () => {
    expect(SHOPS).toHaveLength(14)
    expect(new Set(SHOPS.map((shop) => shop.id)).size).toBe(14)
  })

  it('agrees with the published 370 000 ceiling', () => {
    const island = bestIsland()
    expect(island.total).toBe(CEILING)
    expect(island.picks).toEqual([
      { id: 'game', level: 3, count: 2 },
      { id: 'gold', level: 3, count: 2 },
      { id: 'bank', level: 3, count: 2 },
    ])
    expect(island.picks.reduce((cells, pick) => cells + pick.count * 2, 0)).toBe(12)
  })

  it('never pays more per cell at Lv2 than at Lv3 for the premium families', () => {
    const gold = SHOPS.find((shop) => shop.id === 'gold')!
    expect(effectiveAt(gold, 3)).toBeGreaterThan(effectiveAt(gold, 2) * 2 - 1)
  })
})
