"""Models the Keeper of Tolls' roadside balance and exports two glTF files.

Run:  node web/scripts/keeper-approach/pose_keeper.mjs body.json
      blender --background --python web/scripts/keeper-approach/make_keeper_toll.py -- web/public/models body.json

  kingdom_toll_balance_a.glb   stand, beam, pan, glass, seal, bell, price, gate. Own work, licence "project"
  kingdom_toll_keeper_a.glb    keeper: The Silent Exorcist (Meshy, CC-BY-4.0), posed, painted to its corners and thinned

Contract (world/keeper-approach.ts): metres, +Y up and +Z forward in glTF, COLOR_0 is the paint, no textures. `stand`,
`beam` and `glass` stand where they are used; `pan`, `seal` and `bell` are stood on the ground and lifted by the game to
where they hang (keeper-approach-run.ts HANG). `price` and `gate` are read from +Z. The helpers are make_shift_cage.py's own.
"""
import json, os
here = os.path.dirname(os.path.abspath(__file__))
src = open(os.path.join(here, "..", "shift-below", "make_shift_cage.py")).read()
exec(src.split("I = Matrix.Identity(4)")[0].split('"""', 2)[2])
body = sys.argv[-1]
rnd = random.Random(404)
I, at, rot = Matrix.Identity(4), Matrix.Translation, Matrix.Rotation
OAK, DARK, IRON, BRASS = (0.17, 0.12, 0.078), (0.085, 0.06, 0.043), (0.07, 0.068, 0.075), (0.56, 0.33, 0.09)
BONE, INK, WAX, STONE = (0.68, 0.55, 0.36), (0.045, 0.03, 0.028), (0.5, 0.035, 0.02), (0.3, 0.27, 0.23)
BRICK, NEW, ROPE = (0.13, 0.095, 0.08), (0.27, 0.2, 0.16), (0.3, 0.21, 0.12)


def disc(p, x, y, z, r, h, c, n=14, axis="Y"):
    m = at((x, y, z)) @ (rot(math.pi / 2, 4, "X") if axis == "Y" else I)
    p._grab(bmesh.ops.create_cone(p.bm, cap_ends=True, segments=n, radius1=r, radius2=r, depth=h, matrix=m)["verts"], c)


# ---- the stand: a stone foot, his dais, the counter, the post with its hooded top, and the account board at his back
s = Part()
for x, y, w, d in ((-1.0, 0.45, 1.1, 1.9), (0.05, 0.5, 1.0, 1.8), (1.05, 0.42, 1.0, 1.95)):
    s.box(I, (w, d, 0.2), (x, y, 0.1), STONE, rot(rnd.uniform(-0.03, 0.03), 4, "Z"))
for i in range(5):
    s.box(I, (0.56, 1.45, 0.09), (-1.16 + i * 0.58, 0.42, 0.9 + rnd.uniform(-0.01, 0.01)), tuple(v * rnd.uniform(0.85, 1.2) for v in OAK))
for x in (-1.3, 1.3):
    for y in (-0.2, 1.05):
        s.box(I, (0.16, 0.16, 0.88), (x, y, 0.45), DARK)
# the counter, with a brass edge and his open book
s.box(I, (2.5, 0.12, 1.42), (0, -0.42, 1.12), DARK)
for i in range(4):
    s.box(I, (0.54, 0.05, 1.15), (-0.915 + i * 0.61, -0.5, 1.12), OAK)
s.box(I, (2.75, 0.62, 0.09), (0, -0.36, 1.85), OAK)
s.box(I, (2.79, 0.04, 0.05), (0, -0.68, 1.85), BRASS)
for k in (-1, 1):
    s.box(I, (0.36, 0.42, 0.035), (k * 0.185, -0.36, 1.935), BONE, rot(k * -0.13, 4, "Y"))
    for i in range(4):
        s.box(I, (0.24, 0.014, 0.006), (k * 0.185, -0.22 - i * 0.085, 1.962), INK, rot(k * -0.13, 4, "Y"))
