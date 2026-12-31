"""The LamaLama llama, modelled from code. It faces -Y; Z is up."""
import bpy, math, random
import numpy as np
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree

random.seed(7)
V = Vector

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)

def mesh_obj(name, verts, faces):
    me = bpy.data.meshes.new(name); me.from_pydata(verts, [], faces); me.update()
    ob = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(ob); return ob

_ico = None
def ico():
    global _ico
    if _ico is None:
        import bmesh
        bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=3, radius=1)
        _ico = ([v.co.copy() for v in bm.verts], [[v.index for v in f.verts] for f in bm.faces]); bm.free()
    return _ico

class Blob:
    """Balls gathered into one mesh, then fused by a voxel remesh."""
    def __init__(s): s.v = []; s.f = []
    def ball(s, c, r, rot=None):
        r = V(r) if hasattr(r, "__len__") else V((r, r, r))
        vs, fs = ico(); n = len(s.v); rot = rot or Matrix.Identity(3)
        s.v += [V(c) + rot @ V((p.x*r.x, p.y*r.y, p.z*r.z)) for p in vs]
        s.f += [[i+n for i in f] for f in fs]
    def tube(s, pts, radii, n=14):
        """Balls along a smooth path."""
        for i in range(n+1):
            p, r = along(pts, radii, i/n); s.ball(p, r)
    def make(s, name, voxel, smooth=6, factor=.5):
        ob = mesh_obj(name, s.v, s.f)
        m = ob.modifiers.new("r", "REMESH"); m.mode = "VOXEL"; m.voxel_size = voxel; m.use_smooth_shade = True
        m = ob.modifiers.new("s", "SMOOTH"); m.factor = factor; m.iterations = smooth
        return apply(ob)

def apply(ob):
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg)); ob.modifiers.clear(); ob.data = me
    for p in me.polygons: p.use_smooth = True
    return ob

def along(pts, radii, t):
    """Catmull-Rom through pts; radii interpolated alike."""
    n = len(pts)-1; x = min(t*n, n-1e-6); i = int(x); f = x-i
    def cr(a, k):
        g = lambda j: a[max(0, min(n, j))]
        p0, p1, p2, p3 = g(k-1), g(k), g(k+1), g(k+2)
        return .5*((2*p1)+(p2-p0)*f+(2*p0-5*p1+4*p2-p3)*f*f+(3*p1-p0-3*p2+p3)*f**3)
    return cr([V(p) for p in pts], i), cr([float(r) for r in radii], i)

def fib(n):
    g = math.pi*(3-math.sqrt(5))
    for i in range(n):
        z = 1-2*(i+.5)/n; r = math.sqrt(1-z*z); yield V((r*math.cos(g*i), r*math.sin(g*i), z))

# ---------------------------------------------------------------- shape
# Proportions follow the drawing on the site (public/01-single-standing.png):
# a long slim neck, a long body, a small head without a woolly hood.
NECK = [(0,-.36,1.36),(0,-.55,1.72),(0,-.66,2.10),(0,-.71,2.48),(0,-.70,2.86)]
NECK_R = [.36,.270,.212,.188,.192]
K = 1.46                                                # how big the head is
HEAD = V((0,-.80,3.06))
def H(x, y, z): return HEAD+V((x,y,z))*K
LEGS = {"FL":(.185,-.36),"FR":(-.185,-.36),"BL":(.200,.80),"BR":(-.200,.80)}

def wool():
    """The body under the coat: smooth. A llama has locks, not curls."""
    b = Blob()
    b.ball((0,-.18,1.36), (.335,.42,.40))               # chest
    b.ball((0,.24,1.40), (.335,.62,.355))               # barrel, with a level back
    b.ball((0,.70,1.42), (.325,.40,.345))               # rump
    b.tube(NECK, NECK_R, 22)
    for n,(x,y) in LEGS.items():
        col = [(1.26,.215,-.02),(1.08,.200,.02),(.92,.160,.05),(.78,.122,.065),(.62,.095,.065)] if y > 0 else [(1.16,.180,0),(1.0,.158,0),(.86,.132,0),(.74,.110,0),(.62,.093,0)]
        b.tube([(x,y+dy,z) for z,q,dy in col], [q for z,q,dy in col], 14)
    return b.make("Wool", .017, smooth=14)

