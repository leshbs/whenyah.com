import { create } from 'zustand'
import { Engine } from './economy/engine'
import type { ArmId, ShopTypeId, Snapshot, Timescale } from './tycoon.types'

/** One engine for the whole session: the HUD and the canvas read the same island. */
export const engine = new Engine({
  onSnapshot: (snapshot) => useTycoonStore.setState(snapshot),
})

export const useTycoonStore = create<Snapshot>(() => engine.snapshot())

export const actions = {
  build(type: ShopTypeId, arm: ArmId, slot: number) {
    return engine.build(type, arm, slot)
  },
  upgrade(id: string) {
    return engine.upgrade(id)
  },
  startMerge(id: string) {
    return engine.startMerge(id)
  },
  cancelMerge() {
    engine.cancelMerge()
  },
  merge(id: string) {
    return engine.merge(id)
  },
  sell(id: string) {
    return engine.sell(id)
  },
  startMove(id: string) {
    return engine.startMove(id)
  },
  cancelMove() {
    engine.cancelMove()
  },
  moveTo(arm: ArmId, slot: number) {
    return engine.moveTo({ arm, slot })
  },
  upgradePlot() {
    return engine.upgradePlot()
  },
  setTimescale(value: Timescale) {
    engine.setTimescale(value)
  },
  select(id: string | null) {
    engine.select(id)
  },
}
