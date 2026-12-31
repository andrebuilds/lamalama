"""Poses the llama and renders its animations with a clear background.

No Blender armature: every point (skin and hair alike) is moved here, from
its rest position. The neck is a rod that bends along its length; each leg
has two bones, placed by where the hoof should be."""
import sys, math, time, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build as B, bpy, numpy as np
from mathutils import Vector as V

HIP = {"FL":1.14,"FR":1.14,"BL":1.18,"BR":1.18}; KNEE = {"F":.60,"B":.58}; ANKLE = .13
HEADJ = np.array([0,-.70,2.86]); EARJ = {s: np.array(B.H(s*.105,.06,.165)) for s in (-1,1)}; TAILJ = np.array([0,1.00,1.60])
ss = lambda x: (lambda c: c*c*(3-2*c))(np.clip(x,0,1))

def rot(ax, a):
    c,s = math.cos(a),math.sin(a)
    return np.array({"x":[[1,0,0],[0,c,-s],[0,s,c]],"y":[[c,0,s],[0,1,0],[-s,0,c]],"z":[[c,-s,0],[s,c,0],[0,0,1]]}[ax])

class Rod:
    """The neck at rest, sampled."""
    N = 80
    def __init__(s):
        pr = [B.along(B.NECK,B.NECK_R,i/s.N) for i in range(s.N+1)]
        s.c = np.array([p for p,_ in pr]); s.r = np.array([r for _,r in pr])
    def bend(s, pitch, yaw, roll, low=0):
        """Turns grow from nothing at the shoulders to all of it at the head."""
        t = np.linspace(0,1,s.N+1); w = ss(t/.92)*.55+t*.45; w = w*(1-low)+ss(t/.42)*low    # low: from the shoulders, straight after
        R = np.stack([rot("z",yaw*k)@rot("x",pitch*k)@rot("y",roll*k) for k in w])
        d = np.diff(s.c,axis=0); C = [s.c[0]]
        for i in range(s.N): C.append(C[-1]+(R[i]+R[i+1])/2@d[i])
        return np.array(C),R

ROD = Rod()

class Part:
    """An object's points, and how much each belongs to neck, legs, tail…"""
    def __init__(s, ob):
        s.ob = ob; s.hair = ob.type == "CURVES"; d = ob.data
        s.at = d.points if s.hair else d.vertices; n = len(s.at); a = np.empty(n*3,np.float32)
        s.at.foreach_get("position" if s.hair else "co", a); s.p = a.reshape(-1,3).astype(float)
        k = 1
        if s.hair: k = d.curves[0].points_length; root = np.repeat(s.p[::k],k,axis=0)
        else: root = s.p
        s.root = root; name = ob.name; q = root[::k]
        s.kind = "head" if name.startswith(("Face","Eye","Lash","Nose","Lip","Smile")) else "ear" if name.startswith("Ear") else "tail" if name.startswith("Tail") else "leg" if name.startswith(("Leg","Hoof")) else "body"
        s.side = 1 if "L" in name[3:6] and s.kind == "ear" and not name.startswith("EarInR") and not name.startswith("EarR") else -1
        if s.kind == "body":                                     # where along the neck
            idx = np.empty(len(q),int); dist = np.empty(len(q))
            for i in range(0,len(q),20000):
                D = np.linalg.norm(q[i:i+20000,None]-ROD.c[None],axis=2); idx[i:i+20000] = D.argmin(1); dist[i:i+20000] = D.min(1)
            t = idx/ROD.N*ss(1-(dist-ROD.r[idx]-.03)/.16); s.t = np.repeat(np.round(t*ROD.N).astype(int),k)
        s.legs = {}
        for n_,(x,y) in B.LEGS.items():
            if s.kind == "leg" and n_ not in name: continue
            if s.kind not in ("leg","body") or name in ("Blanket","Fringe"): continue
            z = q[:,2]; near = ss(1-(np.hypot((q[:,0]-x)*1.0,(q[:,1]-y-(.03 if y > 0 else 0))*.85)-.17)/.12)*(q[:,0]*x > -.002)
            up = (np.ones(len(q)) if s.kind == "leg" else near*ss((HIP[n_]+.10-z)/.26)); kz = KNEE[n_[0]]
            low = ss((kz+.09-z)/.18); s.legs[n_] = (np.repeat(up,k)[:,None],np.repeat(low,k)[:,None])
        if s.kind == "tail": s.tw = ss((s.root[:,1]-.95)/.2)[:,None]

    def pose(s, P):
        p = s.p.copy(); kind = s.kind
        C,R = P["rod"]
        if kind == "body":
            if (s.t > 0).any(): p = C[s.t]+np.einsum("nij,nj->ni",R[s.t],p-ROD.c[s.t])
        elif kind in ("head","ear"):
            if kind == "ear":
                j = EARJ[s.side]; e = rot("x",P["ear"][0])@rot("y",s.side*P["ear"][1]+P["ear"][2]*0); p = j+(p-j)@e.T
            p = HEADJ+(p-HEADJ)@P["head"].T; p = C[-1]+(p-ROD.c[-1])@R[-1].T
        elif kind == "tail":
            q = TAILJ+(p-TAILJ)@(rot("z",P["tail"][0])@rot("x",P["tail"][1])).T; p = p+(q-p)*s.tw
        if P["breath"] and kind in ("body",):
            k = P["breath"]*np.exp(-((s.root[:,1]-.2)/.6)**2)*np.exp(-((s.root[:,2]-1.35)/.4)**2); p[:,0] *= 1+k; p[:,2] += k*.35*(s.root[:,2]-1.0)
        q = p@P["bodyR"].T+P["bodyT"]                            # the trunk moves; legs stay where the hooves are
        for n,(up,low) in s.legs.items():
            (hip0,Ru,hip1),(kn0,Rl,kn1) = P["legs"][n]
            a = hip1+(s.p-hip0)@Ru.T; b = kn1+(s.p-kn0)@Rl.T; q = q*(1-up)+(a*(1-low)+b*low)*up
        if P.get("all") is not None: q = q@P["all"][0].T+P["all"][1]
        s.at.foreach_set("position" if s.hair else "co", q.astype(np.float32).ravel()); s.ob.data.update_tag()
        if not s.hair: s.ob.data.update()

