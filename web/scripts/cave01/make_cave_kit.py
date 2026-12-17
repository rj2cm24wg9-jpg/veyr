"""Models the cave dressing kit (own work, licence "project") and exports it as two glTF files.

Run:  blender --background --python web/scripts/cave01/make_cave_kit.py -- web/public/models

  shared_cave_crystals_a.glb     crystal_a (fan cluster), crystal_b (tall spire cluster), crystal_c (floor shards), mushroom_a
  shared_cave_speleothems_a.glb  stalagmite_a/b, stalactite_a/b, column_a, rubble_a

Contract (world/cave.ts): metres, +Y up in glTF, each piece's foot at the origin (stalactites hang from the origin).
No textures. Vertex colour (COLOR_0) carries the shading the game tints: crystals run dark at the root to white at
the tip so one material can glow any ore colour; rock pieces carry a damp-to-dry grey ramp. Deterministic (seeded).
"""
import bpy, bmesh, math, sys, os, random
from mathutils import Vector, Matrix

out_dir = sys.argv[sys.argv.index("--") + 1] if "--" in sys.argv else "."
bpy.ops.wm.read_factory_settings(use_empty=True)
rnd = random.Random(1706)

def new_obj(name, bm, smooth):
    me = bpy.data.meshes.new(name)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    for p in me.polygons:
        p.use_smooth = smooth
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob

def paint(bm, fn):
    layer = bm.loops.layers.color.new("Color")
    for f in bm.faces:
        for l in f.loops:
            c = fn(l.vert.co, f)
            l[layer] = (c, c, c, 1.0) if isinstance(c, float) else (*c, 1.0)

def prism(bm, base, axis, radius, length, sides=6, tip=0.28, taper=0.82):
    """One crystal: a prism that narrows slightly and ends in a point. Tags its verts with 0 (root) .. 1 (tip)."""
    axis = axis.normalized()
    side = axis.orthogonal().normalized()
    other = axis.cross(side)
    spin = rnd.random() * math.pi
    rings = []
    for k, (t, r) in enumerate([(0.0, radius), (1.0 - tip, radius * taper)]):
        ring = []
        for i in range(sides):
            a = spin + i / sides * math.tau
            v = bm.verts.new(base + axis * (length * t) + (side * math.cos(a) + other * math.sin(a)) * r)
            v[TAG] = t
            ring.append(v)
        rings.append(ring)
    apex = bm.verts.new(base + axis * length)
    apex[TAG] = 1.0
    for i in range(sides):
        j = (i + 1) % sides
        bm.faces.new((rings[0][i], rings[0][j], rings[1][j], rings[1][i]))
        bm.faces.new((rings[1][i], rings[1][j], apex))

def crystal_cluster(name, shards):
    global TAG
    bm = bmesh.new()
    TAG = bm.verts.layers.float.new("t")
    for base, axis, radius, length in shards:
        prism(bm, Vector(base), Vector(axis), radius, length)
    tag = TAG
    paint(bm, lambda co, f: 0.16 + 0.84 * (sum(l.vert[tag] for l in f.loops) / len(f.loops)) ** 1.5)
    return new_obj(name, bm, False)

def fan(n, lean, rmin, rmax, lmin, lmax, spread):
    out = []
    for i in range(n):
        a = i / n * math.tau + rnd.uniform(-0.4, 0.4)
        tilt = rnd.uniform(0.15, lean)
        axis = (math.cos(a) * math.sin(tilt), math.sin(a) * math.sin(tilt), math.cos(tilt))
        d = rnd.uniform(0, spread)
        out.append(((math.cos(a) * d, math.sin(a) * d, -0.05), axis, rnd.uniform(rmin, rmax), rnd.uniform(lmin, lmax)))
    return out

def loft(name, profile, sides, wobble, hang=False, smooth=True, colour=None):
    """A rock spike from (height, radius) pairs; `hang` flips it to grow down from the origin."""
    bm = bmesh.new()
    rings = []
    drift = Vector((0, 0, 0))
    top = profile[-1][0]
    for k, (h, r) in enumerate(profile):
        drift += Vector((rnd.uniform(-1, 1), rnd.uniform(-1, 1), 0)) * wobble * (h / top)
        ring = []
        for i in range(sides):
            a = i / sides * math.tau + k * 0.31
            rr = r * (1 + rnd.uniform(-0.16, 0.16))
            z = -h if hang else h
            ring.append(bm.verts.new(Vector((math.cos(a) * rr, math.sin(a) * rr, z)) + drift))
        rings.append(ring)
    for k in range(len(rings) - 1):
        for i in range(sides):
            j = (i + 1) % sides
            bm.faces.new((rings[k][i], rings[k][j], rings[k + 1][j], rings[k + 1][i]))
    bm.faces.new(rings[-1])
    paint(bm, colour or (lambda co, f: 0.42 + 0.5 * min(1.0, abs(co.z) / top) + rnd.uniform(-0.04, 0.04)))
    return new_obj(name, bm, smooth)

def spike(h, r, n=6, bulge=0.0):
    return [(h * t, max(0.012, r * ((1 - t) ** 0.75) * (1 + bulge * math.sin(t * 9)))) for t in [i / n for i in range(n + 1)]]