def tail():
    b = Blob()                                          # carried up, then falling
    b.tube([(0,.98,1.60),(0,1.12,1.70),(0,1.23,1.64),(0,1.27,1.48)], [.085,.095,.10,.075], 14)
    return b.make("Tail", .014, smooth=8)

def face():
    b = Blob(); B = lambda p, r: b.ball(H(*p), V(r)*K)
    B((0,.03,.02), (.205,.235,.215))                    # skull
    B((0,-.12,-.012), (.172,.20,.160))                  # brow, down to a narrow wedge
    B((0,-.235,-.055), (.130,.17,.118))
    B((0,-.300,-.080), (.107,.125,.095))                 # muzzle
    B((.040,-.350,-.092), (.074,.082,.075))             # split lip
    B((-.040,-.350,-.092), (.074,.082,.075))
    B((0,-.318,-.138), (.065,.082,.048))                # chin
    B((0,.03,-.15), (.150,.18,.16))                     # jaw, into the neck
    return b.make("Face", .012, smooth=18)

def legs():
    out = []
    for n,(x,y) in LEGS.items():
        b = Blob(); back = y > 0
        pts = [(x,y+(.06 if back else 0),.80),(x,y+(.075 if back else 0),.52),(x,y+(.045 if back else 0),.30),(x,y-.005,.12)]
        b.tube(pts, [.115,.092,.080,.092], 18)
        b.ball((x,y-.03,.10), (.097,.12,.078))
        leg = b.make("Leg"+n, .013, smooth=10)
        h = Blob()
        for sx in (-1,1): h.ball((x+sx*.043,y-.05,.055), (.061,.115,.062))
        h.ball((x,y-.018,.06), (.089,.105,.06))
        hoof = h.make("Hoof"+n, .010, smooth=5)
        for v in hoof.data.vertices: v.co.z = max(v.co.z, .0)
        out += [leg, hoof]
    return out

def ear(side):
    """A spoon with a round tip, cupped forward."""
    L, W, nu, nv = .68, .124, 44, 28
    def width(u):                                       # widest past the middle, then half an ellipse
        m = .56
        if u >= m: return W*math.sqrt(max(0, 1-((u-m)/(1-m))**2))+.003
        q = u/m; return W*(.56+.44*math.sin(q*math.pi/2)**1.3)+.003
    def bend(u, x, y): return V((x+side*(.135*math.sin(math.pi*u*.86)-.055*u*u), y+.03*u*u-.03*math.sin(math.pi*u), u*L))   # a banana: out, then back in
    def front(x, w): q = min(1, abs(x)/w); return -.40*w*math.sqrt(1-q*q)+.52*w*(1-q*q)
    rings = [.5-.5*math.cos(math.pi*i/nu) for i in range(nu+1)]
    def leaf(name, point, n, close):
        vs = [point(u, j) for u in rings for j in range(n)]; m = n if close else n-1
        fs = [[i*n+j, i*n+(j+1)%n, (i+1)*n+(j+1)%n, (i+1)*n+j] for i in range(nu) for j in range(m)]
        if close: fs += [list(range(n))[::-1], [nu*n+j for j in range(n)]]
        ob = mesh_obj(name, vs, fs); m = ob.modifiers.new("s","SUBSURF"); m.levels = 1; m.render_levels = 1
        return apply(ob)
    def outer(u, j):
        w = width(u); a = 2*math.pi*j/nv; x = math.cos(a)*w; y = math.sin(a)
        return bend(u, x, .46*w*y if y >= 0 else front(x, w))
    def inner(u, j):
        q = u; u = .10+.80*u; w = width(u); k = 1 if q < .56 else math.sqrt(max(0,1-((q-.56)/.44)**2))**.5
        x = (2*j/(nv-1)-1)*w*.72*max(.02,k); return bend(u, x, front(x, w)-.007)
    obs = [leaf("Ear"+("L" if side > 0 else "R"), outer, nv, True), leaf("EarIn"+("L" if side > 0 else "R"), inner, nv, False)]
    M = Matrix.Translation(H(side*.105,.06,.165)) @ Matrix.Rotation(side*.10,4,"Y") @ Matrix.Rotation(-side*.28,4,"Z")
    for o in obs: o.data.transform(M)
    return obs

