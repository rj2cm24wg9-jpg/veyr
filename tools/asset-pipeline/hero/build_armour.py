# The hero's armour: plates fitted to the rebuilt body, one mesh per slot and style. Original work for this repository.
#   blender -b --python build_armour.py -- <hero.blend> <out-dir>      writes armour.glb (then: optimize-hero.mjs)
# Every plate is laid on the body itself: rays cast inwards find the surface, the plate sits a set gap above the
# smoothed result, and it takes its weights from the bones it covers. So it fits, and bends with what it covers.
# Colours are the game's own (rig.ts ARM_COL), painted per corner with lit rims and dark undersides.
import sys, os, math
import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

BLEND, OUT = sys.argv[sys.argv.index("--") + 1:][:2]
bpy.ops.wm.open_mainfile(filepath=BLEND)
arm = next(o for o in bpy.data.objects if o.type == "ARMATURE")
arm.data.pose_position = "REST"
bpy.context.view_layer.update()
body = bpy.data.objects["hero"]
M, MI = body.matrix_world.copy(), body.matrix_world.inverted()
me = body.data
reg = np.zeros(len(me.loops), np.float32)
me.attributes["_REGION"].data.foreach_get("value", reg)
V = [M @ v.co for v in me.vertices]


def tree(skip):
    return BVHTree.FromPolygons(V, [tuple(p.vertices) for p in me.polygons if int(reg[p.loop_start]) not in skip])


SKIN, HOOD, CHEST, HANDS, LEGS, FEET, CAPE, QUIVER = range(1, 9)
ALL = tree((HOOD, CAPE, QUIVER))
GEAR = tree((0, HOOD, CAPE, QUIVER, SKIN))
STYLES = {  # base, trim, accent (sRGB, from ARM_COL), metal, roughness
    "leather": (0x60452F, 0x3E2A1A, 0x9A8458, 0.0, 0.80), "iron": (0x7A7D83, 0x4A4D53, 0x8A7A5A, 0.35, 0.50),
    "steel": (0x7F8692, 0x5E6470, 0xB08A3E, 0.45, 0.36), "hound": (0x352C26, 0x8A2420, 0x5A4C40, 0.0, 0.95), "bk": (0x26262C, 0x3A3A44, 0xA07E36, 0.45, 0.40)}
rng = np.random.default_rng(5)


def lin(h):
    c = np.array([(h >> 16) & 255, (h >> 8) & 255, h & 255]) / 255
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


class Piece:
    def __init__(self, name, style):
        self.name, self.style = name, style
        self.v, self.f, self.col, self.pbr, self.w = [], [], [], [], []

    def add(self, pts, faces, cols, metal, rough, weights):
        """pts: world points; faces: index tuples; cols: per-face list of per-corner linear colours; weights: point -> {bone: w}"""
        o = len(self.v)
        self.v += pts
        self.w += [weights(p) for p in pts]
        for f, c in zip(faces, cols):
            self.f.append(tuple(i + o for i in f))
            self.col.append(c)
            self.pbr.append((metal, rough))

    def colours(self, which):
        b, t, a, m, r = STYLES[self.style]
        c = lin({"base": b, "trim": t, "accent": a}[which])
        soft = self.style in ("leather", "hound")
        if which == "accent" and not soft:
            return c, 0.55, 0.38
        return c, m, r