def mushrooms(name):
    bm = bmesh.new()
    spots = [(0, 0, 0.34, 0.2), (0.2, 0.1, 0.2, 0.13), (-0.14, 0.17, 0.26, 0.15), (0.06, -0.2, 0.14, 0.1), (-0.22, -0.08, 0.11, 0.08)]
    caps = set()
    for x, y, h, r in spots:
        lean = Vector((rnd.uniform(-0.05, 0.05), rnd.uniform(-0.05, 0.05), 0))
        stem = [[bm.verts.new(Vector((x + math.cos(i / 5 * math.tau) * r * 0.22 * s, y + math.sin(i / 5 * math.tau) * r * 0.22 * s, z)) + lean * (z / h)) for i in range(5)] for z, s in [(0, 1.3), (h, 1.0)]]
        for i in range(5):
            j = (i + 1) % 5
            bm.faces.new((stem[0][i], stem[0][j], stem[1][j], stem[1][i]))
        top = Vector((x, y, h)) + lean
        rim = [bm.verts.new(top + Vector((math.cos(i / 7 * math.tau) * r, math.sin(i / 7 * math.tau) * r, -r * 0.18))) for i in range(7)]
        mid = [bm.verts.new(top + Vector((math.cos(i / 7 * math.tau) * r * 0.62, math.sin(i / 7 * math.tau) * r * 0.62, r * 0.3))) for i in range(7)]
        crown = bm.verts.new(top + Vector((0, 0, r * 0.46)))
        under = bm.verts.new(top + Vector((0, 0, -r * 0.05)))
        for i in range(7):
            j = (i + 1) % 7
            for f in (bm.faces.new((rim[i], rim[j], mid[j], mid[i])), bm.faces.new((mid[i], mid[j], crown)), bm.faces.new((rim[j], rim[i], under))):
                caps.add(f)
    # caps glow (white), stems stay dim
    paint(bm, lambda co, f: 1.0 if f in caps else 0.22)
    return new_obj(name, bm, True)

def rubble(name):
    bm = bmesh.new()
    for i in range(6):
        a = i / 6 * math.tau + rnd.uniform(-0.3, 0.3)
        d = rnd.uniform(0.05, 0.55)
        s = rnd.uniform(0.14, 0.34)
        m = Matrix.Translation((math.cos(a) * d, math.sin(a) * d, s * 0.35)) @ Matrix.Rotation(rnd.uniform(0, 3), 4, Vector((rnd.random(), rnd.random(), rnd.random())).normalized()) @ Matrix.Diagonal((s, s * rnd.uniform(0.6, 0.9), s * rnd.uniform(0.45, 0.7), 1))
        bmesh.ops.create_icosphere(bm, subdivisions=1, radius=1, matrix=m)
    for v in bm.verts:
        v.co += Vector((rnd.uniform(-1, 1), rnd.uniform(-1, 1), rnd.uniform(-1, 1))) * 0.02
    paint(bm, lambda co, f: 0.55 + rnd.uniform(-0.12, 0.12))
    return new_obj(name, bm, False)

def export(objs, name):
    bpy.ops.object.select_all(action="DESELECT")
    tris = 0
    for o in objs:
        # every piece stands on its lowest point (the asset gate's pivot rule): a stalactite's
        # origin is its tip, and the game hangs it by its known length
        low = min(v.co.z for v in o.data.vertices)
        for v in o.data.vertices:
            v.co.z -= low
        o.select_set(True)
        o.data.calc_loop_triangles()
        tris += len(o.data.loop_triangles)
    path = os.path.join(out_dir, name + ".glb")
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True, export_apply=True, export_yup=True,
                              export_vertex_color="ACTIVE", export_all_vertex_colors=False, export_materials="NONE", export_normals=True)
    print("EXPORTED", name, "tris", tris, "bytes", os.path.getsize(path))
    for o in objs:
        bpy.data.objects.remove(o)

export([
    crystal_cluster("crystal_a", fan(7, 0.75, 0.05, 0.11, 0.35, 0.95, 0.16) + [((0, 0, -0.05), (0.05, 0.02, 1), 0.13, 1.25)]),
    crystal_cluster("crystal_b", [((0, 0, -0.05), (0.06, -0.04, 1), 0.2, 2.3), ((0.17, 0.08, -0.05), (0.3, 0.12, 1), 0.12, 1.45), ((-0.14, 0.12, -0.05), (-0.28, 0.2, 1), 0.1, 1.1)] + fan(4, 0.9, 0.04, 0.07, 0.25, 0.5, 0.22)),
    crystal_cluster("crystal_c", fan(9, 1.05, 0.025, 0.055, 0.14, 0.42, 0.3)),
    mushrooms("mushroom_a"),
], "shared_cave_crystals_a")

export([
    loft("stalagmite_a", spike(1.7, 0.34, 6, 0.12), 7, 0.05),
    loft("stalagmite_b", spike(0.85, 0.3, 5, 0.1), 6, 0.035),
    loft("stalactite_a", spike(2.1, 0.3, 6, 0.1), 7, 0.04, hang=True),
    loft("stalactite_b", spike(1.05, 0.2, 5, 0.08), 6, 0.03, hang=True),
    loft("column_a", [(h, r) for h, r in [(0, 0.62), (0.5, 0.4), (1.4, 0.27), (2.6, 0.22), (3.8, 0.3), (4.7, 0.46), (5.2, 0.7)]], 8, 0.05),
    rubble("rubble_a"),
], "shared_cave_speleothems_a")
