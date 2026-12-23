"""Models what Cookie sent down the road to Bram and exports one glTF file. Own work, licence "project".

Run:  blender --background --python web/scripts/w10/make_toy_road_kit.py -- web/public/models

  over_prop_toy_road_a.glb   horse, wagon, drum

Contract (world/toy-road.ts): metres, +Y up, each toy faces +Z and stands on its origin. No textures: COLOR_0 is the paint.
Deterministic. Shares its brush (class Part) with the Warband's kit next door.
"""
import bpy, math, os, random, sys
from mathutils import Matrix, Vector

here = os.path.dirname(os.path.abspath(__file__))
src = open(os.path.join(here, "make_warband_kit.py")).read()
exec(src[src.index("import bpy"):src.index("objs = []")])  # the empty scene, the palette and the brush
rnd = random.Random(3030)
# the castle's own nursery colours, rubbed and rained on
CREAM, RED, GOLD, BLUE, WOOD = (0.5, 0.4, 0.27), (0.27, 0.05, 0.04), (0.42, 0.24, 0.06), (0.07, 0.11, 0.17), (0.2, 0.12, 0.065)
objs = []


def wheel(p, x, y, r, w=0.12):
    s = 1 if x > 0 else -1
    p.rod((x - s * w / 2, y, r), (x + s * w / 2, y, r), r, RED, r, 8, caps=True)
    p.rod((x + s * w / 2, y, r), (x + s * (w / 2 + 0.06), y, r), r * 0.66, CREAM, 0.01, 6, caps=False)


def slab(p, pts, half, c):
    """A shape sawn from a plank: an outline in y, z given a thickness, its edges eased."""
    n = len(pts)
    cy, cz = sum(q[0] for q in pts) / n, sum(q[1] for q in pts) / n
    out = [[p.bm.verts.new((x, y + (cy - y) * k, z + (cz - z) * k)) for y, z in pts] for x, k in ((-half, 0.1), (-half * 0.6, 0), (half * 0.6, 0), (half, 0.1))]
    faces = [p.bm.faces.new(out[0]), p.bm.faces.new(out[-1][::-1])]
    for a, b in zip(out, out[1:]):
        for k in range(n):
            faces.append(p.bm.faces.new((a[k], b[k], b[(k + 1) % n], a[(k + 1) % n])))
    for f in faces:
        f.normal_update()
    p.paint(faces, c, worn=0.16, low=0.72)


# ---- horse: a pull-along horse on a wheeled board, taller than a man's chest, its key still in its side
p = Part()
p.box(at((0, 0, 0.34)), (0.62, 1.7, 0.1), BLUE)
for x in (-0.36, 0.36):
    for y in (-0.6, 0.6):
        wheel(p, x, y, 0.24)
slab(p, [(-0.52, 0.98), (-0.3, 0.88), (0.35, 0.9), (0.62, 1.02), (0.64, 1.3), (0.45, 1.42), (-0.2, 1.36), (-0.5, 1.4)], 0.22, CREAM)          # barrel
slab(p, [(-0.2, 1.22), (-0.6, 1.1), (-0.84, 1.62), (-1.16, 1.5), (-1.2, 1.68), (-0.86, 1.98), (-0.68, 2.1), (-0.6, 1.94), (-0.36, 1.6)], 0.13, CREAM)  # neck, head, ear
slab(p, [(-0.62, 2.02), (-0.5, 1.96), (-0.16, 1.44), (-0.3, 1.36), (-0.48, 1.62)], 0.16, WOOD)                                                    # mane
for x in (-0.13, 0.13):
    p.rod((x, -0.42, 1.0), (x * 1.25, -0.5, 0.38), 0.1, CREAM, 0.075, 5)
    p.rod((x, 0.5, 1.02), (x * 1.25, 0.55, 0.38), 0.11, CREAM, 0.075, 5)
p.pole([(0, 0.6, 1.3), (0, 0.82, 1.2), (0, 0.86, 0.85)], 0.09, WOOD, 5)
p.box(at((0, 0.1, 1.4)), (0.48, 0.52, 0.08), RED)                  # saddle
p.box(at((0, 0.1, 1.14)), (0.462, 0.1, 0.46), RED)
p.rod((0, -0.94, 1.52), (0, -1.0, 1.72), 0.165, GOLD, 0.165, 6)    # noseband
for x in (-0.14, 0.14):
    p.rod((x * 0.8, -0.9, 1.78), (x * 1.08, -0.9, 1.78), 0.045, SOOT, 0.04, 4, caps=True)