def grid(pc, P, weights, col="base", rim="trim", thick=0.008, inward=None, close=False, ridge=0.0, keep=None, shade=(1.12, 0.72)):
    """A plate from a grid of points P[j][i] (j down, i across): outer skin, a rolled rim, and its thickness turned in."""
    nj, ni = len(P), len(P[0])
    pts, faces, cols = [], [], []
    base, metal, rough = pc.colours(col)
    edge = pc.colours(rim)[0]
    noise = lambda: 1 + 0.10 * (rng.random() - 0.5)
    idx = {}
    for j in range(nj):
        for i in range(ni):
            idx[j, i] = len(pts)
            pts.append(P[j][i])
    n = {(j, i): noise() for j in range(nj) for i in range(ni)}
    cells = [(j, i) for j in range(nj - 1) for i in range(ni if close else ni - 1) if not keep or keep(j, i)]
    cs = set(cells)

    def corner(j, i):
        k = shade[0] + (shade[1] - shade[0]) * j / max(1, nj - 1)
        return base * k * n[j, i % ni]

    count = {}
    for j, i in cells:
        i2 = (i + 1) % ni
        q = [(j, i), (j + 1, i), (j + 1, i2), (j, i2)]
        faces.append(tuple(idx[k] for k in q))
        cols.append([corner(*k) for k in q])
        for a, b in zip(q, q[1:] + q[:1]):
            count.setdefault(frozenset((a, b)), []).append((a, b))
    # the rim: every open edge folds over to a lit lip and back underneath
    centre = sum(pts, Vector((0, 0, 0))) / len(pts)
    under = {}
    for e, uses in count.items():
        if len(uses) != 1:
            continue
        a, b = uses[0]
        for k in (a, b):
            if k not in under:
                p = P[k[0]][k[1]]
                inn = (inward(p) if inward else (centre - p).normalized())
                under[k] = len(pts)
                pts.append(p + inn * thick)
        faces.append((idx[b], idx[a], under[a], under[b]))
        lip = edge * (1.5 if metal else 1.15)
        cols.append([lip, lip, lip * 0.45, lip * 0.45])
    pc.add(pts, faces, cols, metal, rough, weights)


def band(pc, P, weights, h=0.012, col="accent", inward=None):
    """A narrow raised strip along a polyline of points with a given second edge (P: [(a, b), ...])."""
    grid(pc, [[a for a, _ in P], [b for _, b in P]], weights, col=col, rim=col, thick=0.004, inward=inward, shade=(1.25, 0.9))


def smooth(R, k, close=False):
    R = np.array(R, float)
    for _ in range(k):
        up, dn = np.vstack([R[:1], R[:-1]]), np.vstack([R[1:], R[-1:]])
        if close:
            lf, rt = np.roll(R, 1, 1), np.roll(R, -1, 1)
        else:
            lf, rt = np.hstack([R[:, :1], R[:, :-1]]), np.hstack([R[:, 1:], R[:, -1:]])
        R = np.maximum(R, (up + dn + lf + rt) / 4) * 0.6 + (R * 2 + up + dn + lf + rt) / 6 * 0.4  # fills hollows, keeps bulges clear
    return R


def wrap(axis0, axis1, e1, e2, angles, ts, gap, k=3, bvh=ALL, limits=(0.02, 0.2), shape=None, close=False):
    """Lay a grid round an axis: angle measured from e1 towards e2, t along axis0->axis1."""
    a0, a1 = Vector(axis0), Vector(axis1)
    R = []
    for t in ts:
        o, row = a0.lerp(a1, t), []
        for an in angles:
            d = e1 * math.cos(an) + e2 * math.sin(an)
            hit = bvh.ray_cast(o + d * limits[1], -d, limits[1])
            row.append(max(limits[0], limits[1] - hit[3]) if hit[0] else np.nan)
        R.append(row)
    R = np.array(R)
    if np.isnan(R).any():
        R = np.where(np.isnan(R), np.nanmedian(R), R)
    R = smooth(np.minimum(R, np.median(R) * 1.35), k, close)
    out = []
    for j, t in enumerate(ts):
        o, row = a0.lerp(a1, t), []
        for i, an in enumerate(angles):
            r = R[j][i] + gap + (shape(j / max(1, len(ts) - 1), i / max(1, len(angles) - 1)) if shape else 0)
            row.append(o + (e1 * math.cos(an) + e2 * math.sin(an)) * r)
        out.append(row)
    return out


X, Y, Z = Vector((1, 0, 0)), Vector((0, 1, 0)), Vector((0, 0, 1))
J = lambda n: arm.matrix_world @ arm.data.bones["mixamorig:" + n].head_local
lsp = lambda a, b, n: [a + (b - a) * k / (n - 1) for k in range(n)]
rad = math.radians


def one(b):
    return lambda p: {b: 1.0}


def between(b0, b1, f):
    """weights sliding from b0 to b1 as f(p) goes 0 -> 1"""
    def w(p):
        k = min(1, max(0, f(p)))
        return {b0: 1 - k, b1: k}
    return w


def spine(p):
    z = p.z
    if z > 1.2:
        k = min(1, (z - 1.2) / 0.08)
        return {"Spine2": k, "Spine1": 1 - k}
    k = min(1, max(0, (z - 1.05) / 0.1))
    return {"Spine1": k, "Spine": 1 - k}