# the post: braced, and hooded for the bell
s.box(I, (0.42, 0.42, 6.6), (0, 1.35, 3.3), OAK)
for x in (-1, 1):
    s.rod(I, (x * 1.15, 1.35, 0.1), (x * 0.1, 1.35, 1.9), 0.1, DARK, 5)
s.box(I, (0.3, 1.75, 0.3), (0, 0.6, 5.5), DARK)
s.rod(I, (0, 1.2, 4.6), (0, 0.15, 5.4), 0.09, DARK, 5)
s.box(I, (0.24, 1.5, 0.22), (0, 0.65, 6.75), DARK)
for k in (-1, 1):
    s.box(I, (0.98, 1.75, 0.07), (k * 0.36, 0.55, 7.08), tuple(v * 0.8 for v in DARK), rot(k * 0.72, 4, "Y"))
disc(s, 0, -0.32, 5.2, 0.2, 0.12, BRASS, 10)
# the account board: ruled, two names to a line, and two round blanks for the stamps
s.box(I, (2.2, 0.08, 2.25), (0, 1.06, 2.95), DARK)
s.box(I, (2.02, 0.06, 2.07), (0, 1.0, 2.95), BONE)
for i in range(5):
    for x, w in ((-0.62, 0.5), (0.62, 0.5)):
        s.box(I, (w * rnd.uniform(0.7, 1.0), 0.012, 0.035), (x, 0.964, 3.05 - i * 0.24), INK)
for x in (-1, 1):
    disc(s, x * 0.66, 0.962, 3.56, 0.27, 0.014, INK, 16)
    disc(s, x * 0.66, 0.955, 3.56, 0.235, 0.014, tuple(v * 0.8 for v in BONE), 16)
# two lanterns, hung out from the board on irons
for x in (-1, 1):
    s.rod(I, (x * 1.0, 1.0, 3.95), (x * 1.42, 0.45, 4.0), 0.025, IRON, 4)
    s.rod(I, (x * 1.42, 0.45, 4.0), (x * 1.42, 0.45, 3.78), 0.014, IRON, 4)
    s._grab(bmesh.ops.create_cone(s.bm, cap_ends=True, segments=6, radius1=0.23, radius2=0.04, depth=0.16, matrix=at((x * 1.42, 0.45, 3.74)))["verts"], IRON)
    disc(s, x * 1.42, 0.45, 3.31, 0.17, 0.05, IRON, 6, "Z")
stand = s.done("stand")

g = Part()
for x in (-1, 1):
    g._grab(bmesh.ops.create_cone(g.bm, cap_ends=True, segments=6, radius1=0.12, radius2=0.155, depth=0.32, matrix=at((x * 1.42, 0.45, 3.5)))["verts"], (1.0, 0.62, 0.24))
glass = g.done("glass")

# ---- the beam: iron-bound, with a brass finger that points straight up when nothing is owed
b = Part()
b.box(I, (5.3, 0.2, 0.26), (0, -0.55, 5.2), DARK)
b.box(I, (1.5, 0.24, 0.38), (0, -0.55, 5.2), OAK)
for x in (-2.5, -1.2, 1.2, 2.5):
    b.box(I, (0.14, 0.27, 0.36), (x, -0.55, 5.2), BRASS)
b.box(I, (0.09, 0.07, 1.15), (0, -0.6, 5.85), BRASS)
b.box(I, (0.24, 0.07, 0.24), (0, -0.6, 6.45), BRASS, rot(math.pi / 4, 4, "Y"))
beam = b.done("beam")

# ---- one pan and its ropes: a stand for a person, with two bare footmarks on it
p = Part()
disc(p, 0, 0, 0.05, 0.95, 0.1, DARK, 16, "Z")
disc(p, 0, 0, 0.115, 0.86, 0.04, BRASS, 16, "Z")
for k in (-1, 1):
    p.box(I, (0.15, 0.36, 0.014), (k * 0.17, 0.02, 0.14), INK, rot(k * -0.14, 4, "Z"))