def pose(pitch=0, yaw=0, roll=0, head=(0,0,0), ear=(0,0,0), tail=(0,0), breath=0, body=(0,0,0), sway=(0,0,0), feet=None, all=None, low=0):
    """body: moves the trunk (x, y, z); sway: turns it (pitch, roll, yaw). feet: how far each hoof is from rest (y, z, tilt)."""
    P = dict(rod=ROD.bend(pitch,yaw,roll,low), head=rot("z",head[1])@rot("x",head[0])@rot("y",head[2]), ear=ear, tail=tail, breath=breath, all=all)
    c = np.array([0,.2,1.3]); R = rot("x",sway[0])@rot("y",sway[1])@rot("z",sway[2]); P["bodyR"] = R; P["bodyT"] = c-R@c+np.array(body)
    P["legs"] = {}
    for n,(x,y) in B.LEGS.items():
        f = (feet or {}).get(n,(0,0,0)); back = n[0] == "B"
        hip0 = np.array([x,y,HIP[n]]); hip1 = P["bodyR"]@hip0+P["bodyT"]
        ky = y+(.075 if back else 0); kn0 = np.array([x,ky,KNEE[n[0]]]); an0 = np.array([x,y,ANKLE]); an1 = an0+np.array([0,f[0],f[1]])
        A = np.linalg.norm(kn0-hip0); L = np.linalg.norm(an0-kn0); d = an1-hip1; D = min(np.linalg.norm(d[1:]),(A+L)*.999)
        base = math.atan2(d[1],-d[2]); k = math.acos(np.clip((A*A+D*D-L*L)/(2*A*D),-1,1)); th = base+(k if back else -k)   # hock behind, knee ahead
        kn1 = hip1+np.array([(an1-hip1)[0]*.5, A*math.sin(th), -A*math.cos(th)])
        ang = lambda v: math.atan2(v[1],-v[2])
        Ru = rot("x",ang(kn1-hip1)-ang(kn0-hip0)); Rl = rot("x",ang(an1-kn1)-ang(an0-kn0)+f[2]*0)
        P["legs"][n] = ((hip0,Ru,hip1),(kn0,Rl,kn1))
    return P

# ---------------------------------------------------------------- moves
TAU = 2*math.pi
YAW = 68                                                  # how far from facing you: a little short of a profile
def foot(u, stride=.25, lift=.15, stance=.62):
    """One hoof through a step: back along the ground, then forward in the air."""
    u %= 1
    if u < stance: return (-stride+2*stride*u/stance, 0, 0)
    k = (u-stance)/(1-stance); e = k*k*(3-2*k); return (stride-2*stride*e, lift*math.sin(math.pi*k)**1.2, 0)