SIDES = (("Left", 1), ("Right", -1))


def pauldrons(pc, lames, size, flare, trim="trim", spike=0.0):
    for side, s in SIDES:
        a, b = J(side + "Arm"), J(side + "ForeArm")
        ax0, ax1 = a - X * s * 0.055, a + (b - a) * 0.62
        for q in range(lames):
            t0 = q * 0.62 / lames
            t1 = t0 + 0.62 / lames + 0.12
            ang = lsp(rad(-112 + 9 * q), rad(112 - 9 * q), 8)
            P = wrap(ax0, ax1, Z, Y, ang, lsp(t0, t1, 4), 0.017 * size + 0.007 * (lames - q), 4, limits=(0.045, 0.15),
                     shape=lambda j, i, q=q: flare * j * j + 0.010 * math.sin(math.pi * i) + (spike * max(0, 1 - abs(i - 0.5) * 5) * j if q == 0 else 0))
            grid(pc, P, between(side + "Shoulder", side + "Arm", lambda p: 0.35 + s * (p.x - a.x) * 9), rim=trim, thick=0.010,
                 inward=lambda p, a=a: (Vector((p.x, a.y, a.z)) - p).normalized())


def cuirass(pc, trim="trim", ridge=0.012, plackart=True):
    # measured from the front, hugging the ribs; the cape covers the back
    ang = lsp(rad(-108), rad(108), 13)
    ax0, ax1 = Vector((0, 0.0, 1.275)), Vector((0, -0.005, 1.03))
    keel = lambda j, i: ridge * max(0, 1 - abs(i - 0.5) * 7) + 0.006 * math.sin(math.pi * j)
    P = wrap(ax0, ax1, -Y, X, ang, lsp(0, 0.80 if not plackart else 0.74, 6), 0.018, 5, limits=(0.07, 0.2), shape=keel)
    for i, an in enumerate(ang):  # the neckline dips and the arm holes are cut back
        f = abs(an) / rad(108)
        P[0][i] = P[0][i] + Z * (0.035 * math.sin(math.pi * min(1, f * 1.6)) - 0.05 * max(0, f - 0.62) / 0.38)
    grid(pc, P, spine, rim=trim, thick=0.010, inward=lambda p: (Vector((0, 0, p.z)) - p).normalized())
    if plackart:
        P = wrap(ax0, ax1, -Y, X, lsp(rad(-104), rad(104), 11), lsp(0.68, 1.02, 4), 0.030, 5, limits=(0.07, 0.2),
                 shape=lambda j, i: ridge * 0.7 * max(0, 1 - abs(i - 0.5) * 7) + 0.006 * j)
        for i in range(11):
            P[0][i] = P[0][i] + Z * 0.05 * (1 - abs(i - 5) / 5) ** 1.5
        grid(pc, P, spine, rim=trim, thick=0.008, inward=lambda p: (Vector((0, 0, p.z)) - p).normalized())


def vambraces(pc, trim="trim", flare=0.016, knuckle=True, studs=False):
    for side, s in SIDES:
        a, b, h = J(side + "ForeArm"), J(side + "Hand"), J(side + "Hand")
        inn = lambda p, a=a, b=b: ((a + (b - a) * ((p - a).dot(b - a) / (b - a).length_squared)) - p).normalized()
        P = wrap(a, b, Z, Y, [2 * math.pi * k / 9 for k in range(9)], lsp(0.16, 0.96, 5), 0.009, 2, limits=(0.025, 0.09), close=True,
                 shape=lambda j, i: flare * max(0, 1 - j * 2.6) ** 1.5 + 0.006 * max(0, j - 0.8) * 5)
        grid(pc, P, one(side + "ForeArm"), rim=trim, close=True, thick=0.007, inward=inn)
        if knuckle:
            for q in range(2):
                P = wrap(h + X * s * (0.012 + 0.036 * q), h + X * s * (0.058 + 0.036 * q), Z, Y, lsp(rad(-80), rad(80), 5), [0, 0.5, 1], 0.010 - 0.002 * q, 2, limits=(0.012, 0.06))
                grid(pc, P, one(side + "Hand"), rim=trim, thick=0.005, inward=lambda p: -Z)


