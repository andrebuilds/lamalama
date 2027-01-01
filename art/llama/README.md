# The 3D llama

The llama of "Play with our llama", modelled and animated from code with [Blender's Python module](https://pypi.org/project/bpy/). The site only loads the result, `public/llama/*.webp`.

- `build.py`: the model, the fleece (hair curves in soft tufts) and the Andean blanket.
- `wardrobe.py`: what it can wear: hats, glasses, scarf, bow tie.
- `anim.py`: the poses and clips. Every point is moved from its rest position; there is no Blender armature. Each item is rendered by itself, with the llama cutting out of it whatever it hides, so the site can lay any outfit over the same frames.
- `ball.py`: the ball, through one turn.
- `grass.py`: the tuft it eats, in four stages.
- `pack.py`: trims the frames into sprite sheets and writes `src/app/_components/llama/clips.ts`.

```bash
python3.13 -m venv venv && venv/bin/pip install bpy pillow numpy scipy
venv/bin/python anim.py walk idle graze-down graze pet-in pet fall land turn kick jump dance-in dance sleep-in sleep
venv/bin/python grass.py
venv/bin/python ball.py
venv/bin/python pack.py
```

Rendering takes about 20 seconds a frame on two cores, clothes included, and skips frames that are already there. To add a clip, write its pose as a function of time in `anim.py`, add it to `CLIPS` there and to `FPS` in `pack.py`, then give it a mode in `brain.ts`. To add something to wear, model it in `wardrobe.py`, add it to `ITEMS` there and in `pack.py`, and to `wardrobe.ts` on the site.

The llama is part of LamaLama's brand, not of the AGPL code: see [TRADEMARKS.md](../../TRADEMARKS.md).
