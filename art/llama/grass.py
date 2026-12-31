"""A tuft of grass: grown, and after each bite."""
import sys, math, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build as B, bpy, numpy as np
from mathutils import Vector as V
def tuft(level):
    rng = np.random.default_rng(4); n = 95; pts = []; rad = []; k = 7
    for i in range(n):
        a = rng.uniform(0,2*math.pi); r = .20*math.sqrt(rng.random()); base = np.array([r*math.cos(a)*1.25,r*math.sin(a)*.6,0]); H = rng.uniform(.26,.46)*(1-.55*(r/.20)**2)*level
        lean = np.array([base[0]*1.5+rng.normal(0,.10),base[1]*.8+rng.normal(0,.05),0])*(H/.4)
        for q in range(k): u = q/(k-1); pts.append(base+np.array([0,0,H*u*(1-.12*u)])+lean*u*u); rad.append(.0125*(1-u**1.6*(.92 if level > .9 else .55))+.0008)
    cu = bpy.data.hair_curves.new("Grass"); cu.add_curves([k]*n); cu.points.foreach_set("position",np.array(pts,np.float32).ravel()); cu.attributes.new("radius","FLOAT","POINT").data.foreach_set("value",rad)
    m = B.mat("Grass",(.16,.42,.07),.6); nt = m.node_tree; info = nt.nodes.new("ShaderNodeHairInfo"); ra = nt.nodes.new("ShaderNodeValToRGB")
    ra.color_ramp.elements[0].color = (.05,.22,.04,1); ra.color_ramp.elements[1].color = (.36,.66,.12,1); nt.links.new(info.outputs["Intercept"],ra.inputs[0]); nt.links.new(ra.outputs[0],nt.nodes["Principled BSDF"].inputs["Base Color"])
    cu.materials.append(m); o = bpy.data.objects.new("Grass",cu); bpy.context.collection.objects.link(o)
os.makedirs(os.path.join(os.path.dirname(os.path.abspath(__file__)),"frames","grass"),exist_ok=True)
for i,l in enumerate((1,.66,.40,.20)):
    B.reset(); tuft(l); s = bpy.context.scene; w = bpy.data.worlds.new("W"); s.world = w; w.use_nodes = True; w.node_tree.nodes["Background"].inputs[1].default_value = .6
    B.light("Key",(-3.6,-4.4,5.2),2,420,(1,.95,.85),(0,0,0)); B.light("Fill",(4,-3,2),3.5,90,(.85,.9,1),(0,0,0))
    c = bpy.data.objects.new("Cam",bpy.data.cameras.new("Cam")); bpy.context.collection.objects.link(c); s.camera = c; c.data.type = "ORTHO"; c.data.ortho_scale = 1.2; t = V((0,0,.30)); c.location = t+V((0,-9,.9)); c.rotation_euler = (t-c.location).to_track_quat("-Z","Y").to_euler()
    s.render.film_transparent = True; s.render.image_settings.color_mode = "RGBA"; B.render(os.path.join(os.path.dirname(os.path.abspath(__file__)),"frames","grass",f"{i}.png"),140,84,64)
