/** Browser helpers for the voice in screen recordings. */

/** "off", "default" (whatever the browser uses), or a microphone's id. */
export type MicChoice = string

/** Listed in the Cookie Policy (features/legal/lib/legal.ts). */
const micChoiceKey = "lamalama:microphone"

export function readMicChoice(): MicChoice {
  try {
    return localStorage.getItem(micChoiceKey) ?? "off"
  } catch {
    // Storage blocked, or rendering on the server.
    return "off"
  }
}

export function saveMicChoice(choice: MicChoice) {
  try {
    if (choice === "off") localStorage.removeItem(micChoiceKey)
    else localStorage.setItem(micChoiceKey, choice)
  } catch {
    // Not remembered; nothing else depends on it.
  }
}

/** `ideal`, so an unplugged favourite falls back to another one. */
export function micConstraints(choice: MicChoice): MediaTrackConstraints {
  return {
    echoCancellation: true,
    noiseSuppression: true,
    autoGainControl: true,
    ...(choice !== "default" && { deviceId: { ideal: choice } }),
  }
}

/** Why getUserMedia failed, and what to do about it. */
export function micProblem(error: unknown) {
  switch (error instanceof DOMException ? error.name : "") {
    case "NotAllowedError":
    case "SecurityError":
      return "Your browser blocked the microphone. Allow it from the icon next to the page’s address, then turn it on again."
    case "NotFoundError":
    case "OverconstrainedError":
      return "We couldn’t find a microphone. Plug one in, then turn it on again."
    case "NotReadableError":
      return "Another app is using your microphone. Close it, then turn it on again."
    default:
      return "We couldn’t start your microphone. Try again, or pick another one."
  }
}

/** Loudness of a moment of sound for a level bar: 0 (hiss) to 1 (loud). */
export function levelFrom(samples: Float32Array) {
  let sum = 0
  for (const sample of samples) sum += sample * sample
  const decibels = 10 * Math.log10(sum / samples.length || 1e-10)
  // Speech averages around -30 to -15 dB.
  const [silent, loud] = [-50, -8]
  return Math.min(1, Math.max(0, (decibels - silent) / (loud - silent)))
}
