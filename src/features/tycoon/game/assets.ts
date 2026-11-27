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

/** Which mirrored variant faces the camera on each wing. */
export const SIDE_BY_ARM: Record<ArmId, Side> = { 0: 'R', 1: 'L' }

export function shopTexture(type: ShopTypeId, level: Level, side: Side) {
  return `shop-${type}-${level}-${side}`
}

export function shadowTexture(type: ShopTypeId, level: Level, side: Side) {
  return `shadow-${type}-${level}-${side}`
}

// Offsets measured from the PNG alpha channels (see .tmp probes): every shop sprite is
// exported with the ground line some pixels above the canvas bottom, and every shadow is
// a cell-sized blob sitting off the canvas centre. Both are constant per level, so the
// scene can land them exactly on the footprint instead of eyeballing a magic number.
/** Pixels of transparent canvas below the ground line of a shop sprite. */
export const SHOP_BASE_PAD: Record<Level, number> = { 1: 19, 2: 18, 3: 13 }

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
