"""Boe's body: a cocker spaniel cut down, painted black and skinned to the bones play/bosses/boe.ts already poses.

  blender --background --python web/scripts/assets/build-boe-body.py -- --in mint_cocker-spaniel-dog.glb --out boe.glb [--poses dir]

Source: "Cocker Spaniel Dog", Mint (mint.gg), CC0 1.0, Master Asset Library file mint_cocker-spaniel-dog.glb.
Everything below works in three.js space (y up, nose toward +z). The bones carry no rotation at rest, as boe.ts expects.
"""
import json, math, struct, sys
import bpy, bmesh
import numpy as np
from mathutils import Vector, Matrix, Euler
from mathutils.bvhtree import BVHTree
from mathutils.geometry import barycentric_transform

argv = sys.argv[sys.argv.index("--") + 1:]
arg = lambda k, d=None: argv[argv.index("--" + k) + 1] if "--" + k in argv else d
F, FLOOR = 0.36, 0.8688  # source units to metres, and how far its paws are below its origin
KEEP = 0.5  # share of the source's triangles kept
T = lambda v: Vector((v[0], v[2], -v[1]))  # Blender to three

# joints, in the source's own units: name, parent, x, y, z
J = [("root", None, 0, -FLOOR, 0), ("body", "root", 0, .02, 0), ("chest", "body", 0, .04, .30), ("hips", "body", 0, .06, -.36),
     ("neck", "chest", 0, .16, .37), ("head", "neck", 0, .47, .46), ("jaw", "head", 0, .43, .63),
     ("earL", "head", .20, .69, .50), ("earR", "head", -.20, .69, .50),
     ("wingL", "chest", .10, .25, .22), ("wingL2", "wingL", .88, .25, .22), ("wingR", "chest", -.10, .25, .22), ("wingR2", "wingR", -.88, .25, .22),
     ("tail", "hips", 0, .08, -.60), ("tail2", "tail", 0, .05, -.76)]
for s, k in (("L", 1), ("R", -1)):
    J += [("fu" + s, "chest", k * .17, -.17, .32), ("fl" + s, "fu" + s, k * .18, -.46, .30), ("fp" + s, "fl" + s, k * .19, -.73, .37),
          ("hu" + s, "hips", k * .16, -.12, -.40), ("hl" + s, "hu" + s, k * .18, -.40, -.42), ("hp" + s, "hl" + s, k * .18, -.60, -.63)]
NAMES = [j[0] for j in J]
POS = {j[0]: Vector(j[2:]) for j in J}
# what each bone moves: capsules (from, to, radius) in the source's units
CAPS = {"body": [((0, 0, .12), (0, .02, -.16), .20)], "chest": [((0, .02, .30), (0, -.10, .36), .22)], "hips": [((0, .06, -.36), (0, .04, -.50), .19)],
        "neck": [((0, .16, .37), (0, .42, .42), .15)], "head": [((0, .62, .50), (0, .56, .62), .22), ((0, .56, .7), (0, .52, .88), .10)],
        "tail": [((0, .08, -.62), (0, .06, -.74), .06)], "tail2": [((0, .05, -.78), (0, .03, -.94), .06)]}
for s, k in (("L", 1), ("R", -1)):
    CAPS |= {"ear" + s: [((k * .25, .62, .50), (k * .29, .10, .52), .07)], "fu" + s: [((k * .18, -.18, .32), (k * .18, -.42, .30), .09)],
             "fl" + s: [((k * .18, -.48, .30), (k * .19, -.68, .36), .065)], "fp" + s: [((k * .19, -.78, .36), (k * .19, -.81, .46), .07)],
             "hu" + s: [((k * .15, -.10, -.42), (k * .18, -.38, -.42), .12)], "hl" + s: [((k * .18, -.42, -.46), (k * .18, -.56, -.60), .07)],
             "hp" + s: [((k * .18, -.63, -.64), (k * .18, -.80, -.58), .06), ((k * .18, -.81, -.58), (k * .18, -.82, -.48), .06)]}

srgb = lambda h: np.array([((c / 12.92) if c <= .04045 else ((c + .055) / 1.055) ** 2.4) for c in ((h >> 16 & 255) / 255, (h >> 8 & 255) / 255, (h & 255) / 255)])
DEEP, COAT, SHEEN = srgb(0x120f15), srgb(0x2e2932), srgb(0x746a7c)
GREY, NOSE, GUM, TONGUE, TOOTH = srgb(0x6b646a), srgb(0x0d0b0c), srgb(0x32100f), srgb(0xb0525a), srgb(0xd8cdb4)