def stroke(name, pts, r, onto, lift=.0, taper=.55):
    """A drawn line laid on the face: pts are (x, z), cast from the front."""
    tree = BVHTree.FromPolygons([v.co for v in onto.data.vertices],[p.vertices[:] for p in onto.data.polygons])
    b = Blob(); n = 40
    for i in range(n+1):
        t = i/n; p,_ = along([(x,0,z) for x,z in pts],[1]*len(pts), t)
        hit,no,_,_ = tree.ray_cast(V((p.x,-3,p.z)), V((0,1,0)))
        if hit is None: continue
        k = taper+(1-taper)*math.sin(math.pi*t)**.6 if taper < 1 else 1
        b.ball(hit+no*lift, r*k)
    return b.make(name, .0055, smooth=4)

def features(f):
    out = []; tree = BVHTree.FromPolygons([v.co for v in f.data.vertices],[p.vertices[:] for p in f.data.polygons])
    P = lambda pts: [(x*K, HEAD.z+z*K) for x,z in pts]
    for s in (-1,1):
        cx, cz, w, h = s*.112, .050, .043, .042
        pts = [(cx-w,cz-h*.55),(cx-w*.66,cz+h*.35),(cx,cz+h*.80),(cx+w*.66,cz+h*.35),(cx+w,cz-h*.55)]
        out.append(stroke("Eye"+("L" if s>0 else "R"), P(pts), .0165*K, f, taper=.8))
        for q,(lx,lz,ex,ez) in enumerate([(.86,.02,1.30,.30),(1.0,-.45,1.46,-.30)]):      # lashes, at the outer corner
            out.append(stroke(f"Lash{q}"+("L" if s>0 else "R"), P([(cx+s*w*lx,cz+h*lz),(cx+s*w*(lx+ex)/2,cz+h*((lz+ez)/2-.05)),(cx+s*w*ex,cz+h*ez)]), .0085*K, f, taper=.7))
    nz = -.060; b = Blob()
    for x,z,r in [(0,nz-.016,.022),(.018,nz,.020),(-.018,nz,.020),(.033,nz+.007,.015),(-.033,nz+.007,.015),(0,nz+.003,.019)]:
        hit,no,_,_ = tree.ray_cast(V((x*K,-3,HEAD.z+z*K)),V((0,1,0))); b.ball(hit, V((r,r*.72,r*.86))*K)
    out.append(b.make("Nose", .006, smooth=22))
    out.append(stroke("Lip", P([(0,nz-.022),(0,nz-.040),(0,nz-.056)]), .0088*K, f, taper=1))
    for s in (-1,1):
        out.append(stroke("Smile"+("L" if s>0 else "R"), P([(0,nz-.054),(s*.021,nz-.070),(s*.046,nz-.066),(s*.064,nz-.045)]), .0092*K, f, taper=.8))
    cheeks = [tree.ray_cast(V((s*.128*K,-3,HEAD.z-.030*K)),V((0,1,0)))[:2] for s in (-1,1)]
    return out, cheeks

def fuzz(ob, count, length, material, seed=1, away=None):
    """Short plush pile: a hair curve per random point of the surface."""
    rng = np.random.default_rng(seed); me = ob.data; me.calc_loop_triangles()
    n = len(me.vertices); co = np.empty(n*3); me.vertices.foreach_get("co",co); co = co.reshape(-1,3)
    no = np.empty(n*3); me.vertices.foreach_get("normal",no); no = no.reshape(-1,3)
    tri = np.empty(len(me.loop_triangles)*3,int); me.loop_triangles.foreach_get("vertices",tri); tri = tri.reshape(-1,3)
    a,b,c = (co[tri[:,i]] for i in range(3)); area = np.linalg.norm(np.cross(b-a,c-a),axis=1)
    t = rng.choice(len(tri), count, p=area/area.sum()); u,v = rng.random((2,count)); f = u+v > 1; u[f],v[f] = 1-u[f],1-v[f]
    w = np.stack([1-u-v,u,v],1)[:,:,None]; p = (co[tri[t]]*w).sum(1); d = (no[tri[t]]*w).sum(1)
    d /= np.linalg.norm(d,axis=1,keepdims=True)
    if away is not None:                                # leave the drawn features clear
        from mathutils.kdtree import KDTree
        kd = KDTree(len(away)); [kd.insert(q,i) for i,q in enumerate(away)]; kd.balance()
        keep = np.array([kd.find(q)[2] > .017 for q in p]); p, d = p[keep], d[keep]; count = len(p)
    lean = rng.normal(0,.42,(count,3))+np.array([0,.05,-.38]); lean -= (lean*d).sum(1,keepdims=True)*d
    L = length*rng.uniform(.55,1.15,(count,1)); k = 4
    pts = np.stack([p+d*L*x+lean*L*x*x*.9 for x in np.linspace(0,1,k)],1)
    cu = bpy.data.hair_curves.new(ob.name+"Fuzz"); cu.add_curves([k]*count)
    cu.points.foreach_set("position",pts.ravel()); rad = np.tile([.0021,.0018,.0012,.0003],count)
    cu.attributes.new("radius","FLOAT","POINT").data.foreach_set("value",rad) if "radius" not in cu.attributes else cu.attributes["radius"].data.foreach_set("value",rad)
    cu.materials.append(material); h = bpy.data.objects.new(cu.name,cu); bpy.context.collection.objects.link(h); return h

