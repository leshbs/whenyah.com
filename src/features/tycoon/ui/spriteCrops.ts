/**
 * Alpha bounding boxes of the shop sprites, measured from the PNG art.
 * The sprites are drawn on a large transparent canvas (80x128 for Lv1/Lv2, 128x160 for
 * Lv3) with a lot of empty space around the building, so the portrait slot crops to the
 * visible pixels first and then scales the result into its 60x76 hole - exactly like the
 * reference menu. Key: `lv<level>/<art>`, value: [x, y, width, height].
 */
export const SPRITE_CANVAS: Record<number, [number, number]> = { 1: [80, 128], 2: [80, 128], 3: [128, 160] }

export const SPRITE_CROP: Record<string, [number, number, number, number]> = {
  'lv1/bank': [18, 56, 53, 57],
  'lv1/barber': [12, 42, 57, 67],
  'lv1/books': [12, 56, 57, 53],
  'lv1/coffee': [12, 50, 57, 59],
  'lv1/flower': [12, 43, 57, 66],
  'lv1/game': [12, 47, 57, 62],
  'lv1/gold': [14, 58, 53, 51],
  'lv1/icecream': [12, 45, 57, 64],
  'lv1/minimarket': [13, 56, 61, 58],
  'lv1/pizza': [12, 52, 57, 57],
  'lv1/ramen': [12, 55, 57, 54],
  'lv1/sushi': [11, 55, 59, 54],
  'lv1/toys': [12, 52, 57, 57],
  'lv2/bank': [13, 29, 61, 85],
  'lv2/barber': [17, 16, 55, 94],
  'lv2/books': [9, 36, 63, 74],
  'lv2/coffee': [9, 32, 63, 78],
  'lv2/flower': [9, 1, 61, 109],
  'lv2/game': [13, 17, 59, 93],
  'lv2/gold': [11, 38, 59, 72],
  'lv2/icecream': [9, 15, 63, 95],
  'lv2/minimarket': [11, 49, 65, 66],
  'lv2/pizza': [9, 30, 63, 80],
  'lv2/ramen': [9, 21, 63, 89],
  'lv2/sushi': [9, 33, 63, 76],
  'lv2/toys': [8, 39, 64, 71],
  'lv3/bank': [29, 41, 93, 109],
  'lv3/barber': [31, 36, 89, 111],
  'lv3/books': [23, 56, 97, 91],
  'lv3/coffee': [23, 52, 97, 95],
  'lv3/flower': [23, 21, 95, 126],
  'lv3/game': [23, 37, 97, 110],
  'lv3/gold': [25, 35, 93, 112],
  'lv3/icecream': [23, 35, 97, 112],
  'lv3/minimarket': [28, 66, 95, 85],
  'lv3/pizza': [23, 50, 97, 97],
  'lv3/ramen': [23, 41, 97, 106],
  'lv3/sushi': [23, 63, 97, 82],
  'lv3/toys': [23, 59, 97, 88],
}

/** Crop + scale that makes a sprite fill the portrait slot: fits inside 60x76. */
export function spriteFit(level: number, art: string) {
  const crop = SPRITE_CROP['lv' + level + '/' + art]
  const canvas = SPRITE_CANVAS[level] ?? SPRITE_CANVAS[1]
  const [x, y, w, h] = crop ?? [0, 0, canvas[0], canvas[1]]
  // Fit inside the portrait's 60x76 hole, leaving the ground line free for the grass.
  const k = Math.min(52 / w, 56 / h)
  return { x, y, w, h, sw: canvas[0], sh: canvas[1], k }
}
