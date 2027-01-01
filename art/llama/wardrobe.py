"""What the llama can wear. Each item is built around the llama at rest, in
objects named after it, and follows the head or the neck when it moves."""
import math

import bpy
import numpy as np
from mathutils import Matrix
from mathutils import Vector as V
from mathutils.bvhtree import BVHTree

import build as B


def put(ob, material, smooth=True):
    ob.data.materials.clear(); ob.data.materials.append(material)
    for p in ob.data.polygons: p.use_smooth = smooth
    return ob


def sheet(name, point, nu, nv, closed=False, thick=0, subdivide=1):
    """A surface from point(u, v), both 0 to 1; `closed` joins it round in v."""
    m = nv if closed else nv+1
    vs = [point(i/nu, j/nv) for i in range(nu+1) for j in range(m)]
    fs = [[i*m+j, i*m+(j+1)%m, (i+1)*m+(j+1)%m, (i+1)*m+j] for i in range(nu) for j in range(nv)]
    ob = B.mesh_obj(name, vs, fs)
    if thick: a = ob.modifiers.new("t", "SOLIDIFY"); a.thickness = thick; a.offset = 0
    if subdivide: a = ob.modifiers.new("s", "SUBSURF"); a.levels = subdivide
    return B.apply(ob)


def paint(ob, color):
    """Colours each point from its place: color(co) gives r, g, b."""
    at = ob.data.color_attributes.new("c", "FLOAT_COLOR", "POINT")
    at.data.foreach_set("color", np.array([(*color(v.co), 1) for v in ob.data.vertices], np.float32).ravel()); return ob


def painted(name, rough=.85, bump=None):
    m = B.mat(name, (1,1,1), rough, bump=bump); nt = m.node_tree; c = nt.nodes.new("ShaderNodeVertexColor"); c.layer_name = "c"
    nt.links.new(c.outputs[0], nt.nodes["Principled BSDF"].inputs["Base Color"]); return m


def tube(name, pts, r, n=60, closed=False):
    b = B.Blob(); q = list(pts)
    if closed: q = q+[q[0]]
    for i in range(n+1): p, k = B.along(q, r if hasattr(r,"__len__") else [r]*len(q), i/n); b.ball(p, k)
    return b.make(name, min(r if not hasattr(r,"__len__") else min(r),1)*.42, smooth=4)

VIOLET, TEAL, PINK, SUN, CREAM = (.20,.06,.80),(.0,.46,.40),(.86,.10,.28),(.95,.50,.04),(.93,.88,.78)

# --------------------------------------------------------------- hats
def crown_at(lift=0, back=0, tilt=-.10):
    """The top of the head, between the ears."""
    return Matrix.Translation(B.H(0, -.010+back, .240+lift)) @ Matrix.Rotation(tilt,4,"X") @ Matrix.Scale(B.K,4)


def party_hat():
    M = crown_at(); R, L = .108, .285
    cone = sheet("HatCone", lambda u,v: V((math.cos(2*math.pi*v)*R*(1-u*.97), math.sin(2*math.pi*v)*R*(1-u*.97), u*L)), 90, 96, True, subdivide=0)
    def color(p):
        a = math.atan2(p.y,p.x)/(2*math.pi); k = (a*3+p.z/L*2.2)%1
        return VIOLET if k < .36 else SUN if k < .50 else PINK if k < .86 else CREAM
    paint(cone, color); cone.data.transform(M); put(cone, painted("PartyPaper",.45))
    b = B.Blob(); b.ball((0,0,L), .034)
    for d in B.fib(40): b.ball(V((0,0,L+.004))+d*.036, .013)
    pom = b.make("HatPom", .006, smooth=2); pom.data.transform(M); put(pom, B.mat("PomSun",SUN,.9))
    ring = B.Blob()
    for i in range(46):
        a = 2*math.pi*i/46; ring.ball((math.cos(a)*(R+.004),math.sin(a)*(R+.004),.004+.005*(i%2)), .014)
    frill = ring.make("HatFrill", .006, smooth=2); frill.data.transform(M); put(frill, B.mat("Frill",CREAM,.9))