def legs(pc, trim="trim", tasset=2, knee=0.012, cuisse=True):
    for side, s in SIDES:
        hip, kn, an = J(side + "UpLeg"), J(side + "Leg"), J(side + "Foot")
        out = (X * s * 0.80 - Y * 0.60).normalized()
        across = Z.cross(out).normalized()
        inn = lambda p, hip=hip: (Vector((hip.x * 0.6, hip.y, p.z)) - p).normalized()
        for q in range(tasset):
            t0, t1 = 0.0 + q * 0.42 / tasset * 1.15, 0.0 + (q + 1) * 0.42 / tasset * 1.15 + 0.07
            top, bot = hip + Z * 0.10, kn + Z * 0.04
            P = wrap(top, bot, out, across, lsp(rad(-58), rad(58), 6), lsp(t0, t1, 3), 0.031 - 0.005 * q, 3, limits=(0.05, 0.2),
                     shape=lambda j, i: 0.012 * j + 0.006 * math.sin(math.pi * i))
            grid(pc, P, between("Hips", side + "UpLeg", lambda p, hip=hip: 0.45 + (hip.z + 0.06 - p.z) * 5), rim=trim, thick=0.008, inward=inn)
        if cuisse:
            P = wrap(hip - Z * 0.17, kn, -Y, X, lsp(rad(-75), rad(75), 6), lsp(0.52, 0.90, 3), 0.016, 3, limits=(0.04, 0.12))
            grid(pc, P, one(side + "UpLeg"), rim=trim, thick=0.007, inward=lambda p, kn=kn: (Vector((kn.x, kn.y + 0.03, p.z)) - p).normalized())
        # the knee: a shallow cop that hugs the joint and domes over the kneecap
        P = wrap(kn + Z * 0.062, kn - Z * 0.062, -Y, X, lsp(rad(-84), rad(84), 7), lsp(0, 1, 5), 0.009, 3, limits=(0.03, 0.12),
                 shape=lambda j, i: (0.012 + knee) * math.sin(math.pi * j) * math.sin(math.pi * i) ** 1.5)
        grid(pc, P, between(side + "UpLeg", side + "Leg", lambda p, kn=kn: 0.5 + (kn.z - p.z) * 5), rim=trim, thick=0.008, inward=lambda p: Y)


def feet(pc, trim="trim", lames=3, cuff=0.010):
    for side, s in SIDES:
        kn, an, toe = J(side + "Leg"), J(side + "Foot"), J(side + "ToeBase")
        inn = lambda p, kn=kn, an=an: ((kn + (an - kn) * ((p - kn).dot(an - kn) / (an - kn).length_squared)) - p).normalized()
        P = wrap(kn, an, -Y, X, lsp(rad(-125), rad(125), 9), lsp(0.17, 0.93, 6), 0.009, 3, limits=(0.03, 0.12),
                 shape=lambda j, i: 0.010 * max(0, 1 - abs(i - 0.5) * 6) + cuff * max(0, 1 - j * 5))
        grid(pc, P, one(side + "Leg"), rim=trim, thick=0.007, inward=inn)
        heel, tip = Vector((an.x, an.y + 0.0, 0.03)), Vector((toe.x + s * 0.012, toe.y - 0.075, 0.018))
        fwd = (tip - heel).normalized()
        sidev = Z.cross(fwd).normalized()
        for q in range(lames):
            t0 = 0.18 + q * 0.74 / lames
            P = wrap(heel, tip, Z, sidev, lsp(rad(-82), rad(82), 6), lsp(t0, t0 + 0.74 / lames + 0.07, 3), 0.010 - 0.0015 * q, 2, limits=(0.02, 0.14))
            grid(pc, P, between(side + "Foot", side + "ToeBase", lambda p, toe=toe: 0.5 - (p.y - toe.y) * 14), rim=trim, thick=0.006, inward=lambda p: -Z)


HC = Vector((0, -0.045, 1.535))  # middle of the skull