CLOTH = False
def smooth01(x): x = np.clip(x,0,1); return x*x*(3-2*x)

def coat(ob, count, length, material, locks=700, clump=.75, flow=(0,.25,-1), seed=3, thick=.0026):
    """Straight fibre that falls in locks. length(p, n) says how long it is where."""
    from mathutils.kdtree import KDTree
    rng = np.random.default_rng(seed); me = ob.data; me.calc_loop_triangles()
    n = len(me.vertices); co = np.empty(n*3); me.vertices.foreach_get("co",co); co = co.reshape(-1,3)
    no = np.empty(n*3); me.vertices.foreach_get("normal",no); no = no.reshape(-1,3)
    tri = np.empty(len(me.loop_triangles)*3,int); me.loop_triangles.foreach_get("vertices",tri); tri = tri.reshape(-1,3)
    a,b,c = (co[tri[:,i]] for i in range(3)); area = np.linalg.norm(np.cross(b-a,c-a),axis=1); prob = area/area.sum()
    def sample(m):
        t = rng.choice(len(tri), m, p=prob); u,v = rng.random((2,m)); f = u+v > 1; u[f],v[f] = 1-u[f],1-v[f]
        w = np.stack([1-u-v,u,v],1)[:,:,None]; p = (co[tri[t]]*w).sum(1); d = (no[tri[t]]*w).sum(1)
        return p, d/np.linalg.norm(d,axis=1,keepdims=True)
    def path(p, d, L, wob):
        """Off the skin, along the flow, then straight down."""
        side = np.sign(p[:,:1])*np.array([[1.,0,0]])*.55
        g = np.array(flow)+side*np.clip(d[:,2:],0,1)+wob
        t = g-(g*d).sum(1,keepdims=True)*d; t /= np.linalg.norm(t,axis=1,keepdims=True)+1e-6
        xs = np.linspace(0,1,7); out = []
        for x in xs: out.append(p+d*(.030*np.sin(min(1,x*1.6)*math.pi/2)+.10*L*x)+t*L*x+np.array([0,0,-1])*L*x*x*.22)
        return np.stack(out,1)
    lp, ld = sample(locks); lL = length(lp,ld)[:,None]*rng.uniform(.85,1.2,(locks,1)); lk = path(lp,ld,lL,rng.normal(0,.16,(locks,3)))
    kd = KDTree(locks); [kd.insert(q,i) for i,q in enumerate(lp)]; kd.balance()
    p, d = sample(count); L = length(p,d)[:,None]; keep = L[:,0] > .004; p,d,L = p[keep],d[keep],L[keep]; count = len(p)
    own = np.array([kd.find(q)[1] for q in p]); pts = path(p,d,L*rng.uniform(.75,1.1,(count,1)),rng.normal(0,.07,(count,3)))
    xs = np.linspace(0,1,7)[None,:,None]; pull = clump*smooth01(xs*1.05)*np.clip(L/.10,0,1)[:,None,:]
    pts = pts*(1-pull)+(lk[own]+(rng.normal(0,.010,(count,1,3))))*pull
    cu = bpy.data.hair_curves.new(ob.name+"Coat"); cu.add_curves([7]*count); cu.points.foreach_set("position",pts.ravel())
    rad = np.tile(thick*np.array([.8,1,1,.95,.8,.55,.12]),count)
    at = cu.attributes["radius"] if "radius" in cu.attributes else cu.attributes.new("radius","FLOAT","POINT"); at.data.foreach_set("value",rad)
    cu.materials.append(material); h = bpy.data.objects.new(cu.name,cu); bpy.context.collection.objects.link(h); return h

