"""Models what stands around the Shift Below before and after the fight, and exports one glTF file. Own work, licence "project".

Run:  blender --background --python web/scripts/shift-below/make_shift_story.py -- web/public/models

  shared_shift_story_a.glb   tag, disc, pin, rack, bell, food, seam, veins

Contract (play/bosses/shift-story.ts): metres, +Y up and +Z forward in glTF, origins on the floor except `disc`
(its nail hole) and the broken floor, sunk 0.28 m; the game places the geometry itself. No textures: COLOR_0 is the paint. The helpers are those of make_shift_cage.py. Deterministic.
"""
import bpy, bmesh, math, os, random, sys
from mathutils import Matrix, Vector

out_dir = sys.argv[sys.argv.index("--") + 1] if "--" in sys.argv else "."
bpy.ops.wm.read_factory_settings(use_empty=True)
rnd = random.Random(1904)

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

STONE, COBALT, BREAD, CLOTH = (0.11, 0.1, 0.125), (0.05, 0.16, 0.75), (0.5, 0.25, 0.08), (0.42, 0.36, 0.28)

# ---- a punched tag: brass, with its hole and its number
def disc(p, m, wear=1.0):
    p.rod(m, (0, 0.012, -0.15), (0, -0.012, -0.15), 0.15, tuple(v * wear for v in BRASS), 12)
    p.ring(m @ at((0, -0.012, -0.15)) @ rot(math.pi / 2, 4, "X"), 0.125, 0.012, RUST, 12)
    for i in range(3):
        p.box(m, (0.02, 0.012, 0.09), (-0.05 + i * 0.05, -0.016, -0.16), SOOT)

d = Part()
disc(d, I)
disc_o = d.done("disc", (0, 0, 0.3))

# ---- where a tag was left: a short miner's post with a lamp hook and the tag on a nail
t = Part()
t.box(I, (0.13, 0.13, 1.35), (0, 0, 0.67), OAK)
t.box(I, (0.42, 0.42, 0.1), (0, 0, 0.05), OAK)
t.rod(I, (0, 0, 1.3), (0, -0.3, 1.36), 0.025, IRON)
t.box(I, (0.5, 0.05, 0.16), (0, -0.08, 1.12), OAK, rot(0.06, 4, "Y"))
tag = t.done("tag")

# ---- the spare shift pin, leaning in a bucket of grease
p = Part()
p.rod(I, (0, 0, 0), (0, 0, 0.36), 0.2, OAK, 10)
p.ring(at((0, 0, 0.3)), 0.205, 0.018, IRON, 12)
p.ring(at((0, 0, 0.08)), 0.205, 0.018, IRON, 12)
p.rod(I, (0.02, 0, 0.1), (0.22, 0, 1.0), 0.05, BRASS, 8)
p.ring(at((0.24, 0, 1.08)) @ rot(math.pi / 2, 4, "X"), 0.1, 0.03, BRASS, 10)
pin = p.done("pin")

# ---- the tally rack: a board of names, three empty nails, one shelf of tins
r = Part()
for s in (-1, 1):
    r.box(I, (0.12, 0.12, 2.1), (s * 0.82, 0, 1.05), OAK)
    r.rod(I, (s * 0.82, 0.5, 0), (s * 0.82, 0.02, 1.1), 0.045, OAK, 5)
for i in range(4):
    r.box(I, (1.72, 0.06, 0.25), (0, 0, 0.95 + i * 0.27), OAK, rot(rnd.uniform(-0.012, 0.012), 4, "Y"))
r.box(I, (1.95, 0.24, 0.07), (0, 0, 2.12), OAK)
for row in range(2):  # eighteen names chalked up
    for i in range(9):
        r.box(I, (0.11, 0.012, 0.025), (-0.66 + i * 0.165, -0.036, 1.72 + row * 0.12), CLOTH)
for i in range(3):
    r.rod(I, (-0.45 + i * 0.45, 0, 1.5), (-0.45 + i * 0.45, -0.09, 1.52), 0.018, IRON, 5)
r.box(I, (1.72, 0.26, 0.05), (0, -0.1, 0.78), OAK)
for i in range(5):
    r.tin(rot(0, 4, "Z"), (-0.62 + i * 0.31, -0.1, 0.88))
rack = r.done("rack")