def dome(pc, scale, face=40, brow=0.020, nape=0.125, cheek=0.095, peak=0.0, point=0.0, rows=8, cols=20, trim="trim", crest=0.0):
    """A helmet: a skull-shaped bowl, open for the face from `brow` down, reaching to the jaw and nape."""
    rx, ry, rz = 0.100 * scale, 0.122 * scale, 0.128 * scale
    P = []
    for j in range(rows + 1):
        row = []
        for i in range(cols):
            a = 2 * math.pi * i / cols  # 0 faces front (-y)
            back = 0.5 - 0.5 * math.cos(a)
            drop = cheek + (nape - cheek) * back
            v = j / rows
            if v < 0.55:
                th = v / 0.55 * math.pi / 2
                r, z = math.sin(th), math.cos(th) * rz * (1 + point * (1 - v / 0.55) ** 3)
            else:
                k = (v - 0.55) / 0.45
                r, z = 1 - 0.10 * k * (1 - back) + 0.10 * k * k * back, -drop * k
            r = max(r, 0.03)
            ridge = 1 + crest * max(0, 1 - abs(math.sin(a)) * 4) * (1 if v < 0.6 else 0)
            row.append(HC + Vector((-math.sin(a) * rx * r, -math.cos(a) * ry * r * (1 + (0.04 if a in (0,) else 0)) + 0.004, z * ridge)))
        P.append(row)
    lim = rad(face)
    jb = next(j for j in range(rows + 1) if P[j][0].z - HC.z <= brow)

    def keep(j, i):
        a0 = 2 * math.pi * (i + 0.5) / cols
        a0 = min(a0, 2 * math.pi - a0)
        return not (j >= jb and a0 < lim)

    grid(pc, P, one("Head"), rim=trim, thick=0.010, close=True, keep=keep, inward=lambda p: (HC - p).normalized())
    return P, jb


def aventail(pc, r0=0.105, r1=0.15, z0=1.475, z1=1.365, face=46):
    """Mail (or hide) from the helmet to the shoulders, so no neck shows and nothing gapes."""
    P = []
    ang = lsp(rad(face), rad(360 - face), 15)
    for j in range(4):
        t = j / 3
        r = r0 + (r1 - r0) * t ** 1.4
        P.append([Vector((-math.sin(a) * r, -math.cos(a) * r * 1.02 - 0.03 + 0.012 * t, z0 + (z1 - z0) * t + (0.008 if i % 2 and j == 3 else 0))) for i, a in enumerate(ang)])
    grid(pc, P, between("Head", "Neck", lambda p: (1.475 - p.z) * 14), col="trim", rim="trim", thick=0.006, inward=lambda p: (Vector((0, -0.03, p.z)) - p).normalized())


def brow_band(pc, r=1.06, z=0.012, h=0.030, a0=0, a1=360, col="trim", n=20):
    ang = lsp(rad(a0), rad(a1), n)
    pt = lambda a, dz: HC + Vector((-math.sin(a) * 0.100 * r, -math.cos(a) * 0.122 * r + 0.004, dz))
    band(pc, [(pt(a, z + h), pt(a, z)) for a in ang], one("Head"), col=col, inward=lambda p: (Vector((0, HC.y, p.z)) - p).normalized())


def horn(pc, base, tip, r, weights, col="accent", n=5, bend=Vector((0, 0, 0))):
    d = (tip - base).normalized()
    e1 = d.cross(Y if abs(d.y) < 0.9 else X).normalized()
    e2 = d.cross(e1)
    P = []
    for t in (0, 0.45, 1):
        c, q = base.lerp(tip, t) + bend * math.sin(math.pi * t), r * (1 - t) + 0.0015
        P.append([c + (e1 * math.cos(2 * math.pi * k / n) + e2 * math.sin(2 * math.pi * k / n)) * q for k in range(n)])
    grid(pc, P[::-1], weights, col=col, rim=col, close=True, thick=0.001, shade=(1.3, 0.7))


def fur(pc, ring, length, weights, col="base", w=0.022, down=0.6):
    """Tufts along a ring of (point, outward) pairs."""
    base, metal, rough = pc.colours(col)
    for p, o in ring:
        o = o.normalized()
        t = (o.cross(Z)).normalized() * w * rng.uniform(0.8, 1.2)
        L = length * rng.uniform(0.75, 1.25)
        tip = p + o * L * 0.62 - Z * L * down + t * rng.uniform(-0.5, 0.5)
        k = rng.uniform(0.75, 1.35)
        up = p + Z * 0.014 + o * 0.012
        pc.add([p - t, p + t, up, tip], [(0, 3, 2), (2, 3, 1)], [[base * k * 0.8, base * k * 2.0, base * k]] * 2, metal, rough, weights)


pieces = []


def new(slot, style):
    p = Piece(f"{slot}_{style}", style)
    pieces.append(p)
    return p


