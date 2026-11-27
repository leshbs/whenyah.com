import type { Level, PlotTier, ShopClass, ShopTag, ShopTypeId } from '../tycoon.types'

export type ShopDef = {
  id: ShopTypeId
  name: string
  kind: ShopClass
  tags: ShopTag[]
  /** Customers met (island-wide) needed before this type can be bought. */
  unlock: number
  seats: [number, number, number]
  serve: [number, number, number]
  buy: number
  /** Cash to go from Lv1 to Lv2. The merge to Lv3 is free. */
  upgrade: number
  income: [number, number, number]
}

/** One shop type may occupy at most 4 cells across the whole island (Lv3 = 2 cells). */
export const MAX_CELLS_PER_TYPE = 4
/** Served customers of that type needed before Lv2 (Lv3 needs this plus a merge). */
export const GATE_UP2 = 50
export const GATE_UP3 = 120
/**
 * The best island the rules allow: 12 cells (tier 3, 6 per wing), at most 4 cells per
 * family. Because a Lv3 pays roughly double a Lv2 for double the space, the optimum is
 * six Lv3 shops — two each of the two richest families, then the next richest.
 */
export function bestIsland(): { total: number; picks: { id: ShopTypeId; level: Level; count: number }[] } {
  // Per family and per budget of k cells, the best mix of levels.
  const best = SHOPS.map((shop) => {
    const options: { total: number; picks: { level: Level; count: number }[] }[] = []
    for (let l3 = 0; l3 <= 2; l3++) {
      for (let l2 = 0; l2 <= 4; l2++) {
        for (let l1 = 0; l1 <= 4; l1++) {
          const cells = l1 + l2 + 2 * l3
          if (cells === 0 || cells > MAX_CELLS_PER_TYPE) continue
          const total = l1 * effectiveAt(shop, 1) + l2 * effectiveAt(shop, 2) + l3 * effectiveAt(shop, 3)
          const picks = [] as { level: Level; count: number }[]
          if (l1) picks.push({ level: 1, count: l1 })
          if (l2) picks.push({ level: 2, count: l2 })
          if (l3) picks.push({ level: 3, count: l3 })
          options.push({ total, picks })
        }
      }
    }
    return { shop, options }
  })

  let wave = new Map<number, { total: number; picks: { id: ShopTypeId; level: Level; count: number }[] }>()
  wave.set(0, { total: 0, picks: [] })
  for (const { shop, options } of best) {
    const next = new Map(wave)
    for (const [cells, entry] of wave) {
      for (const option of options) {
        const used = cells + option.picks.reduce((sum, pick) => sum + pick.count * (pick.level === 3 ? 2 : 1), 0)
        if (used > PLOT_BY_TIER[3].armCells * 2) continue
        const candidate = {
          total: entry.total + option.total,
          picks: [...entry.picks, ...option.picks.map((pick) => ({ id: shop.id, level: pick.level, count: pick.count }))],
        }
        const current = next.get(used)
        if (!current || candidate.total > current.total) next.set(used, candidate)
      }
    }
    wave = next
  }
  const winner = [...wave.values()].reduce((a, b) => (a.total >= b.total ? a : b))
  return { total: winner.total, picks: winner.picks }
}

/**
 * Effective income per customer of the perfect island — the 100 % mark on the HUD.
 * tests/unit/tycoon-board.test.ts recomputes it with bestIsland() so the two cannot drift.
 */
export const CEILING = 370_000
/** Mean card multiplier measured on the real endgame island (docs §8.5). */
export const DECK_MEAN = 1.091
/** Selling refunds 75 % of cash paid. */
export const SELL_REFUND = 0.75