def cowboy_hat():
    M = crown_at(lift=-.020, back=-.012, tilt=-.13) @ Matrix.Scale(1.42,4); straw, band = (.30,.13,.045), (.05,.022,.012)
    def brim(u, v):
        a = 2*math.pi*v; r = .088+u*.150; x = math.cos(a)*r*1.02; y = math.sin(a)*r*1.10
        return V((x*(1-.10*u*abs(math.cos(a))), y, .085*u**1.6*math.cos(a)**2-.035*u*math.sin(a)**2))
    b = sheet("HatBrim", brim, 14, 72, True, thick=.010)
    def crown(u, v):
        a = 2*math.pi*v; h = min(1,u/.72); top = max(0,(u-.72)/.28); r = (.098-.016*h)*(1-top)
        dent = .038*math.exp(-(math.cos(a)*r/.030)**2)*(1 if u > .6 else 0)*min(1,(u-.6)/.2) if u > .6 else 0
        return V((math.cos(a)*r*.94, math.sin(a)*r*1.16, .145*(1-(1-h)**1.7)+.012*math.sin(top*math.pi/2)-dent))
    c = sheet("HatCrown", crown, 40, 72, True)
    t = sheet("HatBand", lambda u,v: V((math.cos(2*math.pi*v)*.0995*.94, math.sin(2*math.pi*v)*.0995*1.16, .004+.030*u)), 3, 72, True, thick=.006)
    felt = B.mat("Felt",straw,.85,bump=(160,.25))
    for o,m in ((b,felt),(c,felt),(t,B.mat("Band",band,.5))): o.data.transform(M); put(o,m)
    s = B.Blob(); s.ball((0,-.121,.020), (.017,.008,.017)); star = s.make("HatStud",.003,smooth=2); star.data.transform(M); put(star,metal("Gold",(.90,.55,.12)))


def metal(name, color):
    m = B.mat(name, color, .25); m.node_tree.nodes["Principled BSDF"].inputs["Metallic"].default_value = 1; return m


def beanie():
    """A knitted cap over the top of the head; the ears come through it."""
    c, R = B.H(0,.030,.045), V((.318,.318,.258))*B.K
    T = Matrix.Rotation(-.20,3,"X")
    def cap(u, v):
        a = 2*math.pi*v; e = math.radians(18)+u*math.radians(72); rib = 1+.016*math.cos(30*a)*math.cos(e)
        return c+T@V((math.cos(a)*math.cos(e)*R.x*rib, math.sin(a)*math.cos(e)*R.y*rib, math.sin(e)*R.z*1.10))
    o = sheet("HatCap", cap, 40, 240, True, subdivide=0)
    def color(p): z = (T.transposed()@(V(p)-c)).z/R.z; return CREAM if .60 < z < .68 or .76 < z < .84 else SUN if .68 <= z <= .76 else TEAL
    put(paint(o, color), painted("Knit",.95,bump=(110,.6)))
    def cuff(u, v):
        a = 2*math.pi*v; e = math.radians(18); q = 2*math.pi*u; k = 1+.020*math.cos(30*a)
        r = 1.03+.045*math.cos(q); return c+T@V((math.cos(a)*math.cos(e)*R.x*r*k, math.sin(a)*math.cos(e)*R.y*r*k, math.sin(e)*R.z*1.10+.050*math.sin(q)*B.K*.75))
    f = sheet("HatCuff", cuff, 16, 240, True, subdivide=0); put(f, B.mat("KnitCuff",PINK,.95,bump=(110,.6)))
    b = B.Blob(); p = c+T@V((0,0,R.z*1.20)); b.ball(p,.075)
    for d in B.fib(90): b.ball(p+d*.080, .024)
    put(b.make("HatBall",.010,smooth=2), B.mat("KnitPom",CREAM,.95))

