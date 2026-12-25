"""Fitted steel plate for the hero: helm, cuirass, pauldrons, gauntlets, tassets, leg harness and sabatons.
Writes web/src/game/engine/steel-armour.data.ts.

  blender -b --factory-startup -P tools/asset-pipeline/steel-armour.py -- web/src/game/engine/steel-armour.data.ts

Sizes are in each armour bone's own frame (x side, y up, z front), measured off the hero's body.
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
    if not closed:
        bm.faces.new(rings[0]); bm.faces.new(rings[-1])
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

CAP = 1  # marks the end faces of a hull

def hull(loops):
    """A closed piece through a stack of rings with the same number of points, capped at both ends"""
    bm = bmesh.new()
    vs = [[bm.verts.new(p) for p in loop] for loop in loops]
    n = len(vs[0])
    for a, b in zip(vs, vs[1:]):
        for k in range(n):
            bm.faces.new((a[k], a[(k + 1) % n], b[(k + 1) % n], b[k]))
    for ring in (vs[0], vs[-1]):
        bm.faces.new(ring).material_index = CAP
    return bm

def loop(y, rx, zf, zb=None, segs=8, ridge=0.0, cx=0.0, cz=0.0):
    zb = zf if zb is None else zb
    out = []
    for i in range(segs):
        th = 2 * math.pi * i / segs
        s, c = math.sin(th), math.cos(th)
        out.append((cx + rx * s, y, cz + c * (zf if c >= 0 else zb) + (ridge if i == 0 else 0)))
    return out

SIDES = ((1, "L"), (-1, "R"))

def helm():
    """An open sallet: a ridged skull, a brow over the face, cheeks and a flared neck guard."""
    CZ = 0.012
    # y, half width, front depth, back depth
    H = [(-0.075, .104, .100, .128), (-0.03, .100, .104, .112), (0.03, .101, .112, .108), (0.09, .100, .114, .106), (0.135, .086, .098, .094), (0.170, .056, .066, .064), (0.192, .012, .020, .020)]
    LOW = [(0.0, .098), (0.50, .090), (0.72, .030), (0.95, -.052), (1.45, -.046), (2.0, -.040), (2.6, -.070), (math.pi, -.078)]
    def at(th, y, grow=0.0):
        rx, zf, zb = lerp_table(H, y)
        s, c = math.sin(th), math.cos(th)
        d = zf if c >= 0 else zb
        near = abs(math.atan2(s, c)) if c > 0 else math.pi - abs(math.atan2(s, c))
        comb = 0.013 * max(0.0, 1 - near / 0.4)
        return ((rx + grow) * s, y + comb * max(0.0, (y - 0.1) / 0.09) * 0.8, CZ + (d + grow + comb * 0.6) * c)
    def part(paint, ths):
        cols = []
        for th in ths:
            lo = edge(LOW, th)
            cols.append([at(th, lo + (0.192 - lo) * f) for f in (0, .4, .74, .9, 1)])
        add("head", paint, solid(cols, 0.007))
    part("lit", (0, .3, .5, .72, .95, 1.4))
    part("mid", (-1.4, -.95, -.72, -.5, -.3, 0))
    part("shade", (1.4, 2.1, math.pi))
    part("shade", (-math.pi, -2.1, -1.4))
    add("head", "gilt", tube([at(t, edge(LOW, t), 0.002) for t in (-1.0, -.95, -.72, -.5, 0, .5, .72, .95, 1.0)], 0.006, 3, False))
    for s in (1, -1):
        add("head", "gilt", stud(at(s * 1.12, .055, .004), 0.011))

def cuirass():
    add("chest", "lit", plate(0.0, 1.05, 4, 3))
    add("chest", "mid", plate(-1.05, 0.0, 4, 3))
    add("chest", "shade", plate(1.05, 2.1, 2, 2))
    add("chest", "shade", plate(-2.1, -1.05, 2, 2))
    add("chest", "back", plate(2.1, 2 * math.pi - 2.1, 4, 2))
    ths = [2 * math.pi * i / 10 for i in range(10)]
    add("chest", "gilt", tube([point(t, edge(TOP, t), -0.002) for t in ths], 0.009, 3))
    # a second, lower breastplate rising to a point: what tells steel from the iron cuirass at a glance
    PT = [(0.0, .020), (0.55, -.075), (1.05, -.118)]
    grid = []
    for i in range(7):
        th = -1.05 + 2.1 * i / 6
        lo, hi = edge(BOT, th), edge(PT, th)
        grid.append([point(th, lo, 0.010), point(th, hi, 0.010)])
    add("chest", "mid", solid(grid[3:], 0.007)); add("chest", "shade", solid(grid[:4], 0.007))
    add("chest", "gilt", tube([c[1] for c in grid], 0.006, 3, False))
    # gorget: it closes the neck of the plate, so the hero's bow and hood stay under it
    add("chest", "shade", hull([loop(.120, .128, .092, .108, 10), loop(.196, .098, .082, .096, 10), loop(.236, .080, .076, .082, 10)]))
    # mail under the plate, closed top and bottom: it fills the waist between the plates
    add("spine", "mail", hull([loop(-.070, .150, .150, None, 10), loop(.090, .128, .128, None, 10), loop(.216, .126, .112, .118, 10)]))
    # the waist flares out over the hips in two lames, each with a keel at the front
    add("spine", "lit", hull([loop(-.012, .182, .172, .176, 12, .022), loop(.066, .139, .146, .146, 12, .008)]))
    add("spine", "shade", hull([loop(-.070, .213, .194, .196, 12, .030), loop(.004, .166, .160, .164, 12, .016)]))
    add("spine", "leather", hull([loop(.050, .151, .157, None, 10), loop(.076, .144, .150, None, 10)]))
    add("spine", "gilt", stud((0, .063, .160), 0.017))
    for s, side in SIDES:
        bone, cx = "arm" + side, s * .012
        # three overlapping shoulder lames, each standing clear of the one under it
        add(bone, "lit", hull([loop(-.032, .092, .098, None, 8, 0, cx), loop(.034, .078, .084, None, 8, 0, cx), loop(.070, .030, .034, None, 8, 0, cx)]))
        add(bone, "mid", hull([loop(-.076, .084, .090, None, 8, 0, cx), loop(-.020, .076, .082, None, 8, 0, cx)]))
        add(bone, "shade", hull([loop(-.114, .074, .080, None, 8, 0, cx), loop(-.060, .070, .076, None, 8, 0, cx)]))
        add(bone, "gilt", hull([loop(-.040, .096, .102, None, 8, 0, cx), loop(-.028, .096, .102, None, 8, 0, cx)]))
        add(bone, "mid", hull([loop(-.258, .050, .050, None, 7), loop(-.10, .060, .062, None, 7)]))

def gauntlets():
    for s, side in SIDES:
        f, h = "fore" + side, "hand" + side
        add(f, "lit", hull([loop(-.264, .043, .043, None, 8), loop(-.215, .044, .044, None, 8), loop(-.105, .066, .067, None, 8)]))
        add(f, "gilt", hull([loop(-.112, .069, .070, None, 8), loop(-.100, .069, .070, None, 8)]))
        # the hand: a leather palm under a back plate and two finger lames, with a thumb
        add(h, "leather", hull([loop(-.126, .020, .018, .016, 7), loop(-.110, .032, .030, .024, 7), loop(.008, .034, .032, .032, 7)]))
        for lo, hi, w, paint in ((-0.064, 0.008, .0445, "lit"), (-0.098, -0.056, .041, "mid"), (-0.128, -0.090, .034, "shade")):
            cols = [[(w * k * math.sin(a), y, .004 + w * k * math.cos(a)) for y, k in ((lo, 1.0), (hi, .92))] for a in (-1.5, -.5, .5, 1.5)]
            add(h, paint, solid(cols, 0.005))
        ca, sa = math.cos(s * .45), math.sin(s * .45)
        add(h, "thumb", hull([[(x * ca - y * sa + s * .036, x * sa + y * ca - .040, z + .012) for x, y, z in l] for l in (loop(-.052, .009, .009, None, 5), loop(0, .013, .013, None, 5))]))

def legs():
    add("hips", "mid", hull([loop(-.012, .186, .174, None, 12, .010), loop(.128, .146, .140, None, 12)]))
    add("hips", "mail", hull([loop(-.105, .176, .160, .150, 10), loop(.030, .172, .160, None, 10)]))
    def hang(angles, bottoms, top, paint):
        cols = []
        for a, lo in zip(angles, bottoms):
            cols.append([(rx * math.sin(a), y, rz * math.cos(a)) for rx, y, rz in ((.214, lo, .198), (.206, (lo + top) / 2, .192), (.188, top, .178))])
        add("hips", paint, solid(cols, 0.008))
        add("hips", "gilt", tube([p[0] for p in cols], 0.006, 3, False))
    hang((0.06, 0.45, 0.86), (-0.120, -0.172, -0.130), 0.006, "lit")
    hang((-0.86, -0.45, -0.06), (-0.130, -0.172, -0.120), 0.006, "mid")
    hang((0.92, 1.35, 1.80), (-0.110, -0.145, -0.105), 0.006, "shade")
    hang((-1.80, -1.35, -0.92), (-0.105, -0.145, -0.110), 0.006, "shade")
    for s, side in SIDES:
        t, n = "thigh" + side, "shin" + side
        # every leg plate is open behind, as a field harness was: the cloak hangs free of the legs
        def front(bone, paint, rows, cz=0.0, thick=0.007, arc=(-1.75, -.9, 0, .9, 1.75)):
            # rows: y, half width, front depth, ridge
            add(bone, paint, solid([[(rx * math.sin(a), y, cz + zf * math.cos(a) + (r if a == 0 else 0)) for y, rx, zf, r in rows] for a in arc], thick))
        def lip(bone, y, rx, zf, r, cz):
            add(bone, "gilt", tube([(rx * math.sin(a), y, cz + zf * math.cos(a) + (r if a == 0 else 0)) for a in (-1.75, -.9, 0, .9, 1.75)], 0.006, 3, False))
        front(t, "mid", [(-.385, .072, .070, .006), (-.20, .090, .096, .006), (-.03, .090, .114, .006)])
        front(n, "lit", [(-.080, .066, .070, .010), (0, .077, .088, .018), (.074, .068, .068, .006)], -.012)
        lip(n, -.080, .067, .071, .010, -.012)
        front(n, "mid", [(-.405, .051, .046, .008), (-.30, .055, .052, .010), (-.16, .069, .064, .010), (-.055, .060, .062, .008)], -.024)
        lip(n, -.405, .052, .047, .008, -.024)

def sabatons():
    """Built flat along the foot bone, like every boot: the skin turns it onto the hero's foot. The toe box is deep
    enough to hold the hero's toes, which ride high in this frame."""
    def section(z, w, top, low=-0.088):
        pts = [(-w * .8, low), (-w, low + (top - low) * .4), (-w * .55, low + (top - low) * .88), (0, top), (w * .55, low + (top - low) * .88), (w, low + (top - low) * .4), (w * .8, low)]
        return [(x, y, z) for x, y in pts]
    for _, side in SIDES:
        b = "foot" + side
        add(b, "shoe", hull([section(-.052, .040, .020), section(-.015, .055, .052), section(.060, .061, .050), section(.112, .056, .036), section(.152, .030, -.004)]))
        add(b, "mid", hull([section(.012, .062, .058, -.070), section(.052, .065, .053, -.070)]))
        add(b, "mid", hull([section(.074, .064, .050, -.070), section(.106, .060, .040, -.070)]))
        out = [(-.050, .038), (.0, .050), (.085, .054), (.148, .026)]
        add(b, "sole", hull([[(w, -.088, z), (-w, -.088, z), (-w, -.076, z), (w, -.076, z)] for z, w in out]))

