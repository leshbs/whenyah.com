import type { ArmId, Level } from './tycoon.types'

/** Numbers from the engine, words for the HUD. Kept apart so the page stays presentational. */
export function rupiah(value: number): string {
  const rounded = Math.round(value)
  const sign = rounded < 0 ? '-' : ''
  return `${sign}Rp ${Math.abs(rounded).toLocaleString('id-ID')}`
}

/** Short form for tight chips: Rp 1,15 jt. */
export function compactRupiah(value: number): string {
  const abs = Math.abs(value)
  if (abs >= 1_000_000) return `Rp ${(value / 1_000_000).toFixed(abs >= 10_000_000 ? 0 : 2).replace('.', ',')} jt`
  if (abs >= 10_000) return `Rp ${Math.round(value / 1000)} rb`
  return rupiah(value)
}

export function percent(ratio: number, digits = 1): string {
  return `${(ratio * 100).toFixed(digits)}%`
}

export function wingName(arm: ArmId): string {
  return arm === 0 ? 'kanan' : 'kiri'
}

export function slotLabel(arm: ArmId, slot: number): string {
  return `sayap ${wingName(arm)} · petak ${slot + 1}`
}

export function levelLabel(level: Level): string {
  return `Lv${level}`
}

export function timescaleLabel(value: number): string {
  return value === 0 ? 'Jeda' : `${value}x`
}