# ------------------------------------------------------------- glasses
def frame_shape(kind, n=64):
    out = []
    for i in range(n):
        a = 2*math.pi*i/n
        if kind == "heart":
            x = 16*math.sin(a)**3/17; y = (13*math.cos(a)-5*math.cos(2*a)-2*math.cos(3*a)-math.cos(4*a))/17+.08; out.append((x*.088,y*.082))
        else:
            c, s = math.cos(a), math.sin(a); sq = lambda q,e: math.copysign(abs(q)**e,q)
            x, y = sq(c,.62)*.074, sq(s,.62)*.052; out.append((x*(1+.12*y/.052), y+.010*x/.074))    # wider on top, up at the corners
    return out


def glasses(kind, rim, lens):
    f = bpy.data.objects["Face"]; tree = BVHTree.FromPolygons([v.co for v in f.data.vertices],[p.vertices[:] for p in f.data.polygons])
    K = B.K; corner = {}
    for s in (-1,1):                                        # flat against each eye, whichever way the face slopes there
        hit,no,_,_ = tree.ray_cast(V((s*B.EYE[0]*K,-3,B.HEAD.z+(B.EYE[1]+.004)*K)),V((0,1,0)))
        no = (no+V((0,-.55,0))).normalized(); x = no.cross(V((0,0,1))).normalized()*-1
        if x.x < 0: x = -x
        z = x.cross(-no).normalized(); z = z if z.z > 0 else -z
        M = Matrix.Translation(hit+no*.058) @ Matrix((x,-no,z)).transposed().to_4x4() @ Matrix.Scale(K*1.16,4)
        pts = [(x*(s if kind != "heart" else 1),z) for x,z in frame_shape(kind)]
        b = B.Blob()
        for i in range(len(pts)*3):
            x,z = B.along([V((x,0,z)) for x,z in pts+[pts[0]]],[1]*(len(pts)+1),i/(len(pts)*3))[0].xz; b.ball((x,0,z),.0115)
        o = b.make("GlassesRim"+("L" if s>0 else "R"),.0045,smooth=4); o.data.transform(M); put(o,rim)
        rings = 8; vs = [V((0,-.012,0))]+[V((x*k/rings,-.012*(1-(k/rings)**2),z*k/rings)) for k in range(1,rings+1) for x,z in pts]; n = len(pts)
        fs = [[0,1+j,1+(j+1)%n] for j in range(n)]+[[1+(k-1)*n+j,1+k*n+j,1+k*n+(j+1)%n,1+(k-1)*n+(j+1)%n] for k in range(1,rings) for j in range(n)]
        l = B.mesh_obj("GlassesLens"+("L" if s>0 else "R"),vs,fs); l.data.transform(M); put(l,lens)
        corner[s] = (M@V((-s*.066,0,.012)), M@V((s*.074,0,.020)))
        ear = B.H(s*.262,.080,.105); a = corner[s][1]
        put(tube("GlassesArm"+("L" if s>0 else "R"),[a,a.lerp(ear,.5)+V((s*.030,0,.004)),ear],.0125,40),rim)
    a, b = corner[-1][0], corner[1][0]; put(tube("GlassesBridge",[a,(a+b)/2+V((0,-.030,.030)),b],.0125,30),rim)


def sunglasses():
    ink = B.mat("Shades",(.012,.012,.016),.18,coat=.6); lens = B.mat("ShadeLens",(.010,.010,.020),.06,coat=1); glasses("way",ink,lens)


def heart_glasses():
    lens = B.mat("HeartLens",(.90,.05,.22),.08,coat=1); glasses("heart",B.mat("HeartRim",(.95,.16,.36),.25,coat=.6),lens)

# ---------------------------------------------------------------- neck
def ring_at(t, out):
    """A frame round the neck, `t` of the way up it."""
    p, r = B.along(B.NECK,B.NECK_R,t); q,_ = B.along(B.NECK,B.NECK_R,min(1,t+.03)); up = (q-p).normalized()
    side = V((1,0,0)); front = side.cross(up).normalized()
    if front.y > 0: front = -front
    return p, r+out, side, front, up


