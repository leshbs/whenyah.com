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

  it('keeps the time control and selection in sync', () => {
    actions.setTimescale(2)
    expect(useTycoonStore.getState().timescale).toBe(2)
    actions.build('coffee', 0, 1)
    const id = useTycoonStore.getState().buildings[0].id
    actions.select(id)
    expect(useTycoonStore.getState().selectedId).toBe(id)
  })
})
