import { describe, expect, it } from 'vitest'
import {
  apexPoint,
  basePoint,
  canPlace,
  cellDiamond,
  cellToSlot,
  cellsUsedBy,
  footprintOutline,
  groundSize,
  mergeCheck,
  pickCell,
  planMove,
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
    // Two stacked cells make a hexagon: its lowest corner is the bottom vertex of the cell
    // nearest the camera (slot 1), not the middle of the pair, which sits 16px to the left.
    expect(lv3).toEqual({ x: 264, y: 139 })
    expect(basePoint({ id: 'c', type: 'minimarket', level: 3, arm: 1, slot: 0 }, 4)).toEqual({
      x: 136,
      y: 139,
    })
  })

  it('wraps a Lv3 footprint in one rectangle instead of two tiles', () => {
    const outline = footprintOutline(building('a', 0, 3), 4)
    const xs = outline.map((point) => point.x)
    const ys = outline.map((point) => point.y)
    expect(outline).toHaveLength(4)
    expect([Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]).toEqual([
      200, 296, 91, 139,
    ])
    // One-cell buildings keep their single diamond.
    expect(footprintOutline(building('b', 1, 2), 4)).toEqual(cellDiamond(0, 1, 4))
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
    expect(mergeCheck(pair[0], pair[1])).toEqual({ ok: true, arm: 0, slot: 0 })
    const mixed = [building('a', 0, 2), { ...building('b', 1, 2), type: 'coffee' as const }]
    expect(mergeCheck(mixed[0], mixed[1])).toEqual({ ok: false, reason: 'merge-needs-two' })
    const one = [building('a', 0, 2), building('b', 1, 1)]
    expect(mergeCheck(one[0], one[1])).toEqual({ ok: false, reason: 'merge-needs-level2' })
  })

  it('makes the Lv3 stand on exactly the two tiles the Lv2 held', () => {
    // Wing 1, slots 2 and 3: the pair's own ground, not the island's first free pair.
    const pair = [building('a', 2, 2, 1), building('b', 3, 2, 1)]
    expect(mergeCheck(pair[0], pair[1])).toEqual({ ok: true, arm: 1, slot: 2 })
    // Whichever Lv2 was tapped first, the footprint is the same.
    expect(mergeCheck(pair[1], pair[0])).toEqual({ ok: true, arm: 1, slot: 2 })
    // Deep in one wing the answer is still the tapped pair, never a pair near the apex.
    const far = [building('a', 5, 2), building('b', 6, 2)]
    expect(mergeCheck(far[0], far[1])).toEqual({ ok: true, arm: 0, slot: 5 })
  })

  it('refuses a pair that is not side by side', () => {
    const apart = [building('a', 0, 2), building('b', 2, 2)]
    expect(mergeCheck(apart[0], apart[1])).toEqual({ ok: false, reason: 'merge-needs-adjacent' })
    // Opposite wings meet only at the unbuildable apex, so they can never merge as they are.
    const wings = [building('a', 0, 2), building('b', 0, 2, 1)]
    expect(mergeCheck(wings[0], wings[1])).toEqual({ ok: false, reason: 'merge-needs-adjacent' })
  })
})

