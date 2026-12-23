"""Models the homestead's Stone Furnace and Home Forge and writes them as compact vertex-coloured geometry.

  blender --background --python tools/asset-pipeline/homestead_stations.py -- web/src/game/world/station-meshes.ts

Original work, made here from primitives; no outside source. Colour and soft shading are baked per corner, so the game
draws a station in the homestead's one shared material: no texture, no extra draw. "hot" is the coal bed alone, drawn
only while a station is lit. Game space is x, up, front (+z), metres, feet on 0.
"""
import base64, math, random, struct, sys
import bpy, bmesh
from mathutils import Vector, Matrix, noise
from mathutils.bvhtree import BVHTree

args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
STONE = [(0x8d, 0x86, 0x78), (0x7a, 0x74, 0x6c), (0x9b, 0x91, 0x7f), (0x6f, 0x6b, 0x6a), (0x84, 0x7a, 0x6a)]
CLAY, SOOT, OAK, DARK_OAK = (0x8e, 0x78, 0x5e), (0x2a, 0x25, 0x24), (0x7c, 0x63, 0x45), (0x55, 0x45, 0x34)
LEATHER, IRON, COPPER, MOSS = (0x63, 0x48, 0x35), (0x4a, 0x4d, 0x50), (0xb8, 0x6a, 0x3c), (0x66, 0x70, 0x3e)
COALS = [(0xb0, 0x30, 0x10), (0xd8, 0x48, 0x14), (0x8c, 0x22, 0x0c)]


class Mesh:
    def __init__(self, seed):
        self.v, self.f, self.c, self.r = [], [], [], random.Random(seed)

    def add(self, verts, faces, color, jitter=0.0):
        base = len(self.v)
        self.v += [Vector(v) for v in verts]
        for f in faces:
            k = 1 + self.r.uniform(-jitter, jitter)
            self.f.append([base + i for i in f])
            self.c.append(tuple(min(255, c * k) for c in color))

    def box(self, at, size, color, yaw=0.0, wobble=0.0, taper=1.0, tilt=0.0, skip=(), jitter=0.05):
        """A block whose corners wander. y is up."""
        w, h, d = (s / 2 for s in size)
        m = Matrix.Rotation(yaw, 4, "Y") @ Matrix.Rotation(tilt, 4, "Z")
        vs = []
        for y in (-h, h):
            t = taper if y > 0 else 1
            for x, z in ((-w, -d), (w, -d), (w, d), (-w, d)):
                p = Vector((x * t, y, z * t)) + Vector([self.r.uniform(-wobble, wobble) for _ in range(3)])
                vs.append(m @ p + Vector(at))
        faces = {"bottom": (0, 1, 2, 3), "top": (7, 6, 5, 4), "back": (4, 5, 1, 0), "right": (5, 6, 2, 1), "front": (6, 7, 3, 2), "left": (7, 4, 0, 3)}
        self.add(vs, [f for k, f in faces.items() if k not in skip], color, jitter)

    def stone(self, at, size, yaw=0.0, color=None, wobble=0.022):
        """A quarried block with a chipped outer face: the front is pulled in at its edges so it catches light."""
        w, h, d = (s / 2 for s in size)
        inset = min(w, h) * 0.24
        m = Matrix.Rotation(yaw, 4, "Y")
        j = lambda k=1.0: Vector([self.r.uniform(-wobble, wobble) * k for _ in range(3)])
        ring = [(-w, -h), (w, -h), (w, h), (-w, h)]
        back = [Vector((x, y, -d)) for x, y in ring]
        mid = [Vector((x, y, d * 0.55)) + j() for x, y in ring]
        face = [Vector((x - math.copysign(inset, x), y - math.copysign(inset, y), d)) + j(1.2) for x, y in ring]
        vs = [m @ p + Vector(at) for p in back + mid + face]
        fs = [(8, 9, 10, 11)]
        for i in range(4):
            n = (i + 1) % 4
            fs += [(4 + i, 4 + n, 8 + n, 8 + i), (i, n, 4 + n, 4 + i)]
        self.add(vs, fs, color or self.r.choice(STONE), 0.07)

    def tube(self, at, r0, r1, h, color, sides=8, wobble=0.0, cap=True, squash=1.0):
        vs = []
        for y, r in ((0, r0), (h, r1)):
            for i in range(sides):
                a = 2 * math.pi * i / sides
                q = r + self.r.uniform(-wobble, wobble)
                vs.append((at[0] + math.cos(a) * q, at[1] + y, at[2] + math.sin(a) * q * squash))
        fs = [(sides + i, sides + (i + 1) % sides, (i + 1) % sides, i) for i in range(sides)]
        if cap:
            fs.append(tuple(range(2 * sides - 1, sides - 1, -1)))
        self.add(vs, fs, color, 0.05)

    def lump(self, at, r, color, squash=0.7):
        t = [(0, 1, 0), (0.94, -0.2, 0), (-0.47, -0.2, 0.82), (-0.47, -0.2, -0.82)]
        a = self.r.uniform(0, 6.3)
        m = Matrix.Rotation(a, 4, "Y")
        self.add([m @ Vector((x * r, y * r * squash, z * r)) + Vector(at) for x, y, z in t], [(0, 2, 1), (0, 3, 2), (0, 1, 3)], color, 0.12)


