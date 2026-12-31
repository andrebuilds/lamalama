"""Packs the rendered frames into the sheets the site loads (public/llama)
and writes their layout to src/app/_components/llama/clips.ts."""
import glob
import json
import math
from pathlib import Path

from PIL import Image

HERE = Path(__file__).parent
REPO = HERE.parent.parent
OUT = REPO / "public/llama"
SIZE = (540, 480)  # as rendered: the site shows it up to 280px tall, twice that on sharp screens
FPS = {"walk": 30, "idle": 10, "graze-down": 15, "graze": 13, "pet-in": 15, "pet": 20, "fall": 20, "land": 24, "turn": 21}
# The wool renders a little grey: lift it, the pages are near white.
LIFT = [min(255, round(255 * (1.085 * (i / 255) ** 0.80))) for i in range(256)]

OUT.mkdir(exist_ok=True)
clips = {}
for name, fps in FPS.items():
    frames = []
    for path in sorted(glob.glob(str(HERE / "frames" / name / "*.png"))):
        r, g, b, a = Image.open(path).convert("RGBA").split()
        im = Image.merge("RGBA", (r.point(LIFT), g.point(LIFT), b.point(LIFT), a))
        frames.append(im if im.size == SIZE else im.resize(SIZE, Image.LANCZOS))
    boxes = [f.getbbox() for f in frames]
    x, y = min(b[0] for b in boxes), min(b[1] for b in boxes)
    w, h = max(b[2] for b in boxes) - x, max(b[3] for b in boxes) - y
    columns = math.ceil(math.sqrt(len(frames) * h / w))
    sheet = Image.new("RGBA", (columns * w, math.ceil(len(frames) / columns) * h))
    for i, f in enumerate(frames):
        sheet.paste(f.crop((x, y, x + w, y + h)), (i % columns * w, i // columns * h))
    sheet.save(OUT / f"{name}.webp", quality=76, method=6, alpha_quality=90)
    clips[name] = dict(frames=len(frames), fps=fps, columns=columns, x=x, y=y, width=w, height=h)

grass = Image.new("RGBA", (560, 84))
for i in range(4):
    grass.paste(Image.open(HERE / f"frames/grass/{i}.png").convert("RGBA"), (i * 140, 0))
grass.save(OUT / "grass.webp", quality=85, method=6)

rows = "\n".join(
    f"  {json.dumps(n) if '-' in n else n}: {{ " + ", ".join(f"{k}: {v}" for k, v in c.items()) + " },"
    for n, c in clips.items()
)
(REPO / "src/app/_components/llama/clips.ts").write_text(
    f"""// Written by art/llama/pack.py. Each clip is a sheet, public/llama/<name>.webp:
// `columns` cells across, each cut out of the full frame at x, y.
export const frameSize = {{ width: {SIZE[0]}, height: {SIZE[1]} }}

export const clips = {{
{rows}
}} as const

export type ClipName = keyof typeof clips
"""
)