def walk(t):
    """Llamas pace: both legs of a side almost together."""
    off = dict(BL=0,FL=.13,BR=.5,FR=.63); s = math.sin(TAU*t); s2 = math.sin(2*TAU*t+.6)
    return pose(feet={n: foot(t+o) for n,o in off.items()}, body=(.022*s,0,-.045+.014*s2), sway=(.010*s2,.030*s,.02*s),
        pitch=.10+.045*math.sin(2*TAU*t+1.7), yaw=-.02*s, head=(-.08-.05*math.sin(2*TAU*t+1.3),0,0), ear=(.05+.10*math.sin(2*TAU*t+.4),.03*s2,0), tail=(.30*math.sin(TAU*t+.8),.10*s2))

def idle(t):
    s = math.sin(TAU*t); look = math.sin(TAU*t-.6)
    flick = math.exp(-((t-.62)/.022)**2)
    return pose(body=(0,0,.004*math.sin(2*TAU*t)), pitch=.02+.02*math.sin(2*TAU*t), yaw=.16*look, head=(.03*s,.18*look,0), ear=(.05-.45*flick,.06*s,0), tail=(.18*math.sin(3*TAU*t)*math.exp(-((t-.3)/.12)**2),0), breath=.025*(1+math.sin(2*TAU*t))/2)

GRAZE = 2.03                                              # nose just off the ground
def graze(k, chew=0):
    """k: 0 standing, 1 nose in the grass."""
    n = math.sin(TAU*chew)
    return pose(low=ss(k*1.6), pitch=GRAZE*k+.02*n, yaw=.05*k*math.sin(TAU*chew/2), head=(-.92*k+.07*k*n,.03*k*n,.05*k*n), ear=(.05-.55*k+.06*n*k,.10*k,0), body=(0,-.05*k,-.045*k), sway=(.085*k,0,0),
        feet=dict(FL=(-.17*k,0,0),FR=(.10*k,0,0),BL=(.02*k,0,0),BR=(-.05*k,0,0)), tail=(.12*n*k,0), breath=.012)

def pet(k, t):
    """Turns to you, leans in, ears down and out."""
    s = math.sin(TAU*t)
    return pose(pitch=.12*k+.02*s*k, yaw=.62*k, roll=(.10+.05*s)*k, head=(.10*k+.05*s*k,.42*k,(.16+.07*s)*k), ear=(-.22*k+.05*s*k,.40*k,0), body=(.02*s*k,0,.008*abs(s)*k), sway=(0,.015*s*k,0), tail=(.55*math.sin(2*TAU*t)*k,.15*k), breath=.02)

def fall(t):
    """Legs paddling, ears and tail up."""
    f = {n: (.20*math.sin(TAU*t+o),.13+.07*math.cos(TAU*t+o),0) for n,o in dict(FL=0,BR=.8,FR=math.pi,BL=math.pi+.8).items()}
    return pose(pitch=-.10+.05*math.sin(TAU*t), head=(-.12,0,0), ear=(-.10+.12*math.sin(2*TAU*t),-.05,0), tail=(.3*math.sin(TAU*t),-.9), feet=f, sway=(.06,.05*math.sin(TAU*t),0))

def land(t):
    """Squash, spring up, a shake of the head."""
    q = math.exp(-5.5*t)*math.cos(TAU*1.7*t); sh = math.sin(TAU*4.2*t)*ss((t-.32)/.1)*ss((.95-t)/.3)
    return pose(body=(0,0,-.26*max(-.12,q)), pitch=.42*q, head=(-.25*q,.30*sh,.22*sh), roll=.05*sh, ear=(.05+.7*q,.25*sh,0), tail=(.4*sh,.6*q))

def turn(k):
    """From one side to the other, by way of facing you. The head goes first,
    the hooves step round. Its last picture is the first one mirrored."""
    e = float(ss(k)); lead = math.sin(math.pi*k)
    def step(a, b): u = (k-a)/(b-a); return (0, .13*math.sin(math.pi*u)**1.2 if 0 < u < 1 else 0, 0)
    P = pose(pitch=.05*lead, yaw=.50*math.sin(math.pi*min(1,k*1.25))*(1-e*.35), roll=.05*lead, head=(-.02*lead,.16*lead,.05*lead), ear=(.05-.12*lead,.12*lead,0),
        body=(0,0,-.030*lead+.010*math.sin(4*math.pi*k)), sway=(0,.030*math.sin(2*math.pi*k),.05*lead), tail=(-.45*lead,.10*lead), breath=.012,
        feet=dict(FL=step(.04,.34),BR=step(.18,.48),FR=step(.44,.74),BL=step(.58,.90)))
    P["turned"] = e; return P