def flames(m, at, spread, tall):
    """Upright tongues, the deep ones behind, amber before them, a pale core in front: a fire at any size."""
    for x, z, w, h, c in [(-0.62, -0.5, 0.5, 0.72, (0xd8, 0x46, 0x10)), (0.0, -0.6, 0.62, 1.0, (0xe4, 0x54, 0x12)), (0.62, -0.45, 0.5, 0.64, (0xd8, 0x46, 0x10)),
                          (-0.24, 0.1, 0.42, 0.62, (0xff, 0x92, 0x26)), (0.3, 0.15, 0.4, 0.7, (0xff, 0x86, 0x20)), (0.03, 0.55, 0.3, 0.42, (0xff, 0xd8, 0x80))]:
        cx, cz, r, h = at[0] + x * spread, at[2] + z * spread * 0.5, w * spread * 0.62, h * tall
        lean = m.r.uniform(-0.25, 0.25) * r
        vs = [(cx - r * 0.7, at[1], cz), (cx, at[1], cz + r * 0.5), (cx + r * 0.7, at[1], cz), (cx - r + lean * 0.3, at[1] + h * 0.34, cz), (cx, at[1] + h * 0.3, cz + r * 0.6),
              (cx + r + lean * 0.3, at[1] + h * 0.34, cz), (cx + lean * 2, at[1] + h, cz)]
        m.add(vs, [(0, 1, 4, 3), (1, 2, 5, 4), (3, 4, 6), (4, 5, 6)], c)


def wall_ring(m, y, h, hw, hd, gap=None, inward=0.0, depth=0.16):
    """One course of stones round a rectangle, joints broken by the course above. gap = half-width left open in front."""
    for side in range(4):
        along, off, yaw = [(hw, hd, 0), (hd, hw, math.pi / 2), (hw, hd, math.pi), (hd, hw, -math.pi / 2)][side]
        n = 3 if along > 0.5 else 2
        cuts = [-along + 2 * along * i / n + (m.r.uniform(-0.05, 0.05) if 0 < i < n else 0) for i in range(n + 1)]
        spans = list(zip(cuts, cuts[1:]))
        if side == 0 and gap:
            spans = [(-along, -gap), (gap, along)]
        for a, b in spans:
            c = Vector(((a + b) / 2, 0, off - depth / 2 + m.r.uniform(0, 0.03)))
            p = Matrix.Rotation(yaw, 4, "Y") @ c
            m.stone((p.x, y + h / 2, p.z), (b - a - 0.018, h - 0.016, depth), yaw)


def bellows(m, x, y, z, yaw, s=1.0):
    r = Matrix.Rotation(yaw, 4, "Y")
    def at(px, py, pz):
        p = r @ Vector((px * s, py * s, pz * s))
        return (x + p.x, y + p.y, z + p.z)
    prof = [(-0.36, 0.17), (-0.12, 0.2), (0.16, 0.13), (0.3, 0.04)]
    for h, tilt, col in ((0.0, 0, OAK), (0.2, 1, OAK)):
        vs = []
        for dy in (0, 0.035):
            for px, w in prof:
                lift = h * (1 - (px + 0.36) / 0.7) if tilt else 0
                vs += [at(px, lift + dy, -w), at(px, lift + dy, w)]
        fs = []
        for i in range(3):
            a, b = 2 * i, 2 * i + 2
            fs += [(8 + a, 8 + a + 1, 8 + b + 1, 8 + b), (a, b, b + 1, a + 1), (a, 8 + a, 8 + b, b), (a + 1, b + 1, 8 + b + 1, 8 + a + 1)]
        fs.append((0, 1, 9, 8))
        m.add(vs, fs, col, 0.06)
    vs = []
    for px, w in prof[:3]:
        lift = 0.2 * (1 - (px + 0.36) / 0.7)
        for k, q in ((0.035, 0.86), (lift / 2 + 0.02, 1.04), (lift, 0.86)):
            vs += [at(px, k, -w * q), at(px, k, w * q)]
    fs = []
    for i in range(2):
        for k in range(2):
            a, b = i * 6 + k * 2, i * 6 + 6 + k * 2
            fs += [(a, a + 2, b + 2, b), (a + 1, b + 1, b + 3, a + 3)]
    fs += [(0, 1, 3, 2), (2, 3, 5, 4)]
    m.add(vs, fs, LEATHER, 0.1)
    m.box(at(0.36, 0.035, 0), (0.16 * s, 0.05, 0.05), IRON, yaw)
    m.box(at(-0.44, 0.21, 0), (0.18 * s, 0.03, 0.05), DARK_OAK, yaw)


