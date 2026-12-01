import { describe, expect, it } from 'vitest'
import {
  ART_LIFT,
  FIT_PADDING,
  ZOOM_MIN_FACTOR,
  clampCenter,
  clampZoom,
  fitZoom,
  initialZoom,
  islandBox,
  zoomBounds,
} from '../../src/features/tycoon/game/camera'
import { CELL_H, CELL_W, apexPoint } from '../../src/features/tycoon/economy/board'

const PHONE = { w: 390, h: 844 }
const LANDSCAPE = { w: 844, h: 390 }
const DESKTOP = { w: 1440, h: 900 }

describe('islandBox', () => {
  it('wraps the diamond exactly', () => {
    const box = islandBox(3)
    const apex = apexPoint(3)
    expect(box.right - box.left).toBe(4 * CELL_W)
    expect(box.bottom - box.top).toBe(4 * CELL_H)
    expect((box.left + box.right) / 2).toBe(apex.x)
  })

  it('grows with the plot tier', () => {
    expect(islandBox(4).right - islandBox(4).left).toBeGreaterThan(islandBox(3).right - islandBox(3).left)
  })
})

describe('fitZoom', () => {
  it('fits the whole island inside the viewport with the padding left over', () => {
    for (const view of [PHONE, LANDSCAPE, DESKTOP]) {
      for (const armCells of [3, 4, 5]) {
        const zoom = fitZoom(view.w, view.h, armCells)
        const box = islandBox(armCells)
        expect((box.right - box.left) * zoom).toBeLessThanOrEqual(view.w + 0.001)
        expect((box.bottom - box.top) * zoom).toBeLessThanOrEqual(view.h + 0.001)
      }
    }
  })

  it('leaves the padding as headroom', () => {
    const zoom = fitZoom(PHONE.w, PHONE.h, 3)
    expect(zoom).toBeCloseTo((PHONE.w / (4 * CELL_W)) * FIT_PADDING, 5)
  })
})

describe('initialZoom', () => {
  it('keeps whole-number steps on screens big enough to round', () => {
    expect(initialZoom(3.4)).toBe(3)
    expect(initialZoom(2.9)).toBe(2)
  })

  it('never blows past 4x', () => {
    expect(initialZoom(12)).toBe(4)
  })

  it('stays fractional on a phone so the island fills the width', () => {
    const zoom = initialZoom(fitZoom(PHONE.w, PHONE.h, 3))
    expect(zoom).toBeLessThan(2)
    expect(zoom).toBeCloseTo(fitZoom(PHONE.w, PHONE.h, 3), 5)
  })
})

describe('zoomBounds', () => {
  it('allows zooming out a little and in a lot', () => {
    const bounds = zoomBounds(1.4)
    expect(bounds.min).toBeCloseTo(1.4 * ZOOM_MIN_FACTOR, 5)
    expect(bounds.max).toBeGreaterThan(4)
  })

  it('never drops below a usable minimum', () => {
    expect(zoomBounds(0.05).min).toBe(0.4)
  })
})

describe('clampZoom', () => {
  it('holds the ends', () => {
    const bounds = { min: 1, max: 4 }
    expect(clampZoom(0.2, bounds)).toBe(1)
    expect(clampZoom(9, bounds)).toBe(4)
    expect(clampZoom(2.5, bounds)).toBe(2.5)
  })
})

describe('clampCenter', () => {
  const box = islandBox(3)
  const mid = { x: (box.left + box.right) / 2, y: (box.top + box.bottom) / 2 }

  it('centres the island when it is smaller than the viewport', () => {
    const zoom = 0.5
    expect(clampCenter({ x: mid.x + 500, y: mid.y - 500 }, zoom, PHONE.w, PHONE.h, box)).toEqual(mid)
  })

  it('stops a zoomed-in view at the island edge instead of letting it drift away', () => {
    const zoom = 4
    const far = clampCenter({ x: mid.x + 5000, y: mid.y + 5000 }, zoom, PHONE.w, PHONE.h, box)
    const near = clampCenter({ x: mid.x - 5000, y: mid.y - 5000 }, zoom, PHONE.w, PHONE.h, box)
    expect(far.x).toBeGreaterThan(near.x)
    expect(far.x - near.x).toBeLessThan(box.right - box.left)
    expect(far.y - near.y).toBeLessThan(box.bottom - box.top)
  })

  it('lets a zoomed-in phone pan up to the rooftops', () => {
    const centre = clampCenter({ x: mid.x, y: mid.y - 5000 }, 4, PHONE.w, PHONE.h, box, ART_LIFT)
    expect(centre.y).toBeLessThan(mid.y - 10)
  })

  it('keeps the island overlapping the view at every legal zoom', () => {
    const bounds = zoomBounds(fitZoom(PHONE.w, PHONE.h, 3))
    for (const zoom of [bounds.min, (bounds.min + bounds.max) / 2, bounds.max]) {
      const halfW = PHONE.w / (2 * zoom)
      const halfH = PHONE.h / (2 * zoom)
      const centre = clampCenter({ x: mid.x + 9999, y: mid.y - 9999 }, zoom, PHONE.w, PHONE.h, box)
      expect(centre.x - halfW).toBeLessThanOrEqual(box.right)
      expect(centre.x + halfW).toBeGreaterThanOrEqual(box.left)
      expect(centre.y - halfH).toBeLessThanOrEqual(box.bottom)
      expect(centre.y + halfH).toBeGreaterThanOrEqual(box.top)
    }
  })
})