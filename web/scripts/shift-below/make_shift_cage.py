"""Models the Shift Below (boss 3: a mass of chained mine cages) and exports one glTF file. Own work, licence "project".

Run:  blender --background --python web/scripts/shift-below/make_shift_cage.py -- web/public/models

  shared_shift_cage_a.glb   frame, lamps, drum, hook, chain, cage_b, crank_post, crank_wheel

Contract (play/bosses/shift-below.ts): metres, +Y up and +Z forward in glTF. Each node's origin is its pivot, so the
drum turns about its axle and the hook swings from its eye. No textures: COLOR_0 is the paint. Deterministic.
"""
import bpy, bmesh, math, os, random, sys
from mathutils import Matrix, Vector

out_dir = sys.argv[sys.argv.index("--") + 1] if "--" in sys.argv else "."
bpy.ops.wm.read_factory_settings(use_empty=True)
rnd = random.Random(1903)

IRON, SOOT, RUST = (0.085, 0.085, 0.105), (0.05, 0.05, 0.062), (0.3, 0.1, 0.035)
OAK, TIN, BRASS = (0.13, 0.075, 0.042), (0.4, 0.39, 0.38), (0.5, 0.28, 0.08)


# the exporter writes COLOR_0 only for a mesh that has a material and a named colour layer; the game brings its own material
PAINT = bpy.data.materials.new("paint")


class Part:
    def __init__(self):
        self.bm = bmesh.new()
        self.col = self.bm.loops.layers.float_color.new("Color")

    def paint(self, faces, c, worn=0.18):
        for f in faces:
            k = 1 + rnd.uniform(-worn, worn)
            for l in f.loops:
                # soot settles low and inside, edges higher up catch the lamps
                h = 0.72 + 0.28 * min(1.0, max(0.0, l.vert.co.z / 2.4))
                l[self.col] = (c[0] * k * h, c[1] * k * h, c[2] * k * h, 1.0)

    def _grab(self, verts, c):
        self.paint({f for v in verts for f in v.link_faces}, c)

    def box(self, m, size, at, c, rot=None):
        t = m @ Matrix.Translation(at) @ (rot or Matrix.Identity(4)) @ Matrix.Diagonal((*size, 1))
        self._grab(bmesh.ops.create_cube(self.bm, size=1, matrix=t)["verts"], c)

    def rod(self, m, a, b, r, c, sides=6):
        a, b = Vector(a), Vector(b)
        d = b - a
        t = m @ Matrix.Translation((a + b) / 2) @ d.to_track_quat("Z", "Y").to_matrix().to_4x4()
        self._grab(bmesh.ops.create_cone(self.bm, cap_ends=True, segments=sides, radius1=r, radius2=r, depth=d.length, matrix=t)["verts"], c)

    def ring(self, m, R, r, c, seg=10, tube=4, squash=1.0, arc=math.tau):
        rows = []
        closed = arc >= math.tau - 1e-6
        for i in range(seg if closed else seg + 1):
            a = i / seg * arc
            rows.append([self.bm.verts.new(m @ Vector(((R + r * math.cos(b)) * math.cos(a), (R + r * math.cos(b)) * math.sin(a) * squash, r * math.sin(b))))
                         for b in (j / tube * math.tau for j in range(tube))])
        faces = []
        for i in range(seg):
            p, q = rows[i], rows[(i + 1) % len(rows)]
            for j in range(tube):
                k = (j + 1) % tube
                faces.append(self.bm.faces.new((p[j], q[j], q[k], p[k])))
        if not closed:
            faces += [self.bm.faces.new(rows[0]), self.bm.faces.new(list(reversed(rows[-1])))]
        self.paint(faces, c)

    def links(self, pts, R, c, sag=0.0):
        """A chain along a polyline: alternate links turned a quarter."""
        pts = [Vector(p) for p in pts]
        flip = 0
        for a, b in zip(pts, pts[1:]):
            n = max(1, round((b - a).length / (R * 2.35)))
            q = (b - a).to_track_quat("X", "Z").to_matrix().to_4x4()
            for i in range(n):
                t = (i + 0.5) / n
                p = a.lerp(b, t) - Vector((0, 0, sag * 4 * t * (1 - t)))
                self.ring(Matrix.Translation(p) @ q @ Matrix.Rotation(flip * math.pi / 2, 4, "X"), R, R * 0.27, c, seg=7, tube=4, squash=0.66)
                flip ^= 1

    def cage(self, m, w, d, h, bars, plank=True):
        x, y = w / 2, d / 2
        for sx in (-1, 1):
            for sy in (-1, 1):
                self.box(m, (0.11, 0.11, h), (sx * x, sy * y, h / 2), IRON)
        for z, t in ((0.09, 0.16), (h * 0.5, 0.09), (h - 0.06, 0.15)):
            c = RUST if t < 0.1 else IRON
            for s in (-1, 1):
                self.box(m, (w + 0.12, 0.08, t), (0, s * y, z), c)
                self.box(m, (0.08, d + 0.12, t), (s * x, 0, z), c)
        if plank:
            for i in range(5):
                self.box(m, (w * 0.97 / 5 - 0.025, d, 0.07), (-w / 2 + w * (i + 0.5) / 5, 0, 0.1 + rnd.uniform(-0.01, 0.01)), OAK)
                self.box(m, (w * 1.12 / 5 - 0.02, d + 0.24, 0.06), (-w * 0.56 + w * 1.12 * (i + 0.5) / 5, 0, h + 0.05), OAK)
        for i in range(bars):
            u = -w / 2 + w * (i + 1) / (bars + 1)
            # the front bars are burst outwards: something kept getting in
            bow = 0.16 * math.sin((i + 1) / (bars + 1) * math.pi)
            self.rod(m, (u, y, 0.15), (u, y, h - 0.1), 0.028, SOOT, 5)
            if abs(u) > w * 0.17:
                self.rod(m, (u, -y, 0.15), (u * 1.12, -y - bow, h * 0.5), 0.028, SOOT, 5)
                self.rod(m, (u * 1.12, -y - bow, h * 0.5), (u, -y, h - 0.1), 0.028, SOOT, 5)
        for i in range(3):
            v = -d / 2 + d * (i + 1) / 4
            for s in (-1, 1):
                self.rod(m, (s * x, v, 0.15), (s * x, v, h - 0.1), 0.028, SOOT, 5)

    def tin(self, m, at, c=TIN):
        self.box(m, (0.24, 0.15, 0.15), at, c)
        self.box(m, (0.1, 0.03, 0.03), (at[0], at[1], at[2] + 0.1), IRON)

    def done(self, name, at=(0, 0, 0)):
        me = bpy.data.meshes.new(name)
        bmesh.ops.recalc_face_normals(self.bm, faces=self.bm.faces)
        self.bm.to_mesh(me)
        self.bm.free()
        ob = bpy.data.objects.new(name, me)
        ob.location = at
        me.materials.append(PAINT)
        bpy.context.scene.collection.objects.link(ob)
        return ob


