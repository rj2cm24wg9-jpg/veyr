"""Models the dressing of the Shift Below's landing and exports three glTF files. Own work, licence "project".

Run:  blender --background --python web/scripts/shift-approach/make_shift_landing.py -- web/public/models

  shared_shift_landing_a.glb   wear, bell_post, bell, stump, scar, dash, marker, glass, treadle, plate, rim
  shared_shift_axle_a.glb      axle: what the fallen cage jams on
  shared_shift_sign_a.glb      sign, sign_lamp: the trail sign, small because the overworld loads it too (world/warden-door.ts)

Contract (world/shift-approach.ts): metres, +Y up and +Z forward in glTF, COLOR_0 is the paint, no textures. `wear` is in
the second cage's own space (its burst side is +Z); so is `axle`, which glows and turns about its own origin; `bell` hangs from its origin; the post's arm reaches along +X and
carries the bell at (0.55, 2.2, 0); `scar` and `dash` lie flat; one steps on `plate`, which
sinks a little in `treadle`, whose lever stands at +X. `sign` is read from +Z. The modelling helpers are make_shift_cage.py's own.
"""
import os
here = os.path.dirname(os.path.abspath(__file__))
src = open(os.path.join(here, "..", "shift-below", "make_shift_cage.py")).read()
exec(src.split("I = Matrix.Identity(4)")[0].split('"""', 2)[2])
rnd = random.Random(1904)
I, at, rot = Matrix.Identity(4), Matrix.Translation, Matrix.Rotation
BONE, BARK, CUT, MOSS, STONE, BARE = (0.4, 0.31, 0.19), (0.12, 0.068, 0.038), (0.36, 0.23, 0.12), (0.055, 0.07, 0.03), (0.13, 0.11, 0.125), (0.36, 0.35, 0.38)

# ---- what has been at the cage: four-clawed scores down to bright iron, a sprung strap, a board hanging by its nail
w = Part()
Y = -0.65


def claws(x, z, lean, length, n=4, gap=0.045, y=Y - 0.062):
    for i in range(n):
        ln = length * (1 - 0.16 * abs(i - 1.2))
        w.box(I, (0.013, 0.012, ln), (x + i * gap, y, z + i * 0.02), BARE, rot(lean, 4, "Y"))


claws(-0.79, 1.35, 0.28, 0.42, 3, 0.03)
claws(0.73, 0.75, -0.3, 0.38, 3, 0.03)
claws(-0.42, 0.98, 0.95, 0.24, 4, 0.06, Y - 0.047)
claws(0.16, 0.94, -0.9, 0.22, 4, 0.06, Y - 0.047)
claws(-0.3, 1.84, 0.7, 0.2, 4, 0.055, Y - 0.05)
for s in (-1, 1):
    for i in range(3):
        w.box(I, (0.012, 0.36, 0.013), (s * 0.812, -0.25 + 0.05 * i, 1.62 + 0.05 * i), BARE, rot(0.5 * s, 4, "X"))
w.rod(I, (0.72, Y - 0.05, 0.98), (0.42, Y - 0.24, 1.14), 0.03, RUST, 4)
w.rod(I, (0.42, Y - 0.24, 1.14), (0.3, Y - 0.2, 1.36), 0.026, RUST, 4)
w.box(I, (0.2, 0.05, 0.72), (-0.5, Y - 0.14, 1.62), OAK, rot(0.22, 4, "Y") @ rot(-0.12, 4, "X"))
w.box(I, (0.3, 0.025, 0.2), (0.46, Y - 0.1, 1.72), (0.22, 0.12, 0.045), rot(-0.16, 4, "Y"))  # its number plate, and the tally cut in it
for i in range(4):
    w.box(I, (0.014, 0.012, 0.11), (0.38 + i * 0.045, Y - 0.116, 1.735 - i * 0.007), SOOT, rot(-0.16, 4, "Y"))
wear = w.done("wear")

# ---- a signal post either side: banded in bone paint, an arm, a brace, stones round its foot
p = Part()
p.box(I, (0.17, 0.17, 2.55), (0, 0, 1.2), OAK)
for z in (0.62, 1.0, 1.38):
    # chipped: each side has kept its own part of the band
    for k in range(4):
        w0 = rnd.uniform(0.1, 0.17)
        p.box(rot(k * math.pi / 2, 4, "Z"), (w0, 0.012, rnd.uniform(0.11, 0.17)), (rnd.uniform(-1, 1) * (0.17 - w0) / 2, -0.088, z + rnd.uniform(-0.02, 0.02)), BONE, rot(rnd.uniform(-0.08, 0.08), 4, "Y"))
