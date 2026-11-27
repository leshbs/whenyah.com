import type { Level, ShopClass, ShopTag, ShopTypeId } from '../tycoon.types'

export type CardRule =
  | { kind: 'all'; m: number }
  | { kind: 'shops'; shops: ShopTypeId[]; m: number }
  | { kind: 'multi'; rules: { shops: ShopTypeId[]; m: number }[] }
  | { kind: 'tag'; tags: ShopTag[]; m: number }
  | { kind: 'class'; cls: ShopClass; m: number }
  | { kind: 'level'; level: Level; m: number }
  | { kind: 'cells'; tiers: number[]; mults: number[] }
  | { kind: 'first'; n: number; m: number }

export type Card = {
  id: string
  name: string
  count: number
  /** Walker tint, so the arrival reads at a glance. */
  tint: number
  rarity: 'umum' | 'sering' | 'jarang' | 'langka' | 'legendaris'
  rule: CardRule
}

export const TINT = {
  common: 0xf3e3c3,
  often: 0x9fd3a8,
  rare: 0xf6bd60,
  scarce: 0xd98b6a,
  legend: 0xc98be0,
} as const

const lover = (id: ShopTypeId, name: string): Card => ({
  id: `lover-${id}`,
  name,
  count: 10,
  tint: TINT.rare,
  rarity: 'jarang',
  rule: { kind: 'shops', shops: [id], m: 2 },
})

export const CARDS: Card[] = [
  { id: 'normal', name: 'Pengunjung Biasa', count: 553, tint: TINT.common, rarity: 'umum', rule: { kind: 'all', m: 1 } },
  lover('minimarket', 'Ibu Belanja'),
  lover('coffee', 'Pencinta Kopi'),
  lover('icecream', 'Anak Es Krim'),
  lover('barber', 'Si Rapi'),
  lover('books', 'Kutu Buku'),
  lover('flower', 'Pecinta Bunga'),
  lover('pizza', 'Pecinta Pizza'),
  lover('ramen', 'Pecinta Ramen'),
  lover('toys', 'Pecinta Mainan'),
  lover('game', 'Gamer'),
  lover('sushi', 'Pecinta Sushi'),
  lover('electronics', 'Pecinta Gadget'),
  lover('gold', 'Kolektor Emas'),
  lover('bank', 'Nasabah'),
  { id: 'kid', name: 'Anak-anak', count: 37, tint: TINT.often, rarity: 'sering', rule: { kind: 'tag', tags: ['fun'], m: 1.5 } },
  { id: 'hungry', name: 'Si Lapar', count: 37, tint: TINT.often, rarity: 'sering', rule: { kind: 'tag', tags: ['food'], m: 2 } },
  { id: 'techbro', name: 'Anak Nongkrong', count: 25, tint: TINT.rare, rarity: 'jarang', rule: { kind: 'multi', rules: [{ shops: ['coffee'], m: 3 }, { shops: ['game'], m: 2 }] } },
  { id: 'socialite', name: 'Sosialita', count: 25, tint: TINT.rare, rarity: 'jarang', rule: { kind: 'shops', shops: ['flower', 'books'], m: 2 } },
  { id: 'earlybird', name: 'Si Buru-buru', count: 25, tint: TINT.rare, rarity: 'jarang', rule: { kind: 'first', n: 3, m: 2 } },
  { id: 'collector', name: 'Kolektor', count: 15, tint: TINT.rare, rarity: 'jarang', rule: { kind: 'level', level: 3, m: 2 } },
  { id: 'tourist', name: 'Turis', count: 12, tint: TINT.rare, rarity: 'jarang', rule: { kind: 'cells', tiers: [5, 8, 11], mults: [1, 1.25, 1.5, 2] } },
  { id: 'backpacker', name: 'Turis Lokal', count: 12, tint: TINT.rare, rarity: 'jarang', rule: { kind: 'level', level: 1, m: 2 } },
  { id: 'investor', name: 'Investor', count: 6, tint: TINT.scarce, rarity: 'langka', rule: { kind: 'shops', shops: ['bank', 'gold'], m: 2 } },
  { id: 'businessman', name: 'Bisnisman', count: 6, tint: TINT.scarce, rarity: 'langka', rule: { kind: 'class', cls: 'premium', m: 2 } },
  { id: 'rich', name: 'Orang Kaya', count: 6, tint: TINT.scarce, rarity: 'langka', rule: { kind: 'all', m: 2 } },
  { id: 'sultan', name: 'Sultan', count: 1, tint: TINT.legend, rarity: 'legendaris', rule: { kind: 'all', m: 3 } },
]

export const CARD_BY_ID: Record<string, Card> = Object.fromEntries(CARDS.map((card) => [card.id, card]))

export const DECK_SIZE = 900

/** Deterministic 900-card deck: each card is spread evenly, so rare cards never clump. */
export function buildDeck(): string[] {
  const slots: (string | null)[] = new Array<string | null>(DECK_SIZE).fill(null)
  const ordered = [...CARDS].sort((a, b) => a.count - b.count)
  for (const card of ordered) {
    const step = DECK_SIZE / card.count
    for (let i = 0; i < card.count; i++) {
      let pos = Math.floor((i + 0.5) * step) % DECK_SIZE
      let guard = 0
      while (slots[pos] !== null && guard < DECK_SIZE) {
        pos = (pos + 1) % DECK_SIZE
        guard++
      }
      if (slots[pos] === null) slots[pos] = card.id
    }
  }
  return slots.filter((slot): slot is string => slot !== null)
}

export type MultContext = {
  type: ShopTypeId
  kind: ShopClass
  tags: ShopTag[]
  level: Level
  /** Position in the walking order, 0-based. */
  rank: number
  islandCells: number
}

export function multiplier(card: Card, ctx: MultContext): number {
  const rule = card.rule
  switch (rule.kind) {
    case 'all':
      return rule.m
    case 'shops':
      return rule.shops.includes(ctx.type) ? rule.m : 1
    case 'multi': {
      const hit = rule.rules.find((entry) => entry.shops.includes(ctx.type))
      return hit ? hit.m : 1
    }
    case 'tag':
      return rule.tags.some((tag) => ctx.tags.includes(tag)) ? rule.m : 1
    case 'class':
      return ctx.kind === rule.cls ? rule.m : 1
    case 'level':
      return ctx.level === rule.level ? rule.m : 1
    case 'cells': {
      let index = 0
      for (const tier of rule.tiers) if (ctx.islandCells >= tier) index++
      return rule.mults[Math.min(index, rule.mults.length - 1)]
    }
    case 'first':
      return ctx.rank < rule.n ? rule.m : 1
  }
}

/** The best multiplier this card can pay on the current island (for the preview strip). */
export function bestMultiplier(card: Card, contexts: MultContext[]): number {
  return contexts.reduce((best, ctx) => Math.max(best, multiplier(card, ctx)), 1)
}