# ---------- head ----------
p = new("head", "leather")  # worn over the hood: a studded brow band and cheek guards
hoodpts = [v for v in V]
HB = BVHTree.FromPolygons(V, [tuple(q.vertices) for q in me.polygons if int(reg[q.loop_start]) == HOOD])


def on_hood(a, z, gap=0.008):
    o, d = Vector((0, -0.03, z)), Vector((-math.sin(a), -math.cos(a), 0))
    hit = HB.ray_cast(o + d * 0.3, -d, 0.3)
    return (hit[0] if hit[0] else o + d * 0.12) + d * gap


ang = lsp(rad(-128), rad(128), 15)
rise = lambda a: 1.538 + 0.006 * math.cos(a)
band(p, [(on_hood(a, rise(a) + 0.026), on_hood(a, rise(a))) for a in ang], one("Head"), col="base", inward=lambda q: (Vector((0, -0.03, q.z)) - q).normalized())
for a in ang[1:-1:2]:
    c, d = on_hood(a, rise(a) + 0.013, 0.011), Vector((-math.sin(a), -math.cos(a), 0))
    horn(p, c, c + d * 0.008, 0.008, one("Head"), n=4)
band(p, [(on_hood(0, z, 0.012) + X * 0.013, on_hood(0, z, 0.012) - X * 0.013) for z in (1.562, 1.578, 1.592)], one("Head"), col="trim", inward=lambda q: Y)

p = new("head", "iron")  # spangenhelm with a nasal
P, jb = dome(p, 1.0, face=44, point=0.10, cheek=0.075, nape=0.10)
brow_band(p, 1.05, 0.010, 0.030)
for a in (0, 90, 180, 270):
    r_ = [HC + Vector((-math.sin(rad(a)) * 0.103 * math.sin(t), -math.cos(rad(a)) * 0.126 * math.sin(t) + 0.004, 0.128 * math.cos(t) * (1 + 0.10 * (1 - t / 1.4) ** 3) + 0.004)) for t in (0.08, 0.5, 0.95, 1.4)]
    sd = Vector((math.cos(rad(a)), -math.sin(rad(a)), 0)) * 0.013
    band(p, [(c + sd, c - sd) for c in r_], one("Head"), col="trim", inward=lambda q: (HC - q).normalized())
band(p, [(HC + Vector((w_, -0.136 - d_, z_)), HC + Vector((-w_, -0.136 - d_, z_))) for w_, d_, z_ in ((0.014, 0, 0.035), (0.013, 0.008, -0.005), (0.018, 0.012, -0.045))], one("Head"), col="trim", inward=lambda q: Y)
aventail(p)

p = new("head", "steel")  # sallet: swept tail, raised visor, gilt comb
P, jb = dome(p, 1.02, face=42, cheek=0.088, nape=0.135, crest=0.07)
ang = lsp(rad(-74), rad(74), 9)
vis = lambda a, k: HC + Vector((-math.sin(a) * 0.112, -math.cos(a) * (0.142 + 0.016 * k * math.cos(a)) + 0.004, 0.022 + 0.062 * k * (0.35 + 0.65 * math.cos(a))))
grid(p, [[vis(a, k) for a in ang] for k in (1.0, 0.5, 0.0)], one("Head"), rim="accent", thick=0.008, inward=lambda q: (HC - q).normalized())
comb = [(HC + Vector((0, -math.sin(t) * 0.132, 0.134 * math.cos(t) + 0.004)), HC + Vector((0, -math.sin(t) * 0.152, 0.158 * math.cos(t) + 0.004))) for t in lsp(rad(52), rad(-78), 7)]
for off in (-0.004, 0.004):
    band(p, [(a + X * off, b + X * off * 0.3) for a, b in comb], one("Head"), col="accent", inward=lambda q, off=off: X * -off)
aventail(p, face=44)

p = new("head", "hound")  # a hound's mask drawn over the brow, with ears and a ruff
P, jb = dome(p, 1.04, face=40, cheek=0.080, nape=0.12)
snout = lambda u, t: HC + Vector((u * (0.052 - 0.020 * t), -0.128 - 0.062 * t, 0.070 - 0.030 * t - 0.018 * u * u))
grid(p, [[snout(u, t) for u in (1, 0.5, 0, -0.5, -1)] for t in (0, 0.5, 1)], one("Head"), rim="trim", thick=0.016, inward=lambda q: -Z)
for s in (1, -1):
    horn(p, HC + Vector((s * 0.058, 0.0, 0.100)), HC + Vector((s * 0.092, 0.030, 0.195)), 0.032, one("Head"), col="base", n=4)
    horn(p, HC + Vector((s * 0.024, -0.186, 0.030)), HC + Vector((s * 0.026, -0.180, -0.004)), 0.006, one("Head"), col="accent", n=3)