def head_length(p, n):
    """Only a mane down the nape and a little forelock: the face stays clean."""
    q = (p-np.array(HEAD))/K; y,z = q[:,1],q[:,2]
    back = smooth01((y-.045)/.12)
    return .072*back*smooth01((.30-z)/.1)

def body_length(p, n):
    """Long on the body, rump and trousers; short up the neck and down the legs."""
    x,y,z = p[:,0],p[:,1],p[:,2]
    neck = smooth01((z-1.62)/.75)*(y < -.20)
    L = .215*(1-neck)+.070*neck
    leg = smooth01((1.02-z)/.40); L = L*(1-leg)+.045*leg
    L *= 1-.45*smooth01((n[:,2]-.55)/.4)*(1-neck)       # shorter along the spine
    if CLOTH: L = np.where((y > -.115) & (y < .555) & (z > 1.12) & (neck < .05), np.minimum(L,.028), L)   # pressed under the blanket
    return L

# ------------------------------------------------------------- materials
def mat(name, color, rough=.6, sss=0., bump=None, ao=None, coat=0.):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; p = nt.nodes["Principled BSDF"]
    p.inputs["Base Color"].default_value = (*color,1); p.inputs["Roughness"].default_value = rough
    p.inputs["Subsurface Weight"].default_value = sss; p.inputs["Subsurface Radius"].default_value = (.10,.06,.05)
    p.inputs["Subsurface Scale"].default_value = .5; p.inputs["Coat Weight"].default_value = coat
    if ao:
        a = nt.nodes.new("ShaderNodeAmbientOcclusion"); a.inputs["Distance"].default_value = .16; a.samples = 8
        r = nt.nodes.new("ShaderNodeValToRGB"); r.color_ramp.elements[0].position = .25; r.color_ramp.elements[0].color = (*ao,1)
        r.color_ramp.elements[1].position = .85; r.color_ramp.elements[1].color = (*color,1)
        nt.links.new(a.outputs["AO"], r.inputs[0]); nt.links.new(r.outputs[0], p.inputs["Base Color"])
    if bump:
        t = nt.nodes.new("ShaderNodeTexNoise"); t.inputs["Scale"].default_value = bump[0]; t.inputs["Detail"].default_value = 5
        co = nt.nodes.new("ShaderNodeTexCoord"); b = nt.nodes.new("ShaderNodeBump"); b.inputs["Strength"].default_value = bump[1]; b.inputs["Distance"].default_value = .012
        nt.links.new(co.outputs["Object"], t.inputs["Vector"]); nt.links.new(t.outputs[0], b.inputs["Height"]); nt.links.new(b.outputs[0], p.inputs["Normal"])
    return m

