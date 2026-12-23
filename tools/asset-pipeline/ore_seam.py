"""Models the three ore seams: a loose boulder, a free-standing face, and a face set in a mine wall.

  blender --background --python tools/asset-pipeline/ore_seam.py -- web/src/game/world/seam-meshes.ts [preview.png]

Original work, made here from primitives; no outside source. Each seam is one mesh in nine parts: 0 is the rock, 1 to 8
are lumps of ore that the game knocks off, throws and regrows. Space is x, up, front (+z), metres, ground on 0.
"""
import base64, math, random, struct, sys
import bpy, bmesh
from mathutils import Vector, noise
from mathutils.bvhtree import BVHTree

args = sys.argv[sys.argv.index("--") + 1:]
ROCK_TRIS = 100


def rock(seed, size, flat_back):
    """A chiselled block: a ball cut by planes, thinned to its big facets."""
    r = random.Random(seed)
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=4, radius=1)
    planes = []
    for i in range(17):
        a, h = i * 2.4 + r.uniform(-0.3, 0.3), r.uniform(-0.25, 0.95)
        n = Vector((math.cos(a) * math.sqrt(1 - h * h), h, math.sin(a) * math.sqrt(1 - h * h)))
        planes.append((n, r.uniform(0.66, 0.9)))
    for v in bm.verts:
        p = v.co * (1.08 + 0.16 * noise.noise(v.co * 1.7 + Vector((seed, 0, 0))))
        for n, d in planes:
            over = p.dot(n) - d
            if over > 0:
                p -= n * over
        p.y = max(p.y, -0.25)
        if flat_back and p.z < -0.35:
            p.z = -0.35 + (p.z + 0.35) * 0.25
        v.co = Vector((p.x * size[0], (p.y + 0.2) * size[1], p.z * size[2]))
    me = bpy.data.meshes.new("rock")
    bm.to_mesh(me)
    ob = bpy.data.objects.new("rock", me)
    bpy.context.scene.collection.objects.link(ob)
    mod = ob.modifiers.new("thin", "DECIMATE")
    mod.ratio = ROCK_TRIS / len(me.polygons)
    me = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    return [v.co.copy() for v in me.vertices], [tuple(p.vertices) for p in me.polygons]


def lump(r, at, out, size):
    """An uneven ten-sided nugget; its top leans, its foot is sunk in the rock."""
    side = out.cross(Vector((0, 1, 0.01))).normalized()
    up = side.cross(out).normalized()
    t = r.uniform(0, 6)
    ring = [side * math.cos(t + i * 1.257 + r.uniform(-0.25, 0.25)) + up * math.sin(t + i * 1.257) for i in range(5)]
    vs = [at + d * size * r.uniform(0.62, 1.12) + out * size * r.uniform(-0.15, 0.35) for d in ring]
    vs += [at + out * size * r.uniform(0.6, 0.85) + side * size * r.uniform(-0.3, 0.3) + up * size * r.uniform(-0.1, 0.35), at - out * size * 0.7]
    return vs, [f for i in range(5) for f in ((i, (i + 1) % 5, 5), ((i + 1) % 5, i, 6))]


def seam(seed, size, where, big, flat_back=False):
    r = random.Random(seed)
    vs, fs = rock(seed, size, flat_back)
    top = max(v.y for v in vs)
    tree = BVHTree.FromPolygons(vs, fs)
    tris = [(tuple(vs[i] for i in f), 0, Vector((0, 0, 0))) for f in fs]
    for k, (a, h) in enumerate(where):
        a, y = math.radians(a), h * top
        d = Vector((math.sin(a), 0, math.cos(a)))
        eye = Vector((0, y, 0)) + d * 6 + Vector((0, 3 * max(0, h - 0.4), 0))
        hit, n, *_ = tree.ray_cast(eye, (Vector((0, y * 0.75, 0)) - eye).normalized())
        out = (n if n.dot(d) > 0 else -n).lerp(d + Vector((0, 0.35, 0)), 0.4).normalized()
        c = hit + out * big * 0.04
        lv, lf = lump(r, c, out, big * r.uniform(0.78, 1.25))
        tris += [(tuple(lv[i] for i in f), k + 1, c) for f in lf]
    allv = [p for t, _, _ in tris for p in t]
    shade = BVHTree.FromPolygons(allv, [(i, i + 1, i + 2) for i in range(0, len(allv), 3)])
    dirs = [Vector((r.gauss(0, 1), abs(r.gauss(0, 1)), r.gauss(0, 1))).normalized() for _ in range(90)]
    rows = []
    for t, part, pivot in tris:
        nor = (t[1] - t[0]).cross(t[2] - t[0]).normalized()
        mid = sum(t, Vector()) / 3
        if part and (mid - pivot).dot(nor) < 0:
            t, nor = (t[0], t[2], t[1]), -nor
        if flat_back and not part and nor.z < -0.05:
            continue  # set in a wall: no back, so a camera caught behind it looks straight through
        cols = []
        tone = r.uniform(0.86, 1.08)
        for p in t:
            q = p.lerp(mid, 0.15) + nor * 0.01
            w = [(d.dot(nor), shade.ray_cast(q, d, 1.2)[0] is None) for d in dirs if d.dot(nor) > 0.05]
            sky = sum(a for a, o in w if o) / max(1e-6, sum(a for a, _ in w)) if w else 0.3
            k = (0.5 + 0.5 * sky) * tone
            # warm where the sky reaches, violet in the shade
            c = Vector((1.0, 0.96, 0.9)).lerp(Vector((0.8, 0.76, 0.96)), 1 - sky) * k
            cols.append(tuple(max(0, min(255, round(x * 235))) for x in c))
        rows.append((t, part, pivot, cols))
    return rows


