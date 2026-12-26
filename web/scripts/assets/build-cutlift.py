"""Models the lift landing at the bottom of the Smugglers' Cut and exports one glTF file. Own work, licence "project".

Run:  blender --background --python web/scripts/assets/build-cutlift.py -- web/public/models

  shared_prop_cutlift_a.glb   kerb (the fenced head of the pit), signpost, tally, a hanging lantern with its glass, a length of the shaft, and a miner's lunch tin

Contract (world/cutLift.ts): metres, +Y up and +Z forward in glTF, each piece's foot on its own origin. No textures:
COLOR_0 is the paint; the lettering is laid on by the game. The boards' faces stand clear at z = 0.09 (signpost,
1.7 x 0.62 round y 1.62) and z = 0 before its tilt (tally, 1.5 x 0.86 round y 0.98). Deterministic.
"""
import bpy, bmesh, math, os, random, sys
from mathutils import Matrix, Vector

out_dir = sys.argv[sys.argv.index("--") + 1] if "--" in sys.argv else "."
bpy.ops.wm.read_factory_settings(use_empty=True)
rnd = random.Random(1918)
IRON, RUST = (0.085, 0.085, 0.105), (0.3, 0.1, 0.035)
OAK, PALE, DARK = (0.17, 0.095, 0.05), (0.27, 0.17, 0.095), (0.09, 0.05, 0.03)
PAINT = bpy.data.materials.new("paint")
I, at, rot = Matrix.Identity(4), Matrix.Translation, Matrix.Rotation


class Part:
    def __init__(self):
        self.bm = bmesh.new()
        self.col = self.bm.loops.layers.float_color.new("Color")

    def _paint(self, verts, c, worn=0.2):
        for f in {f for v in verts for f in v.link_faces}:
            k = 1 + rnd.uniform(-worn, worn)
            for l in f.loops:
                l[self.col] = (c[0] * k, c[1] * k, c[2] * k, 1.0)

    def box(self, m, size, p, c, bevel=0.0):
        v = bmesh.ops.create_cube(self.bm, size=1, matrix=m @ at(p) @ Matrix.Diagonal((*size, 1)))["verts"]
        if bevel:
            e = list({e for x in v for e in x.link_edges})
            v = bmesh.ops.bevel(self.bm, geom=e, offset=bevel, segments=1, affect="EDGES")["verts"]
        self._paint(v, c)

    def rod(self, a, b, r, c, sides=6):
        a, b = Vector(a), Vector(b)
        m = at((a + b) / 2) @ (b - a).to_track_quat("Z", "Y").to_matrix().to_4x4()
        self._paint(bmesh.ops.create_cone(self.bm, cap_ends=True, segments=sides, radius1=r, radius2=r, depth=(b - a).length, matrix=m)["verts"], c)

    def done(self, name):
        me = bpy.data.meshes.new(name)
        bmesh.ops.recalc_face_normals(self.bm, faces=self.bm.faces)
        self.bm.to_mesh(me)
        self.bm.free()
        ob = bpy.data.objects.new(name, me)
        me.materials.append(PAINT)
        bpy.context.scene.collection.objects.link(ob)
        return ob


# ---- the kerb: squared timbers round the pit, a post at each corner, and a rail on the three far sides
R = 1.08
k = Part()
for s in (-1, 1):
    k.box(I, (2 * R + 0.34, 0.26, 0.42), (0, s * R, 0.12), OAK, 0.03)
    k.box(I, (0.26, 2 * R - 0.24, 0.38), (s * R, 0, 0.1), DARK, 0.03)
    for t in (-1, 1):
        h = 1.16 + rnd.uniform(-0.06, 0.1)
        k.box(at((s * R, t * R, 0)) @ rot(rnd.uniform(-0.05, 0.05), 4, "X") @ rot(rnd.uniform(-0.05, 0.05), 4, "Y"), (0.17, 0.17, h), (0, 0, h / 2), OAK, 0.02)
        k.box(at((s * R, t * R, 0)), (0.21, 0.21, 0.07), (0, 0, 0.9), IRON)
for a, b, z in (((-R, R), (R, R), 0.92), ((-R, -R), (-R, R), 0.9), ((R, -R), (R, R), 0.94)):
    k.rod((*a, z), (*b, z + rnd.uniform(-0.05, 0.05)), 0.05, PALE, 6)
# iron guides the cage runs in, up into the dark
for s in (-1, 1):
    k.rod((s * 0.92, 0.0, 0.1), (s * 0.92, 0.0, 4.6), 0.035, RUST, 5)
bmesh.ops.translate(k.bm, verts=k.bm.verts, vec=(0, 0, 0.09))  # stood on its foot; the game beds it in the floor
kerb = k.done("kerb")

# ---- the signpost: three planks on one leaning post
p = Part()
p.box(rot(0.03, 4, "Y"), (0.16, 0.14, 2.12), (0, 0.07, 1.04), OAK, 0.02)
for i, (w, x) in enumerate(((1.62, 0.02), (1.72, -0.03), (1.58, 0.04))):
    p.box(rot(rnd.uniform(-0.012, 0.012), 4, "Y"), (w, 0.06, 0.2), (x, -0.04, 1.42 + i * 0.205), DARK if i == 1 else OAK, 0.012)
