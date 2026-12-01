import { CELL_H, CELL_W, HALF_H, HALF_W, apexPoint } from '../economy/board'

export type Point = { x: number; y: number }
export type Box = { left: number; top: number; right: number; bottom: number }

/** Share of the viewport the island fills when the camera is fitted. */
export const FIT_PADDING = 0.92
/** Pinch and wheel limits, relative to the fitted zoom. */
export const ZOOM_MIN_FACTOR = 0.85
export const ZOOM_MAX_FACTOR = 4
/** One wheel notch, or one pinch step of the same size. */
export const ZOOM_STEP = 1.18
/** How much empty space may show around the island while panning. */
const SLACK = 0.15
/**
 * Tallest shop art is 160px and its ground vertex sits ~19px above the canvas bottom,
 * so roofs reach ~144px above their footprint; the pan box has to include that air.
 */
export const ART_LIFT = 144

/** Diamond the ground art draws for this many cells per wing. */
export function islandBox(armCells: number): Box {
  const apex = apexPoint(armCells)
  const cells = armCells + 1
  return {
    left: apex.x - cells * HALF_W,
    right: apex.x + cells * HALF_W,
    top: apex.y - HALF_H,
    bottom: apex.y + (2 * armCells + 1) * HALF_H,
  }
}

/** Zoom at which the whole island fits the viewport. */
export function fitZoom(viewW: number, viewH: number, armCells: number): number {
  const cells = armCells + 1
  const artW = cells * CELL_W
  const artH = cells * CELL_H
  return Math.min(viewW / artW, viewH / artH) * FIT_PADDING
}

/**
 * Zoom the island opens with: whole-number steps on big screens keep the pixel art crisp,
 * phones stay fractional so the island still fills the width. Never above 4x.
 */
export function initialZoom(fit: number): number {
  return fit >= 2 ? Math.min(4, Math.floor(fit)) : fit
}

export function zoomBounds(fit: number): { min: number; max: number } {
  return { min: Math.max(0.4, fit * ZOOM_MIN_FACTOR), max: Math.max(4, fit * ZOOM_MAX_FACTOR) }
}

export function clampZoom(zoom: number, bounds: { min: number; max: number }): number {
  return Math.min(bounds.max, Math.max(bounds.min, zoom))
}

/**
 * Keep the island on screen: when it is smaller than the viewport it stays centred, and
 * when it is larger the view may not drift past its edges (plus a little breathing room).
 */
export function clampCenter(
  center: Point,
  zoom: number,
  viewW: number,
  viewH: number,
  box: Box,
  lift = 0,
): Point {
  const halfW = viewW / (2 * zoom)
  const halfH = viewH / (2 * zoom)
  const midX = (box.left + box.right) / 2
  const midY = (box.top + box.bottom) / 2
  const slackW = ((box.right - box.left) * (1 + SLACK)) / 2
  const slackH = ((box.bottom - box.top + lift) * (1 + SLACK)) / 2
  return {
    x: slackW <= halfW ? midX : clamp(center.x, midX - (slackW - halfW), midX + (slackW - halfW)),
    y: slackH <= halfH ? midY : clamp(center.y, midY - (slackH - halfH), midY + (slackH - halfH)),
  }
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}