# ------------------------------------------------------------------ the source
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=arg("in"))
src = next(o for o in bpy.data.objects if o.type == "MESH")
bm = bmesh.new(); bm.from_mesh(src.data); bm.transform(src.matrix_world)
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
bmesh.ops.triangulate(bm, faces=bm.faces)
bm.verts.ensure_lookup_table(); bm.faces.ensure_lookup_table(); bm.normal_update()
hv = [v.co.copy() for v in bm.verts]; hn = [v.normal.copy() for v in bm.verts]; hf = [[v.index for v in f.verts] for f in bm.faces]
uvl = bm.loops.layers.uv.active; huv = [[l[uvl].uv.copy() for l in f.loops] for f in bm.faces]
bvh = BVHTree.FromPolygons(hv, hf)
img = max((i for i in bpy.data.images if i.size[0]), key=lambda i: "diffuse" in i.name.lower() or "Image_0" in i.name)
W, H = img.size; px = np.array(img.pixels[:], dtype=np.float32).reshape(H, W, 4)[..., :3]

def sample(co):
    """The source surface nearest a point: its smooth normal and its painted lightness."""
    p, _, i, _ = bvh.find_nearest(co)
    a, b, c = (hv[k] for k in hf[i])
    n = barycentric_transform(p, a, b, c, *(hn[k] for k in hf[i])).normalized()
    u = barycentric_transform(p, a, b, c, *(Vector((*q, 0)) for q in huv[i]))
    return n, float(px[int(u.y % 1 * (H - 1)), int(u.x % 1 * (W - 1))] @ (.3, .6, .1))

# fewer triangles, except about the face
me = bpy.data.meshes.new("low"); bm.to_mesh(me); low = bpy.data.objects.new("low", me); bpy.context.scene.collection.objects.link(low)
g = low.vertex_groups.new(name="face")
for v in me.vertices:
    face = -v.co.y > .55 and abs(v.co.x) < .19 and v.co.z > .33
    g.add([v.index], .15 if face else 1, "REPLACE")
m = low.modifiers.new("d", "DECIMATE"); m.ratio = KEEP; m.vertex_group = "face"; m.vertex_group_factor = 1
bpy.context.view_layer.update()
bm.free(); bm = bmesh.new(); bm.from_mesh(low.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh())

# ------------------------------------------------------------------ the mouth: cut along the lips, both halves closed with gum
lip0, lip1 = Vector((0, -.90, .468)), Vector((0, -.66, .405))
lip_n = (lip1 - lip0).cross(Vector((1, 0, 0))).normalized()
if lip_n.z < 0: lip_n.negate()
mouth = lambda c: -c.y > .66 and abs(c.x) < .165 and .33 < c.z < .56
fs = [f for f in bm.faces if all(mouth(v.co) for v in f.verts)]
geom = fs + list({e for f in fs for e in f.edges}) + list({v for f in fs for v in f.verts})
cut = bmesh.ops.bisect_plane(bm, geom=geom, plane_co=lip0, plane_no=lip_n, dist=1e-5)["geom_cut"]
edges = [e for e in cut if isinstance(e, bmesh.types.BMEdge)]
bmesh.ops.split_edges(bm, edges=edges)
bm.verts.ensure_lookup_table()
jaw_v = set()
gum_faces = []
side = lambda v: (v.co - lip0).dot(lip_n)
rim = [e for e in bm.edges if e.is_boundary and all(abs(side(v)) < 1e-4 and mouth(v.co + Vector((0, -.005, 0))) for v in e.verts)]
for up in (True, False):
    es = [e for e in rim if (sum((f.calc_center_median() - lip0).dot(lip_n) for f in e.link_faces) > 0) == up]
    vs = list({v for e in es for v in e.verts})
    # a fan from a point set back and into the half, so an open mouth has depth
    c = bm.verts.new(Vector((0, -.76, lip0.z - .037 + (.035 if up else -.02))))
    for e in es:
        gum_faces.append((up, [c.co.copy(), e.verts[0].co.copy(), e.verts[1].co.copy()]))
    bm.verts.remove(c)
