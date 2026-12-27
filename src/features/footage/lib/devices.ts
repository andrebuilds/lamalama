/** Browser helpers for the voice and the face in screen recordings. */

export type Device = "microphone" | "camera"

/** "off", "default" (whatever the browser uses), or a device's id. */
export type DeviceChoice = string

const kinds = { microphone: "audioinput", camera: "videoinput" } as const

/** Listed in the Cookie Policy (features/legal/lib/legal.ts). */
const choiceKey = (device: Device) => `lamalama:${device}`

export function readChoice(device: Device): DeviceChoice {
  try {
    return localStorage.getItem(choiceKey(device)) ?? "off"
  } catch {
    // Storage blocked, or rendering on the server.
    return "off"
  }
}

export function saveChoice(device: Device, choice: DeviceChoice) {
  try {
    if (choice === "off") localStorage.removeItem(choiceKey(device))
    else localStorage.setItem(choiceKey(device), choice)
  } catch {
    // Not remembered; nothing else depends on it.
  }
}

/** `ideal`, so an unplugged favourite falls back to another one. */
export function constraintsFor(
  device: Device,
  choice: DeviceChoice
): MediaStreamConstraints {
  const id = choice !== "default" && { deviceId: { ideal: choice } }
  return device === "microphone"
    ? {
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          ...id,
        },
      }
    : {
        video: {
          width: { ideal: 1280 },
          height: { ideal: 720 },
          frameRate: { ideal: 30 },
          ...id,
        },
      }
}

/** Why getUserMedia failed, and what to do about it. */
export function deviceProblem(device: Device, error: unknown) {
  switch (error instanceof DOMException ? error.name : "") {
    case "NotAllowedError":
    case "SecurityError":
      return `Your browser blocked the ${device}. Allow it from the icon next to the page’s address, then turn it on again.`
    case "NotFoundError":
    case "OverconstrainedError":
      return `We couldn’t find a ${device}. Plug one in, then turn it on again.`
    case "NotReadableError":
      return `Another app is using your ${device}. Close it, then turn it on again.`
    default:
      return `We couldn’t start your ${device}. Try again, or pick another one.`
  }
}

export type NamedDevice = { id: string; label: string }

const pseudoIds = ["", "default", "communications"]

/**
 * The real devices of a kind (Chrome also lists its default under made-up
 * ids), and the name of the one in use. Browsers hide names until the
 * person allows the device.
 */
export function nameDevices(
  device: Device,
  all: Pick<MediaDeviceInfo, "kind" | "deviceId" | "label">[],
  inUse: { id?: string; label: string }
): { devices: NamedDevice[]; current: string } {
  const own = all.filter(({ kind }) => kind === kinds[device])
  const devices = own
    .filter(({ deviceId }) => !pseudoIds.includes(deviceId))
    .map(({ deviceId, label }) => ({
      id: deviceId,
      label: label || (device === "microphone" ? "Microphone" : "Camera"),
    }))
  const current =
    devices.find(({ id }) => id === inUse.id) ??
    // "Default - Headset (Sony)", in the browser's language.
    devices.find(({ label }) => inUse.label.endsWith(label))
  return { devices, current: current?.label ?? inUse.label }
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
