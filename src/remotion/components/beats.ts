import { useCurrentFrame, useVideoConfig } from "remotion"

/**
 * Text and graphics are timed in beats, 30 a second ("in over 12"), so they
 * last the same whatever the video's frames per second. Between two beats
 * there are fractions, which is what makes 60fps smoother.
 */
export const beatsPerSecond = 30

export const toBeats = (frames: number, fps: number) =>
  (frames * beatsPerSecond) / fps

/** The current frame of this Sequence, in beats. */
export function useBeat() {
  return toBeats(useCurrentFrame(), useVideoConfig().fps)
}
