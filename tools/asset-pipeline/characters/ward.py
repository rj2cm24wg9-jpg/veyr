"""The Grave Iron Ward, built from nothing: a coffin of cold iron, two old bones lashed across it, a boss of green copper.

    blender -b --factory-startup -P characters/ward.py -- <folder>/ward.glb [points across the pictures]

A fine model is made, a plain one is laid under it, and what the fine one has more is baked into the plain one's three
pictures. `characters/shields.mjs <folder> <web/public/models> shared_shield_ward_grave` then packs it as it does the
library's shields. Metres; the foot stands on z = 0, the face looks to -y.
"""
import math
import sys
import time

import bmesh
import bpy
import numpy as np
from mathutils import Vector

OUT = sys.argv[sys.argv.index("--") + 1]
SIZE = int(sys.argv[sys.argv.index("--") + 2]) if len(sys.argv) > sys.argv.index("--") + 2 else 1024
HIGH = 0.86
CORNERS = [(0.158, 0.86), (0.268, 0.645), (0.108, 0.0)]  # the right half from the top; the left is its mirror
THICK, GRIP, BAR = 0.008, 0.47, 0.062  # of the plate; the fist's height; from the plate's back to the middle of the bar
CROSS = 0.585  # where the bones meet

start = time.time()
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


def back(x, z):
    """How far the plate's back lies behind the middle one: the shield bows round its bearer."""
    return 0.55 * x * x + 0.09 * (z - 0.47) ** 2


def outline(round_by, turn, step):
    """Points round the coffin, corners rounded in `turn` steps, no two further apart than `step`; with the way out at each."""
    c = CORNERS + [(-x, z) for x, z in reversed(CORNERS)]
    pts = []
    for i, p in enumerate(c):
        a, b = Vector(c[i - 1]), Vector(c[(i + 1) % len(c)])
        p = Vector(p)
        u, v = (a - p).normalized(), (b - p).normalized()
        half = u.angle(v) / 2
        far = min(round_by / math.tan(half), 0.4 * (a - p).length, 0.4 * (b - p).length)
        for k in range(turn + 1):
            t = k / turn
            pts.append((1 - t) ** 2 * (p + u * far) + 2 * t * (1 - t) * p + t * t * (p + v * far))
    out = []
    for i, p in enumerate(pts):
        q = pts[(i + 1) % len(pts)]
        n = max(1, math.ceil((q - p).length / step))
        out += [p.lerp(q, k / n) for k in range(n)]
    ways = []
    for i, p in enumerate(out):
        a, b = (p - out[i - 1]).normalized(), (out[(i + 1) % len(out)] - p).normalized()
        n = Vector((-(a.y + b.y), a.x + b.x)).normalized()
        ways.append(n / max(0.5, n.dot(Vector((-a.y, a.x)))))
    # clockwise from the top right: the left of the way along is outside
    return out, ways


def mesh(name, verts, faces, mat, smooth=35):
    m = bpy.data.meshes.new(name)
    m.from_pydata(verts, [], faces)
    m.validate()
    o = bpy.data.objects.new(name, m)
    scene.collection.objects.link(o)
    bm = bmesh.new()
    bm.from_mesh(m)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bm.to_mesh(m)
    bm.free()
    m.materials.append(mat)
    m.shade_smooth()
    if smooth < 180:
        m.set_sharp_from_angle(angle=math.radians(smooth))
    return o


def ring_strip(loops, closed=False):
    """Quads between loops of equal length, each loop closed; the first loop's outside is on its left."""
    n, verts, faces = len(loops[0]), [v for l in loops for v in l], []
    for j in range(len(loops) - (0 if closed else 1)):
        for i in range(n):
            a, b = j * n + i, j * n + (i + 1) % n
            k = ((j + 1) % len(loops)) * n
            faces.append((a, b, k + (i + 1) % n, k + i))
    return verts, faces


