"""Models Hearthfen's market stall, noticeboard and produce barrow as compact vertex-coloured geometry.

  blender --background --python tools/asset-pipeline/hearthfen_market.py -- web/src/game/world/hearthfen-market-meshes.ts

Original work, made here from primitives; no outside source. Colour and soft shading are baked per corner, so the game
adds the pieces to the village's own "flat" batch: no texture, no file to load, no extra draw. What Corrin lays out is
what he sells (data/shops.ts): bandages, hides, fibre, a stone pick, a bow. "detail" parts are left out on Low.
Game space is x, up, front (+z), metres, ground on 0.
"""
import base64, math, random, struct, sys
import bpy, bmesh
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

OUT = sys.argv[sys.argv.index("--") + 1]
OAK, DARK, PALE = (0x6e, 0x55, 0x3b), (0x4a, 0x3b, 0x2f), (0x96, 0x78, 0x52)
BONE, RUST, MOSS, GOLD = (0xd9, 0xc8, 0xa4), (0xa3, 0x4a, 0x2a), (0x5f, 0x6b, 0x40), (0xc0, 0x92, 0x3c)
HIDE, WICKER, IRON, STONE = (0x8a, 0x5a, 0x36), (0xa8, 0x7e, 0x46), (0x4c, 0x4c, 0x50), (0x8b, 0x86, 0x7b)


class Piece:
    def __init__(self, seed):
        self.v, self.f, self.c, self.low, self.r, self.detail = [], [], [], [], random.Random(seed), False

    def add(self, verts, faces, color, jitter=0.06):
        b = len(self.v)
        self.v += [Vector(p) for p in verts]
        for f in faces:
            k = 1 + self.r.uniform(-jitter, jitter)
            self.f.append([b + i for i in f])
            self.c.append(tuple(max(0, min(255, c * k)) for c in color))
            self.low.append(not self.detail)

    def box(self, at, size, color, rot=(0, 0, 0), wobble=0.0, taper=1.0, skip=()):
        w, h, d = (s / 2 for s in size)
        m = Matrix.Translation(at) @ Matrix.Rotation(rot[1], 4, "Y") @ Matrix.Rotation(rot[0], 4, "X") @ Matrix.Rotation(rot[2], 4, "Z")
        vs = [m @ (Vector((x * (taper if y > 0 else 1), y, z * (taper if y > 0 else 1))) + Vector([self.r.uniform(-wobble, wobble) for _ in range(3)]))
              for y in (-h, h) for x, z in ((-w, -d), (w, -d), (w, d), (-w, d))]
        fs = {"bottom": (0, 1, 2, 3), "top": (7, 6, 5, 4), "back": (4, 5, 1, 0), "right": (5, 6, 2, 1), "front": (6, 7, 3, 2), "left": (7, 4, 0, 3)}
        self.add(vs, [f for k, f in fs.items() if k not in skip], color)

    def lathe(self, at, rings, color, sides=8, top=None, rot=(0, 0, 0), bottom=False):
        """rings = (height, radius); a radius of 0 closes to a point. top = colour of a flat lid."""
        m = Matrix.Translation(at) @ Matrix.Rotation(rot[1], 4, "Y") @ Matrix.Rotation(rot[0], 4, "X") @ Matrix.Rotation(rot[2], 4, "Z")
        vs, idx = [], []
        for y, r in rings:
            if r == 0:
                idx.append([len(vs)] * sides); vs.append(m @ Vector((0, y, 0)))
            else:
                idx.append([len(vs) + i for i in range(sides)])
                vs += [m @ Vector((math.cos(2 * math.pi * i / sides) * r, y, math.sin(2 * math.pi * i / sides) * r)) for i in range(sides)]
        fs = []
        for a, b in zip(idx, idx[1:]):
            for i in range(sides):
                n = (i + 1) % sides
                q = []
                for k in (b[i], b[n], a[n], a[i]):
                    if k not in q: q.append(k)
                fs.append(tuple(q))
        self.add(vs, fs, color)
        if top: self.add([vs[i] for i in reversed(idx[-1])], [tuple(range(sides))], top)
        if bottom: self.add([vs[i] for i in idx[0]], [tuple(range(sides))], color)

    def ball(self, at, r, color, squash=1.0, detail=1):
        bm = bmesh.new()
        if detail: bmesh.ops.create_icosphere(bm, subdivisions=1, radius=r)
        else:
            for p in ((r, 0, 0), (-r, 0, 0), (0, r, 0), (0, -r, 0), (0, 0, r), (0, 0, -r)): bm.verts.new(p)
            bmesh.ops.convex_hull(bm, input=bm.verts)
        m = Matrix.Translation(at) @ Matrix.Diagonal((1, squash, 1, 1)) @ Matrix.Rotation(self.r.uniform(0, 6), 4, "Y") @ Matrix.Rotation(self.r.uniform(-0.4, 0.4), 4, "X")
        bm.verts.index_update()
        self.add([m @ v.co for v in bm.verts], [tuple(v.index for v in f.verts) for f in bm.faces], color, 0.1)
        bm.free()

    def sheet(self, pts, faces, color):
        """Cloth: the same faces seen from both sides, a hair apart."""
        self.add(pts, faces, color, 0.05)
        self.add(pts, [tuple(reversed(f)) for f in faces], tuple(c * 0.72 for c in color), 0.05)

    def rod(self, a, b, t, color):
        a, b = Vector(a), Vector(b)
        d = (b - a); q = d.to_track_quat("Y", "Z").to_matrix().to_4x4()
        m = Matrix.Translation(a) @ q
        vs = [m @ Vector((x * t, y, z * t)) for y in (0, d.length) for x, z in ((-1, -0.6), (1, -0.6), (0, 1))]
        self.add(vs, [(3, 4, 1, 0), (4, 5, 2, 1), (5, 3, 0, 2), (5, 4, 3), (0, 1, 2)], color)