def scarf():
    knit = painted("Wool scarf",.95,bump=(110,.6)); stripe = lambda k: PINK if k%1 < .5 else CREAM if k%1 < .62 else VIOLET if k%1 < .88 else CREAM
    for i,(t,out,w,h) in enumerate(((.50,.165,.072,.120),(.62,.160,.068,.110))):
        p,r,side,front,up = ring_at(t,out)
        def loop(u, v, p=p, r=r, side=side, front=front, up=up, w=w, h=h, i=i):
            a = 2*math.pi*v; q = 2*math.pi*u; k = r+w*math.cos(q)
            return p+(side*math.cos(a)+front*math.sin(a))*k+up*(h*math.sin(q)+(.030 if i else -.025)*math.sin(a+.7))
        o = sheet(f"Scarf{i}",loop,22,160,True,subdivide=0); put(paint(o,lambda c,p=p,front=front,side=side: stripe(math.atan2((V(c)-p).dot(side),(V(c)-p).dot(front))/(2*math.pi)*9)),knit)
    p,r,side,front,up = ring_at(.50,.225)
    for i,(x,L,lean) in enumerate(((.10,.62,.10),(.215,.50,.16))):                     # the ends, hanging in front
        top = p+front*r*.97+side*x+up*.02
        def end(u, v, top=top, L=L, lean=lean, i=i):
            q = 2*math.pi*v; w = .088*(1-.10*math.sin(math.pi*u)); return top+side*(lean*u*u+math.cos(q)*w)+V((0,-.055*math.sin(math.pi*u*.8)-.02*i,-L*u))+front*(.026*math.sin(q))
        o = sheet(f"ScarfEnd{i}",end,60,24,True,subdivide=0); put(paint(o,lambda c,top=top: stripe((top.z-c[2])*5.2+.1)),knit)
        rng = np.random.default_rng(i); f = B.Blob(); base = end(1,.25)
        for j in range(9):
            q = top+side*(lean+(j/8*2-1)*.080)+V((0,-.055*math.sin(math.pi*.8)-.02*i,-L)); g = q+V((rng.normal(0,.008),-.006,-.085)); 
            for k in range(8): f.ball(q.lerp(g,k/7),.0085)
        put(f.make(f"ScarfFringe{i}",.006,smooth=2),B.mat(f"ScarfFringe{i}",CREAM,.95))


def bow_tie():
    p,r,side,front,up = ring_at(.76,.150); red, dot = (.72,.03,.07), CREAM
    band = sheet("BowBand",lambda u,v: p+(side*math.cos(2*math.pi*v)+front*math.sin(2*math.pi*v))*(r+.016*math.cos(2*math.pi*u))+up*.040*math.sin(2*math.pi*u),12,120,True,subdivide=0); put(band,B.mat("BowBand",red,.6))
    c = p+front*(r+.045); cloth = painted("Bow",.6)
    for s in (-1,1):
        def wing(u, v, s=s):
            q = 2*math.pi*v; w = .052+.120*u**.8; return c+side*s*(.030+.245*u-.018*u*u*math.cos(2*q))+up*(math.sin(q)*w*(1+.05*math.cos(3*q)))+front*(.050*math.cos(q)*(math.sin(math.pi*min(1,u*1.02))**.6+.12)-.040*u)
        o = sheet("BowWing"+("L" if s>0 else "R"),wing,40,72,True,subdivide=1)
        spots = [(x+.5*(j%2),j) for j in range(-3,4) for x in range(0,5)]
        def color(co, s=s):
            d = V(co)-c; x,z = d.dot(side)*s/.062,d.dot(up)/.052
            return dot if min((x-a)**2+(z-b)**2 for a,b in spots) < .060 else red
        put(paint(o,color),cloth)
    b = B.Blob(); b.ball(c+front*.020,.046); b.ball(c+front*.020+up*.022,.040); b.ball(c+front*.020-up*.022,.040); put(b.make("BowKnot",.007,smooth=8),B.mat("BowKnot",red,.6))


ITEMS = {"blanket": lambda: B.blanket(None), "party-hat": party_hat, "cowboy-hat": cowboy_hat, "beanie": beanie, "sunglasses": sunglasses, "heart-glasses": heart_glasses, "scarf": scarf, "bow-tie": bow_tie}
# What can stand in front of each: the rest of the llama is left out, which is quicker.
HEADWEAR = ("party-hat", "cowboy-hat", "beanie", "sunglasses", "heart-glasses")