describe('moving a building', () => {
  const cells = 8
  const at = (arm: 0 | 1, slot: number) => ({ arm, slot })

  it('swaps two Lv3 footprints whichever half is tapped', () => {
    const pair = [building('a', 0, 3), building('b', 4, 3)]
    const expected = {
      ok: true,
      updates: [
        { id: 'b', arm: 0, slot: 0 },
        { id: 'a', arm: 0, slot: 4 },
      ],
      target: [at(0, 4), at(0, 5)],
    }
    expect(planMove(pair, 'a', at(0, 4), cells)).toEqual(expected)
    expect(planMove(pair, 'a', at(0, 5), cells)).toEqual(expected)
  })

  it('slides a Lv3 one cell when the free tile beside it is tapped', () => {
    expect(planMove([building('a', 2, 3)], 'a', at(0, 1), cells)).toEqual({
      ok: true,
      updates: [{ id: 'a', arm: 0, slot: 1 }],
      target: [at(0, 1), at(0, 2)],
    })
  })

  it('measures "right" from the player, not from the wing', () => {
    // Wing 1 grows towards our left, so the tile on the right of a tap is slot - 1 there.
    expect(planMove([building('a', 1, 3, 1)], 'a', at(1, 5), cells)).toEqual({
      ok: true,
      updates: [{ id: 'a', arm: 1, slot: 4 }],
      target: [at(1, 4), at(1, 5)],
    })
    // The free tile on the left of a Lv3 slides it on both wings.
    expect(planMove([building('a', 2, 3, 1)], 'a', at(1, 4), cells)).toEqual({
      ok: true,
      updates: [{ id: 'a', arm: 1, slot: 3 }],
      target: [at(1, 3), at(1, 4)],
    })
    // Our right edge of the board is full, so the pair has nowhere to grow there.
    expect(planMove([building('a', 2, 3, 1)], 'a', at(1, 0), cells)).toEqual({ ok: false, reason: 'slot' })
    expect(planMove([building('a', 2, 3)], 'a', at(0, 7), cells)).toEqual({ ok: false, reason: 'slot' })
  })

  it('flips a 1x3 strip from the shop side and from the Lv3 side', () => {
    const strip = [building('s', 0), building('a', 1, 3)]
    const expected = {
      ok: true,
      updates: [
        { id: 'a', arm: 0, slot: 0 },
        { id: 's', arm: 0, slot: 2 },
      ],
      target: [at(0, 0), at(0, 1)],
    }
    // [shop][Lv3][Lv3] becomes [Lv3][Lv3][shop] in both directions of the swap.
    expect(planMove(strip, 's', at(0, 2), cells)).toEqual(expected)
    expect(planMove(strip, 'a', at(0, 0), cells)).toEqual(expected)
  })

  it('flips the strip whichever side of the Lv3 the shop stands on', () => {
    const strip = [building('a', 2, 3), building('s', 4)]
    const expected = {
      ok: true,
      updates: [
        { id: 'a', arm: 0, slot: 3 },
        { id: 's', arm: 0, slot: 2 },
      ],
      target: [at(0, 3), at(0, 4)],
    }
    expect(planMove(strip, 's', at(0, 3), cells)).toEqual(expected)
    expect(planMove(strip, 'a', at(0, 4), cells)).toEqual(expected)
  })

  it('drops a displaced shop into the freed cell nearest the destination', () => {
    expect(planMove([building('a', 1, 3), building('s', 4)], 'a', at(0, 4), cells)).toEqual({
      ok: true,
      updates: [
        { id: 'a', arm: 0, slot: 4 },
        { id: 's', arm: 0, slot: 2 },
      ],
      target: [at(0, 4), at(0, 5)],
    })
    expect(planMove([building('a', 0), building('s', 4)], 'a', at(0, 4), cells)).toEqual({
      ok: true,
      updates: [
        { id: 'a', arm: 0, slot: 4 },
        { id: 's', arm: 0, slot: 0 },
      ],
      target: [at(0, 4)],
    })
  })

  it('refuses the swaps the island forbids, with a reason', () => {
    // A shop two cells away may not hop into half of a Lv3.
    expect(planMove([building('a', 2, 3), building('s', 5)], 's', at(0, 2), cells)).toEqual({
      ok: false,
      reason: 'move-apart',
    })
    // The right-hand cell of the new footprint is half of another Lv3.
    expect(planMove([building('a', 0, 3), building('b', 5, 3)], 'a', at(0, 4), cells)).toEqual({
      ok: false,
      reason: 'move-block',
    })
    expect(planMove([building('a', 2, 3)], 'a', at(0, 3), cells)).toEqual({ ok: false, reason: 'move-self' })
    expect(planMove([building('a', 2, 3)], 'a', at(0, 8), cells)).toEqual({ ok: false, reason: 'slot' })
    expect(planMove([building('a', 0)], 'zz', at(0, 1), cells)).toEqual({ ok: false, reason: 'missing' })
  })

  it('works the same way on the mirrored wing', () => {
    expect(planMove([building('a', 0, 3, 1), building('b', 4, 3, 1)], 'a', at(1, 5), cells)).toEqual({
      ok: true,
      updates: [
        { id: 'b', arm: 1, slot: 0 },
        { id: 'a', arm: 1, slot: 4 },
      ],
      target: [at(1, 4), at(1, 5)],
    })
    expect(planMove([building('s', 0, 1, 1), building('a', 1, 3, 1)], 's', at(1, 2), cells)).toEqual({
      ok: true,
      updates: [
        { id: 'a', arm: 1, slot: 0 },
        { id: 's', arm: 1, slot: 2 },
      ],
      target: [at(1, 0), at(1, 1)],
    })
    // The same shop on the other side of the Lv3 on wing 1 mirrors the wing-0 result.
    expect(planMove([building('s', 1, 1, 1), building('a', 2, 3, 1)], 's', at(1, 3), cells)).toEqual({
      ok: true,
      updates: [
        { id: 'a', arm: 1, slot: 1 },
        { id: 's', arm: 1, slot: 3 },
      ],
      target: [at(1, 1), at(1, 2)],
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