def pumpkin(p, at, r):
    p.lathe(at, [(0, r * 0.55), (r * 0.62, r), (r * 1.2, r * 0.5)], (0xc9, 0x74, 0x2a), 7, (0xa8, 0x5c, 0x22))
    p.box((at[0], at[1] + r * 1.3, at[2]), (r * 0.18, r * 0.34, r * 0.18), MOSS, (0.2, 0, 0.3), skip=("bottom",))


def sack(p, at, r, grain):
    p.lathe(at, [(0, r * 0.82), (r * 0.8, r), (r * 1.7, r * 0.72), (r * 1.95, r * 0.9)], (0xb3, 0x9c, 0x76), 7, grain)


def basket(p, at, r, h):
    p.lathe(at, [(0, r * 0.72), (h, r)], WICKER, 8, (0x5a, 0x40, 0x26))
    p.lathe((at[0], at[1] + h - 0.03, at[2]), [(0, r * 1.02), (0.05, r * 1.06), (0.05, r * 0.86)], (0x8a, 0x62, 0x34), 8)


# ---- Corrin's stall: posts, striped awning, and his stock on the counter (top at 0.9, front at z = 1.05)
s = Piece(3)
for x in (-1.42, 1.42):
    s.box((x, 1.3, -0.82), (0.14, 2.6, 0.14), DARK, wobble=0.008, skip=("bottom",))
    s.box((x, 1.12, 0.92), (0.14, 2.24, 0.14), DARK, wobble=0.008, skip=("bottom",))
for i in range(8):
    x0, x1 = -1.68 + i * 0.42, -1.26 + i * 0.42
    sag = 0.03 * math.sin(i * 1.7)
    c = (0x74, 0x3d, 0x29) if i % 2 == 0 else (0xa8, 0x97, 0x76)                               # sun-faded madder and old linen
    rows = [(-1.08, 2.68), (0.1, 2.44 + sag), (1.24, 2.24)]
    pts = [(x, y, z) for z, y in rows for x in (x0, x1)]
    s.sheet(pts, [(0, 2, 3, 1), (2, 4, 5, 3)], c)
    s.sheet([(x0, 2.24, 1.24), (x1, 2.24, 1.24), (x1, 2.08, 1.27), ((x0 + x1) / 2, 1.95, 1.27), (x0, 2.08, 1.27)], [(4, 3, 2, 1, 0)], c)
