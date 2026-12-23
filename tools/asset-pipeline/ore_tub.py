"""Models the miners' spoil tub that runs on the Lanternvein rails: planks, iron straps, four wheels and five loads of spoil.

  blender --background --python tools/asset-pipeline/ore_tub.py -- web/src/game/world/seam-tub-mesh.ts [preview.png]

Original work, made here from primitives; no outside source. Packed as ore_seam.py packs its rocks: every facet carries a
part and the point that part moves about. 0 is the tub, 1 to 4 its wheels, 10 + 6 * load + piece the spoil, the first
already in sight over the rim. Space is x (across the rails), up, z (along them), metres, ground on 0.
"""
import base64, math, random, struct, sys
import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

args = sys.argv[sys.argv.index("--") + 1:]
r = random.Random(7)
WOOD, DARK, IRON, STONE = (0.60, 0.44, 0.31), (0.42, 0.31, 0.25), (0.42, 0.42, 0.47), (0.96, 0.96, 0.96)
tris = []  # corners, part, pivot, colour, the way it faces


def face(ps, part, pivot, colour, out):
    for i in range(1, len(ps) - 1):
        tris.append(((ps[0], ps[i], ps[i + 1]), part, pivot, colour, out))


def box(c, h, colour, part=0, pivot=Vector()):
    c, h = Vector(c), Vector(h)
    for a in range(3):
        for s in (-1, 1):
            n = Vector((0, 0, 0)); n[a] = s
            u = Vector((0, 0, 0)); u[(a + 1) % 3] = h[(a + 1) % 3]
            v = Vector((0, 0, 0)); v[(a + 2) % 3] = h[(a + 2) % 3]
            m = c + n * h[a]
            face([m - u - v, m + u - v, m + u + v, m - u + v], part, pivot, colour, n)


LOW, RIM = 0.44, 1.02
def half(y):
    t = (y - LOW) / (RIM - LOW)
    return 0.40 + 0.17 * t, 0.60 + 0.20 * t


# the sides: three boards each, seen from outside and in, with the rim's edge on top
for axis in (0, 1):
    for s in (-1, 1):
        for b in range(3):
            y0, y1 = LOW + (RIM - LOW) * b / 3 + 0.012, LOW + (RIM - LOW) * (b + 1) / 3
            tone = r.uniform(0.85, 1.12)
            col = tuple(c * tone for c in WOOD)
            def at(y, end, inset):
                w, l = half(y)
                return Vector((s * (w - inset), y, end * (l - inset))) if axis == 0 else Vector((end * (w - inset), y, s * (l - inset)))
            n = Vector((s, -0.25, 0)) if axis == 0 else Vector((0, -0.25, s))
            face([at(y0, -1, 0), at(y0, 1, 0), at(y1, 1, 0), at(y1, -1, 0)], 0, Vector(), col, n)
            face([at(y0, -1, 0.05), at(y0, 1, 0.05), at(y1, 1, 0.05), at(y1, -1, 0.05)], 0, Vector(), tuple(c * 0.7 for c in col), -n)
            if b == 2:
                face([at(y1, -1, 0), at(y1, 1, 0), at(y1, 1, 0.05), at(y1, -1, 0.05)], 0, Vector(), col, Vector((0, 1, 0)))
        # iron: a strap up each side near both ends, and round every corner
        for end in (-1, 1):
            def strap(y, k):
                w, l = half(y)
                return Vector((s * (w + 0.012), y, end * (l - k))) if axis == 0 else Vector((end * (w - k), y, s * (l + 0.012)))
            n = Vector((s, 0, 0)) if axis == 0 else Vector((0, 0, s))
            face([strap(LOW, -0.012), strap(LOW, 0.09), strap(RIM + 0.02, 0.09), strap(RIM + 0.02, -0.012)], 0, Vector(), IRON, n)
w, l = half(LOW)
face([Vector((-w, LOW + 0.02, -l)), Vector((w, LOW + 0.02, -l)), Vector((w, LOW + 0.02, l)), Vector((-w, LOW + 0.02, l))], 0, Vector(), DARK, Vector((0, 1, 0)))
# underneath: two sills and a buffer at each end
for s in (-1, 1):
    box((s * 0.3, 0.39, 0), (0.06, 0.055, 0.74), DARK)
    box((0, 0.4, s * 0.76), (0.4, 0.06, 0.045), DARK)
# wheels, on rails whose tops are 0.14 up and 0.52 either side
R = 0.17
for k, (s, e) in enumerate([(-1, -1), (1, -1), (-1, 1), (1, 1)]):
    c = Vector((s * 0.52, 0.14 + R, e * 0.42))
    ring = [Vector((0, math.cos(i * math.pi / 4) * R, math.sin(i * math.pi / 4) * R)) for i in range(8)]
    t = Vector((0.04, 0, 0))
    for i in range(8):
        a, b = ring[i], ring[(i + 1) % 8]
        face([c + a - t, c + b - t, c + b + t, c + a + t], k + 1, c, tuple(v * 0.8 for v in IRON), a + b)
        # alternate facets are light and dark, so a turning wheel is seen to turn
        face([c + t * s, c + a + t * s, c + b + t * s], k + 1, c, tuple(v * (1.15 if i % 2 else 0.55) for v in IRON), Vector((s, 0, 0)))