bmesh.ops.triangulate(bm, faces=bm.faces)
bm.verts.index_update()

V, N, C, TRI, WT = [], [], [], [], []
bone = {n: i for i, n in enumerate(NAMES)}
rigid = lambda n: np.eye(len(NAMES))[bone[n]]

def sdf(p, cap):
    a, b, r = Vector(cap[0]), Vector(cap[1]), cap[2]
    ab = b - a; t = max(0, min(1, (p - a).dot(ab) / max(ab.length_squared, 1e-9)))
    return (p - a - ab * t).length - r

def noise(p, s):
    from mathutils import noise as nz
    return nz.noise(Vector((p[0] * s[0], p[1] * s[1], p[2] * s[2])))

faces = [[v.index for v in f.verts] for f in bm.faces]
co = [T(v.co) for v in bm.verts]
lowjaw = np.zeros(len(co))
for v in bm.verts:
    p = v.co
    z = -p.y
    if abs(p.x) < .168 and z > .60 and p.z < .50:
        below = side(v) < -1e-4 or (abs(side(v)) <= 1e-4 and all(((f.calc_center_median() - lip0).dot(lip_n) < 0) for f in v.link_faces))
        if below: lowjaw[v.index] = min(1, max(0, (z - .60) / .07)) * min(1, max(0, (p.z - .33) / .04))
wt = np.zeros((len(co), len(NAMES)))
for i, p in enumerate(co):
    d = {n: min(sdf(p, c) for c in cs) for n, cs in CAPS.items()}
    # an ear is only what hangs outside the skull
    if abs(p.x) < .19 or p.y > .70 or not .36 < p.z < .70: d["earL"] = d["earR"] = 9
    for n in d:
        if n[-1] in "LR" and (p.x > 0) != (n[-1] == "L"): d[n] = 9
    lo = min(d.values())
    for n, x in d.items(): wt[i, bone[n]] = math.exp(-(x - lo) / .028)
wt /= wt.sum(1, keepdims=True)
# soften along the surface only, so an ear never drags the shoulder it rests on
nb = [[] for _ in co]
for f in faces:
    for a, b in ((0, 1), (1, 2), (2, 0)): nb[f[a]].append(f[b]); nb[f[b]].append(f[a])
for _ in range(6): wt = np.array([.5 * wt[i] + .5 * wt[n].mean(0) if n else wt[i] for i, n in enumerate(nb)])
wt *= (1 - lowjaw)[:, None]; wt[:, bone["jaw"]] += lowjaw

for i, v in enumerate(bm.verts):
    n, lum = sample(v.co)
    p = co[i]
    t = min(1, max(0, (lum - .42) / .38))
    fur = noise(p, (75, 28, 13)) * .35 + noise(p, (150, 60, 30)) * .3
    c = DEEP * (1 - t) + COAT * t
    lit = max(0, T(n).y) ** 2 * .5 + max(0, fur) * .6
    c = c * (1 - min(.8, lit)) + SHEEN * min(.8, lit)
    c = c * (1 + fur * .7)
    # an old dog's muzzle, and the soft marks over the eyes
    grey = max(0, 1 - ((p - Vector((0, .42, .82))).length / .15)) * .55 + sum(max(0, 1 - (p - Vector((k * .10, .755, .69))).length / .05) for k in (1, -1)) * .5
    c = c * (1 - grey) + GREY * grey
    if p.z > .845 and lum < .40: c = NOSE
    if p.y < -.76: c = c * .75
    V.append(p); N.append(T(n)); C.append(np.clip(c, 0, 1)); WT.append(wt[i])
TRI += faces

def add(verts, tris, colour, weights, smooth=True):
    b = len(V)
    nn = [Vector() for _ in verts]
    for t in tris:
        q = (verts[t[1]] - verts[t[0]]).cross(verts[t[2]] - verts[t[0]])
        for k in t: nn[k] += q
    for i, p in enumerate(verts):
        V.append(p); N.append(nn[i].normalized() if nn[i].length else Vector((0, 1, 0)))
        C.append(colour(p) if callable(colour) else colour); WT.append(weights(p) if callable(weights) else weights)
    TRI.extend([[k + b for k in t] for t in tris])

