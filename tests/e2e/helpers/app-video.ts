import { execFile } from "node:child_process"
import { mkdtemp } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { promisify } from "node:util"

import ffmpegPath from "ffmpeg-static"

/** A 12s app that holds still, but for a panel top right from 4s to 7s. */
export async function makeAppVideo() {
  const dir = await mkdtemp(join(tmpdir(), "lamalama-e2e-"))
  const file = join(dir, "App demo.mp4")
  const panel = "enable='between(t,4,7)'"
  await promisify(execFile)(ffmpegPath ?? "ffmpeg", [
    "-hide_banner",
    "-y",
    "-f",
    "lavfi",
    "-i",
    "color=c=0xf5f5f5:duration=12:size=1280x720:rate=30",
    "-vf",
    [
      "drawgrid=w=1280:h=48:t=3:c=0xd5d9de",
      `drawbox=x=940:y=80:w=260:h=180:color=0x2563eb:t=fill:${panel}`,
      `drawbox=x=960:y=110:w=160:h=14:color=white:t=fill:${panel}`,
      `drawbox=x=960:y=150:w=120:h=14:color=white:t=fill:${panel}`,
    ].join(","),
    "-c:v",
    "libx264",
    "-pix_fmt",
    "yuv420p",
    file,
  ])
  return file
}