# ---- the pull: a chain with a grip, on a bracketed post
b = Part()
b.box(I, (0.16, 0.16, 2.5), (0, 0.18, 1.25), OAK)
b.box(I, (0.5, 0.5, 0.12), (0, 0.18, 0.06), OAK)
b.rod(I, (0, 0.18, 2.4), (0, -0.4, 2.4), 0.05, IRON)
b.rod(I, (0, 0.18, 1.8), (0, -0.25, 2.38), 0.035, IRON)
b.ring(at((0, -0.4, 2.36)) @ rot(math.pi / 2, 4, "X"), 0.13, 0.035, IRON, 12)
b.links([(0, -0.4, 2.24), (0, -0.4, 1.3)], 0.055, IRON)
b.rod(I, (-0.15, -0.4, 1.24), (0.15, -0.4, 1.24), 0.035, BRASS, 8)
bell = b.done("bell")

# ---- the lift afterwards: a planked tray of food on four chains
f = Part()
f.box(I, (1.3, 1.0, 0.09), (0, 0, 0.05), OAK)
for s in (-1, 1):
    f.box(I, (1.3, 0.06, 0.2), (0, s * 0.48, 0.16), OAK)
    f.box(I, (0.06, 1.0, 0.2), (s * 0.63, 0, 0.16), OAK)
    for u in (-1, 1):
        f.links([(s * 0.6, u * 0.45, 0.25), (0, 0, 1.75)], 0.05, IRON)
f.ring(at((0, 0, 1.82)) @ rot(math.pi / 2, 4, "X"), 0.1, 0.03, BRASS, 10)
for i in range(4):  # loaves
    m = at((-0.36 + i * 0.2, -0.2 + 0.05 * (i % 2), 0.2)) @ rot(0.4 * (i % 2) - 0.2, 4, "Z")
    f.rod(m, (0, -0.16, 0), (0, 0.16, 0), 0.09, BREAD, 8)
f.rod(I, (0.42, -0.15, 0.1), (0.42, -0.15, 0.46), 0.15, CLOTH, 8)
f.rod(I, (0.42, -0.15, 0.46), (0.42, -0.15, 0.54), 0.06, CLOTH, 8)
for i in range(3):
    f.tin(I, (-0.35 + i * 0.3, 0.25, 0.18))
food = f.done("food")

# ---- the floor the falling cage broke open, and the surveyor's tool still standing in it
s = Part()
v = Part()
for i in range(13):
    a = i / 13 * math.tau
    q = 0.55 + rnd.uniform(0, 0.5)
    m = at((math.cos(a) * q, math.sin(a) * q * 0.8, rnd.uniform(-0.05, 0.08))) @ rot(a, 4, "Z") @ rot(rnd.uniform(0.4, 0.95), 4, "Y")
    k = rnd.uniform(0.26, 0.46)
    s.box(m, (k * 1.3, k, k * 0.62), (0, 0, 0.1), STONE)
    v.box(m, (k * 1.33, k * 0.22, k * 0.22), (0, rnd.uniform(-0.1, 0.1), 0.1 + k * 0.22), COBALT)
for i in range(7):  # the ore itself, in the break
    a = i / 7 * math.tau + 0.3
    m = at((math.cos(a) * 0.28, math.sin(a) * 0.24, 0.05)) @ rot(a, 4, "Z") @ rot(0.45, 4, "Y")
    v.rod(m, (0, 0, 0), (0, 0, rnd.uniform(0.3, 0.55)), 0.09, COBALT, 5)
s.rod(I, (0.5, -0.45, 0.1), (0.62, -0.6, 1.25), 0.03, OAK, 6)
s.box(at((0.62, -0.6, 1.25)), (0.34, 0.05, 0.09), (0, 0, 0), BRASS, rot(0.3, 4, "Y"))
s.ring(at((0.6, -0.58, 1.08)) @ rot(math.pi / 2, 4, "X"), 0.1, 0.02, BRASS, 12)
seam = s.done("seam", (0, 0, 0.28))
veins = v.done("veins", (0, 0, 0.28))

objs = [tag, disc_o, pin, rack, bell, food, seam, veins]
tris = {}
for o in objs:
    o.select_set(True)
    o.data.calc_loop_triangles()
    tris[o.name] = len(o.data.loop_triangles)
path = os.path.join(out_dir, "shared_shift_story_a.glb")
bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True, export_apply=True, export_yup=True,
                          export_vertex_color="NAME", export_vertex_color_name="Color", export_all_vertex_colors=False, export_materials="EXPORT", export_normals=True)
print("EXPORTED", sum(tris.values()), "tris", tris, os.path.getsize(path), "bytes")