def blanket(M):
    """A woven Andean cloth over the back, in LamaLama's colours."""
    w = bpy.data.objects["Wool"].data; tree = BVHTree.FromPolygons([v.co for v in w.vertices],[p.vertices[:] for p in w.polygons])
    ny, na = 90, 220; A = math.radians(112); vs = []; fs = []; cols = []
    violet,teal,pink,sun,cream = (.20,.06,.80),(.0,.46,.40),(.86,.10,.28),(.95,.50,.04),(.93,.88,.78)
    for i in range(ny+1):
        y = -.10+.64*i/ny
        for j in range(na+1):
            a = -A+2*A*j/na; d = V((math.sin(a),0,math.cos(a))); hit = tree.ray_cast(V((0,y,1.40))+d*2,-d)[0]
            p = hit+d*(.055+.030*math.sin(a)**2); u = abs(2*j/na-1); vs.append(p)
            tooth = abs(((i/ny*7)%1)*2-1)
            if u < .13: c = sun if abs(u/.13-tooth) < .32 else violet
            elif u < .17: c = cream
            elif u < .34: c = violet
            elif u < .38: c = sun
            elif u < .62: c = cream if (u-.38)/.24 < .28+.44*tooth and (u-.38)/.24 > .72-.44*(1-tooth)-.28 and abs((u-.50)/.12) < .22+.6*tooth else teal
            elif u < .66: c = sun
            elif u < .83: c = pink
            elif u < .87: c = cream
            else: c = violet
            cols.append((*c,1))
    for i in range(ny):
        for j in range(na): q = i*(na+1)+j; fs.append([q,q+1,q+na+2,q+na+1])
    ob = mesh_obj("Blanket",vs,fs); at = ob.data.color_attributes.new("c","FLOAT_COLOR","POINT"); at.data.foreach_set("color",np.array(cols).ravel())
    m = ob.modifiers.new("s","SMOOTH"); m.iterations = 25; m.factor = .5; m = ob.modifiers.new("t","SOLIDIFY"); m.thickness = .022; m.offset = 1
    apply(ob); mt = mat("Cloth",(1,1,1),.9,bump=(120,.5)); nt = mt.node_tree; c = nt.nodes.new("ShaderNodeVertexColor"); c.layer_name = "c"
    nt.links.new(c.outputs[0], nt.nodes["Principled BSDF"].inputs["Base Color"]); ob.data.materials.append(mt)
    rng = np.random.default_rng(5); pts = []                                      # tassels along both hems
    for e in (0,na):
        for i in range(0,ny+1,4):
            base = np.array(vs[i*(na+1)+e])
            for _ in range(46):
                o = rng.normal(0,.0075,3); tip = base+np.array([np.sign(base[0])*.012,0,-.105])+rng.normal(0,.007,3)
                pts += [base+o*.6+(tip-base)*x+o*(x*1.0) for x in (0,.33,.66,1)]
    cu = bpy.data.hair_curves.new("Fringe"); n = len(pts)//4; cu.add_curves([4]*n); cu.points.foreach_set("position",np.array(pts).ravel())
    cu.attributes.new("radius","FLOAT","POINT").data.foreach_set("value",np.full(n*4,.0030))
    cu.materials.append(mat("Fringe",sun,.8)); h = bpy.data.objects.new("Fringe",cu); bpy.context.collection.objects.link(h)

def llama(pile=0, cloth=False):
    global CLOTH; CLOTH = cloth
    M = dict(
        wool=mat("Wool",(.96,.93,.88),.95,0,(42,.3),(.80,.70,.66)),
        skin=mat("Skin",(.92,.84,.76),.62,.25,(90,.10)),
        pink=mat("Pink",(.86,.45,.43),.65,.2),
        dark=mat("Ink",(.014,.012,.017),.7),
        hoof=mat("Hoof",(.045,.036,.045),.42,coat=.2))
    parts = {}
    f = face(); feats, cheeks = features(f)
    groups = [("wool",[wool(), tail()]),("skin",[f]),("dark",feats)]
    for o in legs(): groups.append(("hoof" if o.name.startswith("Hoof") else "skin",[o]))
    for s in (-1,1):
        a, i = ear(s); groups += [("skin",[a]),("pink",[i])]
    # blush, painted into the skin around each cheek
    nt = M["skin"].node_tree
    M['dark'].node_tree.nodes['Principled BSDF'].inputs['Specular IOR Level'].default_value = .15
    for k, obs in groups:
        for o in obs: o.data.materials.clear(); o.data.materials.append(M[k])
    blush = M["skin"].copy(); blush.name = "FaceSkin"; f.data.materials[0] = blush; nt = blush.node_tree
    p = nt.nodes["Principled BSDF"]; geo = nt.nodes.new("ShaderNodeNewGeometry"); last = None
    for hit,_ in cheeks:
        d = nt.nodes.new("ShaderNodeVectorMath"); d.operation = "DISTANCE"; d.inputs[1].default_value = hit
        nt.links.new(geo.outputs["Position"], d.inputs[0])
        r = nt.nodes.new("ShaderNodeMapRange"); r.interpolation_type = "SMOOTHSTEP"
        r.inputs["From Min"].default_value = .015; r.inputs["From Max"].default_value = .105; r.inputs["To Min"].default_value = .75; r.inputs["To Max"].default_value = 0
        nt.links.new(d.outputs["Value"], r.inputs["Value"])
        if last: 
            a = nt.nodes.new("ShaderNodeMath"); a.operation = "ADD"; nt.links.new(last,a.inputs[0]); nt.links.new(r.outputs[0],a.inputs[1]); last = a.outputs[0]
        else: last = r.outputs[0]
    mix = nt.nodes.new("ShaderNodeMix"); mix.data_type = "RGBA"
    mix.inputs[6].default_value = (.92,.84,.76,1); mix.inputs[7].default_value = (.95,.36,.34,1)
    nt.links.new(last, mix.inputs[0]); nt.links.new(mix.outputs[2], p.inputs["Base Color"])
    if cloth: blanket(M)
    root = bpy.data.objects.new("Llama",None); bpy.context.collection.objects.link(root)
    if pile:
        hair = mat("Pile",(.955,.925,.88),.8); hp = hair.node_tree.nodes["Principled BSDF"]
        hp.inputs["Transmission Weight"].default_value = 0; hp.inputs["Emission Color"].default_value = (1,.95,.88,1); hp.inputs["Emission Strength"].default_value = .05
        coat(bpy.data.objects["Wool"], pile, body_length, hair, locks=2700, clump=.66)
        coat(f, int(pile*.16), head_length, hair, locks=300)
        coat(bpy.data.objects["Tail"], int(pile*.10), lambda p,n: np.full(len(p),.17), hair, locks=60, flow=(0,.35,-1))
        fuzz(f, int(pile*.30), .013, hair, away=[v.co for o in feats for v in o.data.vertices][::2])
        for o in list(bpy.data.objects):
            if o.name.startswith("Leg"): fuzz(o, int(pile*.03), .011, hair, away=[v.co for v in bpy.data.objects["Hoof"+o.name[3:]].data.vertices][::4])
            if o.name in ("EarL","EarR"): fuzz(o, int(pile*.03), .008, hair)
    for o in list(bpy.context.collection.objects):
        if o is not root: o.parent = root
    return root