fur(p, [(HC + Vector((math.sin(a) * 0.104, math.cos(a) * 0.124, z)), Vector((math.sin(a), math.cos(a), 0))) for z in (-0.02, 0.05) for a in lsp(rad(-92), rad(92), 11)], 0.055, one("Head"))
aventail(p, face=42)

p = new("head", "bk")  # the Black Knight's closed helm: eye slit, gilt cross, swept horns
P, jb = dome(p, 1.05, face=52, brow=0.032, cheek=0.105, nape=0.13)
ang = lsp(rad(-60), rad(60), 7)
fp = lambda a, z, k: HC + Vector((-math.sin(a) * 0.110, -math.cos(a) * (0.134 + k * math.cos(a) ** 3), z))
grid(p, [[fp(a, z, k) for a in ang] for z, k in ((-0.004, 0.012), (-0.045, 0.026), (-0.085, 0.020), (-0.115, 0.0))], one("Head"), rim="accent", thick=0.008, inward=lambda q: Y)
grid(p, [[fp(a, z, 0.002) for a in ang] for z in (0.052, 0.024)], one("Head"), rim="accent", thick=0.012, inward=lambda q: Y)
band(p, [(fp(0, z, k + 0.006) + X * 0.008, fp(0, z, k + 0.006) - X * 0.008) for z, k in ((0.055, 0.002), (0.02, 0.006), (-0.004, 0.012), (-0.045, 0.026), (-0.085, 0.020))], one("Head"), inward=lambda q: Y)
for s in (1, -1):
    horn(p, HC + Vector((s * 0.088, -0.01, 0.075)), HC + Vector((s * 0.150, 0.055, 0.215)), 0.020, one("Head"), n=5, bend=Vector((s * 0.035, 0, -0.01)))
aventail(p, face=60)

# ---------- the rest, by style ----------
collar = [(Vector((-math.sin(a) * 0.150, -math.cos(a) * 0.115 - 0.004, 1.375 - 0.03 * (0.5 + 0.5 * math.cos(a)))), Vector((-math.sin(a), -math.cos(a), 0))) for a in lsp(rad(40), rad(320), 22)]
for style in STYLES:
    metal = style in ("iron", "steel", "bk")
    trim = {"steel": "accent", "bk": "accent", "hound": "accent"}.get(style, "trim")
    p = new("chest", style)
    cuirass(p, trim, ridge={"leather": 0.0, "hound": 0.0, "iron": 0.010, "steel": 0.018, "bk": 0.022}[style], plackart=metal)
    pauldrons(p, {"leather": 1, "hound": 1, "iron": 2, "steel": 3, "bk": 3}[style], {"leather": 0.8, "hound": 0.8, "iron": 1.0, "steel": 1.15, "bk": 1.3}[style],
              {"leather": 0.008, "hound": 0.006, "iron": 0.012, "steel": 0.014, "bk": 0.018}[style], trim, spike={"bk": 0.05, "steel": 0.012}.get(style, 0))
    if style == "leather":  # two buckled straps
        for z in (1.20, 1.115):
            P = wrap((0, 0, z + 0.013), (0, 0, z - 0.013), -Y, X, lsp(rad(-100), rad(100), 11), [0, 1], 0.028, 3, limits=(0.07, 0.2))
            grid(p, P, spine, col="trim", rim="trim", thick=0.006, inward=lambda q: (Vector((0, 0, q.z)) - q).normalized())
            c = P[0][5].lerp(P[1][5], 0.5)
            grid(p, [[c + Vector((u * 0.018, -0.006, v * 0.017)) for u in (-1, 1)] for v in (1, -1)], spine, col="accent", rim="accent", thick=0.006, inward=lambda q: Y)
    if style == "hound":
        fur(p, collar, 0.115, one("Spine2"), w=0.030)
        fur(p, [(q + Z * 0.018 - o * 0.02, o) for q, o in collar], 0.075, one("Spine2"), col="accent", w=0.026, down=0.4)
        for side, s in SIDES:
            a = J(side + "Arm")
            fur(p, [(a + Vector((s * 0.03, math.sin(t) * 0.075, 0.03 + math.cos(t) * 0.055)), Vector((s * 1.0, math.sin(t), 0.2 + math.cos(t)))) for t in lsp(-1.7, 1.7, 7)], 0.09, one(side + "Arm"), w=0.026, down=0.35)
    p = new("hands", style)
    vambraces(p, trim, {"leather": 0.006, "hound": 0.004, "iron": 0.014, "steel": 0.022, "bk": 0.026}[style], knuckle=metal)
    if style == "hound":
        for side, s in SIDES:
            c = J(side + "ForeArm").lerp(J(side + "Hand"), 0.2)
            fur(p, [(c + Vector((0, math.sin(t) * 0.052, math.cos(t) * 0.052)), Vector((-s * 1.1, math.sin(t), math.cos(t)))) for t in lsp(0, 5.5, 9)], 0.05, one(side + "ForeArm"), w=0.02, down=0)
    p = new("legs", style)
    legs(p, trim, tasset=3 if style in ("steel", "bk") else 2 if metal else 1, knee=0.012 if metal else 0.004, cuisse=metal)
    p = new("feet", style)
    feet(p, trim, lames=3 if metal else 1, cuff=0.014 if metal else 0.006)
    if style == "hound":
        for side, s in SIDES:
            c = J(side + "Leg").lerp(J(side + "Foot"), 0.16)
            fur(p, [(c + Vector((math.sin(t) * 0.066, math.cos(t) * 0.066, 0)), Vector((math.sin(t), math.cos(t), 0))) for t in lsp(0, 5.6, 10)], 0.06, one(side + "Leg"), w=0.024)