def pack(rows):
    data = struct.pack("<H", len(rows))
    for t, part, pivot, cols in rows:
        data += struct.pack("<B3h", part, *(round(c * 1000) for c in pivot))
        for p, c in zip(t, cols):
            data += struct.pack("<3h3B", *(round(x * 1000) for x in p), *c)
    return base64.b64encode(data).decode()


ROUND = [(20, 0.42), (200, 0.5), (110, 0.62), (290, 0.4), (335, 0.72), (155, 0.3), (65, 0.3), (245, 0.72)]
FRONT = [(-14, 0.5), (24, 0.68), (-34, 0.3), (38, 0.36), (4, 0.26), (-26, 0.76), (12, 0.88), (52, 0.56)]
bpy.ops.wm.read_factory_settings(use_empty=True)
MODELS = {
    "boulder": seam(11, (1.32, 1.5, 1.25), ROUND, 0.3),
    "pillar": seam(29, (1.5, 3.0, 1.2), ROUND, 0.42),
    "wall": seam(53, (1.7, 3.0, 1.15), FRONT, 0.38, True),
}
with open(args[0], "w") as f:
    f.write("// Generated by tools/asset-pipeline/ore_seam.py (Blender 5.3.0). Original work; edit the script, not this file.\n")
    f.write("export const SEAM_MESHES = {\n")
    for name, rows in MODELS.items():
        f.write(f"  /** {len(rows)} triangles */\n  {name}: \"{pack(rows)}\",\n")
        ys = [p.y for t, *_ in rows for p in t]
        print("SEAM", name, len(rows), "y", round(min(ys), 2), round(max(ys), 2))
    f.write("} as const;\n")

if len(args) > 1:
    for i, rows in enumerate(MODELS.values()):
        me = bpy.data.meshes.new("m")
        me.from_pydata([(p.x + (i - 1) * 4, -p.z, p.y) for t, *_ in rows for p in t], [], [(j * 3, j * 3 + 1, j * 3 + 2) for j in range(len(rows))])
        at = me.color_attributes.new("c", "BYTE_COLOR", "CORNER")
        for j, (t, part, pv, cols) in enumerate(rows):
            for k in range(3):
                base = (0.34, 0.95, 0.65) if part else (0.4, 0.36, 0.34)
                at.data[j * 3 + k].color = tuple(b * c / 235 for b, c in zip(base, cols[k])) + (1,)
        mat = bpy.data.materials.new("m"); mat.use_nodes = True
        n = mat.node_tree.nodes.new("ShaderNodeVertexColor"); n.layer_name = "c"
        mat.node_tree.links.new(n.outputs[0], mat.node_tree.nodes["Principled BSDF"].inputs["Base Color"])
        me.materials.append(mat)
        bpy.context.scene.collection.objects.link(bpy.data.objects.new("m", me))
    for o in list(bpy.context.scene.objects):
        if o.name.startswith("rock"): bpy.data.objects.remove(o)
    s = bpy.context.scene
    s.render.engine = "CYCLES"; s.cycles.samples = 16; s.render.resolution_x, s.render.resolution_y = 1000, 480
    s.world = bpy.data.worlds.new("w"); s.world.use_nodes = True
    s.world.node_tree.nodes["Background"].inputs[0].default_value = (0.5, 0.5, 0.6, 1)
    cam = bpy.data.objects.new("c", bpy.data.cameras.new("c")); s.collection.objects.link(cam); s.camera = cam
    cam.location = (0, -13, 3.6); cam.rotation_euler = (Vector((0, 0, 1.4)) - cam.location).to_track_quat("-Z", "Y").to_euler()
    sun = bpy.data.objects.new("s", bpy.data.lights.new("s", "SUN")); sun.data.energy = 3; sun.rotation_euler = (0.8, 0.2, 0.6); s.collection.objects.link(sun)
    s.render.filepath = args[1]; bpy.ops.render.render(write_still=True)
