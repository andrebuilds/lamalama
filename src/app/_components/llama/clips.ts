// Written by art/llama/pack.py. Each clip is a sheet, public/llama/<name>.webp:
// `columns` cells across, each cut out of the full frame at x, y.
export const frameSize = { width: 540, height: 480 }

export const clips = {
  walk: {
    frames: 24,
    fps: 30,
    columns: 6,
    x: 166,
    y: 7,
    width: 338,
    height: 465,
  },
  idle: {
    frames: 40,
    fps: 10,
    columns: 8,
    x: 174,
    y: 2,
    width: 326,
    height: 468,
  },
  "graze-down": {
    frames: 16,
    fps: 15,
    columns: 5,
    x: 44,
    y: 2,
    width: 454,
    height: 470,
  },
  graze: {
    frames: 24,
    fps: 13,
    columns: 4,
    x: 42,
    y: 242,
    width: 452,
    height: 230,
  },
  "pet-in": {
    frames: 9,
    fps: 15,
    columns: 4,
    x: 181,
    y: 2,
    width: 321,
    height: 467,
  },
  pet: {
    frames: 22,
    fps: 20,
    columns: 6,
    x: 202,
    y: 11,
    width: 304,
    height: 458,
  },
  fall: {
    frames: 12,
    fps: 20,
    columns: 5,
    x: 180,
    y: 9,
    width: 308,
    height: 457,
  },
  land: {
    frames: 22,
    fps: 24,
    columns: 6,
    x: 145,
    y: 0,
    width: 363,
    height: 475,
  },
  turn: {
    frames: 18,
    fps: 21,
    columns: 6,
    x: 182,
    y: 2,
    width: 318,
    height: 471,
  },
} as const

export type ClipName = keyof typeof clips
