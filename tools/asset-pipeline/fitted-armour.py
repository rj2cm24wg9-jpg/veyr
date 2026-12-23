"""Fitted hero armour: iron cuirass, leather jerkin, iron hip fauld. Writes web/src/game/engine/fitted-armour.data.ts.

  blender -b --factory-startup -P tools/asset-pipeline/fitted-armour.py -- <out.data.ts> [preview-dir]

Sizes are in the armour bone's own frame (x side, y up, z front), measured off the hero's body.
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

def plate(th0, th1, cols, rows, top=None, grow=0.0):
    grid = []
    for i in range(cols + 1):
        th = th0 + (th1 - th0) * i / cols
        lo, hi = edge(BOT, th), edge(top or TOP, th)
        grid.append([point(th, lo + (hi - lo) * j / rows, grow) for j in range(rows + 1)])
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

def ring(rx, y, rz, segs):
    return [(rx * math.sin(2 * math.pi * i / segs), y, rz * math.cos(2 * math.pi * i / segs)) for i in range(segs)]

def band(bone, paint, lo, hi, segs, thick=0.007):
    add(bone, paint, solid([[a, b] for a, b in zip(ring(lo[0], lo[1], lo[2], segs), ring(hi[0], hi[1], hi[2], segs))], thick, True))

def iron_cuirass():
    # breast and back plates, painted by facet: lit front, shaded flanks, darker back
    # the two halves of the breast, lit and shaded, so the keel between them reads
    add("chest", "front", plate(0.0, 1.05, 4, 2))
    add("chest", "shade", plate(-1.05, 0.0, 4, 2))
    add("chest", "flank", plate(1.05, 2.1, 2, 2))
    add("chest", "flank", plate(-2.1, -1.05, 2, 2))
    add("chest", "back", plate(2.1, 2 * math.pi - 2.1, 4, 2))
    ths = [2 * math.pi * i / 12 for i in range(12)]
    add("chest", "rim", tube([point(t, edge(TOP, t), -0.002) for t in ths], 0.010, 3))
    for t in (-0.75, 0.75):
        add("chest", "brass", stud(point(t, edge(TOP, t) - 0.028, 0.004), 0.010))

    # waist lames, on the spine bone (its origin sits 0.2 below the chest's)
    band("spine", "front", (.149, -0.008, .150), (.137, 0.068, .143), 12)
    band("spine", "flank", (.161, -0.064, .156), (.149, 0.010, .149), 12)

    # the belt sits on the upper lame, where nothing covers it
    add("spine", "leather", tube(ring(.146, 0.030, .141, 12), 0.014, 3))
    add("spine", "brass", stud((0, 0.030, .148), 0.012))

    # shoulders and upper arm (arm bone: origin at the joint, the arm runs down -y)
    for side, bone in ((1, "armL"), (-1, "armR")):
        cap = solid([[(x + side * .010, y, z) for x, y, z in col] for col in zip(ring(.082, -0.046, .089, 6), ring(.066, 0.036, .072, 6), ring(.012, 0.066, .014, 6))], 0.007, True)
        add(bone, "front", cap)
        bm = bmesh.new()
        bmesh.ops.create_cone(bm, cap_ends=True, segments=6, radius1=.048, radius2=.057, depth=.325)
        for v in bm.verts:
            v.co = (v.co.x, v.co.z - 0.122, v.co.y * 1.08)
        add(bone, "cloth", bm)

# the jerkin's neckline: a V at the throat, showing the tunic under it
JERKIN_TOP = [(0.0, .100), (0.35, .166), (0.75, .200), (1.05, .180), (1.35, .082), (1.75, .082), (2.1, .175), (2.45, .200), (math.pi, .188)]

def bar(centre, length, width, angle):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    c, s = math.cos(angle), math.sin(angle)
    for v in bm.verts:
        x, y, z = v.co.x * length, v.co.y * width, v.co.z * width
        v.co = (centre[0] + x * c - y * s, centre[1] + x * s + y * c, centre[2] + z)
    return bm

def leather_jerkin():
    T, g = JERKIN_TOP, -0.004
    add("chest", "hide", plate(0.0, 1.05, 4, 3, T, g))
    add("chest", "hideShade", plate(-1.05, 0.0, 4, 3, T, g))
    add("chest", "hideFlank", plate(1.05, 2.1, 2, 3, T, g))
    add("chest", "hideFlank", plate(-2.1, -1.05, 2, 3, T, g))
    add("chest", "hideBack", plate(2.1, 2 * math.pi - 2.1, 6, 3, T, g))
    ths = [2 * math.pi * i / 14 for i in range(14)]
    add("chest", "strap", tube([point(t, edge(T, t), g - 0.002) for t in ths], 0.009, 3))
    add("chest", "strap", tube([point(t, -0.150, -0.004) for t in (2 * math.pi * i / 11 for i in range(11))], 0.019, 4))
    add("chest", "brass", stud(point(0, -0.150, -0.004), 0.017))
    for y in (0.060, 0.000, -0.064):
        for a in (0.55, -0.55):
            add("chest", "cord", bar(point(0, y, g + 0.003), 0.062, 0.009, a))
    band("spine", "hide", (.146, -0.004, .146), (.134, 0.068, .139), 12)
    for i in range(8):  # the tabbed hem
        a0, a1 = 2 * math.pi * i / 8 + 0.04, 2 * math.pi * (i + 1) / 8 - 0.04
        cols = [[(rx * math.sin(a), y, rz * math.cos(a)) for rx, y, rz in ((.158, -0.064, .156), (.147, 0.008, .147))] for a in (a0, a1)]
        add("spine", "hideShade" if i % 2 else "hideFlank", solid(cols, 0.006))
    for side, bone in ((1, "armL"), (-1, "armR")):
        cap = solid([[(x + side * .008, y, z) for x, y, z in col] for col in zip(ring(.076, -0.034, .084, 7), ring(.060, 0.028, .066, 7), ring(.012, 0.054, .014, 7))], 0.007, True)
        add(bone, "hide", cap)
        bm = bmesh.new()
        bmesh.ops.create_cone(bm, cap_ends=True, segments=6, radius1=.047, radius2=.056, depth=.325)
        for v in bm.verts:
            v.co = (v.co.x, v.co.z - 0.122, v.co.y * 1.08)
        add(bone, "linen", bm)

def iron_fauld():
    """Worn on the hips: two narrow lames, a pointed tasset over each thigh and a short plate behind,
    open at the sides so the legs read as legs."""
    band("hips", "front", (.176, -0.008, .166), (.146, 0.128, .140), 10)
    def hang(angles, bottoms, top, paint):
        cols = []
        for a, lo in zip(angles, bottoms):
            cols.append([(rx * math.sin(a), y, rz * math.cos(a)) for rx, y, rz in ((.200, lo, .186), (.194, (lo + top) / 2, .182), (.180, top, .170))])
        add("hips", paint, solid(cols, 0.008))
        if paint != "back": add("hips", "rim", tube([p[0] for p in cols] + [(p[0][0] * .96, p[0][1] + .012, p[0][2] * .96) for p in reversed(cols)], 0.006, 3))
    hang((0.10, 0.52, 0.94), (-0.140, -0.182, -0.140), 0.000, "front")
    hang((-0.94, -0.52, -0.10), (-0.140, -0.182, -0.140), 0.000, "shade")
    hang((math.pi - 0.6, math.pi, math.pi + 0.6), (-0.115, -0.135, -0.115), 0.000, "back")

def build(fn):
    PARTS.clear()
    fn()
    merged = {}
    for bone, paint, bm in PARTS:
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bmesh.ops.triangulate(bm, faces=bm.faces)
        bm.verts.ensure_lookup_table(); bm.verts.index_update()
        m = merged.setdefault((bone, paint), {"bone": bone, "paint": paint, "pts": [], "tris": []})
        base = len(m["pts"])
        m["pts"] += [[round(c, 4) for c in v.co] for v in bm.verts]
        m["tris"] += [[v.index + base for v in f.verts] for f in bm.faces]
    return list(merged.values())

PREVIEW = {"front": (.20, .20, .24), "shade": (.15, .15, .19), "flank": (.13, .13, .17), "back": (.10, .10, .14), "rim": (.38, .36, .36),
           "leather": (.11, .06, .03), "brass": (.45, .30, .09), "cloth": (.05, .045, .05), "hide": (.20, .11, .05), "hideShade": (.15, .08, .04),
           "hideFlank": (.11, .06, .04), "hideBack": (.08, .045, .035), "strap": (.04, .022, .012), "cord": (.55, .48, .33), "linen": (.25, .21, .15)}
text = "// Generated by tools/asset-pipeline/fitted-armour.py (Blender). Do not edit by hand.\n// p: positions in tenths of a millimetre, i: triangle indices.\n"
for name, fn in (("IRON_CUIRASS", iron_cuirass), ("LEATHER_JERKIN", leather_jerkin), ("IRON_FAULD", iron_fauld)):
    parts = build(fn)
    rows = [f'  {{ bone: "{m["bone"]}", paint: "{m["paint"]}", p: [{",".join(str(int(round(c * 10000))) for v in m["pts"] for c in v)}], i: [{",".join(str(i) for t in m["tris"] for i in t)}] }},' for m in parts]
    text += f"export const {name} = [\n" + "\n".join(rows) + "\n] as const;\n"
    print("TRIS", name, sum(len(m["tris"]) for m in parts), "PARTS", len(parts))
    if len(args) > 1:
        json.dump([{"bone": m["bone"], "color": PREVIEW[m["paint"]], "pts": m["pts"], "tris": m["tris"]} for m in parts if not m["bone"].startswith("arm")], open(f"{args[1]}/{name}.json", "w"))
open(args[0], "w").write(text)