I = Matrix.Identity(4)
at = Matrix.Translation
rot = Matrix.Rotation

# ---- the lead cage, with the others hanging off it
f = Part()
f.cage(I, 1.9, 1.5, 2.45, 6)
for s in (-1, 1):
    f.rod(I, (s * 0.85, 0, 2.5), (0, 0, 3.25), 0.07, IRON)
    f.rod(I, (s * 0.85, -0.6, 1.0), (s * 0.95, -0.95, 1.12), 0.09, IRON)  # the axle's brackets
    f.box(I, (0.14, 0.5, 0.26), (s * 1.0, -0.86, 1.12), IRON)
f.ring(at((0, 0, 3.3)) @ rot(math.pi / 2, 4, "X"), 0.17, 0.05, BRASS, 12)
f.rod(I, (0, -0.55, 2.5), (0, -1.0, 2.52), 0.08, IRON)  # the hook's davit
# two more cages, caught in the chains: one on its shoulder, one dragged at its hip
f.cage(at((-1.02, 0.42, 1.72)) @ rot(0.5, 4, "Y") @ rot(-0.35, 4, "X"), 0.85, 0.8, 1.15, 3)
f.cage(at((1.12, 0.35, 0.32)) @ rot(-0.38, 4, "Y") @ rot(0.3, 4, "Z"), 0.8, 0.75, 1.1, 3)
f.links([(-1.05, -0.8, 0.45), (1.05, -0.82, 1.95)], 0.1, RUST, 0.12)
f.links([(1.05, -0.8, 0.5), (1.1, 0.85, 1.3), (-1.0, 0.86, 1.9), (-1.08, -0.8, 1.55)], 0.1, IRON, 0.1)
f.links([(-1.35, 0.3, 2.75), (-0.1, 0, 3.15)], 0.09, RUST, 0.16)
f.links([(1.45, 0.4, 1.35), (0.95, 0.1, 2.5)], 0.09, RUST, 0.06)
for i in range(6):  # lunch tins, and one more than the board lists
    f.tin(rot(rnd.uniform(-0.3, 0.3), 4, "Z"), (-0.62 + i * 0.25, 0.28 + rnd.uniform(-0.1, 0.1), 0.22), TIN if i != 4 else BRASS)