p.box(I, (0.86, 0.12, 0.13), (0.3, 0, 2.34), OAK)
p.rod(I, (0.05, 0, 1.85), (0.42, 0, 2.3), 0.04, IRON, 5)
p.box(I, (0.24, 0.24, 0.07), (0, 0, 2.5), IRON)
p.ring(at((0.55, 0, 2.24)) @ rot(math.pi / 2, 4, "X"), 0.05, 0.014, IRON, 8)
for i in range(6):
    a = i / 6 * math.tau + 0.3
    r = rnd.uniform(0.12, 0.17)
    p._grab(bmesh.ops.create_icosphere(p.bm, subdivisions=1, radius=r, matrix=at((math.cos(a) * 0.2, math.sin(a) * 0.2, 0.05)) @ Matrix.Diagonal((1, 1, 0.75, 1)))["verts"], STONE)
bell_post = p.done("bell_post", (0, 0, 0.05))

b = Part()
prof = [(0.0, 0.0), (0.075, -0.02), (0.115, -0.09), (0.13, -0.2), (0.165, -0.3), (0.215, -0.37), (0.215, -0.4), (0.17, -0.38)]
n = 12
rows = [[b.bm.verts.new((r * math.cos(k / n * math.tau), r * math.sin(k / n * math.tau), z)) for k in range(n)] for r, z in prof[1:]]
faces = [b.bm.faces.new((q[k], q[(k + 1) % n], o[(k + 1) % n], o[k])) for o, q in zip(rows, rows[1:]) for k in range(n)]
faces.append(b.bm.faces.new(rows[0]))
b.paint(faces, (0.42, 0.2, 0.07), 0.12)
b.rod(I, (0, 0, -0.1), (0, 0, -0.44), 0.018, IRON, 4)
b._grab(bmesh.ops.create_icosphere(b.bm, subdivisions=1, radius=0.05, matrix=at((0, 0, -0.44)))["verts"], IRON)
bell = b.done("bell", (0.55, 0, 2.2))  # stood where it hangs; the game takes the shape alone

# ---- what Bram's root leaves when it lets go: a dead, bent stub, pale where it broke, with moss on its back
s = Part()
pts = [(0, 0, -0.12), (0.04, 0.05, 0.16), (0.16, 0.12, 0.36), (0.34, 0.14, 0.42), (0.47, 0.1, 0.34)]
rad = [0.15, 0.125, 0.1, 0.08, 0.06]
for i in range(4):
    a, c = Vector(pts[i]), Vector(pts[i + 1])
    t = at((a + c) / 2) @ (c - a).to_track_quat("Z", "Y").to_matrix().to_4x4()
    s._grab(bmesh.ops.create_cone(s.bm, cap_ends=True, segments=7, radius1=rad[i], radius2=rad[i + 1], depth=(c - a).length * 1.08, matrix=t)["verts"], BARK)
s.rod(I, (0.45, 0.105, 0.355), (0.5, 0.09, 0.32), 0.05, CUT, 6)
for q in ((0.08, 0.06, 0.29, 0.09),):
    s._grab(bmesh.ops.create_icosphere(s.bm, subdivisions=1, radius=q[3], matrix=at(q[:3]) @ Matrix.Diagonal((1.2, 1, 0.45, 1)))["verts"], MOSS)
for run, r0 in (([(0, 0, 0.05), (-0.35, -0.12, 0.05), (-0.68, 0.02, 0.03), (-0.95, -0.14, -0.04)], 0.075), ([(0, 0, 0.05), (0.1, -0.36, 0.04), (-0.04, -0.66, 0.02), (0.1, -0.9, -0.04)], 0.06)):
    for i, (a, c) in enumerate(zip(run, run[1:])):
        s.rod(I, a, c, r0 * (1 - 0.25 * i), BARK, 5)
stump = s.done("stump", (0, 0, 0.12))

