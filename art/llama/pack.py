"""Packs the rendered frames into the sheets the site loads (public/llama)
and writes their layout to src/app/_components/llama/clips.ts."""
import json
import math
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage

HERE = Path(__file__).parent
REPO = HERE.parent.parent
FRAMES = HERE / "frames"
OUT = REPO / "public/llama"
SIZE = (540, 480)  # as rendered: the site shows it up to 280px tall, twice that on sharp screens
FPS = {
    "walk": 30, "idle": 10, "graze-down": 15, "graze": 13, "pet-in": 15, "pet": 20, "fall": 20, "land": 24, "turn": 21,
    "kick": 24, "jump": 24, "dance-in": 16, "dance": 16, "sleep-in": 15, "sleep": 7,
}
ITEMS = ["blanket", "scarf", "bow-tie", "sunglasses", "heart-glasses", "party-hat", "cowboy-hat", "beanie"]
# The wool renders a little grey: lift it, the pages are near white.
LIFT = [min(255, round(255 * (1.085 * (i / 255) ** 0.80))) for i in range(256)]


def load(path):
    r, g, b, a = Image.open(path).convert("RGBA").split()
    # Specks left by the odd hair tip: they'd show, and make every cell bigger.
    alpha = np.array(a)
    marks, count = ndimage.label(alpha > 12, np.ones((3, 3)))
    if count:
        size = ndimage.sum(alpha > 12, marks, range(1, count + 1))
        near = ndimage.binary_dilation(np.isin(marks, 1 + np.flatnonzero(size >= 14)), iterations=2)
        alpha[~near] = 0
    return Image.merge("RGBA", (r.point(LIFT), g.point(LIFT), b.point(LIFT), Image.fromarray(alpha)))


def read(folder):
    """The frames of a clip, and the box that holds them all."""
    frames = [load(p) for p in sorted(folder.glob("*.png"))]
    boxes = [b for b in (f.getbbox() for f in frames) if b]
    if not boxes:
        return frames, (0, 0, 1, 1)
    x, y = min(b[0] for b in boxes), min(b[1] for b in boxes)
    return frames, (x, y, max(b[2] for b in boxes) - x, max(b[3] for b in boxes) - y)


def grid(frames, box, columns):
    x, y, w, h = box
    sheet = Image.new("RGBA", (columns * w, math.ceil(len(frames) / columns) * h))
    for i, f in enumerate(frames):
        sheet.paste(f.crop((x, y, x + w, y + h)), (i % columns * w, i // columns * h))
    return sheet


OUT.mkdir(exist_ok=True)
clips = {}
for name, fps in FPS.items():
    frames, box = read(FRAMES / name)
    columns = math.ceil(math.sqrt(len(frames) * box[3] / box[2]))
    grid(frames, box, columns).save(OUT / f"{name}.webp", quality=76, method=6, alpha_quality=90)
    clips[name] = dict(frames=len(frames), fps=fps, columns=columns, x=box[0], y=box[1], width=box[2], height=box[3])

# What it wears: one sheet an item, its clips one under the other.
wear = {}
(OUT / "wear").mkdir(exist_ok=True)
for item in ITEMS:
    parts, rows = [], {}
    for name in FPS:
        frames, box = read(FRAMES / item / name)
        columns = max(1, min(len(frames), 2048 // box[2]))
        parts.append(grid(frames, box, columns))
        rows[name] = [sum(p.height for p in parts[:-1]), columns, *box]
    sheet = Image.new("RGBA", (max(p.width for p in parts), sum(p.height for p in parts)))
    for part, row in zip(parts, rows.values()):
        sheet.paste(part, (0, row[0]))
    sheet.save(OUT / f"wear/{item}.webp", quality=58, method=6, alpha_quality=70)
    wear[item] = rows

grass = Image.new("RGBA", (560, 84))
for i in range(4):
    grass.paste(Image.open(FRAMES / f"grass/{i}.png").convert("RGBA"), (i * 140, 0))
grass.save(OUT / "grass.webp", quality=85, method=6)

turns = [Image.open(p).convert("RGBA") for p in sorted((FRAMES / "ball").glob("*.png"))]
size = turns[0].width
ball = Image.new("RGBA", (size * 6, size * math.ceil(len(turns) / 6)))
for i, f in enumerate(turns):
    ball.paste(f, (i % 6 * size, i // 6 * size))
ball.save(OUT / "ball.webp", quality=82, method=6)

key = lambda n: json.dumps(n) if "-" in n else n
rows = "\n".join(f"  {key(n)}: {{ " + ", ".join(f"{k}: {v}" for k, v in c.items()) + " }," for n, c in clips.items())
worn = "\n".join(
    f"  {key(item)}: {{\n" + "\n".join(f"    {key(n)}: {json.dumps(v)}," for n, v in r.items()) + "\n  }," for item, r in wear.items()
)
(REPO / "src/app/_components/llama/clips.ts").write_text(
    f"""// Written by art/llama/pack.py. Each clip is a sheet, public/llama/<name>.webp:
// `columns` cells across, each cut out of the full frame at x, y.
export const frameSize = {{ width: {SIZE[0]}, height: {SIZE[1]} }}

export const clips = {{
{rows}
}} as const

export type ClipName = keyof typeof clips

/** Where a clip starts in the item's sheet, its columns, then x, y, width, height. */
export type WornCells = readonly [number, number, number, number, number, number]

/** What it can wear: public/llama/wear/<item>.webp, drawn over the llama. */
export const wear = {{
{worn}
}} as const satisfies Record<string, Record<ClipName, WornCells>>

export type Item = keyof typeof wear
"""
)