def nugget(at, size):
    """The uneven ten-sided piece the seams are studded with (ore_seam.py)."""
    out = Vector((r.uniform(-0.5, 0.5), 1, r.uniform(-0.5, 0.5))).normalized()
    side = out.cross(Vector((0, 0.01, 1))).normalized()
    up = side.cross(out).normalized()
    t = r.uniform(0, 6)
    ring = [side * math.cos(t + i * 1.257 + r.uniform(-0.25, 0.25)) + up * math.sin(t + i * 1.257) for i in range(5)]
    vs = [at + d * size * r.uniform(0.75, 1.15) + out * size * r.uniform(-0.1, 0.25) for d in ring]
    vs += [at + out * size * r.uniform(0.6, 0.85), at - out * size * 0.6]
    return vs, [f for i in range(5) for f in ((i, (i + 1) % 5, 5), ((i + 1) % 5, i, 6))]


for load, y in enumerate((0.80, 0.88, 0.97, 1.07, 1.2)):
    w, l = half(min(y, RIM))
    w, l = (w - 0.27, l - 0.28) if load < 4 else (w * 0.32, l * 0.45)
    for piece in range(6):
        c = Vector(((piece % 2 * 2 - 1) * w + r.uniform(-0.02, 0.02), y + r.uniform(-0.03, 0.04), (piece // 2 - 1) * l + r.uniform(-0.02, 0.02)))
        vs, fs = nugget(c, r.uniform(0.19, 0.22))
        for f in fs:
            p = [vs[i] for i in f]
            face(p, 10 + 6 * load + piece, c, STONE, sum(p, Vector()) / 3 - c)

still = [p for t, part, *_ in tris if part < 10 for p in t]
shade = BVHTree.FromPolygons(still, [(i, i + 1, i + 2) for i in range(0, len(still), 3)])
dirs = [Vector((r.gauss(0, 1), abs(r.gauss(0, 1)), r.gauss(0, 1))).normalized() for _ in range(90)]
rows = []
for t, part, pivot, colour, out in tris:
    nor = (t[1] - t[0]).cross(t[2] - t[0]).normalized()
    if nor.dot(out) < 0:
        t, nor = (t[0], t[2], t[1]), -nor
    mid, cols = sum(t, Vector()) / 3, []
    for p in t:
        q = p.lerp(mid, 0.15) + nor * 0.012
        w = [(d.dot(nor), shade.ray_cast(q, d, 1.2)[0] is None) for d in dirs if d.dot(nor) > 0.05]
        sky = 1 if part >= 10 else sum(a for a, o in w if o) / max(1e-6, sum(a for a, _ in w)) if w else 0.3
        k = 0.45 + 0.55 * sky
        c = Vector((1.0, 0.96, 0.9)).lerp(Vector((0.8, 0.76, 0.96)), 1 - sky) * k
        cols.append(tuple(max(0, min(255, round(255 * a * b))) for a, b in zip(c, colour)))
    rows.append((t, part, pivot, cols))

data = struct.pack("<H", len(rows))
for t, part, pivot, cols in rows:
    data += struct.pack("<B3h", part, *(round(c * 1000) for c in pivot))
    for p, c in zip(t, cols):
        data += struct.pack("<3h3B", *(round(x * 1000) for x in p), *c)
with open(args[0], "w") as f:
    f.write("// Generated by tools/asset-pipeline/ore_tub.py (Blender 5.3.0). Original work; edit the script, not this file.\n")
    f.write(f"/** {len(rows)} triangles */\nexport const TUB_MESH = \"{base64.b64encode(data).decode()}\";\n")
print("TUB", len(rows), "tub", sum(p < 10 for _, p, *_ in rows))

if len(args) > 1:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    me = bpy.data.meshes.new("m")
    pts, cs = [], []
    for i, keep in enumerate((9, 27, 99)):
        for t, part, _, cols in rows:
            if part > keep: continue
            for p, c in zip(t, cols):
                pts.append((p.x + (i - 1) * 2.4, -p.z, p.y)); cs.append(tuple((v / 255) * (0.4 if part >= 10 else 1) for v in c) + (1,))
    me.from_pydata(pts, [], [(j, j + 1, j + 2) for j in range(0, len(pts), 3)])
    at = me.color_attributes.new("c", "BYTE_COLOR", "CORNER")
    for j, c in enumerate(cs): at.data[j].color = c
    mat = bpy.data.materials.new("m"); mat.use_nodes = True
    n = mat.node_tree.nodes.new("ShaderNodeVertexColor"); n.layer_name = "c"
    mat.node_tree.links.new(n.outputs[0], mat.node_tree.nodes["Principled BSDF"].inputs["Base Color"])
    me.materials.append(mat)
    s = bpy.context.scene
    s.collection.objects.link(bpy.data.objects.new("m", me))
    s.render.engine = "CYCLES"; s.cycles.samples = 16; s.render.resolution_x, s.render.resolution_y = 1000, 480
    s.world = bpy.data.worlds.new("w"); s.world.use_nodes = True
    s.world.node_tree.nodes["Background"].inputs[0].default_value = (0.5, 0.5, 0.6, 1)
    cam = bpy.data.objects.new("c", bpy.data.cameras.new("c")); s.collection.objects.link(cam); s.camera = cam
    cam.location = (3, -8, 4.2); cam.rotation_euler = (Vector((0, 0, 0.55)) - cam.location).to_track_quat("-Z", "Y").to_euler()
    sun = bpy.data.objects.new("s", bpy.data.lights.new("s", "SUN")); sun.data.energy = 3; sun.rotation_euler = (0.8, 0.2, 0.6); s.collection.objects.link(sun)
    s.render.filepath = args[1]; bpy.ops.render.render(write_still=True)