frame = f.done("frame")

# ---- two miners' lamps where a face would be
l = Part()
for s in (-1, 1):
    l.box(I, (0.24, 0.16, 0.26), (s * 0.4, -0.9, 1.86), (1, 1, 1))
lamps = l.done("lamps")

# ---- the axle: a winding drum across the front
d = Part()
d.rod(I, (-1.12, 0, 0), (1.12, 0, 0), 0.085, BRASS, 8)
d.rod(I, (-0.42, 0, 0), (0.42, 0, 0), 0.2, RUST, 12)
for s in (-1, 1):
    m = at((s * 0.5, 0, 0)) @ rot(math.pi / 2, 4, "Y")
    d.ring(m, 0.36, 0.05, BRASS, 14)
    for i in range(4):
        d.box(m @ rot(i * math.pi / 4, 4, "Z"), (0.7, 0.06, 0.05), (0, 0, 0), IRON)
for i in range(5):
    d.ring(at((-0.32 + i * 0.16, 0, 0)) @ rot(math.pi / 2, 4, "Y"), 0.215, 0.045, IRON, 10)
drum = d.done("drum", (0, -1.0, 1.12))

# ---- the hook on its chain, hanging from the davit
h = Part()
h.links([(0, 0, 0), (0, 0, -1.15)], 0.1, IRON)
h.box(I, (0.2, 0.12, 0.24), (0, 0, -1.22), BRASS)
h.ring(at((0, 0, -1.62)) @ rot(math.pi / 2, 4, "X") @ rot(math.pi * 0.62, 4, "Z"), 0.3, 0.075, IRON, 12, 6, arc=math.pi * 1.45)
hook = h.done("hook", (0, -1.0, 2.5))

# ---- eight metres of chain, thrown flat along the floor
c = Part()
c.links([(0, 0, 0.14), (0, -7.6, 0.14)], 0.17, IRON)
c.box(I, (0.42, 0.5, 0.3), (0, -7.75, 0.16), RUST)
chain = c.done("chain")

# ---- the second cage
b = Part()
b.cage(I, 1.5, 1.3, 1.9, 4)
b.links([(-0.8, -0.7, 0.4), (0.8, -0.72, 1.5)], 0.1, RUST, 0.1)
b.links([(0, 0, 1.95), (0, 0, 2.7)], 0.12, IRON)
cage_b = b.done("cage_b")

# ---- a hand crank: a braced post, and the wheel you turn
p = Part()
p.box(I, (0.95, 0.6, 0.12), (0, 0.1, 0.06), OAK)
for s in (-1, 1):
    p.rod(I, (s * 0.36, 0.3, 0.1), (s * 0.12, 0.1, 1.2), 0.075, OAK, 5)
p.box(I, (0.42, 0.34, 0.42), (0, 0.12, 1.05), IRON)
p.rod(I, (0, 0.1, 1.05), (0, -0.2, 1.05), 0.07, BRASS, 8)
crank_post = p.done("crank_post")
w = Part()
face = rot(math.pi / 2, 4, "X")
w.ring(face, 0.46, 0.045, BRASS, 16)
for i in range(3):
    w.box(face @ rot(i * math.pi / 3, 4, "Z"), (0.9, 0.07, 0.05), (0, 0, 0), IRON)
w.rod(I, (0.46, 0, 0), (0.46, -0.26, 0), 0.045, OAK, 6)
crank_wheel = w.done("crank_wheel", (0, -0.2, 1.05))

objs = [frame, lamps, drum, hook, chain, cage_b, crank_post, crank_wheel]
tris = {}
for o in objs:
    o.select_set(True)
    o.data.calc_loop_triangles()
    tris[o.name] = len(o.data.loop_triangles)
path = os.path.join(out_dir, "shared_shift_cage_a.glb")
bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True, export_apply=True, export_yup=True,
                          export_vertex_color="NAME", export_vertex_color_name="Color", export_all_vertex_colors=False, export_materials="EXPORT", export_normals=True)
print("EXPORTED", sum(tris.values()), "tris", tris, os.path.getsize(path), "bytes")