for i in range(3):
    a = math.pi / 2 + i / 3 * math.tau
    p.rod(I, (math.cos(a) * 0.9, math.sin(a) * 0.9, 0.08), (0, 0, 4.7), 0.028, ROPE, 4)
p.ring(at((0, 0, 4.72)) @ rot(math.pi / 2, 4, "X"), 0.09, 0.025, IRON, 8)
pan = p.done("pan")

w = Part()
disc(w, 0, 0, 0.27, 0.25, 0.05, WAX, 11)
for k in (-1, 1):
    w.box(I, (0.05, 0.03, 0.2), (k * 0.09, -0.035, 0.27), tuple(v * 1.7 for v in WAX))
w.box(I, (0.32, 0.03, 0.045), (0, -0.035, 0.37), tuple(v * 1.7 for v in WAX))
seal = w.done("seal", (0, 0, 0.27))

c = Part()
prof = [(0.09, 0.62), (0.17, 0.52), (0.2, 0.32), (0.26, 0.16), (0.35, 0.04), (0.35, 0.0)]
n = 12
rows = [[c.bm.verts.new((r * math.cos(k / n * math.tau), r * math.sin(k / n * math.tau), z)) for k in range(n)] for r, z in prof]
faces = [c.bm.faces.new((q[k], q[(k + 1) % n], o[(k + 1) % n], o[k])) for o, q in zip(rows, rows[1:]) for k in range(n)]
faces += [c.bm.faces.new(rows[0]), c.bm.faces.new(list(reversed(rows[-1])))]
c.paint(faces, BRASS, 0.12)
bell = c.done("bell", (0, 0, 0.3))

# ---- the price, for whoever cannot read: a wheel is two stamps; and a crown, struck through
q = Part()
for x in (-0.62, 0.62):
    q.box(I, (0.14, 0.14, 2.7), (x, 0.05, 1.35), DARK)
q.box(I, (1.75, 0.09, 1.5), (0, -0.05, 2.0), DARK)
q.box(I, (1.6, 0.05, 1.35), (0, -0.11, 2.0), BONE)
q.box(I, (2.0, 0.42, 0.07), (0, -0.04, 2.84), OAK, rot(0.02, 4, "Y"))
F = -0.15
q.ring(at((-0.5, F, 2.3)) @ rot(math.pi / 2, 4, "X"), 0.2, 0.028, INK, 14)
for i in range(3):
    q.box(I, (0.4, 0.02, 0.04), (-0.5, F, 2.3), INK, rot(i * math.pi / 3, 4, "Y"))
for z in (2.25, 2.36):
    q.box(I, (0.17, 0.02, 0.045), (-0.14, F, z), INK)
for x in (0.17, 0.55):
    disc(q, x, F, 2.3, 0.165, 0.03, WAX, 12)
q.box(I, (1.3, 0.015, 0.025), (0, F + 0.01, 1.98), INK)
disc(q, 0, F, 1.68, 0.2, 0.02, BRASS, 14)
for k in (-1, 0, 1):
    q.box(I, (0.05, 0.02, 0.13), (k * 0.08, F - 0.015, 1.7), INK, rot(k * 0.25, 4, "Y"))
q.box(I, (0.22, 0.02, 0.04), (0, F - 0.015, 1.62), INK)
q.box(I, (0.72, 0.02, 0.07), (0, F - 0.03, 1.68), WAX, rot(0.6, 4, "Y"))
price = q.done("price")

# ---- the customs gate: old piers and arch, and the paler brick that has shut it
k = Part()
for x in (-1, 1):
    for i in range(6):
        k.box(I, (0.86 + rnd.uniform(-0.04, 0.04), 0.86, 0.47), (x * 2.0, 0, 0.24 + i * 0.49), tuple(v * rnd.uniform(0.8, 1.15) for v in BRICK))
    k.box(I, (1.06, 1.06, 0.2), (x * 2.0, 0, 3.05), STONE)
