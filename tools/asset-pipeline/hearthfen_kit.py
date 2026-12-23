"""Shared by the Hearthfen prop scripts: primitives, baked sky light, and the packed form world/hearthfen-market.ts unpacks.

Game space is x, up, front (+z), metres, ground on 0. Parts added while `detail` is set are left out on Low.
"""
import base64, math, random, struct
import bmesh
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

OAK, DARK, PALE = (0x6e, 0x55, 0x3b), (0x4a, 0x3b, 0x2f), (0x96, 0x78, 0x52)
BONE, RUST, MOSS, GOLD = (0xd9, 0xc8, 0xa4), (0xa3, 0x4a, 0x2a), (0x5f, 0x6b, 0x40), (0xc0, 0x92, 0x3c)
HIDE, WICKER, IRON, STONE = (0x8a, 0x5a, 0x36), (0xa8, 0x7e, 0x46), (0x4c, 0x4c, 0x50), (0x8b, 0x86, 0x7b)


class Piece:
    def __init__(self, seed):
        self.v, self.f, self.c, self.low, self.r, self.detail = [], [], [], [], random.Random(seed), False
        self.near = []                                                                            # other pieces that shade and hide this one, though packed apart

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


def sack(p, at, r, grain):
    p.lathe(at, [(0, r * 0.82), (r * 0.8, r), (r * 1.7, r * 0.72), (r * 1.95, r * 0.9)], (0xb3, 0x9c, 0x76), 7, grain)


def basket(p, at, r, h):
    p.lathe(at, [(0, r * 0.72), (h, r)], WICKER, 8, (0x5a, 0x40, 0x26))
    p.lathe((at[0], at[1] + h - 0.03, at[2]), [(0, r * 1.02), (0.05, r * 1.06), (0.05, r * 0.86)], (0x8a, 0x62, 0x34), 8)


def visible(tree, a, b, c, reach=0.6):
    """False for a face buried in another part or the ground: every line out of it, from every part of it, stops short."""
    n = (b - a).cross(c - a).normalized()
    q = Vector((0, 1, 0)).rotation_difference(n)
    for i in range(7):
        for j in range(7 - i):
            u, v = 0.02 + 0.94 * i / 6, 0.02 + 0.94 * j / 6
            o = a * (1 - u - v) + b * u + c * v + n * 0.002
            for k in range(33):
                t, f = math.acos(1 - (k + 0.5) / 33.5), k * 2.399963
                if tree.ray_cast(o, q @ Vector((math.sin(t) * math.cos(f), math.cos(t), math.sin(t) * math.sin(f))), reach)[0] is None: return True
    return False


def shade(p):
    """Sky light per corner: how much of a cone round the normal is open, ground included."""
    tris, cols, low = [], [], []
    for f, col, l in zip(p.f, p.c, p.low):
        for i in range(1, len(f) - 1):
            t = (f[0], f[i], f[i + 1])
            if (p.v[t[1]] - p.v[t[0]]).cross(p.v[t[2]] - p.v[t[0]]).length < 1e-7: continue
            tris.append(t); cols.append(col); low.append(l)
    points, faces = [tuple(v) for v in p.v] + [(-9, 0, -9), (9, 0, -9), (9, 0, 9), (-9, 0, 9)], tris + [(len(p.v), len(p.v) + 3, len(p.v) + 2, len(p.v) + 1)]
    for o in p.near:
        faces = faces + [tuple(len(points) + i for i in (f[0], f[k], f[k + 1])) for f in o.f for k in range(1, len(f) - 1)]
        points += [tuple(v) for v in o.v]
    tree = BVHTree.FromPolygons(points, faces)
    seen = [visible(tree, *(p.v[i] for i in t)) for t in tris]                                     # nobody can see it: do not ship it
    tris, cols, low = ([q for q, s in zip(part, seen) if s] for part in (tris, cols, low))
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


def write(out, script, pieces):
    """pieces = (NAME, Piece, what it is); writes one packed constant for each."""
    lines = [f"// Generated by tools/asset-pipeline/{script} (Blender 5.3.0). Original work. Edit the script, not this file.", ""]
    for name, p, doc in pieces:
        tris, cols, ao, low = shade(p)
        order = sorted(range(len(tris)), key=lambda i: not low[i])
        used = sorted({i for t in tris for i in t})
        at = {k: n for n, k in enumerate(used)}
        n_low = sum(low)
        raw = struct.pack("<HHH", len(used), len(tris), n_low)
        mm = [[round(q * 1000) for q in p.v[i]] for i in used]                                    # 11, 10 and 11 bits across the piece: within 3 mm
        lo = [min(c) for c in zip(*mm)]
        span = [max(1, max(c) - l) for c, l in zip(zip(*mm), lo)]
        raw += struct.pack("<3h3H", *lo, *span)
        for q in mm:
            x, y, z = (round((c - l) / s * m) for c, l, s, m in zip(q, lo, span, (2047, 1023, 2047)))
            raw += struct.pack("<I", x | y << 11 | z << 21)
        paint, shades = [], []
        for k in order:                                                                           # three shades of 5 bits, and a colour in 16 (5, 6, 5)
            r, g, b = (round(q / 255 * m) for q, m in zip(cols[k], (31, 63, 31)))
            x, y, z = (round(q / 255 * 31) for q in ao[k])
            paint.append(r << 11 | g << 5 | b)
            shades.append(x << 10 | y << 5 | z)
        palette = sorted(set(paint))
        raw += struct.pack(f"<{len(shades)}HH{len(palette)}H", *shades, len(palette), *palette) + bytes(palette.index(q) for q in paint)
        steps, last = [], 0
        for k in order:                                                                           # a face's corners always lie close together in the list
            a, b, c = (at[i] for i in tris[k])
            raw += struct.pack("<bb", b - a, c - a)
            step, last = a - last, a
            while step >= 127: steps.append(127); step -= 127                                     # a full step says another follows
            while step <= -128: steps.append(-128); step += 128
            steps.append(step)
        raw += struct.pack(f"<{len(steps)}b", *steps)
        lines += [f"/** {doc}: {len(tris)} triangles, {n_low} on Low */", f'export const {name}_MESH = "{base64.b64encode(raw).decode()}";', ""]
        print(name, len(tris), "triangles,", n_low, "on Low, lowest", round(min(v.y for v in p.v), 3))
    open(out, "w").write("\n".join(lines[:-1]) + "\n")