# ---- where it lands, and lands: the floor scored by its corners, chips thrown out round them
g = Part()
# soot beaten into the stone: a ragged blot under all of it
rim = [g.bm.verts.new((math.cos(i / 18 * math.tau) * q, math.sin(i / 18 * math.tau) * q, 0.0)) for i, q in ((i, rnd.uniform(1.25, 1.85)) for i in range(18))]
g.paint([g.bm.faces.new(rim)], (0.04, 0.026, 0.045), 0)
for sx in (-1, 1):
    for sy in (-1, 1):
        for i in range(3):
            a = math.atan2(sy, sx) + (i - 1) * 0.2
            r0, r1 = 0.95, 1.55 + rnd.uniform(-0.2, 0.3)
            m = rot(a, 4, "Z")
            g.box(m, (r1 - r0, 0.05, 0.012), ((r0 + r1) / 2, 0, 0.004), (0.035, 0.028, 0.035))
            g.box(m, (r1 - r0 - 0.1, 0.018, 0.016), ((r0 + r1) / 2, 0.034, 0.004), (0.33, 0.27, 0.27))
        for i in range(4):
            a, r = math.atan2(sy, sx) + rnd.uniform(-0.5, 0.5), rnd.uniform(1.25, 2.0)
            g._grab(bmesh.ops.create_icosphere(g.bm, subdivisions=1, radius=rnd.uniform(0.04, 0.09), matrix=at((math.cos(a) * r, math.sin(a) * r, 0.02)) @ rot(rnd.uniform(0, 3), 4, "Z") @ Matrix.Diagonal((1.3, 0.8, 0.6, 1)))["verts"], STONE)
scar = g.done("scar")

# ---- one worn stroke of floor paint, long side across; and the short post that ends the line
d = Part()
for x, y, sx, sy in ((-0.17, 0.005, 0.2, 0.15), (0.04, -0.01, 0.2, 0.17), (0.21, 0.01, 0.12, 0.12)):
    d.box(I, (sx, sy, 0.012), (x, y, 0.006), BONE, rot(rnd.uniform(-0.08, 0.08), 4, "Z"))
dash = d.done("dash")

k = Part()
k.box(I, (0.13, 0.13, 1.05), (0, 0, 0.46), OAK)
k.box(I, (0.142, 0.142, 0.15), (0, 0, 0.72), BONE)
k.box(I, (0.22, 0.22, 0.04), (0, 0, 1.0), IRON)
for sx in (-1, 1):
    for sy in (-1, 1):
        k.rod(I, (sx * 0.085, sy * 0.085, 1.0), (sx * 0.085, sy * 0.085, 1.27), 0.012, IRON, 4)
k._grab(bmesh.ops.create_cone(k.bm, cap_ends=True, segments=6, radius1=0.17, radius2=0.03, depth=0.12, matrix=at((0, 0, 1.32)))["verts"], RUST)
marker = k.done("marker", (0, 0, 0.06))
e = Part()
e._grab(bmesh.ops.create_cone(e.bm, cap_ends=True, segments=6, radius1=0.075, radius2=0.06, depth=0.22, matrix=at((0, 0, 1.13)))["verts"], BONE)
glass = e.done("glass")

# ---- the treadle: a frame let into the floor, a plank to stand on, and the lever and chain it works
t = Part()
for s in (-1, 1):
    t.box(I, (0.12, 1.2, 0.13), (s * 0.72, 0, 0.065), OAK)
    t.box(I, (1.56, 0.12, 0.13), (0, s * 0.6, 0.065), OAK)
    for u in (-1, 1):
        t.box(I, (0.17, 0.17, 0.03), (s * 0.72, u * 0.6, 0.14), IRON)
t.box(I, (0.15, 0.15, 1.5), (1.0, 0, 0.75), OAK)
t.box(I, (0.2, 0.2, 0.05), (1.0, 0, 1.52), IRON)
t.ring(at((0.9, 0, 1.12)) @ rot(math.pi / 2, 4, "Y"), 0.24, 0.035, RUST, 10)
for i in range(3):
    a = i / 3 * math.pi
    t.rod(I, (0.9, math.cos(a) * 0.23, 1.12 + math.sin(a) * 0.23), (0.9, -math.cos(a) * 0.23, 1.12 - math.sin(a) * 0.23), 0.018, IRON, 4)
t.links([(0.88, -0.24, 1.1), (0.7, -0.24, 0.14)], 0.05, IRON)
for sx in (-1, 1):
    t.rod(I, (1.0 + sx * 0.08, 0, 1.54), (1.0 + sx * 0.08, 0, 1.8), 0.012, IRON, 4)
