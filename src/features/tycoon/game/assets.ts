import { SHOPS } from '../economy/catalog'
import { PLOTS } from '../economy/catalog'
import type { ArmId, Level, PlotTier, ShopTypeId } from '../tycoon.types'

/**
 * Asset manifest. The art ships 13 shop families at 3 levels, each mirrored for the two
 * wings; Toko Elektronik has no art yet, so it borrows the Game Center silhouette with a
 * tint until the real sprites land (see docs/economy-balance.md §13.6).
 */
export const ART: Record<ShopTypeId, string> = {
  minimarket: 'minimarket',
  coffee: 'coffee',
  barber: 'barber',
  books: 'books',
  flower: 'flower',
  icecream: 'icecream',
  pizza: 'pizza',
  ramen: 'ramen',
  sushi: 'sushi',
  electronics: 'game',
  toys: 'toys',
  game: 'game',
  gold: 'gold',
  bank: 'bank',
}

export const PLACEHOLDER_TINT: Partial<Record<ShopTypeId, number>> = {
  electronics: 0x9db8ff,
}

const BASE = '/assets'

export type Side = 'L' | 'R'

/** Which mirrored variant faces the camera on each wing: the shop fronts look into the lot. */
export const SIDE_BY_ARM: Record<ArmId, Side> = { 0: 'L', 1: 'R' }

export function shopTexture(type: ShopTypeId, level: Level, side: Side) {
  return `shop-${type}-${level}-${side}`
}

export function shadowTexture(type: ShopTypeId, level: Level, side: Side) {
  return `shadow-${type}-${level}-${side}`
}

// Offsets measured from the PNG alpha channels: every shop sprite ends in the front vertex
// of the little plot diamond the artist drew under the building, and every shadow is a
// cell-sized blob sitting off the canvas centre. Landing those measured points on the
// footprint keeps buildings on the brick pads instead of eyeballing a magic number.
/**
 * Ground vertex of one shop sprite: [dx from the canvas centre, dy above the canvas bottom].
 * The left variant is the exact mirror of the right one, so its dx only flips sign.
 */
const SPRITE_ANCHOR: Record<Level, Record<string, [number, number]>> = {
  1: {
    minimarket: [4, 14],
    coffee: [-1, 19],
    barber: [-1, 19],
    books: [-1, 19],
    flower: [-1, 19],
    icecream: [-1, 19],
    pizza: [-1, 19],
    ramen: [-1, 19],
    sushi: [-1, 19],
    game: [-1, 19],
    toys: [-1, 19],
    gold: [-2, 19],
    bank: [1, 15],
  },
  2: {
    minimarket: [2, 13],
    coffee: [0, 18],
    barber: [0, 18],
    books: [0, 18],
    flower: [0, 18],
    icecream: [-3.5, 18],
    pizza: [0, 18],
    ramen: [0, 18],
    sushi: [5, 19],
    game: [0, 18],
    toys: [0, 18],
    gold: [-1, 18],
    bank: [2, 14],
  },
  3: {
    minimarket: [-5, 9],
    coffee: [-10, 13],
    barber: [-10, 13],
    books: [-10, 13],
    flower: [-10, 13],
    icecream: [-10, 13],
    pizza: [-10, 13],
    ramen: [-10, 13],
    sushi: [-6.5, 15],
    game: [-10, 13],
    toys: [-10, 13],
    gold: [-11, 13],
    bank: [-6, 10],
  },
}

export function spriteAnchor(type: ShopTypeId, level: Level, side: Side) {
  const row = SPRITE_ANCHOR[level][ART[type]] ?? [0, 18]
  return { dx: side === 'R' ? row[0] : -row[0], dy: row[1] }
}

/** Shadow blob centre relative to its canvas: dx from centre, dy up from the bottom. */
export const SHADOW_ANCHOR: Record<Level, { dx: number; dy: number }> = {
  1: { dx: -22, dy: 50 },
  2: { dx: -20, dy: 48 },
  3: { dx: -16, dy: 68 },
}

export function groundTexture(tier: PlotTier, empty: boolean) {
  return `ground-${tier}-${empty ? 'empty' : 'paved'}`
}

export const CUSTOMER_TEXTURE = 'customer'

const GROUND_FILES: Record<PlotTier, string> = {
  1: 'layer_ground_native.png',
  2: 'layer_ground_5x5_native.png',
  3: 'layer_ground_6x6_native.png',
}

const GROUND_EMPTY_FILES: Record<PlotTier, string> = {
  1: 'layer_ground_plot_kosong_native.png',
  2: 'layer_ground_5x5_plot_kosong_native.png',
  3: 'layer_ground_6x6_plot_kosong_native.png',
}

export type AssetSpec = { key: string; url: string }

export function assetList(): AssetSpec[] {
  const list: AssetSpec[] = []
  for (const plot of PLOTS) {
    list.push({ key: groundTexture(plot.tier, false), url: `${BASE}/${GROUND_FILES[plot.tier]}` })
    list.push({ key: groundTexture(plot.tier, true), url: `${BASE}/${GROUND_EMPTY_FILES[plot.tier]}` })
  }
  for (const shop of SHOPS) {
    const art = ART[shop.id]
    for (const level of [1, 2, 3] as Level[]) {
      for (const side of ['L', 'R'] as Side[]) {
        list.push({
          key: shopTexture(shop.id, level, side),
          url: `${BASE}/shops/lv${level}/${art}_${side}.png`,
        })
        list.push({
          key: shadowTexture(shop.id, level, side),
          url: `${BASE}/shadows/lv${level}/shadow_${art}_${side}.png`,
        })
      }
    }
  }
  list.push({ key: CUSTOMER_TEXTURE, url: `${BASE}/karakter/pelanggan.png` })
  return list
}