def light(name, loc, size, power, color=(1,1,1), target=(0,0,1.8)):
    l = bpy.data.lights.new(name,"AREA"); l.size = size; l.energy = power; l.color = color
    o = bpy.data.objects.new(name,l); bpy.context.collection.objects.link(o); o.location = loc
    o.rotation_euler = (V(target)-V(loc)).to_track_quat("-Z","Y").to_euler(); return o

def stage(bg=(.36,.62,.56)):
    s = bpy.context.scene; w = bpy.data.worlds.new("W"); s.world = w; w.use_nodes = True
    w.node_tree.nodes["Background"].inputs[0].default_value = (.80,.88,.95,1); w.node_tree.nodes["Background"].inputs[1].default_value = .30
    light("Key",(-3.6,-3.6,5.0),1.9,300,(1,.93,.84)); light("Fill",(4.2,-3.4,2.2),3.5,55,(.80,.88,1)); light("Rim",(2.6,3.6,4.4),1.8,330,(1,.96,.90))
    # a floor that curves up into the backdrop
    n = 24; prof = [(-9,0),(5,0)]+[(5+3*math.sin(a),3-3*math.cos(a)) for a in np.linspace(0,math.pi/2,n)]+[(8,14)]
    vs = [(x,y,z) for y,z in prof for x in (-14,14)]; fs = [[2*i,2*i+1,2*i+3,2*i+2] for i in range(len(prof)-1)]
    f = mesh_obj("Backdrop",vs,fs); [setattr(p,"use_smooth",True) for p in f.data.polygons]; f.data.materials.append(mat("Backdrop",bg,.9)); return f

def camera(angle, dist=8.6, height=1.9, target=(0,.05,1.56), lens=62):
    s = bpy.context.scene
    if not s.camera:
        c = bpy.data.objects.new("Cam",bpy.data.cameras.new("Cam")); bpy.context.collection.objects.link(c); s.camera = c
    c = s.camera; a = math.radians(angle); t = V(target)
    c.location = t+V((math.sin(a)*dist,-math.cos(a)*dist,height-t.z)); c.data.lens = lens
    c.rotation_euler = (t-c.location).to_track_quat("-Z","Y").to_euler()

def render(path, w, h, samples=48):
    s = bpy.context.scene; s.render.engine = "CYCLES"; s.cycles.device = "CPU"; s.cycles.samples = samples
    s.cycles.use_denoising = True; s.cycles.denoiser = "OPENIMAGEDENOISE"; s.cycles.max_bounces = 10; s.cycles.diffuse_bounces = 8
    s.view_settings.view_transform = "AgX"; s.view_settings.look = "AgX - Medium High Contrast"
    s.render.resolution_x = w; s.render.resolution_y = h; s.render.filepath = path; bpy.ops.render.render(write_still=True)