t._grab(bmesh.ops.create_cone(t.bm, cap_ends=True, segments=6, radius1=0.17, radius2=0.03, depth=0.12, matrix=at((1.0, 0, 1.86)))["verts"], RUST)
treadle = t.done("treadle")
q = Part()
for i in range(4):
    q.box(I, (0.31, 1.06, 0.07), (-0.485 + i * 0.323, 0, 0.17), tuple(v * rnd.uniform(1.5, 1.9) for v in OAK))
for s in (-1, 1):
    q.box(I, (1.3, 0.09, 0.025), (0, s * 0.36, 0.215), IRON)
# two bare footmarks: this is where one stands
for s in (-1, 1):
    q.box(I, (0.13, 0.3, 0.012), (s * 0.17, 0.02, 0.21), BONE, rot(s * -0.12, 4, "Z"))
plate = q.done("plate")
r = Part()  # and the rim round it, which glows with its lamp
for s in (-1, 1):
    r.box(I, (0.07, 1.28, 0.02), (s * 0.72, 0, 0.142), BONE)
    r.box(I, (1.4, 0.07, 0.02), (0, s * 0.62, 0.142), BONE)
rim = r.done("rim")

# ---- the trail sign: a cage and an arrow down, in soot on a pale board, under a miner's lamp
g = Part()
g.box(I, (0.13, 0.11, 1.95), (0, 0.04, 0.95), OAK)
g.box(I, (0.74, 0.06, 0.8), (0, -0.04, 1.38), tuple(v * 0.9 for v in BONE), rot(0.04, 4, "Y"))
def mark(w, h, x, z, a=0.0):
    """A stroke of soot: one face, just proud of the board."""
    m = at((x, -0.082, z)) @ rot(a, 4, "Y")
    f = g.bm.faces.new([g.bm.verts.new(m @ Vector((u * w / 2, 0, v * h / 2))) for u, v in ((-1, -1), (1, -1), (1, 1), (-1, 1))])
    g.paint([f], (0.03, 0.022, 0.024), 0.1)


for s in (-1, 1):
    mark(0.045, 0.34, s * 0.15, 1.53)
    mark(0.345, 0.045, 0, 1.53 + s * 0.17)
    mark(0.065, 0.22, s * 0.068, 1.12, s * 0.78)
mark(0.04, 0.34, 0, 1.53)
mark(0.06, 0.14, 0, 1.24)
g.rod(I, (0, 0.04, 1.86), (0, -0.2, 1.98), 0.018, IRON, 4)
g._grab(bmesh.ops.create_cone(g.bm, cap_ends=True, segments=6, radius1=0.13, radius2=0.03, depth=0.09, matrix=at((0, -0.2, 1.95)))["verts"], RUST)
sign = g.done("sign", (0, 0, 0.03))
for f in sign.data.polygons:  # a lone face has no inside, so done() may have turned it to the wood
    if abs(f.center.y + 0.082) < 0.001 and f.normal.y > 0:
        f.flip()
y = Part()
y._grab(bmesh.ops.create_cone(y.bm, cap_ends=True, segments=6, radius1=0.085, radius2=0.065, depth=0.17, matrix=at((0, -0.2, 1.82)))["verts"], (1.0, 0.5, 0.14))
sign_lamp = y.done("sign_lamp")

# ---- the axle the fallen cage jams on: a shaft right through it, with a toothed wheel standing proud at either end to strike at
x = Part()
x.rod(I, (0, -1.02, 0), (0, 1.02, 0), 0.07, BARE, 7)
for s in (-1, 1):
    x.rod(I, (0, s * 0.84, 0), (0, s * 0.94, 0), 0.29, BARE, 10)
    x.rod(I, (0, s * 0.92, 0), (0, s * 1.0, 0), 0.12, RUST, 7)
    for i in range(8):
        x.box(rot(i / 8 * math.tau, 4, "Y"), (0.13, 0.1, 0.13), (0, s * 0.89, 0.33), BARE)
    x.box(I, (0.05, 0.05, 0.36), (0, s * 1.0, 0), IRON, rot(0.7, 4, "Y"))  # the split pin
axle = x.done("axle", (0, 0, 0.395))  # stood on the ground; the game hangs it in the cage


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


ship([wear, bell_post, bell, stump, scar, dash, marker, glass, treadle, plate, rim], "shared_shift_landing_a.glb")
ship([sign, sign_lamp], "shared_shift_sign_a.glb")
ship([axle], "shared_shift_axle_a.glb")
