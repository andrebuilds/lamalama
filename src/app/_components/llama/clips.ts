// Written by art/llama/pack.py. Each clip is a sheet, public/llama/<name>.webp:
// `columns` cells across, each cut out of the full frame at x, y.
export const frameSize = { width: 405, height: 360 }

export const clips = {
  walk: {
    frames: 24,
    fps: 30,
    columns: 6,
    x: 123,
    y: 4,
    width: 257,
    height: 352,
  },
  idle: {
    frames: 40,
    fps: 10,
    columns: 8,
    x: 129,
    y: 0,
    width: 248,
    height: 355,
  },
  "graze-down": {
    frames: 16,
    fps: 15,
    columns: 5,
    x: 31,
    y: 0,
    width: 345,
    height: 356,
  },
  graze: {
    frames: 24,
    fps: 13,
    columns: 4,
    x: 30,
    y: 180,
    width: 343,
    height: 176,
  },
  "pet-in": {
    frames: 9,
    fps: 15,
    columns: 4,
    x: 134,
    y: 0,
    width: 245,
    height: 354,
  },
  pet: {
    frames: 22,
    fps: 20,
    columns: 6,
    x: 149,
    y: 6,
    width: 232,
    height: 348,
  },
  fall: {
    frames: 12,
    fps: 20,
    columns: 5,
    x: 133,
    y: 4,
    width: 235,
    height: 348,
  },
  land: {
    frames: 22,
    fps: 24,
    columns: 6,
    x: 106,
    y: 0,
    width: 277,
    height: 358,
  },
} as const

export type ClipName = keyof typeof clips