for up, tri in gum_faces:
    q = [T(p) for p in tri]
    n = (q[1] - q[0]).cross(q[2] - q[0])
    if (n.y < 0) != up: q = [q[0], q[2], q[1]]
    add(q, [[0, 1, 2]], GUM, rigid("head" if up else "jaw"))

def ball(c, r, seg=10, rings=7):
    vs, ts = [], []
    for j in range(rings + 1):
        for i in range(seg):
            a, b = i / seg * 2 * math.pi, j / rings * math.pi
            vs.append(Vector((c[0] + r[0] * math.sin(b) * math.cos(a), c[1] + r[1] * math.cos(b), c[2] + r[2] * math.sin(b) * math.sin(a))))
    for j in range(rings):
        for i in range(seg):
            a, b, d, e = j * seg + i, j * seg + (i + 1) % seg, (j + 1) * seg + i, (j + 1) * seg + (i + 1) % seg
            if j: ts.append([a, b, d])
            if j < rings - 1: ts.append([b, e, d])
    return vs, ts

# ------------------------------------------------------------------ feathering: tapered locks lying down and back along the coat
import random
rnd = random.Random(5)
spots = []
for f in bm.faces:
    c, n = T(f.calc_center_median()), T(f.normal)
    ax = abs(c.x)
    if ax > .19 and .0 < c.y < .42 and .36 < c.z < .70: k, ln, lean = 1.0, .11, (0, -1, -.05)
    elif ax < .20 and c.z > .36 and -.34 < c.y < .12 and n.z > .2: k, ln, lean = 1.0, .12, (0, -1, .12)
    elif ax < .17 and abs(c.z) < .30 and n.y < -.45 and c.y < -.12: k, ln, lean = 1.0, .13, (0, -1, -.35)
    elif -.70 < c.y < -.22 and n.z < -.25 and .12 < c.z < .40: k, ln, lean = 1.0, .11, (0, -.9, -.6)
    elif -.55 < c.y < .0 and n.z < -.25 and c.z < -.42: k, ln, lean = 1.0, .11, (0, -.95, -.5)
    elif c.z < -.66 and n.y < .3: k, ln, lean = 1.0, .10, (0, -.7, -.8)
    else: continue
    spots.append((f.calc_area() * k, c, n, ln, Vector(lean), f.verts[0].index))
total = sum(q[0] for q in spots)
for _ in range(430):
    t = rnd.random() * total
    for q in spots:
        t -= q[0]
        if t <= 0: break
    _, c, n, ln, lean, vi = q
    d = (lean.normalized() + n * .28 + Vector((rnd.uniform(-.2, .2), 0, rnd.uniform(-.2, .2)))).normalized()
    side_ = d.cross(n)
    if side_.length < .1: continue
    side_.normalize(); ln *= rnd.uniform(.65, 1.25); wd = ln * rnd.uniform(.13, .2)
    a = c - n * .012 - d * ln * .25; b = c + n * .022 + d * ln * .45; tip = c + n * .004 + d * ln
    vs = [a - side_ * wd, a + side_ * wd, b - side_ * wd * .8, b + side_ * wd * .8, tip, b + n * .014]
    shade = rnd.uniform(.55, 1.5)
    first = len(V)
    add(vs, [[0, 1, 5], [0, 5, 2], [1, 3, 5], [2, 5, 4], [5, 3, 4]], lambda p, tip=tip, shade=shade: COAT * shade * (.6 if (p - tip).length > .5 * ln else 1.25), wt[vi])
    for i in range(first, len(V)): N[i] = (n * .8 + N[i] * (1 if N[i].dot(n) > 0 else -1) * .35).normalized()
add(*ball((0, .424, .755), (.055, .014, .085)), TONGUE, rigid("jaw"))
for k in (1, -1):
    for y0, dy, z, who in ((.436, -.040, .835, "head"), (.442, .034, .80, "jaw")):
        x = k * (.050 if who == "head" else .058)
        b = [Vector((x + .011 * math.cos(a), y0, z + .011 * math.sin(a))) for a in (0, 2.1, 4.2)] + [Vector((x, y0 + dy, z))]
        add(b, [[0, 1, 3], [1, 2, 3], [2, 0, 3]] if dy < 0 else [[1, 0, 3], [2, 1, 3], [0, 2, 3]], TOOTH, rigid(who))
    # the eye: warm brown, wet, with one catch of light
    p, n, _, _ = bvh.find_nearest(Vector((k * .119, -.713, .684)))
    e, out = T(p), T(n)
    iris = lambda q, e=e, out=out: srgb(0x0a0607) if (q - e).normalized().dot(out) > .86 else srgb(0x5a2f12)
    add(*ball(e - out * .010, (.026, .027, .026), 12, 8), iris, rigid("head"))
    add(*ball(e + out * .016 + Vector((0, .011, 0)), (.0055, .0055, .0055), 5, 4), srgb(0xf4ece0), rigid("head"))

