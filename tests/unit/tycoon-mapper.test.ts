import { describe, expect, it } from 'vitest'
import { compactRupiah, levelLabel, percent, rupiah, slotLabel, timescaleLabel, wingName } from '../../src/features/tycoon/tycoon.mapper'

describe('rupiah', () => {
  it('uses Indonesian thousands separators', () => {
    expect(rupiah(1_000_000)).toBe('Rp 1.000.000')
    expect(rupiah(53_000)).toBe('Rp 53.000')
  })

  it('rounds and keeps negatives readable', () => {
    expect(rupiah(999.6)).toBe('Rp 1.000')
    expect(rupiah(-2_500)).toBe('-Rp 2.500')
  })
})

describe('compactRupiah', () => {
  it('switches to millions above 1 juta', () => {
    expect(compactRupiah(1_150_000)).toBe('Rp 1,15 jt')
    expect(compactRupiah(12_000_000)).toBe('Rp 12 jt')
  })

  it('falls back to thousands and plain rupiah', () => {
    expect(compactRupiah(25_000)).toBe('Rp 25 rb')
    expect(compactRupiah(900)).toBe('Rp 900')
  })
})

describe('labels', () => {
  it('formats percentages with one decimal by default', () => {
    expect(percent(0.901)).toBe('90.1%')
    expect(percent(0.5, 0)).toBe('50%')
  })

  it('names wings the way the art is laid out', () => {
    expect(wingName(0)).toBe('kanan')
    expect(wingName(1)).toBe('kiri')
    expect(slotLabel(1, 2)).toBe('sayap kiri · petak 3')
  })

  it('labels levels and the time control', () => {
    expect(levelLabel(3)).toBe('Lv3')
    expect(timescaleLabel(0)).toBe('Jeda')
    expect(timescaleLabel(2)).toBe('2x')
  })
})