for s in (-1, 1):
    p.box(I, (0.07, 0.02, 0.6), (s * 0.58, -0.075, 1.62), IRON)
signpost = p.done("signpost")

# ---- the tally: a slate-dark board in a timber frame, leant back on two legs
t = Part()
lean = at((0, 0, 0.98)) @ rot(-0.16, 4, "X")
t.box(lean, (1.5, 0.05, 0.86), (0, 0.03, 0), DARK)
for s in (-1, 1):
    t.box(lean, (1.66, 0.09, 0.09), (0, 0.01, s * 0.46), OAK, 0.012)
    t.box(lean, (0.09, 0.09, 0.96), (s * 0.79, 0.01, 0), OAK, 0.012)
    t.rod((s * 0.7, 0.05, 1.2), (s * 0.74, -0.08, 0), 0.05, OAK, 5)
    t.rod((s * 0.7, 0.1, 1.1), (s * 0.66, 0.42, 0), 0.045, DARK, 5)
tally = t.done("tally")

# ---- a miner's lantern and its glass, drawn from the ring it hangs by and then stood on its foot, 0.5 m down
n, g = Part(), Part()
n.rod((0, 0, 0), (0, 0, -0.16), 0.014, IRON, 4)
n.box(I, (0.2, 0.2, 0.05), (0, 0, -0.19), RUST)
n.box(I, (0.12, 0.12, 0.06), (0, 0, -0.15), IRON)
n.box(I, (0.2, 0.2, 0.05), (0, 0, -0.47), RUST)
for sx in (-1, 1):
    for sy in (-1, 1):
        n.box(I, (0.022, 0.022, 0.26), (sx * 0.085, sy * 0.085, -0.33), IRON)
g.box(I, (0.135, 0.135, 0.24), (0, 0, -0.33), (1, 1, 1))
for part in (n, g):
    bmesh.ops.translate(part.bm, verts=part.bm.verts, vec=(0, 0, 0.5))
lantern, glass = n.done("lantern"), g.done("glass")

# ---- 1.5 m of the shaft, seen from inside: hewn rock behind a timber set. Lengths stack, so its top edge is its bottom edge again
w = Part()
HALF, TALL, N = 2.65, 1.5, 5  # room for the camera to stand off the cage
ROCK = (0.105, 0.085, 0.082)
cut = [[rnd.uniform(-0.26, 0.06) for _ in range(4 * N)] for _ in range(2)]
def hewn(i, j):
    i %= 4 * N
    side, u = divmod(i, N)
    along, out = -HALF + 2 * HALF * u / N, HALF + (cut[j % 2][i] if u else 0)
    x, y = ((along, -out), (out, along), (-along, out), (-out, -along))[side]
    return (x, y, TALL * j / 2)
for i in range(4 * N):
    for j in range(2):
        a, b, c, d = (w.bm.verts.new(hewn(*q)) for q in ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)))
        for tri in ((a, b, c), (a, c, d)):  # facing in
            w.bm.faces.new(tri)
        w._paint((a, b, c, d), ROCK, 0.45)
for s in (-1, 1):
    w.box(I, (2 * HALF - 0.1, 0.17, 0.2), (0, s * (HALF - 0.2), 0.75), OAK, 0.02)
    w.box(I, (0.17, 2 * HALF - 0.5, 0.18), (s * (HALF - 0.2), 0, 0.75), PALE, 0.02)
    for t in (-1, 1):
        w.box(I, (0.15, 0.15, TALL), (s * (HALF - 0.21), t * (HALF - 0.21), TALL / 2), DARK)
    w.rod((s * 0.92, 0, 0), (s * 0.92, 0, TALL), 0.035, RUST, 5)
shaft = w.done("shaft")

# ---- a miner's lunch tin: a dented box with its corners off, a lid that overhangs, and a wire handle lying back
TIN, SEAMED = (0.62, 0.4, 0.1), (0.3, 0.17, 0.045)
m = Part()
m.box(I, (0.19, 0.15, 0.13), (0, 0, 0.065), TIN, 0.018)
m.box(I, (0.202, 0.162, 0.03), (0, 0, 0.142), SEAMED)
m.box(I, (0.05, 0.012, 0.05), (0, -0.081, 0.118), IRON)
for a, b in (((-0.07, 0.0, 0.155), (-0.05, 0.02, 0.195)), ((-0.05, 0.02, 0.195), (0.05, 0.02, 0.195)), ((0.05, 0.02, 0.195), (0.07, 0.0, 0.155))):
    m.rod(a, b, 0.007, IRON, 4)
tin = m.done("tin")

PIECES = (kerb, signpost, tally, lantern, glass, shaft, tin)
for o in PIECES:
    o.select_set(True)
path = os.path.join(out_dir, "shared_prop_cutlift_a.glb")
bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True, export_apply=True, export_yup=True,
                          export_vertex_color="NAME", export_vertex_color_name="Color", export_all_vertex_colors=False, export_materials="EXPORT", export_normals=True)
for o in PIECES:
    o.data.calc_loop_triangles()
print("EXPORTED", {o.name: len(o.data.loop_triangles) for o in PIECES}, os.path.getsize(path), "bytes")