# ------------------------------------------------------------------ the ear-wings: leather over four long fingers
for s, k in (("L", 1), ("R", -1)):
    X = lambda x, z, y=0: Vector((k * (.10 + x), .25 + y, .22 + z))
    elbow = (.78, .22)
    # leading edge out to the elbow, then the fingers; the trailing edge is scalloped between their tips
    tips = [(1.70, -.02), (1.42, -.38), (1.00, -.56), (.56, -.52), (.0, -.20)]
    edge = []
    for a, b in zip(tips, tips[1:]):
        for t in np.linspace(0, 1, 5)[:-1]:
            sag = math.sin(t * math.pi) * .12
            edge.append((a[0] + (b[0] - a[0]) * t + (elbow[0] - (a[0] + b[0]) / 2) * sag, a[1] + (b[1] - a[1]) * t + (elbow[1] - (a[1] + b[1]) / 2) * sag))
    edge.append(tips[-1])
    ring = [(0, .10), elbow]
    belong = lambda p: (rigid("wing" + s) * (1 - min(1, max(0, (abs(p.x) - .82) / .12))) + rigid(f"wing{s}2") * min(1, max(0, (abs(p.x) - .82) / .12)))
    hide = lambda p: srgb(0x6a1c17) * (.75 + .5 * noise(p, (9, 3, 9))) * (1.25 - .45 * min(1, abs(p.z - .30) / .7))
    for face in (1, -1):
        rows = 4
        vs = []
        for e in edge:
            for r in range(rows + 1):
                t = r / rows
                a = elbow if e[0] > .5 else (0 + (elbow[0]) * min(1, e[0] / .56 + .02), .10 + .12 * min(1, e[0] / .56 + .02))
                x, z = a[0] + (e[0] - a[0]) * t, a[1] + (e[1] - a[1]) * t
                vs.append(X(x, z, face * .004 - math.sin(t * math.pi) * .035))
        ts = []
        for i in range(len(edge) - 1):
            for r in range(rows):
                q = [i * (rows + 1) + r, i * (rows + 1) + r + 1, (i + 1) * (rows + 1) + r + 1, (i + 1) * (rows + 1) + r]
                for t in ([q[0], q[1], q[2]], [q[0], q[2], q[3]]):
                    n = (vs[t[1]] - vs[t[0]]).cross(vs[t[2]] - vs[t[0]])
                    if n.length > 1e-9: ts.append(t if (n.y > 0) == (face > 0) else t[::-1])
        add(vs, ts, hide, belong)
    for a, b, r0, r1 in [((0, .04), elbow, .034, .026)] + [(elbow, t, .022, .006) for t in tips[:4]] + [((.80, .20), (.86, .36), .018, .002)]:
        p, q = X(*a), X(*b); d = (q - p).normalized(); u = d.cross(Vector((0, 1, 0))).normalized(); w = u.cross(d)
        vs = [c + (u * math.cos(t) + w * math.sin(t)) * r for c, r in ((p, r0), ((p + q) / 2, (r0 + r1) / 2), (q, r1)) for t in (0, 1.2566, 2.5133, 3.7699, 5.0265)]
        ts = [t for h in (0, 5) for i in range(5) for t in ([h + i, h + (i + 1) % 5, h + 5 + i], [h + (i + 1) % 5, h + 5 + (i + 1) % 5, h + 5 + i])]
        c0 = (vs[ts[0][1]] - vs[ts[0][0]]).cross(vs[ts[0][2]] - vs[ts[0][0]])
        if c0.dot(vs[ts[0][0]] - p) < 0: ts = [t[::-1] for t in ts]
        add(vs, ts, srgb(0x241012), belong)