def furnace():
    m, hot = Mesh(11), Mesh(12)
    # the hearth: three courses of fieldstone, open in front
    for i, (y, h, hw, hd) in enumerate([(0, 0.27, 0.62, 0.5), (0.27, 0.25, 0.59, 0.48), (0.52, 0.24, 0.56, 0.46)]):
        wall_ring(m, y, h, hw, hd, gap=0.23)
    # inside of the mouth, black with use
    for at, size, skip in [((-0.33, 0.38, 0.0), (0.2, 0.76, 0.7), ("left", "back", "bottom")), ((0.33, 0.38, 0.0), (0.2, 0.76, 0.7), ("right", "back", "bottom")),
                           ((0, 0.38, -0.2), (0.6, 0.76, 0.2), ("left", "right", "back", "bottom")), ((0, 0.07, 0.12), (0.46, 0.14, 0.62), ("left", "right", "back", "bottom"))]:
        m.box(at, size, SOOT, skip=skip)
    # the arch: a ring of wedge stones, its keystone proud
    for k in range(7):
        a = math.pi * (0.06 + 0.88 * k / 6)
        c = (math.cos(a) * 0.3, 0.44 + math.sin(a) * 0.3, 0.44 + (0.03 if k == 3 else 0))
        w = 0.135
        rot = Matrix.Rotation(a - math.pi / 2, 4, "Z")
        vs = []
        for z in (-0.1, 0.1):
            for x, y in ((-w * 0.38, -0.1), (w * 0.38, -0.1), (w * 0.56, 0.1), (-w * 0.56, 0.1)):
                p = rot @ Vector((x, y, 0))
                vs.append((c[0] + p.x, c[1] + p.y, c[2] + z + m.r.uniform(-0.012, 0.012)))
        m.add(vs, [(4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], (0xb2, 0x9c, 0x7e) if k == 3 else STONE[2 if k % 2 else 0], 0.04)
    # shoulder and shaft, daubed with clay between two stone collars
    wall_ring(m, 0.76, 0.2, 0.5, 0.42, depth=0.2)
    m.box((0, 1.03, -0.02), (0.84, 0.2, 0.7), CLAY, wobble=0.02, taper=0.72, skip=("bottom",))
    for y, r in ((1.1, 0.33), (1.31, 0.295), (1.52, 0.26)):
        m.tube((0, y, -0.04), r, r - 0.022, 0.215, CLAY, 8, 0.006)
    for k in range(7):
        a = 2 * math.pi * k / 7 + 0.2
        m.stone((math.sin(a) * 0.2, 1.75, -0.04 + math.cos(a) * 0.2), (0.21, 0.17, 0.15), a)
    m.tube((0, 1.77, -0.04), 0.17, 0.17, 0.02, SOOT, 7)
    # the sill, with a casting mould of three copper-bright bars
    m.stone((0, 0.075, 0.58), (0.72, 0.15, 0.3), 0, STONE[3])
    m.box((0.02, 0.17, 0.59), (0.4, 0.05, 0.2), IRON, 0.08)
    for x in (-0.12, 0, 0.12):
        m.box((0.02 + x, 0.2, 0.59 - x * 0.08), (0.075, 0.03, 0.15), COPPER, 0.08, taper=0.8, skip=("bottom",))
    bellows(m, -0.75, 0.22, -0.02, 0, 0.52)
    m.box((-0.8, 0.1, -0.02), (0.26, 0.2, 0.18), DARK_OAK, wobble=0.01, skip=("bottom",))
    for k in range(9):
        m.lump((0.72 + m.r.uniform(-0.12, 0.12), 0.05 + (0.08 if k > 6 else 0), 0.3 + m.r.uniform(-0.16, 0.16)), 0.09, SOOT)
    for x in range(-2, 3):
        for z in range(3):
            hot.lump((x * 0.085 + hot.r.uniform(-0.02, 0.02), 0.16, 0.05 + z * 0.12), 0.08, hot.r.choice(COALS))
    flames(hot, (0, 0.17, 0.2), 0.2, 0.42)
    return m, hot, lambda p: math.exp(-((p.x / 0.3) ** 2 + ((p.y - 0.95) / 0.22) ** 2)) * (p.z > 0.2) * 0.6 + 0.5 * max(0, (p.y - 1.6) / 0.3)


def forge():
    m, hot = Mesh(21), Mesh(22)
    for y, h, hw, hd in [(0, 0.24, 0.66, 0.5), (0.24, 0.22, 0.63, 0.48), (0.46, 0.2, 0.62, 0.47)]:
        wall_ring(m, y, h, hw, hd)
    # hearth lip round a sunk coal bed
    for at, size in [((0, 0.72, 0.4), (1.24, 0.12, 0.15)), ((-0.54, 0.72, 0), (0.15, 0.12, 0.66)), ((0.54, 0.72, 0), (0.15, 0.12, 0.66))]:
        m.box(at, size, STONE[2], wobble=0.012, skip=("bottom",))
    m.box((0, 0.66, 0), (1.0, 0.04, 0.7), SOOT, skip=("bottom",))
    for k in range(12):
        m.lump((m.r.uniform(-0.4, 0.4), 0.69, m.r.uniform(-0.2, 0.26)), 0.08, SOOT)
    # the back wall carries a hood on two iron-shod posts
    for y in (0.66, 0.9, 1.13):
        n = 3
        for i in range(n):
            m.stone((-0.4 + 0.4 * i + (0.04 if y == 0.9 else 0), y + 0.12, -0.38), (0.385, 0.225, 0.17), 0)
    for x in (-0.5, 0.5):
        m.box((x, 1.02, 0.33), (0.08, 0.62, 0.08), DARK_OAK, wobble=0.006, skip=("bottom", "top"))
    m.box((0, 1.36, -0.05), (1.2, 0.09, 0.88), DARK_OAK, wobble=0.01)
    m.box((0, 1.58, -0.1), (1.08, 0.36, 0.76), CLAY, wobble=0.015, taper=0.5, skip=("bottom",))
    for y, w in ((1.76, 0.46), (1.93, 0.42)):
        for a in range(4):
            q = a * math.pi / 2
            m.stone((math.sin(q) * w * 0.36, y + 0.08, -0.1 + math.cos(q) * w * 0.36), (w * 0.94, 0.16, 0.13), q)
    m.box((0, 2.02, -0.1), (0.26, 0.02, 0.26), SOOT, skip=("bottom",))
    # tongs and hammer on the lip, quench tub at the side, bellows behind the other
    m.box((0.2, 0.795, 0.4), (0.44, 0.02, 0.025), IRON, 0.1)
    m.box((0.2, 0.795, 0.425), (0.44, 0.02, 0.025), IRON, -0.06)
    m.box((-0.3, 0.8, 0.42), (0.28, 0.03, 0.03), OAK, 0.25)
    m.box((-0.42, 0.815, 0.39), (0.08, 0.07, 0.13), IRON, 0.25)
    m.tube((0.79, 0, 0.18), 0.16, 0.18, 0.42, OAK, 8, cap=False)
    m.tube((0.79, 0.3, 0.18), 0.19, 0.192, 0.04, IRON, 8, cap=False)
    m.tube((0.79, 0.35, 0.18), 0.165, 0.165, 0.01, (0x35, 0x44, 0x4c), 8)
    bellows(m, -0.75, 0.5, -0.05, 0, 0.52)
    m.box((-0.82, 0.24, -0.05), (0.14, 0.48, 0.18), DARK_OAK, wobble=0.01, skip=("bottom",))
    for k in range(17):
        a, r = hot.r.uniform(0, 6.3), math.sqrt(hot.r.random())
        hot.lump((math.cos(a) * r * 0.27, 0.72 + (1 - r) * 0.05, 0.02 + math.sin(a) * r * 0.2), 0.085, hot.r.choice(COALS))
    flames(hot, (0, 0.74, 0.06), 0.25, 0.36)
    return m, hot, lambda p: 0.85 * math.exp(-((p.x / 0.4) ** 2 + ((p.y - 1.1) / 0.35) ** 2)) * (p.z < 0) + 0.6 * max(0, (p.y - 1.8) / 0.3)


def bake(m, soot):
    """Triangles, and a colour for each corner: occlusion, soot, damp and moss at the foot, a warm-to-cool drift."""
    tris, cols = [], []
    for f, c in zip(m.f, m.c):
        for i in range(1, len(f) - 1):
            tris.append((f[0], f[i], f[i + 1]))
            cols.append(c)
    ground = [Vector(p) for p in ((-4, 0, -4), (4, 0, -4), (4, 0, 4), (-4, 0, 4))]
    n = len(m.v)
    tree = BVHTree.FromPolygons(m.v + ground, tris + [(n, n + 2, n + 1), (n, n + 3, n + 2)])
    rnd = random.Random(5)
    dirs = [Vector((rnd.gauss(0, 1), rnd.gauss(0, 1), rnd.gauss(0, 1))).normalized() for _ in range(96)]
    out = []
    for t, c in zip(tris, cols):
        a, b, d = (m.v[i] for i in t)
        nor = (b - a).cross(d - a)
        nor = nor.normalized() if nor.length > 1e-9 else Vector((0, 1, 0))
        mid = (a + b + d) / 3
        for i in t:
            p = m.v[i].lerp(mid, 0.12) + nor * 0.006
            open_, total = 0.0, 0.0
            for q in dirs:
                w = q.dot(nor)
                if w <= 0.05:
                    continue
                total += w
                hit = tree.ray_cast(p, q, 0.7)
                open_ += w * (1 if hit[0] is None else min(1, hit[3] / 0.7) ** 0.8)
            ao = 0.46 + 0.54 * (open_ / total)
            v = m.v[i]
            rgb = Vector(c)
            s = min(0.85, soot(v))
            rgb = rgb.lerp(Vector(SOOT), s)
            damp = max(0, 1 - v.y / 0.32) * (0.5 + 0.5 * noise.noise(v * 5.0))
            if nor.y > 0.3 or v.y < 0.3:
                rgb = rgb.lerp(Vector(MOSS), 0.45 * damp)
            tint = Vector((1.0, 0.97, 0.93)).lerp(Vector((0.82, 0.8, 0.95)), 1 - ao)
            out.append([max(0, min(255, round(x * k * ao))) for x, k in zip(rgb, tint)])
    return tris, out


def pack(m, soot, lit=True):
    seen, verts, remap = {}, [], []
    for v in m.v:
        k = tuple(round(c * 1000) for c in v)
        if k not in seen:
            seen[k] = len(verts)
            verts.append(k)
        remap.append(seen[k])
    tris, cols = bake(m, soot)
    if not lit:
        cols = [[round(x) for x in c] for f, c in zip(m.f, m.c) for _ in range(3 * (len(f) - 2))]
    keep = [i for i, t in enumerate(tris) if len({remap[j] for j in t}) == 3]
    data = struct.pack("<HH", len(verts), len(keep)) + b"".join(struct.pack("<hhh", *v) for v in verts)
    data += b"".join(struct.pack("<HHH", *(remap[j] for j in tris[i])) for i in keep)
    data += b"".join(bytes(cols[i * 3 + c]) for i in keep for c in range(3))
    return base64.b64encode(data).decode(), len(keep)


if __name__ == "__main__":
    bpy.ops.wm.read_factory_settings(use_empty=True)
    lines = []
    for name, make in (("base_furnace", furnace), ("base_forge", forge)):
        m, hot, soot = make()
        body, n = pack(m, soot)
        coals, nh = pack(hot, lambda p: 0, lit=False)
        lines.append(f"  /** {n} triangles, and {nh} more while it is lit */\n  {name}: {{\n    body: \"{body}\",\n    hot: \"{coals}\",\n  }},")
        print("STATION", name, n, nh, "low", min(v.y for v in m.v), "size", [round(max(v[k] for v in m.v) - min(v[k] for v in m.v), 2) for k in range(3)])
    with open(args[0], "w") as f:
        f.write("// Generated by tools/asset-pipeline/homestead_stations.py (Blender 5.3.0). Original work; edit the script, not this file.\n")
        f.write("export const STATION_MESHES = {\n" + "\n".join(lines) + "\n} as const;\n")