export const SHOPS: ShopDef[] = [
  { id: 'minimarket', name: 'Minimarket', kind: 'fast', tags: ['retail'], unlock: 0, seats: [5, 8, 16], serve: [8, 7, 5], buy: 250_000, upgrade: 350_000, income: [4_000, 6_000, 13_000] },
  { id: 'coffee', name: 'Kedai Kopi', kind: 'fast', tags: ['cafe'], unlock: 0, seats: [5, 8, 16], serve: [8, 7, 5], buy: 300_000, upgrade: 400_000, income: [5_000, 8_000, 18_000] },
  { id: 'barber', name: 'Barbershop', kind: 'balanced', tags: ['service'], unlock: 45, seats: [5, 8, 16], serve: [10, 9, 7], buy: 350_000, upgrade: 500_000, income: [6_000, 9_000, 20_000] },
  { id: 'books', name: 'Toko Buku', kind: 'balanced', tags: ['retail'], unlock: 45, seats: [5, 8, 16], serve: [10, 9, 7], buy: 400_000, upgrade: 600_000, income: [7_000, 10_000, 22_000] },
  { id: 'flower', name: 'Toko Bunga', kind: 'balanced', tags: ['retail'], unlock: 85, seats: [5, 8, 16], serve: [10, 9, 7], buy: 450_000, upgrade: 700_000, income: [8_000, 12_000, 26_000] },
  { id: 'icecream', name: 'Es Krim', kind: 'fast', tags: ['fun'], unlock: 85, seats: [5, 8, 16], serve: [8, 7, 5], buy: 500_000, upgrade: 800_000, income: [9_000, 13_000, 29_000] },
  { id: 'pizza', name: 'Pizzeria', kind: 'balanced', tags: ['food'], unlock: 155, seats: [5, 8, 16], serve: [10, 9, 7], buy: 600_000, upgrade: 950_000, income: [11_000, 16_000, 35_000] },
  { id: 'ramen', name: 'Ramen Bar', kind: 'balanced', tags: ['food'], unlock: 155, seats: [5, 8, 16], serve: [10, 9, 7], buy: 650_000, upgrade: 1_050_000, income: [12_000, 17_000, 37_000] },
  { id: 'sushi', name: 'Sushi Bar', kind: 'premium', tags: ['food'], unlock: 210, seats: [5, 8, 16], serve: [12, 10, 8], buy: 800_000, upgrade: 1_250_000, income: [14_000, 20_000, 44_000] },
  { id: 'electronics', name: 'Toko Elektronik', kind: 'balanced', tags: ['fun'], unlock: 235, seats: [5, 8, 16], serve: [10, 9, 7], buy: 900_000, upgrade: 1_450_000, income: [17_000, 24_500, 53_000] },
  { id: 'toys', name: 'Toko Mainan', kind: 'balanced', tags: ['fun'], unlock: 210, seats: [5, 8, 16], serve: [10, 9, 7], buy: 850_000, upgrade: 1_300_000, income: [15_000, 21_000, 46_000] },
  { id: 'game', name: 'Game Center', kind: 'balanced', tags: ['fun'], unlock: 265, seats: [5, 8, 16], serve: [10, 9, 7], buy: 1_000_000, upgrade: 1_600_000, income: [18_000, 25_000, 55_000] },
  { id: 'gold', name: 'Toko Emas', kind: 'premium', tags: ['luxury'], unlock: 265, seats: [5, 8, 16], serve: [12, 10, 8], buy: 1_250_000, upgrade: 1_950_000, income: [22_000, 31_000, 68_000] },
  { id: 'bank', name: 'Bank', kind: 'premium', tags: ['luxury'], unlock: 305, seats: [5, 8, 16], serve: [13, 11, 9], buy: 1_350_000, upgrade: 2_100_000, income: [20_000, 28_000, 62_000] },
]

export const SHOP_BY_ID: Record<ShopTypeId, ShopDef> = Object.fromEntries(
  SHOPS.map((shop) => [shop.id, shop]),
) as Record<ShopTypeId, ShopDef>

export type PlotDef = {
  tier: PlotTier
  armCells: number
  capacity: number
  /** Served customers needed before the plot can be expanded. */
  unlockServed: number
  cost: number
}

export const PLOTS: PlotDef[] = [
  { tier: 1, armCells: 4, capacity: 120, unlockServed: 0, cost: 0 },
  { tier: 2, armCells: 5, capacity: 180, unlockServed: 240, cost: 1_150_000 },
  { tier: 3, armCells: 6, capacity: 260, unlockServed: 520, cost: 3_100_000 },
]

export const PLOT_BY_TIER: Record<PlotTier, PlotDef> = {
  1: PLOTS[0],
  2: PLOTS[1],
  3: PLOTS[2],
}

/** Share of passing customers a shop can actually serve. */
export function captureAt(shop: ShopDef, level: Level): number {
  const seats = shop.seats[level - 1]
  const serve = shop.serve[level - 1]
  return Math.min(1, seats / serve)
}

/** What a shop actually pays per passing customer, before card multipliers. */
export function effectiveAt(shop: ShopDef, level: Level): number {
  return Math.round(shop.income[level - 1] * captureAt(shop, level))
}

export function cellsOf(level: Level): number {
  return level === 3 ? 2 : 1
}