# --- what it is made of ------------------------------------------------------------------------------------------------
def material(name, base, rough, metal, bump, scale=1.0):
    """Four recipes in, one material out; each picture is baked by letting one of them glow."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    t = m.node_tree
    t.nodes.clear()
    out, glow, body = t.nodes.new("ShaderNodeOutputMaterial"), t.nodes.new("ShaderNodeEmission"), t.nodes.new("ShaderNodeBsdfPrincipled")
    n = Nodes(t)
    parts = {"base": base(n), "rough": rough(n), "metal": metal(n)}
    height = bump(n)
    b = t.nodes.new("ShaderNodeBump")
    b.inputs["Distance"].default_value = 0.001 * scale
    b.inputs["Strength"].default_value = 1.0
    t.links.new(height, b.inputs["Height"])
    t.links.new(b.outputs[0], body.inputs["Normal"])
    m["parts"] = {k: [v.node.name, v.identifier] for k, v in parts.items()}
    t.links.new(body.outputs[0], out.inputs[0])
    m["nodes"] = [out.name, glow.name, body.name]
    return m


def show(what):
    """Let every material glow with one of its recipes, or stand as a body for the bumps."""
    for m in bpy.data.materials:
        if "parts" not in m:
            continue
        t = m.node_tree
        out, glow, body = (t.nodes[k] for k in m["nodes"])
        if what == "body":
            t.links.new(body.outputs[0], out.inputs[0])
            continue
        node, sock = m["parts"][what]
        s = next(o for o in t.nodes[node].outputs if o.identifier == sock)
        t.links.new(s, glow.inputs["Color"])
        t.links.new(glow.outputs[0], out.inputs[0])


class Nodes:
    """Short words for the few nodes the recipes need."""

    def __init__(self, tree):
        self.t = tree
        self.at = tree.nodes.new("ShaderNodeTexCoord").outputs["Object"]

    def new(self, kind, **props):
        n = self.t.nodes.new(kind)
        for k, v in props.items():
            setattr(n, k, v)
        return n

    def put(self, sock, v):
        if hasattr(v, "links"):
            self.t.links.new(v, sock)
        else:
            sock.default_value = (*v, 1) if isinstance(v, tuple) and len(v) == 3 and sock.type == "RGBA" else v

    def math(self, op, a, b=0.0, c=0.0):
        n = self.new("ShaderNodeMath", operation=op)
        for i, v in enumerate((a, b, c)):
            self.put(n.inputs[i], v)
        return n.outputs[0]

    def step(self, a, b, x):
        n = self.new("ShaderNodeMapRange", interpolation_type="SMOOTHSTEP")
        self.put(n.inputs["Value"], x)
        n.inputs["From Min"].default_value, n.inputs["From Max"].default_value = min(a, b), max(a, b)
        n.inputs["To Min"].default_value, n.inputs["To Max"].default_value = (0, 1) if a < b else (1, 0)
        return n.outputs["Result"]

    def noise(self, scale, detail=4.0, rough=0.55, stretch=None, off=0.0):
        n = self.new("ShaderNodeTexNoise")
        at = self.new("ShaderNodeMapping")
        self.put(at.inputs["Vector"], self.at)
        at.inputs["Scale"].default_value = stretch or (1, 1, 1)
        at.inputs["Location"].default_value = (off, off, off)
        self.put(n.inputs["Vector"], at.outputs[0])
        n.inputs["Scale"].default_value, n.inputs["Detail"].default_value, n.inputs["Roughness"].default_value = scale, detail, rough
        return n.outputs[0]

    def cells(self, scale):
        n = self.new("ShaderNodeTexVoronoi", feature="SMOOTH_F1")
        self.put(n.inputs["Vector"], self.at)
        n.inputs["Scale"].default_value = scale
        return n.outputs["Distance"]

    def mix(self, k, a, b):
        n = self.new("ShaderNodeMix", data_type="RGBA")
        self.put(n.inputs["Factor"], k)
        self.put(next(i for i in n.inputs if i.identifier == "A_Color"), a)
        self.put(next(i for i in n.inputs if i.identifier == "B_Color"), b)
        return next(o for o in n.outputs if o.identifier == "Result_Color")

    def edge(self, lo=0.51, hi=0.56):
        """1 on ridges, where hands and blows have rubbed."""
        return self.step(lo, hi, self.new("ShaderNodeNewGeometry").outputs["Pointiness"])

    def nook(self, far=0.02):
        """1 in corners, where dirt stays."""
        n = self.new("ShaderNodeAmbientOcclusion", samples=8)
        n.inputs["Distance"].default_value = far
        return self.step(0.8, 0.25, n.outputs["AO"])

    def z(self):
        n = self.new("ShaderNodeSeparateXYZ")
        self.put(n.inputs[0], self.at)
        return n.outputs[2]

    def seams(self):
        """1 along the joins of the three boards of the back."""
        n = self.new("ShaderNodeSeparateXYZ")
        self.put(n.inputs[0], self.at)
        return self.step(0.0035, 0.0012, self.math("ABSOLUTE", self.math("SUBTRACT", self.math("ABSOLUTE", n.outputs[0]), 0.085)))

    def own(self, name):
        return self.new("ShaderNodeAttribute", attribute_name=name).outputs["Fac"]

    def grey(self, v):
        n = self.new("ShaderNodeCombineColor")
        for i in range(3):
            self.put(n.inputs[i], v)
        return n.outputs[0]


def srgb(h):
    return tuple(((c / 255 + 0.055) / 1.055) ** 2.4 if c / 255 > 0.04045 else c / 255 / 12.92 for c in ((h >> 16) & 255, (h >> 8) & 255, h & 255))


SOOT = srgb(0x231F1C)


def iron_look(n):
    cold = n.mix(n.step(0.35, 0.7, n.noise(9, 5)), srgb(0x5A625E), srgb(0x7B847E))
    rust = n.math("MULTIPLY", n.step(0.56, 0.72, n.noise(16, 6, 0.65, off=3.1)), 0.65)
    worn = n.math("MULTIPLY", n.edge(0.515, 0.6), n.step(0.35, 0.65, n.noise(30, 4)))
    scratch = n.step(0.69, 0.76, n.noise(40, 3, 0.6, (1, 1, 0.06), 1.7))
    green = n.math("MULTIPLY", n.own("green"), n.step(0.35, 0.65, n.noise(26, 5, 0.6, (1, 1, 0.3))))
    c = n.mix(rust, cold, srgb(0x4A3428))
    c = n.mix(n.math("MULTIPLY", green, 0.8), c, srgb(0x55806D))
    c = n.mix(n.math("MULTIPLY", n.nook(), 0.85), c, SOOT)
    return n.mix(n.math("MAXIMUM", worn, n.math("MULTIPLY", scratch, 0.6)), c, srgb(0xB4BAB4))


def iron_metal(n):
    dull = n.math("MAXIMUM", n.math("MULTIPLY", n.step(0.56, 0.72, n.noise(16, 6, 0.65, off=3.1)), 0.7), n.math("MULTIPLY", n.nook(), 0.6))
    return n.grey(n.math("SUBTRACT", 1.0, dull))


def iron_bump(n):
    dents = n.math("MULTIPLY", n.noise(11, 2, 0.4), 3.0)
    blows = n.math("MULTIPLY", n.cells(38), 0.9)
    pits = n.math("MULTIPLY", n.step(0.7, 0.8, n.noise(110, 3)), -0.35)
    # two fine lines cut along inside the rim
    lines = n.math("MULTIPLY", n.math("ADD", *(n.step(0.0018, 0.0006, n.math("ABSOLUTE", n.math("SUBTRACT", n.own("rim"), d))) for d in (0.047, 0.053))), -1.4)
    return n.math("ADD", n.math("ADD", dents, blows), n.math("ADD", pits, lines))


IRON = material("iron", iron_look, lambda n: n.grey(n.math("ADD", 0.4, n.math("MULTIPLY", n.noise(22, 5), 0.32))), iron_metal, iron_bump)
BONE = material(
    "bone",
    lambda n: n.mix(n.math("MULTIPLY", n.nook(0.03), 0.9), n.mix(n.step(0.4, 0.7, n.noise(14, 6, 0.6)), srgb(0xA79A7E), srgb(0x77684E)), srgb(0x2C211A)),
    lambda n: n.grey(n.math("ADD", 0.55, n.math("MULTIPLY", n.noise(30, 4), 0.25))),
    lambda n: n.grey(0.0),
    lambda n: n.math("ADD", n.math("MULTIPLY", n.noise(24, 5, 0.6), 1.5), n.math("MULTIPLY", n.step(0.6, 0.68, n.noise(60, 5, 0.65)), -1.3)),
)
def rubbed(n):
    """1 where the copper is bare: ridges, and patches here and there."""
    return n.math("MAXIMUM", n.edge(0.503, 0.53), n.math("MULTIPLY", n.step(0.55, 0.68, n.noise(22, 6, 0.65)), 0.7))


COPPER = material(
    "copper",
    lambda n: n.mix(n.math("MULTIPLY", n.nook(0.012), 0.75), n.mix(rubbed(n), n.mix(n.step(0.4, 0.6, n.noise(40, 5)), srgb(0x4E7566), srgb(0x3B5A4F)), srgb(0x96694A)), srgb(0x1E2A25)),
    lambda n: n.grey(n.math("SUBTRACT", 0.74, n.math("MULTIPLY", rubbed(n), 0.34))),
    lambda n: n.grey(n.math("ADD", 0.05, n.math("MULTIPLY", rubbed(n), 0.95))),
    lambda n: n.math("MULTIPLY", n.noise(24, 4), 1.3),
)
HIDE = material(
    "hide",
    lambda n: n.mix(n.step(0.4, 0.7, n.noise(30, 5)), srgb(0x3D2A1D), srgb(0x5B4130)),
    lambda n: n.grey(0.72),
    lambda n: n.grey(0.0),
    # a thong wound round and round
    lambda n: n.math("MULTIPLY", n.math("ABSOLUTE", n.math("SINE", n.math("MULTIPLY", n.z(), 330.0))), 1.6),
)
WOOD = material(
    "wood",
    lambda n: n.mix(n.seams(), n.mix(n.math("MULTIPLY", n.nook(0.03), 0.8), n.mix(n.step(0.35, 0.68, n.noise(26, 6, 0.65, (1, 1, 0.07))), srgb(0x4A3726), srgb(0x745A41)), srgb(0x1D1510)), srgb(0x120D0A)),
    lambda n: n.grey(0.82),
    lambda n: n.grey(0.0),
    lambda n: n.math("SUBTRACT", n.math("MULTIPLY", n.noise(30, 5, 0.6, (1, 1, 0.07)), 1.6), n.math("MULTIPLY", n.seams(), 2.0)),
)


# --- the shape, fine and plain -----------------------------------------------------------------------------------------
def rounded(profile, times):
    """The same line with its corners cut off, again and again; its ends stay."""
    for _ in range(times):
        out = [profile[0]]
        for a, b in zip(profile, profile[1:]):
            out += [tuple(0.75 * x + 0.25 * y for x, y in zip(a, b)), tuple(0.25 * x + 0.75 * y for x, y in zip(a, b))]
        profile = out + [profile[-1]]
    return profile


def facing(o, way):
    """Turn the whole sheet if on the whole it looks the wrong way."""
    m = o.data
    if sum(p.normal.dot(Vector(way(p.center))) * p.area for p in m.polygons) < 0:
        m.flip_normals()
    return o


def note(o, name, value):
    a = o.data.attributes.new(name, "FLOAT", "POINT")
    a.data.foreach_set("value", [value(v.co) for v in o.data.vertices])


RIM = [(0.036, THICK), (0.029, 0.0165), (0.007, 0.0165), (-0.001, 0.004), (0.012, -0.006), (0.032, 0.0)]
IN = 0.036  # where the sheets end under the rim


def sheet(fine, behind):
    pts, ways = outline(0.03, 8 if fine else 1, 0.006 if fine else 0.17)
    steps = 100 if fine else 2
    verts, faces = [], []
    n = len(pts)
    for j in range(steps + 1):
        k = 1 - j / steps
        for p, w in zip(pts, ways):
            q = p - w * (IN if not fine else IN - 0.012)
            to = Vector((0, min(0.70, max(0.12, q.y))))
            q = to.lerp(q, k)
            verts.append((q.x, back(q.x, q.y) - (0 if behind else THICK), q.y))
    for j in range(steps):
        for i in range(n):
            a, b = j * n + i, j * n + (i + 1) % n
            faces.append((a, b, b + n, a + n))
    o = mesh("back" if behind else "front", verts, faces, WOOD if behind else IRON)
    facing(o, lambda c: (0, 1 if behind else -1, 0))
    if fine and not behind:
        edge = [(Vector(a), Vector(b)) for a, b in zip(pts, pts[1:] + pts[:1])]
        a, b = (np.array([[*e[i]] for e in edge]) for i in (0, 1))
        way = b - a
        long = np.hypot(*way.T)

        def far(c):
            return float(np.min(np.abs((c.x - a[:, 0]) * way[:, 1] - (c.z - a[:, 1]) * way[:, 0]) / long))

        note(o, "rim", far)
        note(o, "green", lambda c: max(0.0, 1 - abs(c.x) / 0.06) * math.exp(-(CROSS - c.z) / 0.14) if c.z < CROSS else 0.0)
    return o


def rim(fine):
    pts, ways = outline(0.03, 8 if fine else 1, 0.006 if fine else 0.17)
    loops = []
    for d, h in rounded(RIM, 3) if fine else RIM:
        loop = []
        for p, w in zip(pts, ways):
            q = p - w * d
            loop.append((q.x, back(p.x, p.y) - h, q.y))
        loops.append(loop)
    o = mesh("rim", *ring_strip(loops), IRON)
    m = o.data
    top = [p for p in m.polygons if abs(p.normal.y) > 0.9 and p.center.y < back(p.center.x, p.center.z) - 0.012]
    if sum(p.normal.y for p in top) > 0:
        m.flip_normals()
    return o


def rivet(at, way, r=0.0062):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=20, ring_count=12, radius=r, location=at)
    o = bpy.context.object
    o.rotation_mode, o.scale = "QUATERNION", (1, 1, 0.55)
    o.rotation_quaternion = Vector(way).to_track_quat("Z", "Y")
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    o.data.materials.append(IRON)
    o.data.shade_smooth()
    return o


def bone(upright):
    """A long bone: a shaft that widens to two knuckles at each end. It lies on the plate, and bends with it a little."""
    long, mid = (0.64, 0.415) if upright else (0.35, 0.0)

    def at(t, side=0.0, up=0.0):
        a = mid + (t - 0.5) * long
        x, z = (side, a) if upright else (a, CROSS + side)
        sink = back(x, z) if upright else 0.6 * back(x, z)
        return Vector((x, sink - THICK - 0.0045 - up, z))

    balls = []
    n = 120
    for i in range(n + 1):
        t = i / n
        end = abs(t - 0.5) * 2
        r = 0.0136 + 0.0045 * max(0.0, (end - 0.5) / 0.5) ** 1.6
        balls.append((at(0.03 + 0.94 * t, 0.003 * math.sin(3 * t)), r))
    for t, s, r in ((0.02, -0.0125, 0.0165), (0.034, 0.0165, 0.0135), (0.978, 0.0125, 0.0185), (0.985, -0.0145, 0.0155)):
        balls.append((at(t, s, 0.002), r))
    bm = bmesh.new()
    for c, r in balls:
        d = bmesh.ops.create_icosphere(bm, subdivisions=2, radius=r)
        bmesh.ops.translate(bm, verts=d["verts"], vec=c)
    m = bpy.data.meshes.new("bone")
    bm.to_mesh(m)
    bm.free()
    o = bpy.data.objects.new("bone", m)
    scene.collection.objects.link(o)
    r = o.modifiers.new("one", "REMESH")
    r.mode, r.voxel_size = "VOXEL", 0.0018
    f = o.modifiers.new("soft", "SMOOTH")
    f.factor, f.iterations = 0.5, 6
    apply(o)
    # nothing of it inside the plate, or it would show on the back
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if all(v.co.y > back(v.co.x, v.co.z) - THICK + 0.002 for v in f.verts)], context="FACES")
    bm.to_mesh(o.data)
    bm.free()
    o.data.materials.clear()
    o.data.materials.append(BONE)
    o.data.shade_smooth()
    return o


def apply(o):
    m = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    o.modifiers.clear()
    o.data = m


def plain(o, want):
    """A copy of few triangles."""
    c = o.copy()
    c.data = o.data.copy()
    scene.collection.objects.link(c)
    d = c.modifiers.new("few", "DECIMATE")
    d.ratio = want / sum(len(p.vertices) - 2 for p in c.data.polygons)
    apply(c)
    c.data.shade_smooth()
    return c


ARCH = [(-0.043, 0.0105), (-0.0235, 0.0108), (-0.0165, 0.0245), (0.0, 0.0312), (0.0165, 0.0245), (0.0235, 0.0108), (0.043, 0.0105)]


def band(at, upright, fine):
    """A strap of iron over a bone, its feet on the plate."""
    path = rounded(ARCH, 3) if fine else ARCH
    half, thick = 0.0085, 0.003
    rows = []
    for w, low in ((-half, 1), (-half, 0), (half, 0), (half, 1)):
        row = []
        for s, h in path:
            x, z = (s, at + w) if upright else (at + w, CROSS + s)
            row.append((x, back(x if not upright else s * 0.6, z) * (1 if upright else 0.8) - h + low * thick, z))
        rows.append(row)
    n, verts = len(path), [v for r in rows for v in r]
    faces = [(j * n + i, j * n + i + 1, (j + 1) * n + i + 1, (j + 1) * n + i) for j in range(3) for i in range(n - 1)]
    faces += [tuple(j * n + i for j in range(4)) for i in (0, n - 1)]
    o = mesh("band", verts, faces, IRON)
    m = o.data
    if sum(p.normal.y * p.area for p in m.polygons) > 0:
        m.flip_normals()
    return o


BOSS = [(0.058, 0.007), (0.057, 0.0245), (0.041, 0.0375), (0.024, 0.0405), (0.012, 0.0505), (0.0, 0.053)]
CHASED = [(0.058, 0.007), (0.058, 0.019), (0.056, 0.0265), (0.050, 0.031), (0.049, 0.0285), (0.046, 0.0285), (0.045, 0.0345), (0.040, 0.038), (0.030, 0.0395), (0.028, 0.037), (0.0255, 0.037), (0.024, 0.041), (0.019, 0.0455), (0.012, 0.0505), (0.005, 0.0528), (0.0, 0.053)]


def boss(fine):
    line, n = (rounded(CHASED, 2), 96) if fine else (BOSS, 12)
    y = back(0, CROSS)
    loops = [[(r * math.cos(2 * math.pi * i / n), y - h, CROSS + r * math.sin(2 * math.pi * i / n)) for i in range(n)] for r, h in line]
    return facing(mesh("boss", *ring_strip(loops), COPPER, 180), lambda c: (c.x, -0.05, c.z - CROSS))


HOLD = [(0.0, -0.118), (0.036, -0.108), (BAR, -0.072), (BAR, 0.0), (BAR, 0.072), (0.036, 0.108), (0.0, 0.118)]


def bar(fine):
    line, n = (rounded(HOLD, 3), 24) if fine else (HOLD, 7)
    loops = []
    for i, (y, z) in enumerate(line):
        a, b = line[max(0, i - 1)], line[min(len(line) - 1, i + 1)]
        along = Vector((0, b[0] - a[0], b[1] - a[1])).normalized()
        side = Vector((1, 0, 0))
        up = along.cross(side)
        r = 0.0125 if abs(z) < 0.08 else 0.0105
        loops.append([tuple(Vector((0, y, GRIP + z)) + r * (math.cos(2 * math.pi * k / n) * side + math.sin(2 * math.pi * k / n) * up)) for k in range(n)])
    return facing(mesh("bar", *ring_strip(loops), HIDE, 180), lambda c: (c.x, c.y - (0.055 if abs(c.z - GRIP) < 0.08 else c.y), c.z - GRIP if abs(c.z - GRIP) > 0.08 else 0))


STRAPS = [(0.2, True), (0.4, True), (-0.112, False), (0.112, False)]
fine = [sheet(True, False), sheet(True, True), rim(True), bone(True), bone(False), boss(True), bar(True)] + [band(a, u, True) for a, u in STRAPS]
few = [sheet(False, False), sheet(False, True), rim(False), plain(fine[3], 170), plain(fine[4], 170), boss(False), bar(False)] + [band(a, u, False) for a, u in STRAPS]
pts, ways = outline(0.03, 8, 0.004)
walk = 0.0
for i, (p, w) in enumerate(zip(pts, ways)):
    walk += (pts[(i + 1) % len(pts)] - p).length
    if walk > 0.098:
        walk = 0.0
        q = p - w * 0.018
        fine.append(rivet((q.x, back(p.x, p.y) - 0.0163, q.y), (0, -1, 0)))
for a, u in STRAPS:
    for s in (-0.034, 0.034):
        x, z = (s, a) if u else (a, CROSS + s)
        fine.append(rivet((x, back(x, z) - 0.0118, z), (0, -1, 0), 0.0052))


# --- laid out, baked and handed over -----------------------------------------------------------------------------------
def only(*objs):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]


flat = 1.158  # of the picture's height to a metre, so that the face fills it from top to foot
for o in few:
    uv = o.data.uv_layers.new(name="UVMap")
    o["own"] = o.name.split(".")[0] not in ("front", "back", "rim")
    if o["own"]:
        continue
    for p in o.data.polygons:
        ahead = p.normal.y < -0.02 if o.name.startswith("rim") else o.name.startswith("front")
        for l in p.loop_indices:
            c = o.data.vertices[o.data.loops[l].vertex_index].co
            uv.data[l].uv = (0.314 + c.x * flat, 0.003 + c.z * flat) if ahead else (0.806 - c.x * flat / 2, 0.501 + c.z * flat / 2)
rest, sheets = [o for o in few if o["own"]], [o for o in few if not o["own"]]
only(*rest)
bpy.ops.object.join()
rest = bpy.context.object
bpy.ops.object.mode_set(mode="EDIT")
bpy.ops.mesh.select_all(action="SELECT")
bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0.012, area_weight=0.3)
bpy.ops.object.mode_set(mode="OBJECT")
for d in rest.data.uv_layers["UVMap"].data:
    d.uv = (0.636 + d.uv.x * 0.36, 0.004 + d.uv.y * 0.488)
only(rest, *sheets)
bpy.ops.object.join()
low = bpy.context.object
low.name = low.data.name = "ward"
low.data.materials.clear()
paint = bpy.data.materials.new("ward")
paint.use_nodes = True
low.data.materials.append(paint)
for p in low.data.polygons:
    p.material_index = 0
bpy.ops.object.modifier_add(type="TRIANGULATE")
apply(low)
print("ward:", len(low.data.polygons), "triangles")
print(f"shaped: {time.time() - start:.0f} s,", sum(len(o.data.polygons) for o in fine), "faces in the fine one")

scene.render.engine = "CYCLES"
scene.cycles.device = "CPU"
scene.world = bpy.data.worlds.new("w")
t = paint.node_tree
only(low, *fine)


def bake(kind, samples, what=None):
    img = bpy.data.images.new((what or kind).lower(), SIZE, SIZE, float_buffer=False, is_data=what != "base")
    node = t.nodes.new("ShaderNodeTexImage")
    node.image = img
    t.nodes.active = node
    show(what or "body")
    scene.cycles.samples = samples
    bpy.ops.object.bake(type=kind, use_selected_to_active=True, cage_extrusion=0.011, max_ray_distance=0.05, margin=10, use_clear=True)
    print(f"{what or kind}: {time.time() - start:.0f} s")
    out = np.empty(SIZE * SIZE * 4, np.float32)
    img.pixels.foreach_get(out)
    return node, img, out.reshape(-1, 4)


base, _, _ = bake("EMIT", 10, "base")
_, _, rough = bake("EMIT", 4, "rough")
_, orm_img, metal = bake("EMIT", 6, "metal")
_, _, shade = bake("AO", 40)
bump, _, _ = bake("NORMAL", 8)
orm = np.stack([shade[:, 0], rough[:, 0], metal[:, 0], np.ones(len(metal), np.float32)], 1)
orm_img.pixels.foreach_set(orm.ravel())
orm_img.update()
orm_node = next(n for n in t.nodes if n.type == "TEX_IMAGE" and n.image == orm_img)
body = next(n for n in t.nodes if n.type == "BSDF_PRINCIPLED")
split, turn = t.nodes.new("ShaderNodeSeparateColor"), t.nodes.new("ShaderNodeNormalMap")
t.links.new(base.outputs[0], body.inputs["Base Color"])
t.links.new(orm_node.outputs[0], split.inputs[0])
t.links.new(split.outputs[1], body.inputs["Roughness"])
t.links.new(split.outputs[2], body.inputs["Metallic"])
t.links.new(bump.outputs[0], turn.inputs["Color"])
t.links.new(turn.outputs[0], body.inputs["Normal"])
for img in bpy.data.images:
    img.pack()
only(low)
bpy.ops.export_scene.gltf(filepath=OUT, export_format="GLB", use_selection=True, export_apply=True, export_animations=False)
print("wrote", OUT)
