import { beforeEach, describe, expect, it } from 'vitest'
import { actions, engine, useTycoonStore } from '../../src/features/tycoon/tycoon.store'

const fresh = () => {
  engine.buildings = []
  engine.money = 1_000_000
  engine.arrived = 0
  engine.served = 0
  engine.plotTier = 1
  engine.walkers = []
  engine.select(null)
  engine.emit()
}

describe('tycoon store', () => {
  beforeEach(fresh)

  it('starts with cash, a tier-1 island and every family listed', () => {
    const state = useTycoonStore.getState()
    expect(state.money).toBe(1_000_000)
    expect(state.plotTier).toBe(1)
    expect(state.armCells).toBe(4)
    expect(state.cellsTotal).toBe(8)
    expect(state.shops).toHaveLength(14)
    expect(state.shops.filter((shop) => shop.locked).map((shop) => shop.id)).toContain('gold')
  })

  it('mirrors engine mutations into the store', () => {
    expect(actions.build('minimarket', 0, 0)).toBe(true)
    const state = useTycoonStore.getState()
    expect(state.buildings).toHaveLength(1)
    expect(state.money).toBe(750_000)
    expect(state.cellsUsed).toBe(1)
    expect(state.shops.find((shop) => shop.id === 'minimarket')?.cells).toBe(1)
  })

  it('refuses a second building on the same cell and says why', () => {
    actions.build('minimarket', 0, 0)
    expect(actions.build('coffee', 0, 0)).toBe(false)
    const toast = useTycoonStore.getState().toasts.at(-1)
    expect(toast?.kind).toBe('bad')
    expect(toast?.text).toContain('terisi')
  })

  it('keeps locked families out until the island meets enough customers', () => {
    expect(actions.build('gold', 1, 0)).toBe(false)
    expect(useTycoonStore.getState().money).toBe(1_000_000)
  })

  it('serves customers and pays per customer', () => {
    actions.build('minimarket', 0, 0)
    for (let i = 0; i < 1500; i++) engine.step(16)
    const state = useTycoonStore.getState()
    expect(state.served).toBeGreaterThan(0)
    expect(state.money).toBeGreaterThan(750_000)
    expect(state.progress).toBeCloseTo(4_000 / 370_000, 2)
  })

  it('sells back for 75 % of what was paid', () => {
    actions.build('minimarket', 0, 0)
    const id = useTycoonStore.getState().buildings[0].id
    expect(actions.sell(id)).toBe(true)
    expect(useTycoonStore.getState().money).toBe(937_500)
    expect(useTycoonStore.getState().buildings).toHaveLength(0)
  })

  it('moves a building onto a free cell and drops a half-finished move', () => {
    actions.build('minimarket', 0, 0)
    const id = useTycoonStore.getState().buildings[0].id
    expect(actions.startMove(id)).toBe(true)
    expect(useTycoonStore.getState().moveFrom).toBe(id)
    expect(actions.moveTo(0, 2)).toBe(true)
    expect(useTycoonStore.getState().moveFrom).toBeNull()
    expect(useTycoonStore.getState().buildings[0].slot).toBe(2)
    // The sheet's cross cannot leave a hidden mode behind.
    actions.startMove(id)
    actions.select(null)
    expect(useTycoonStore.getState().moveFrom).toBeNull()
    actions.startMove(id)
    actions.cancelMove()
    expect(useTycoonStore.getState().moveFrom).toBeNull()
  })

  it('swaps two shops and refuses to split a Lv3 footprint', () => {
    actions.build('minimarket', 0, 0)
    actions.build('coffee', 0, 2)
    const [first, second] = useTycoonStore.getState().buildings
    const money = useTycoonStore.getState().money
    actions.startMove(first.id)
    expect(actions.moveTo(0, 2)).toBe(true)
    const swapped = useTycoonStore.getState().buildings
    expect(swapped.find((entry) => entry.id === first.id)?.slot).toBe(2)
    expect(swapped.find((entry) => entry.id === second.id)?.slot).toBe(0)
    // Relocating is free: no money changes hands.
    expect(useTycoonStore.getState().money).toBe(money)

    engine.buildings = [
      { id: 'big', type: 'minimarket', level: 3, arm: 0, slot: 1 },
      { id: 'far', type: 'coffee', level: 1, arm: 0, slot: 4 },
    ]
    engine.emit()
    actions.startMove('far')
    expect(actions.moveTo(0, 1)).toBe(false)
    expect(useTycoonStore.getState().toasts.at(-1)?.text).toContain('Lv3')
    expect(useTycoonStore.getState().moveFrom).toBe('far')
  })

  it('merges two Lv2 into the two tiles they already hold', () => {
    engine.buildings = [
      { id: 'l', type: 'minimarket', level: 2, arm: 0, slot: 1 },
      { id: 'r', type: 'minimarket', level: 2, arm: 0, slot: 2 },
      { id: 'other', type: 'coffee', level: 1, arm: 0, slot: 5 },
    ]
    engine.emit()
    actions.startMerge('l')
    expect(actions.merge('r')).toBe(true)
    const state = useTycoonStore.getState()
    const merged = state.buildings.filter((entry) => entry.level === 3)
    expect(merged).toHaveLength(1)
    expect(merged[0].arm).toBe(0)
    expect(merged[0].slot).toBe(1)
    // The rest of the island stays where it was.
    expect(state.buildings.find((entry) => entry.id === 'other')?.slot).toBe(5)
    expect(state.cellsUsed).toBe(3)
  })

  it('refuses a merge that would move the Lv3 off the Lv2 tiles', () => {
    engine.buildings = [
      { id: 'l', type: 'minimarket', level: 2, arm: 0, slot: 0 },
      { id: 'r', type: 'minimarket', level: 2, arm: 0, slot: 2 },
    ]
    engine.emit()
    actions.startMerge('l')
    expect(actions.merge('r')).toBe(false)
    expect(useTycoonStore.getState().toasts.at(-1)?.text).toContain('bersebelahan')
    // Nothing was consumed and both Lv2 are still standing.
    expect(useTycoonStore.getState().buildings).toHaveLength(2)
    expect(useTycoonStore.getState().mergeFrom).toBe('l')
  })

  it('keeps the time control and selection in sync', () => {
    actions.setTimescale(2)
    expect(useTycoonStore.getState().timescale).toBe(2)
    actions.build('coffee', 0, 1)
    const id = useTycoonStore.getState().buildings[0].id
    actions.select(id)
    expect(useTycoonStore.getState().selectedId).toBe(id)
  })
})
