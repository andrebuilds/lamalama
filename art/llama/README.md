# The 3D llama

The llama of "Play with our llama", modelled and animated from code with [Blender's Python module](https://pypi.org/project/bpy/). The site only loads the result, `public/llama/*.webp`.

- `build.py`: the model, the coat (hair curves that fall in locks) and the Andean blanket.
- `anim.py`: the poses and clips. Every point is moved from its rest position; there is no Blender armature.
- `grass.py`: the tuft it eats, in four stages.
- `pack.py`: trims the frames into sprite sheets and writes `src/app/_components/llama/clips.ts`.

```bash
python3.13 -m venv venv && venv/bin/pip install bpy pillow
venv/bin/python anim.py test   # a few poses, quickly, in frames/test
venv/bin/python anim.py walk idle graze-down graze pet-in pet fall land turn
venv/bin/python grass.py
venv/bin/python pack.py
```

Rendering takes about 8 seconds a frame on two cores, and skips frames that are already there. To add a clip, write its pose as a function of time in `anim.py`, add it to `CLIPS` there and to `FPS` in `pack.py`, then give it a mode in `brain.ts`.

The llama is part of LamaLama's brand, not of the AGPL code: see [TRADEMARKS.md](../../TRADEMARKS.md).
