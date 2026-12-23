"""Fitted iron cuirass for the hero. Writes web/src/game/engine/iron-cuirass.data.ts.

  blender -b --factory-startup -P tools/asset-pipeline/iron-cuirass.py -- <out.data.ts> [preview.json]

Sizes are in the armour bone's own frame (x side, y up, z front), measured off the hero's torso.
Original geometry; no third-party source.
"""
import bpy, bmesh, json, math, sys

args = sys.argv[sys.argv.index("--") + 1:]
bpy.ops.wm.read_factory_settings(use_empty=True)
PARTS = []  # (bone, paint, bmesh)

def lerp_table(table, y):
    if y <= table[0][0]: return table[0][1:]
    for a, b in zip(table, table[1:]):
        if y <= b[0]:
            f = (y - a[0]) / (b[0] - a[0])
            return [p + f * (q - p) for p, q in zip(a[1:], b[1:])]
    return table[-1][1:]

# y, half width, front depth, back depth
TORSO = [(-0.20, .140, .133, .138), (-0.13, .132, .131, .134), (-0.05, .146, .126, .136),
         (0.04, .161, .119, .140), (0.10, .162, .115, .138), (0.16, .140, .108, .128), (0.21, .105, .088, .112)]

def point(th, y, grow=0.0):
    """th 0 = front centre, +pi/2 = wearer's left"""
    rx, zf, zb = lerp_table(TORSO, y)
    c, s = math.cos(th), math.sin(th)
    q = 0.82  # a little squarer than an ellipse, as a forged plate is
    x = math.copysign(abs(s) ** q, s) * (rx + grow)
    z = math.copysign(abs(c) ** q, c) * ((zf if c >= 0 else zb) + grow)
    if c > 0: z += 0.016 * max(0.0, 1 - abs(th) / 0.55)  # the medial ridge
    return (x, y, z)

def edge(table, th):
    a = abs(math.atan2(math.sin(th), math.cos(th)))
    return lerp_table(table, a)[0]

# angle from front -> height of the neckline and arm openings, and of the waist
TOP = [(0.0, .150), (0.35, .162), (0.75, .200), (1.05, .180), (1.35, .082), (1.75, .082), (2.1, .175), (2.45, .200), (math.pi, .180)]
BOT = [(0.0, -.228), (0.5, -.224), (1.4, -.200), (2.4, -.200), (math.pi, -.205)]

def solid(rows_of_points, thick, closed=False):
    """A plate with thickness from a grid of points (columns of rows), so the piece has no open edge.
    Outward is away from the vertical axis through the part."""
    bm = bmesh.new()
    def inner(p):
        r = math.hypot(p[0], p[2]) or 1
        return (p[0] - p[0] / r * thick, p[1], p[2] - p[2] / r * thick)
    out = [[bm.verts.new(p) for p in col] for col in rows_of_points]
    ins = [[bm.verts.new(inner(p)) for p in col] for col in rows_of_points]
    n, m = len(out), len(out[0])
    for i in range(n if closed else n - 1):
        k = (i + 1) % n
        for j in range(m - 1):
            bm.faces.new((out[i][j], out[k][j], out[k][j + 1], out[i][j + 1]))
            bm.faces.new((ins[i][j + 1], ins[k][j + 1], ins[k][j], ins[i][j]))
        bm.faces.new((out[i][0], ins[i][0], ins[k][0], out[k][0]))
        bm.faces.new((out[i][m - 1], out[k][m - 1], ins[k][m - 1], ins[i][m - 1]))
    if not closed:
        for i in (0, n - 1):
            for j in range(m - 1):
                bm.faces.new((out[i][j], out[i][j + 1], ins[i][j + 1], ins[i][j]))
    return bm

def plate(th0, th1, cols, rows):
    grid = []
    for i in range(cols + 1):
        th = th0 + (th1 - th0) * i / cols
        lo, hi = edge(BOT, th), edge(TOP, th)
        grid.append([point(th, lo + (hi - lo) * j / rows) for j in range(rows + 1)])
    return solid(grid, 0.008)

def tube(path, r, sides=4, closed=True):
    bm = bmesh.new()
    n = len(path)
    rings = []
    import mathutils
    for i, p in enumerate(path):
        p = mathutils.Vector(p)
        a = mathutils.Vector(path[(i - 1) % n] if closed or i else path[i])
        b = mathutils.Vector(path[(i + 1) % n] if closed or i < n - 1 else path[i])
        t = (b - a).normalized()
        u = t.orthogonal().normalized() if not rings else (prev_u - t * prev_u.dot(t)).normalized()
        prev_u = u
        v = t.cross(u)
        rings.append([bm.verts.new(p + (u * math.cos(k * 2 * math.pi / sides) + v * math.sin(k * 2 * math.pi / sides)) * r) for k in range(sides)])
    for i in range(n if closed else n - 1):
        a, b = rings[i], rings[(i + 1) % n]
        for k in range(sides):
            bm.faces.new((a[k], a[(k + 1) % sides], b[(k + 1) % sides], b[k]))
    return bm