for i in range(9):
    a = math.pi * (i + 0.5) / 9
    k.box(at((math.cos(a) * 1.85, 0, 3.05 + math.sin(a) * 1.25)) @ rot(-math.atan2(math.sin(a) * 1.85, math.cos(a) * 1.25) + math.pi / 2, 4, "Y"), (0.72, 0.8, 0.5), (0, 0, 0), tuple(v * rnd.uniform(0.85, 1.2) for v in (STONE if i == 4 else BRICK)))
k.box(I, (3.3, 0.2, 3.1), (0, 0, 1.5), (0.045, 0.034, 0.03))  # the dark behind the joints
for i in range(5):
    h = 0.2 + i * 0.22
    k.box(I, (3.3 * math.sqrt(1 - (h / 1.25) ** 2), 0.2, 0.24), (0, 0, 2.95 + h), (0.045, 0.034, 0.03))
for i in range(9):
    z = 0.21 + i * 0.42
    half = 1.62 if z < 3.0 else 1.6 * math.sqrt(max(0.0, 1 - ((z - 3.05) / 1.25) ** 2))
    if half < 0.3:
        continue
    n = 4 if half > 1.2 else 2
    off = 0.2 if i % 2 else -0.2
    cuts = [-half] + [-half + (j + 1) * 2 * half / n + off for j in range(n - 1)] + [half]
    for a, c0 in zip(cuts, cuts[1:]):
        k.box(I, (c0 - a - 0.035, 0.42 + rnd.uniform(-0.05, 0.05), 0.385), ((a + c0) / 2, 0, z), tuple(v * rnd.uniform(0.8, 1.15) for v in NEW))
gate = k.done("gate")

# ---- the man himself, two metres and a third of him, thinned; his feet are behind the counter
d = json.load(open(body))
P, K = d["pos"], 2.3 / 1.81
me = bpy.data.meshes.new("keeper")
me.from_pydata([(P[i] * K, -P[i + 2] * K, P[i + 1] * K) for i in range(0, len(P), 3)], [], [d["tri"][i:i + 3] for i in range(0, len(d["tri"]), 3)])
c = me.color_attributes.new("Color", "FLOAT_COLOR", "POINT")
for i in range(len(P) // 3):
    c.data[i].color = (*d["col"][i * 3:i * 3 + 3], 1)
keeper = bpy.data.objects.new("keeper", me)
bpy.context.collection.objects.link(keeper)
bpy.context.view_layer.objects.active = keeper
t = keeper.modifiers.new("weld", "WELD")
t.merge_threshold = 0.004
t = keeper.modifiers.new("thin", "DECIMATE")
t.ratio = 0.42
me.materials.append(PAINT)
for m in ("weld", "thin"):
    keeper.select_set(True)
    bpy.ops.object.modifier_apply(modifier=m)
low = min(v.co.z for v in me.vertices)
for v in me.vertices:
    v.co.z -= low
for f in me.polygons:
    f.use_smooth = True


def ship(objs, name):
    bpy.ops.object.select_all(action="DESELECT")
    tris = {}
    for o in objs:
        o.select_set(True)
        o.data.calc_loop_triangles()
        tris[o.name] = len(o.data.loop_triangles)
    path = os.path.join(out_dir, name)
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True, export_apply=True, export_yup=True,
                              export_vertex_color="NAME", export_vertex_color_name="Color", export_all_vertex_colors=False, export_materials="EXPORT", export_normals=True)
    print("EXPORTED", name, sum(tris.values()), "tris", tris, os.path.getsize(path), "bytes")


ship([stand, beam, pan, glass, seal, bell, price, gate], "kingdom_toll_balance_a.glb")
ship([keeper], "kingdom_toll_keeper_a.glb")