# ------------------------------------------------------------------ metres, four weights a vertex, and the file
M = lambda p: Vector((p[0] * F, (p[1] + FLOOR) * F, p[2] * F))
V = np.array([M(p) for p in V], np.float32); N = np.array(N, np.float32); C = np.array(C, np.float32); TRI = np.array(TRI, np.uint32); WT = np.array(WT)
order = np.argsort(-WT, 1)[:, :4]; w4 = np.take_along_axis(WT, order, 1); w4[w4 < .02] = 0; w4 = (w4 / w4.sum(1, keepdims=True)).astype(np.float32)
order[w4 == 0] = 0
BONES = {n: M(POS[n]) for n in NAMES}

buf, views, acc = bytearray(), [], []
def put(a, comp, kind, **x):
    while len(buf) % 4: buf.append(0)
    views.append({"buffer": 0, "byteOffset": len(buf), "byteLength": a.nbytes}); buf.extend(a.tobytes())
    acc.append({"bufferView": len(views) - 1, "componentType": comp, "count": len(a), "type": kind, **x}); return len(acc) - 1
prim = {"attributes": {"POSITION": put(V, 5126, "VEC3", min=V.min(0).tolist(), max=V.max(0).tolist()), "NORMAL": put(N, 5126, "VEC3"), "COLOR_0": put(C, 5126, "VEC3"),
                       "JOINTS_0": put(order.astype(np.uint16), 5123, "VEC4"), "WEIGHTS_0": put(w4, 5126, "VEC4")}, "indices": put(TRI.reshape(-1), 5125, "SCALAR"), "material": 0}
ib = np.array([[1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, *(-BONES[n]), 1] for n in NAMES], np.float32)
nodes = [{"name": n, "translation": list(BONES[n] - (BONES[p] if p else Vector())), **({"children": ch} if (ch := [i for i, j in enumerate(J) if j[1] == n]) else {})} for n, p, *_ in J]
nodes.append({"name": "boe_body", "mesh": 0, "skin": 0})
doc = {"asset": {"version": "2.0", "generator": "web/scripts/assets/build-boe-body.py", "copyright": "Cocker Spaniel Dog by Mint (mint.gg), CC0 1.0; reworked for Veyrmarch"},
       "scene": 0, "scenes": [{"nodes": [0, len(nodes) - 1]}], "nodes": nodes, "meshes": [{"name": "boe_body", "primitives": [prim]}],
       "skins": [{"joints": list(range(len(NAMES))), "skeleton": 0, "inverseBindMatrices": put(ib, 5126, "MAT4")}],
       "materials": [{"name": "boe_coat", "pbrMetallicRoughness": {"metallicFactor": 0, "roughnessFactor": .85}}], "accessors": acc, "bufferViews": views}
while len(buf) % 4: buf.append(0)
doc["buffers"] = [{"byteLength": len(buf)}]
js = json.dumps(doc, separators=(",", ":")).encode(); js += b" " * (-len(js) % 4)
with open(arg("out"), "wb") as fh:
    fh.write(struct.pack("<4sII", b"glTF", 2, 28 + len(js) + len(buf)) + struct.pack("<I4s", len(js), b"JSON") + js + struct.pack("<I4s", len(buf), b"BIN\0") + bytes(buf))
print(json.dumps({"out": arg("out"), "triangles": len(TRI), "vertices": len(V), "size": (V.max(0) - V.min(0)).round(3).tolist(), "gum": len(gum_faces)}))

# the neck, where his collar sits: half width and depth front and back of the bone, in metres
ring = [p for p, w in zip(co, wt) if abs((p - Vector((0, .27, .40))).dot(Vector((0, .97, .24)))) < .03 and abs(p.x) < .20 and w[bone["earL"]] + w[bone["earR"]] < .3]
print("collar", [round(F * v, 4) for v in (max(abs(p.x) for p in ring), min(p.z for p in ring) - POS["neck"].z, max(p.z for p in ring) - POS["neck"].z)], "above the bone", round(F * (.27 - POS["neck"].y), 4))