# The helmets are laid out round a rounder skull than this narrow one: draw them in to it, eyes behind the opening.
for p in pieces:
    if p.name.startswith("head_") and p.style != "leather":
        p.v = [Vector((v.x * 0.88, HC.y + (v.y - HC.y) * 0.93, v.z - 0.047)) for v in p.v]

mat = bpy.data.materials.new("hero_plates")
mat.use_backface_culling = False
objs, total = [], 0
for p in pieces:
    m = bpy.data.meshes.new(p.name)
    m.from_pydata([MI @ v for v in p.v], [], p.f)
    o = bpy.data.objects.new(p.name, m)
    bpy.context.scene.collection.objects.link(o)
    o.parent, o.matrix_world = arm, M
    m.materials.append(mat)
    m.polygons.foreach_set("use_smooth", [True] * len(m.polygons))
    c = m.color_attributes.new("Color", "FLOAT_COLOR", "CORNER")
    c.data.foreach_set("color", np.array([[*k.clip(0, 1), 1] for f in p.col for k in f], np.float32).ravel())
    q = m.attributes.new("_PBR", "FLOAT2", "CORNER")
    q.data.foreach_set("vector", np.array([v for f, v in zip(p.f, p.pbr) for _ in f], np.float32).ravel())
    # faces wound outwards from the bone they sit on
    m.set_sharp_from_angle(angle=rad(38))
    for g in {b for w in p.w for b in w}:
        o.vertex_groups.new(name="mixamorig:" + g)
    for i, w in enumerate(p.w):
        for b, k in w.items():
            if k > 0.001:
                o.vertex_groups["mixamorig:" + b].add([i], k, "REPLACE")
    o.modifiers.new("a", "ARMATURE").object = arm
    n = sum(len(f) - 2 for f in p.f)
    total += n
    print("PIECE", p.name, n)
    objs.append(o)
print("TOTAL", total, {s: sum(sum(len(f) - 2 for f in p.f) for p in pieces if p.style == s) for s in STYLES})
for a in list(bpy.data.actions):
    bpy.data.actions.remove(a)
arm.data.pose_position = "POSE"
for o in bpy.data.objects:
    o.select_set(o in objs or o is arm)
bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, "armour.glb"), export_format="GLB", use_selection=True, export_yup=True, export_attributes=True,
                          export_vertex_color="ACTIVE", export_all_vertex_colors=False, export_active_vertex_color_when_no_material=True,
                          export_animations=False, export_def_bones=False, export_rest_position_armature=True)