def build(fn):
    PARTS.clear()
    fn()
    merged = {}
    for bone, paint, bm in PARTS:
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        # give the caps vertices of their own, so their direction does not smear the shading of the sides
        bmesh.ops.split(bm, geom=[f for f in bm.faces if f.material_index == CAP], use_only_faces=True)
        bmesh.ops.triangulate(bm, faces=bm.faces)
        bm.verts.ensure_lookup_table(); bm.verts.index_update()
        m = merged.setdefault((bone, paint), {"bone": bone, "paint": paint, "pts": [], "tris": []})
        base = len(m["pts"])
        m["pts"] += [[round(c, 4) for c in v.co] for v in bm.verts]
        m["tris"] += [[v.index + base for v in f.verts] for f in bm.faces]
    return list(merged.values())

text = "// Generated by tools/asset-pipeline/steel-armour.py (Blender). Do not edit by hand.\n// p: positions in tenths of a millimetre, i: triangle indices.\n"
text += "export const STEEL_ARMOUR = {\n"
for name, fn in (("head", helm), ("chest", cuirass), ("hands", gauntlets), ("legs", legs), ("feet", sabatons)):
    parts = build(fn)
    text += f"  {name}: [\n"
    for m in parts:
        p = ",".join(str(int(round(c * 10000))) for v in m["pts"] for c in v)
        i = ",".join(str(i) for t in m["tris"] for i in t)
        text += f'    {{ bone: "{m["bone"]}", paint: "{m["paint"]}", p: [{p}], i: [{i}] }},\n'
    text += "  ],\n"
    print("TRIS", name, sum(len(m["tris"]) for m in parts), "PARTS", len(parts))
text += "} as const;\n"
open(args[0], "w").write(text)