# a moss runner with a gold hem over the front of the counter
s.add([(-0.62, 0.912, 0.35), (0.62, 0.912, 0.35), (0.62, 0.912, 1.07), (-0.62, 0.912, 1.07), (0.62, 0.42, 1.09), (0, 0.27, 1.09), (-0.62, 0.42, 1.09)],
      [(3, 2, 1, 0), (6, 5, 4, 2, 3)], MOSS)
s.add([(-0.62, 0.48, 1.095), (-0.62, 0.42, 1.095), (0, 0.27, 1.095), (0.62, 0.42, 1.095), (0.62, 0.48, 1.095), (0, 0.33, 1.095)], [(0, 1, 2, 5), (5, 2, 3, 4)], GOLD)
for i, c in enumerate((HIDE, (0x6d, 0x46, 0x2c), (0xa4, 0x72, 0x48))):                       # hides
    s.box((-1.08 + 0.02 * i, 0.935 + i * 0.065, 0.62), (0.56 - i * 0.05, 0.06, 0.52), c, (0, 0.12 * i - 0.1, 0), 0.02, skip=("bottom",))
for x, y in ((-0.46, 0), (-0.29, 0), (-0.375, 0.13)):       # rolled bandages
    s.lathe((x, 0.985 + y, 0.52), [(0, 0.08), (0.34, 0.08)], (0xe4, 0xd8, 0xbc), 6, (0xb9, 0xa8, 0x88), (math.pi / 2, 0, 0))
s.lathe((0.12, 0.9, 0.66), [(0, 0.2), (0.05, 0.23), (0.1, 0.19), (0.1, 0.09), (0.01, 0.08)], (0xb8, 0x9d, 0x5a), 8)   # a coil of fibre
# scales, the oldest sign for trade
s.lathe((0.66, 0.9, 0.62), [(0, 0.11), (0.04, 0.04), (0.44, 0.02)], GOLD, 5)
s.box((0.66, 1.34, 0.62), (0.52, 0.03, 0.03), GOLD, (0, 0.15, 0.07))
for e in (-1, 1):
    px, py, pz = 0.66 + e * 0.25, 1.14 + e * 0.018, 0.62 - e * 0.04
    s.lathe((px, py - 0.05, pz), [(0, 0.05), (0.05, 0.11)], GOLD, 6, (0x8a, 0x66, 0x28), bottom=True)
    s.rod((px, py, pz), (px, 1.34 + e * 0.018, pz), 0.008, DARK)
# the stone pick, propped on the counter's north end
s.rod((1.2, 0.93, 0.95), (1.02, 1.02, 0.2), 0.026, PALE)
s.add([(0.74, 1.0, 0.26), (1.03, 1.1, 0.17), (1.03, 0.96, 0.27), (1.34, 1.0, 0.3), (1.03, 1.03, 0.3), (1.03, 1.03, 0.14)],
      [(0, 4, 1), (0, 2, 4), (0, 5, 2), (0, 1, 5), (3, 1, 4), (3, 4, 2), (3, 2, 5), (3, 5, 1)], STONE)
# the hunting bow, hung on the south end where the road first shows the stall
bow = [(-1.54 - 0.0, 1.0 + 0.95 * k / 5, 0.92 - 0.24 * math.sin(math.pi * k / 5)) for k in range(6)]
for a, b in zip(bow, bow[1:]): s.rod(a, b, 0.024, (0x7a, 0x4e, 0x28))
s.rod(bow[0], bow[-1], 0.006, BONE)
sack(s, (1.14, 0, 1.36), 0.25, (0xcf, 0xa8, 0x55))
sack(s, (1.62, 0, 1.24), 0.22, (0x8d, 0x5c, 0x36))
s.detail = True
s.box((0, 1.5, -0.82), (2.75, 0.05, 0.3), OAK)                                                 # a shelf of jars behind him
for i, c in enumerate(((0xc8, 0x86, 0x2a), (0x7c, 0x3d, 0x2c), (0xc8, 0x86, 0x2a), (0x5c, 0x6a, 0x4a), (0xb8, 0x6e, 0x24))):
    s.lathe((-1.05 + i * 0.52, 1.525, -0.8), [(0, 0.09), (0.19, 0.095), (0.24, 0.06)], c, 6, BONE)