def setup(w=540,h=480,pile=150000):
    B.reset(); root = B.llama(pile,cloth=True); parts = [Part(o) for o in bpy.data.objects if o.type in ("MESH","CURVES")]
    s = bpy.context.scene; wo = bpy.data.worlds.new("W"); s.world = wo; wo.use_nodes = True
    bg = wo.node_tree.nodes["Background"]; bg.inputs[0].default_value = (.80,.86,.95,1); bg.inputs[1].default_value = .42
    B.light("Key",(-3.6,-4.4,5.2),2.0,400,(1,.94,.86)); B.light("Fill",(4.2,-3.2,2.0),3.5,60,(.80,.87,1)); B.light("Rim",(2.6,3.8,4.6),1.8,330,(1,.96,.90)); B.light("Ground",(0,-1,-2.2),5,70,(.9,1,.9))
    for n in ("Key","Fill","Rim"): l = bpy.data.objects[n]; l["x"] = l.location.x; l["power"] = l.data.energy
    c = bpy.data.objects.new("Cam",bpy.data.cameras.new("Cam")); bpy.context.collection.objects.link(c); s.camera = c
    c.data.type = "ORTHO"; c.data.ortho_scale = 4.12*w/h; t = V((-.60,0,1.93)); c.location = t+V((0,-9,.9)); c.rotation_euler = (t-c.location).to_track_quat("-Z","Y").to_euler()
    root.rotation_euler.z = -math.radians(YAW)
    s.render.film_transparent = True; s.render.image_settings.file_format = "PNG"; s.render.image_settings.color_mode = "RGBA"
    s.render.resolution_x = w; s.render.resolution_y = h; s.render.engine = "CYCLES"; s.cycles.samples = 20; s.cycles.use_denoising = True; s.cycles.max_bounces = 7
    s.view_settings.view_transform = "AgX"; s.view_settings.look = "AgX - Medium High Contrast"
    return parts

def shoot(parts, P, path):
    for p in parts: p.pose(P)
    # Turning: the lights swing across too (dimmer when they're straight in front), because the site mirrors the
    # pictures (light and all) for the llama that looks right.
    k = P.get("turned",0); bpy.data.objects["Llama"].rotation_euler.z = -math.radians(YAW*(1-2*k))
    for n in ("Key","Fill","Rim"):
        l = bpy.data.objects[n]; l.data.energy = l["power"]*(1-(.45 if n != "Rim" else 0)*4*k*(1-k)); l.location.x = l["x"]*(1-2*k); l.rotation_euler = (V((0,0,1.8))-l.location).to_track_quat("-Z","Y").to_euler()
    bpy.context.scene.render.filepath = path; bpy.ops.render.render(write_still=True)

CLIPS = {
    "walk":  [lambda i=i: walk(i/24) for i in range(24)],
    "idle":  [lambda i=i: idle(i/40) for i in range(40)],
    "graze-down": [lambda i=i: graze(float(ss((i+1)/16))) for i in range(16)],
    "graze": [lambda i=i: graze(1,i/12) for i in range(24)],
    "pet-in": [lambda i=i: pet(float(ss((i+1)/9)),0) for i in range(9)],
    "pet":   [lambda i=i: pet(1,i/22) for i in range(22)],
    "fall":  [lambda i=i: fall(i/12) for i in range(12)],
    "turn":  [lambda i=i: turn((i+1)/18) for i in range(18)],
    "land":  [lambda i=i: land(i/22) for i in range(22)],
}
if __name__ == "__main__":
    out = os.path.join(os.path.dirname(os.path.abspath(__file__)),"frames"); t0 = time.time()
    if sys.argv[1] == "test":
        parts = setup(337,300,90000); os.makedirs(out+"/test",exist_ok=True)
        for i,P in enumerate([graze(.35),graze(.7),graze(1,0),graze(1,.25),graze(1,.75)]): shoot(parts,P,f"{out}/test/{i:02d}.png")
        for q in (0,.25,.75):
            for p in parts:
                if p.ob.name=='Face': p.pose(graze(1,q)); print('face low',q,min(v.co.z for v in p.ob.data.vertices))
        print("done",round(time.time()-t0))
    else:
        parts = setup()
        for n in sys.argv[1:]:
            os.makedirs(f"{out}/{n}",exist_ok=True)
            for i,f in enumerate(CLIPS[n]):
                p = f"{out}/{n}/{i:03d}.png"
                if not os.path.exists(p): shoot(parts,f(),p)
            print(n,round(time.time()-t0),flush=True)