def stud(centre, r=0.0085):
    bm = bmesh.new()
    top, bot = bm.verts.new((0, r, 0)), bm.verts.new((0, -r, 0))
    ring_ = [bm.verts.new(p) for p in ((r, 0, 0), (0, 0, r), (-r, 0, 0), (0, 0, -r))]
    for i in range(4):
        bm.faces.new((ring_[i], top, ring_[(i + 1) % 4])); bm.faces.new((ring_[(i + 1) % 4], bot, ring_[i]))
    bmesh.ops.translate(bm, verts=bm.verts, vec=centre)
    return bm

def add(bone, paint, bm):
    PARTS.append((bone, paint, bm))

# breast and back plates, painted by facet: lit front, shaded flanks, darker back
# the two halves of the breast, lit and shaded, so the keel between them reads
add("chest", "front", plate(0.0, 1.05, 4, 3))
add("chest", "shade", plate(-1.05, 0.0, 4, 3))
add("chest", "flank", plate(1.05, 2.1, 2, 3))
add("chest", "flank", plate(-2.1, -1.05, 2, 3))
add("chest", "back", plate(2.1, 2 * math.pi - 2.1, 6, 3))
ths = [2 * math.pi * i / 14 for i in range(14)]
add("chest", "rim", tube([point(t, edge(TOP, t), -0.002) for t in ths], 0.010, 3))
add("chest", "leather", tube([point(t, -0.150, -0.001) for t in (2 * math.pi * i / 11 for i in range(11))], 0.017, 4))
add("chest", "brass", stud(point(0, -0.150, -0.002), 0.015))  # buckle
for t in (-0.75, 0.75):
    add("chest", "brass", stud(point(t, edge(TOP, t) - 0.028, 0.004), 0.010))

def ring(rx, y, rz, segs):
    return [(rx * math.sin(2 * math.pi * i / segs), y, rz * math.cos(2 * math.pi * i / segs)) for i in range(segs)]

def band(bone, paint, lo, hi, segs, thick=0.007):
    add(bone, paint, solid([[a, b] for a, b in zip(ring(lo[0], lo[1], lo[2], segs), ring(hi[0], hi[1], hi[2], segs))], thick, True))

# waist lames, on the spine bone (its origin sits 0.2 below the chest's)
band("spine", "front", (.149, -0.008, .150), (.137, 0.068, .143), 12)
band("spine", "flank", (.161, -0.064, .156), (.149, 0.010, .149), 12)

# shoulders and upper arm (arm bone: origin at the joint, the arm runs down -y)
for side, bone in ((1, "armL"), (-1, "armR")):
    cap = solid([[(x + side * .010, y, z) for x, y, z in col] for col in zip(ring(.084, -0.014, .090, 7), ring(.064, 0.040, .070, 7), ring(.012, 0.066, .014, 7))], 0.007, True)
    add(bone, "front", cap)
    band(bone, "flank", (.070, -0.074, .078), (.076, -0.006, .082), 7)
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=6, radius1=.048, radius2=.057, depth=.325)
    for v in bm.verts:
        v.co = (v.co.x, v.co.z - 0.122, v.co.y * 1.08)
    add(bone, "cloth", bm)

out = []
for bone, paint, bm in PARTS:
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    bm.verts.ensure_lookup_table(); bm.verts.index_update()
    pts = [[round(c, 4) for c in v.co] for v in bm.verts]
    tris = [[v.index for v in f.verts] for f in bm.faces]
    out.append({"bone": bone, "paint": paint, "pts": pts, "tris": tris})

# one entry per bone and paint
merged = {}
for p in out:
    m = merged.setdefault((p["bone"], p["paint"]), {"bone": p["bone"], "paint": p["paint"], "pts": [], "tris": []})
    base = len(m["pts"]); m["pts"] += p["pts"]; m["tris"] += [[i + base for i in t] for t in p["tris"]]
rows = [f'  {{ bone: "{m["bone"]}", paint: "{m["paint"]}", p: [{",".join(str(int(round(c * 10000))) for v in m["pts"] for c in v)}], i: [{",".join(str(i) for t in m["tris"] for i in t)}] }},' for m in merged.values()]
open(args[0], "w").write("// Generated by tools/asset-pipeline/iron-cuirass.py (Blender). Do not edit by hand.\n"
                         "// p: positions in tenths of a millimetre, i: triangle indices.\n"
                         "export const IRON_CUIRASS = [\n" + "\n".join(rows) + "\n] as const;\n")
print("TRIS", sum(len(m["tris"]) for m in merged.values()), "PARTS", len(merged))
if len(args) > 1:
    PAINT = {"front": (.20, .20, .24), "shade": (.15, .15, .19), "flank": (.13, .13, .17), "back": (.10, .10, .14), "rim": (.38, .36, .36), "leather": (.11, .06, .03), "brass": (.45, .30, .09), "cloth": (.05, .045, .05)}
    json.dump([{"bone": m["bone"], "color": PAINT[m["paint"]], "pts": m["pts"], "tris": m["tris"]} for m in merged.values() if not m["bone"].startswith("arm")], open(args[1], "w"))