for x, c in ((-1.0, MOSS), (-0.62, (0x9c, 0x80, 0x3c)), (1.02, MOSS)):                          # drying herbs
    s.lathe((x, 1.72, 0.86), [(0, 0.10), (0.2, 0.055), (0.46, 0.0)], c, 5, bottom=True)

# ---- the noticeboard: planks between two posts under a little shingled roof (papers are drawn by the game)
b = Piece(7)
for x in (-1.2, 1.2):
    b.box((x, 1.22, 0), (0.17, 2.44, 0.17), DARK, wobble=0.01, skip=("bottom",))
    for k in range(3):
        a = k * 2.1 + x
        b.box((x + math.cos(a) * 0.17, 0.07, math.sin(a) * 0.17), (0.26, 0.2, 0.22), STONE, (0, a, 0), 0.03, 0.7, skip=("bottom",))
for k in range(4):
    b.box((0, 0.98 + k * 0.315, 0), (2.26, 0.305, 0.07), (OAK, (0x76, 0x5c, 0x40), (0x66, 0x4e, 0x36), (0x7a, 0x60, 0x43))[k], (0, 0, 0.006 * (-1) ** k), 0.006, skip=())
b.box((0, 0.79, 0.03), (2.4, 0.09, 0.16), DARK, skip=("back",))
b.box((0, 2.22, 0.02), (2.62, 0.13, 0.14), DARK)
for side in (-1, 1):
    for row, (z, y) in enumerate(((0.36, 2.35), (0.15, 2.5))):
        for x, w in (((-0.74, 1.46), (0.74, 1.46)) if row == 0 else ((0, 2.9),)):
            b.box((x, y, side * z), (w, 0.045, 0.32), (0x5a, 0x4c, 0x42) if (row + (x > 0)) % 2 else (0x67, 0x58, 0x4a), (side * 0.62, 0, 0), 0.012, skip=("back" if side > 0 else "front",))
b.box((0, 2.61, 0), (3.0, 0.07, 0.12), DARK)
b.box((-1.38, 2.2, 0.16), (0.05, 0.05, 0.5), IRON)                                              # the lantern's arm
b.detail = True
for x, z, r in ((0.95, 0.34, 0.12), (1.12, 0.42, 0.09), (-0.9, 0.32, 0.1)): b.ball((x, r * 0.5, z), r, MOSS, 0.8)
for x, z in ((0.9, 0.5), (1.02, 0.56), (1.18, 0.55), (-0.85, 0.45)): b.ball((x, 0.17, z), 0.045, GOLD, 1, 0)

# ---- a farm barrow drawn up beside the road, heaped with the week's picking
c = Piece(11)
c.box((0, 0.62, 0), (1.0, 0.34, 1.5), OAK, taper=1.18, wobble=0.012)
for x in (-0.6, 0.6): c.box((x, 0.8, 0), (0.06, 0.07, 1.8), DARK, skip=("bottom",))
for z in (-0.88, 0.88): c.box((0, 0.8, z), (1.2, 0.07, 0.06), DARK, skip=("bottom",))
for x in (-0.68, 0.68):
    c.lathe((x + 0.04, 0.44, 0.1), [(0, 0.44), (0.08, 0.44)], DARK, 9, OAK, (0, 0, math.pi / 2), True)
    c.rod((x * 0.7, 0.7, -0.75), (x * 0.62, 0.92, -1.75), 0.04, PALE)
    c.box((x * 0.6, 0.28, -0.6), (0.07, 0.56, 0.07), DARK, skip=("bottom", "top"))
for x, y, z, r in ((-0.3, 0.86, 0.5, 0.2), (0.12, 0.88, 0.55, 0.19), (-0.1, 1.05, 0.42, 0.18), (0.36, 0.84, 0.28, 0.18)):
    c.ball((x, y, z), r, (0x7c, 0x92, 0x4a), 0.85)