p.rod((0.2, 0.36, 1.18), (0.44, 0.36, 1.18), 0.035, GOLD, sides=5)
for z in (1.05, 1.31):
    p.rod((0.42, 0.36, z), (0.47, 0.36, z), 0.12, GOLD, sides=5, caps=True)
p.pole([(0, -0.84, 0.36), (0.05, -1.3, 0.1), (-0.06, -1.9, 0.03), (0.1, -2.4, 0.02)], 0.025, ROPE, 4)
objs.append(p.done("horse"))

# ---- wagon: a nursery cart, its near wheel off, with the blocks it was carrying
p = Part()
p.box(at((0, 0, 0.42)), (0.86, 1.5, 0.08), WOOD)
for x in (-0.41, 0.41):
    p.box(at((x, 0, 0.62)), (0.06, 1.5, 0.34), RED)
for y in (-0.73, 0.73):
    p.box(at((0, y, 0.62)), (0.8, 0.06, 0.34), RED)
for x, y in ((-0.5, -0.5), (-0.5, 0.5), (0.5, 0.5)):
    wheel(p, x, y, 0.3)
p.rod((0.85, -0.75, 0.13), (0.88, -0.78, 0.25), 0.3, RED, 0.3, 10)
p.rod((0.88, -0.78, 0.25), (0.885, -0.785, 0.27), 0.19, CREAM, 0.18, 8)
for (x, y, z), s, yaw, c in (((-0.12, 0.3, 0.75), 0.5, 0.3, GOLD), ((0.05, -0.3, 0.71), 0.42, -0.4, CREAM), ((0.0, 0.1, 1.17), 0.36, 0.8, BLUE), ((0.95, 0.35, 0.22), 0.4, 0.5, CREAM), ((0.2, -1.15, 0.2), 0.36, 1.1, GOLD)):
    m = at((x, y, z)) @ rot(yaw, 4, "Z") @ rot(0.1, 4, "X")
    p.box(m, (s, s, s), c)
    p.box(m, (s * 1.02, s * 0.6, s * 0.6), RED if c != GOLD else CREAM)
p.pole([(0, -0.76, 0.42), (0.1, -1.4, 0.22), (0.05, -1.9, 0.05)], 0.035, WOOD, 5)
objs.append(p.done("wagon"))

# ---- drum: a tin drum standing on its rim, skin split
p = Part()
p.rod((0, 0, 0.06), (0, 0, 0.86), 0.55, BLUE, 0.55, 10, caps=False)
for z in (0.0, 0.8):
    p.rod((0, 0, z), (0, 0, z + 0.13), 0.6, GOLD, 0.6, 10)
p.rod((0, 0, 0.93), (0, 0, 0.95), 0.52, CREAM, 0.5, 10)
p.box(at((0.08, -0.05, 0.955)) @ rot(0.6, 4, "Z"), (0.62, 0.1, 0.02), SOOT)
for i in range(8):
    a, b = i * math.tau / 8, (i + 0.5) * math.tau / 8
    q = lambda t, z: (math.cos(t) * 0.575, math.sin(t) * 0.575, z)
    p.rod(q(a, 0.12), q(b, 0.8), 0.018, CREAM, sides=3)
p.rod((0.75, -0.5, 0.05), (1.3, -0.15, 0.05), 0.035, WOOD, sides=5)
p.rod((1.3, -0.15, 0.05), (1.42, -0.07, 0.05), 0.075, CREAM, 0.05, 6)
objs.append(p.done("drum"))

tris = {}
for o in objs:
    o.select_set(True)
    o.data.calc_loop_triangles()
    tris[o.name] = len(o.data.loop_triangles)
path = os.path.join(out_dir, "over_prop_toy_road_a.glb")
bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True, export_apply=True, export_yup=True,
                          export_vertex_color="NAME", export_vertex_color_name="Color", export_all_vertex_colors=False, export_materials="EXPORT", export_normals=True)
low = min((o.matrix_world @ v.co).z for o in objs for v in o.data.vertices)
print("EXPORTED", sum(tris.values()), "tris", tris, os.path.getsize(path), "bytes, lowest", round(low, 3))
