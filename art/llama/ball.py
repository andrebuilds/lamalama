"""The llama's ball, rolling: one turn, seen from the side."""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
from mathutils import Matrix, Vector as V

import build as B
import wardrobe as W

FRAMES = 24
out = os.path.join(os.path.dirname(os.path.abspath(__file__)), "frames/ball"); os.makedirs(out, exist_ok=True)
B.reset()
bpy.ops.mesh.primitive_uv_sphere_add(segments=192, ring_count=96, radius=.5); o = bpy.context.object
colors = (W.VIOLET, W.CREAM, W.PINK, W.CREAM, W.TEAL, W.CREAM)
def color(p):
    a = (math.atan2(p.y, p.x)/(2*math.pi)+.0007)%1*6
    return W.SUN if abs(p.z) > .455 else colors[int(a)%6]
W.put(W.paint(o, color), W.painted("Ball", .35)); lean = Matrix.Rotation(math.radians(58),4,"X")@Matrix.Rotation(.35,4,"Y")
s = bpy.context.scene; wo = bpy.data.worlds.new("W"); s.world = wo; wo.use_nodes = True
bg = wo.node_tree.nodes["Background"]; bg.inputs[0].default_value = (.80,.86,.95,1); bg.inputs[1].default_value = .55
B.light("Key",(-2,-4,4.5),2.0,190,(1,.95,.88)); B.light("Fill",(3,-3,1),3,40,(.8,.87,1))
for n in ("Key","Fill"): l = bpy.data.objects[n]; l.rotation_euler = (V((0,0,0))-l.location).to_track_quat("-Z","Y").to_euler()
c = bpy.data.objects.new("Cam",bpy.data.cameras.new("Cam")); bpy.context.collection.objects.link(c); s.camera = c
c.data.type = "ORTHO"; c.data.ortho_scale = 1.04; c.location = (0,-6,.6); c.rotation_euler = (-c.location).to_track_quat("-Z","Y").to_euler()
s.render.film_transparent = True; s.render.image_settings.file_format = "PNG"; s.render.image_settings.color_mode = "RGBA"
s.render.resolution_x = s.render.resolution_y = 192; s.render.engine = "CYCLES"; s.cycles.samples = 32; s.cycles.use_denoising = True
s.view_settings.view_transform = "AgX"; s.view_settings.look = "AgX - Medium High Contrast"
for i in range(FRAMES):                                     # clockwise on screen: rolling to the right
    o.matrix_world = Matrix.Rotation(2*math.pi*i/FRAMES,4,"Y")@lean
    s.render.filepath = f"{out}/{i:03d}.png"; bpy.ops.render.render(write_still=True)