pumpkin(c, (-0.24, 0.77, -0.02), 0.22)
pumpkin(c, (0.22, 0.77, -0.22), 0.19)
basket(c, (1.05, 0, 0.62), 0.27, 0.3)
c.detail = True
for i in range(6): c.rod((-0.42 + i * 0.09, 0.83, -0.36 - 0.02 * (i % 2)), (-0.40 + i * 0.09, 0.86, -0.66), 0.036, (0xcf, 0x6e, 0x28))
for i in range(4): c.ball((-0.36 + i * 0.13, 0.86, -0.3), 0.07, MOSS, 0.7, 0)
for k in range(7):
    a = k * 1.05
    q = 0.15 if k < 6 else 0
    c.ball((1.05 + math.cos(a) * q, 0.31 + (0.07 if k == 6 else 0), 0.62 + math.sin(a) * q), 0.085, (0xb2, 0x3c, 0x26) if k % 3 else (0xc8, 0x9a, 0x3a), 0.95, 1)
pumpkin(c, (0.98, 0, 0.02), 0.2)


def shade(p):
    """Sky light per corner: how much of a cone round the normal is open, ground included."""
    tris, cols, low = [], [], []
    for f, col, l in zip(p.f, p.c, p.low):
        for i in range(1, len(f) - 1):
            t = (f[0], f[i], f[i + 1])
            if (p.v[t[1]] - p.v[t[0]]).cross(p.v[t[2]] - p.v[t[0]]).length < 1e-7: continue
            tris.append(t); cols.append(col); low.append(l)
    tree = BVHTree.FromPolygons([tuple(v) for v in p.v] + [(-9, 0, -9), (9, 0, -9), (9, 0, 9), (-9, 0, 9)], tris + [(len(p.v), len(p.v) + 3, len(p.v) + 2, len(p.v) + 1)])
    rays = [Vector((math.sin(a) * math.cos(q), math.cos(a), math.sin(a) * math.sin(q))) for a, n in ((0.15, 1), (0.7, 5), (1.2, 7)) for q in [2 * math.pi * k / n for k in range(n)]]
    out = []
    for t in tris:
        a, b_, c_ = (p.v[i] for i in t)
        n = (b_ - a).cross(c_ - a).normalized()
        q = Vector((0, 1, 0)).rotation_difference(n)
        mid = (a + b_ + c_) / 3
        row = []
        for i in t:
            o = p.v[i].lerp(mid, 0.12) + n * 0.006
            hit = 0.0
            for d in rays:
                h = tree.ray_cast(o, q @ d, 0.7)
                if h[0] is not None: hit += 1 - h[3] / 0.7
            row.append(int(255 * (1 - 0.62 * min(1, 1.25 * hit / len(rays)))))
        out.append(row)
    return tris, cols, out, low


lines = ["// Generated by tools/asset-pipeline/hearthfen_market.py (Blender 5.3.0). Original work. Edit the script, not this file.", ""]
for name, p, doc in (("STALL", s, "Corrin's stall and stock"), ("BOARD", b, "the noticeboard, without its papers"), ("BARROW", c, "a farm barrow and a basket of apples")):
    tris, cols, ao, low = shade(p)
    order = sorted(range(len(tris)), key=lambda i: not low[i])
    used = sorted({i for t in tris for i in t})
    at = {k: n for n, k in enumerate(used)}
    n_low = sum(low)
    raw = struct.pack("<HHH", len(used), len(tris), n_low)
    raw += b"".join(struct.pack("<3h", *(round(q * 1000) for q in p.v[i])) for i in used)
    raw += b"".join(struct.pack("<3H", *(at[i] for i in tris[k])) for k in order)
    raw += b"".join(bytes([*(int(q) for q in cols[k]), *ao[k]]) for k in order)
    lines += [f"/** {doc}: {len(tris)} triangles, {n_low} on Low */", f'export const {name}_MESH = "{base64.b64encode(raw).decode()}";', ""]
    print(name, len(tris), "triangles,", n_low, "on Low, lowest", round(min(v.y for v in p.v), 3))
open(OUT, "w").write("\n".join(lines[:-1]) + "\n")