# ------------------------------------------------------------------ how it moves: a few of boe.ts's poses, on a contact sheet
if arg("poses"):
    POSES = {"stand": {}, "sit": dict(body=(-.55, 0, 0), fu=.55, neck=(-.25, 0, 0), head=(.45, 0, 0), hu=-.95, hl=1.9, hp=-.4, drop=-.07),
             "run": dict(neck=(.05, 0, 0), jaw=(.18, 0, 0), ear=.5, fuL=-.8, fuR=-.6, huL=.7, huR=.5, flL=.3, hlR=-.5),
             "bite": dict(neck=(.4, 0, 0), head=(.3, 0, 0), jaw=(.75, 0, 0), body=(.12, 0, 0)), "lie": dict(fu=-1.45, fl=.1, hu=-1.25, hl=2.3, hp=-.9, drop=-.19),
             "fly": dict(body=(-.08, 0, 0), fu=-.9, fl=1.5, hu=.9, hl=-1.4, ear=.6, wing=.45, open=1), "crouch": dict(body=(.3, 0, 0), fu=-.75, fl=.45, hu=.15, head=(-.35, 0, 0), jaw=(.4, 0, 0), drop=-.04)}
    sc = bpy.context.scene
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    sc.render.engine = "CYCLES"; sc.cycles.samples = 10; sc.cycles.use_denoising = False; sc.render.threads_mode = "FIXED"; sc.render.threads = 3
    sc.render.resolution_x, sc.render.resolution_y = 1500, 1150; sc.view_settings.view_transform = "Standard"
    w = bpy.data.worlds.new("w"); sc.world = w; w.use_nodes = True; w.node_tree.nodes["Background"].inputs[0].default_value = (.35, .34, .42, 1)
    sun = bpy.data.lights.new("s", "SUN"); sun.energy = 4; sun.color = (1, .85, .65); so = bpy.data.objects.new("s", sun); so.rotation_euler = (.7, .1, .7); sc.collection.objects.link(so)
    mat = bpy.data.materials.new("m"); mat.use_nodes = True; vc = mat.node_tree.nodes.new("ShaderNodeVertexColor"); vc.layer_name = "Col"
    mat.node_tree.links.new(vc.outputs[0], mat.node_tree.nodes["Principled BSDF"].inputs[0]); mat.node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = .8
    shots = [("stand", .6), ("stand", 1.57), ("sit", .7), ("run", 1.2), ("bite", .9), ("lie", .8), ("fly", .5), ("crouch", 1.2), ("bite", .15)]
    for i, (name, yaw) in enumerate(shots):
        P = POSES[name]; world = {}
        for n, p, *_ in J:
            r = P.get(n, P.get(n[:-1], (0, 0, 0))) if n[-1] in "LR" else P.get(n, (0, 0, 0))
            r = r if isinstance(r, tuple) else (r, 0, 0)
            sgn = 1 if n.endswith("L") or n.endswith("L2") else -1
            if n.startswith("wing"): r = (0, 0, P.get("wing", 0) * sgn)
            off = BONES[n] - (BONES[p] if p else Vector()) + (Vector((0, P.get("drop", 0), 0)) if n == "body" else Vector())
            sca = .001 if n in ("wingL", "wingR") and not P.get("open") else 1
            world[n] = (world[p] if p else Matrix()) @ Matrix.Translation(off) @ Euler(r, "ZYX").to_matrix().to_4x4() @ Matrix.Scale(sca, 4)
        mats = np.array([np.array(world[n] @ Matrix.Translation(-BONES[n])) for n in NAMES])
        hom = np.c_[V, np.ones(len(V))]
        out = np.einsum("vkij,vj->vki", mats[order], hom)[..., :3]; out = (out * w4[..., None]).sum(1)
        me = bpy.data.meshes.new(name); me.from_pydata([(x, -z, y) for x, y, z in out], [], TRI.tolist()); me.materials.append(mat)
        col = me.color_attributes.new("Col", "FLOAT_COLOR", "POINT"); col.data.foreach_set("color", np.c_[C, np.ones(len(C))].astype(np.float32).ravel())
        me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
        o = bpy.data.objects.new(name, me); o.location = ((i % 3) * 1.15, 0, -(i // 3) * .95); o.rotation_euler = (0, 0, yaw); sc.collection.objects.link(o)
    cam = bpy.data.cameras.new("c"); cam.type = "ORTHO"; cam.ortho_scale = 3.6; c = bpy.data.objects.new("c", cam); sc.collection.objects.link(c); sc.camera = c
    c.location = (1.15, -8, -.65 + 1.2); c.rotation_euler = (math.pi / 2 - .15, 0, 0)
    sc.render.filepath = arg("poses"); bpy.ops.render.render(write_still=True)
