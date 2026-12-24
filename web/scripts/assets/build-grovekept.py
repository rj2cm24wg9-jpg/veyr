"""What is left at Bram's stones once he has fallen: a clump of candles, a tied sheaf of roses, and, for the tall stone by the
road, a garland, his belt and a slate with an open hand in lime wash.

  blender --background --python web/scripts/assets/build-grovekept.py -- --bouquet bridal-bouquet.glb --out grove.glb [--render a.png]

The roses are from "Wedding and Chapel Kit" (3dassets.dev, CC0 1.0), in the Drive library: one bloom, thinned, repainted on the
vertices. Everything else is modelled here. "glow" is drawn unlit. Game axes: x right, y up; "stone" faces +z and goes round a
pillar of radius 0.5; "candles" and "sheaf" stand on y 0.
"""
import math
import random
import sys
import bpy, bmesh
from mathutils import Matrix, Vector, noise

argv = sys.argv[sys.argv.index("--") + 1:]
arg = lambda k: argv[argv.index("--" + k) + 1] if "--" + k in argv else None
lin = lambda c: c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4
rgb = lambda h: Vector([lin((h >> s & 255) / 255) for s in (16, 8, 0)])
WAX, LEAF, DEEP, HIDE, BRASS, SLATE, CHALK, TWINE = 0xe8d3a6, 0x6f8a45, 0x33482c, 0x5a3823, 0xd9a64e, 0x474b5c, 0xfff0cc, 0xb99a62
ROSES = (0xf2dcc0, 0xc4485a, 0x9a7ab8, 0xe89a6a)
TO_BLENDER = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))
wear = lambda p, k: noise.noise(p * k) * .5 + .5
mixed = lambda a, b, k: a.lerp(b, max(0, min(1, k)))
leaf = lambda p, n: mixed(rgb(DEEP), rgb(LEAF), .35 + .8 * wear(p, 9))
hide = lambda p, n: rgb(HIDE) * (.7 + .7 * wear(p, 8))
flat = lambda h: lambda p, n: rgb(h) * (.9 + .25 * wear(p, 13))
random.seed(7)
bpy.ops.wm.read_factory_settings(use_empty=True)
made = {}


def put(name, bm, shade, slot=0, solid=True):
    if name not in made:
        made[name] = bmesh.new()
        made[name].loops.layers.float_color.new("Color")
    col = bm.loops.layers.float_color.get("Color") or bm.loops.layers.float_color.new("Color")
    if solid: bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    else: bm.normal_update()
    for f in bm.faces:
        f.material_index = slot
        for l in f.loops: l[col] = (*[max(0, min(1, v)) for v in shade(l.vert.co, f.normal)], 1)
    me = bpy.data.meshes.new("part")
    bm.to_mesh(me)
    made[name].from_mesh(me)


def lathe(name, rings, at, shade, n=7, slot=0):
    """Rings of (radius, height) about an upright axis."""
    bm = bmesh.new()
    rows = [[bm.verts.new((at[0] + math.cos(k * math.tau / n) * r, at[1] + y, at[2] + math.sin(k * math.tau / n) * r)) for k in range(n)] for r, y in rings]
    for a, b in zip(rows, rows[1:]):
        for k in range(n): bm.faces.new((a[k], a[(k + 1) % n], b[(k + 1) % n], b[k]))
    bm.faces.new(rows[-1])
    put(name, bm, shade, slot)


def tube(name, pts, r, shade, n=5):
    bm = bmesh.new()
    rows = []
    for i, p in enumerate(pts):
        d = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
        q = d.to_track_quat("Z", "Y")
        rows.append([bm.verts.new(p + q @ Vector((math.cos(k * math.tau / n) * r, math.sin(k * math.tau / n) * r, 0))) for k in range(n)])
    for a, b in zip(rows, rows[1:]):
        for k in range(n): bm.faces.new((a[k], a[(k + 1) % n], b[(k + 1) % n], b[k]))
    put(name, bm, shade)


def blade(name, at, way, long, wide, up=Vector((0, 1, 0))):
    """One leaf, folded along its rib."""
    way = way.normalized()
    side = way.cross(up).normalized() * wide
    bm = bmesh.new()
    a, m, t = bm.verts.new(at), bm.verts.new(at + way * long * .5 + up * wide * .35), bm.verts.new(at + way * long)
    l, r = bm.verts.new(at + way * long * .45 + side), bm.verts.new(at + way * long * .45 - side)
    for f in ((a, l, m), (l, t, m), (a, m, r), (m, t, r)): bm.faces.new(f)
    put(name, bm, leaf)


# one bloom out of the bouquet: the petals nearest its top
bpy.ops.import_scene.gltf(filepath=arg("bouquet"))
bpy.context.view_layer.update()
bm = bmesh.new()
for o in [o for o in bpy.data.objects if o.type == "MESH" and o.data.materials[0].name.startswith("blush")]:
    me = o.data.copy(); me.transform(TO_BLENDER.inverted() @ o.matrix_world); bm.from_mesh(me)
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
top = max(bm.verts, key=lambda v: v.co.y).co.copy()
seen, keep = set(), set()
for v in bm.verts:
    if v in seen: continue
    stack, island = [v], []
    seen.add(v)
    while stack:
        a = stack.pop(); island.append(a)
        for e in a.link_edges:
            b = e.other_vert(a)
            if b not in seen: seen.add(b); stack.append(b)
    mid = sum((a.co for a in island), Vector()) / len(island)
    if (mid - top).length < .05: keep.update(island)
bmesh.ops.delete(bm, geom=[v for v in bm.verts if v not in keep], context="VERTS")
for l in list(bm.loops.layers.uv): bm.loops.layers.uv.remove(l)
mid = sum((v.co for v in bm.verts), Vector()) / len(bm.verts)
bm.transform(Matrix.Translation(-mid))
BLOOM = bpy.data.meshes.new("bloom")
bm.to_mesh(BLOOM)
ob = bpy.data.objects.new("bloom", BLOOM); bpy.context.scene.collection.objects.link(ob)
mod = ob.modifiers.new("thin", "DECIMATE"); mod.ratio = min(1, 54 / max(1, len(BLOOM.polygons)))
BLOOM = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
bpy.data.objects.remove(ob)
REACH = max(v.co.length for v in BLOOM.vertices)
print("BLOOM", len(BLOOM.polygons), "reach", round(REACH, 3))


def rose(name, at, way, r, hue):
    bm = bmesh.new(); bm.from_mesh(BLOOM)
    bm.transform(Matrix.Translation(at) @ way.normalized().to_track_quat("Y", "Z").to_matrix().to_4x4() @ Matrix.Scale(r / REACH, 4))
    c, at = rgb(hue), at.copy()
    # deeper toward its heart
    put(name, bm, lambda p, n: c * (.5 + .6 * min(1, (p - at).length / r)), 0, False)


# a clump of candles that has burned a while, in its own spilled wax
def wax(y0, h): return lambda p, n: mixed(rgb(0xb98a52), rgb(WAX), .35 + .75 * (p.y - y0) / h) * (.92 + .16 * wear(p, 20))
lathe("candles", [(.33, 0), (.3, .035), (.2, .05)], (0, 0, 0), wax(-.05, .1), 9)
for x, z, r, h in ((0, 0, .062, .46), (.13, .07, .055, .3), (-.12, .09, .058, .24), (-.1, -.11, .05, .36), (.12, -.1, .06, .19)):
    lathe("candles", [(r * 1.35, .02), (r * 1.05, .07), (r, h * .55), (r * 1.12, h - .02), (r * .8, h), (r * .5, h - .025)], (x, 0, z), wax(0, h))
    lathe("candles", [(r * .32, h * .45), (r * .3, h - .01)], (x + r * .95, 0, z + r * .3), wax(0, h), 4)  # a run of wax
    f = .085 + r * .5
    lathe("candles", [(.012, h - f * .1), (f * .27, h + f * .3), (f * .2, h + f * .75), (.004, h + f * 1.5)], (x, 0, z),
          lambda p, n, h=h, f=f: mixed(rgb(0xffb648), rgb(0xfff3c4), 1 - (p.y - h) / f), 5, 1)

# a tied sheaf, leaning back on its stalks as if set down against a stone
tie = Vector((0, .2, .1))
for i in range(7):
    a = i * 2.4
    foot = tie + Vector((math.cos(a) * .07, -.2, .1 + math.sin(a) * .05))
    head = tie + Vector((math.cos(a) * .17 * math.sqrt(i / 7 + .15), .3 + .06 * math.sin(i * 1.7), -.06 + math.sin(a) * .13))
    tube("sheaf", [foot, tie + Vector((math.cos(a), 0, math.sin(a))) * .03, head], .011, flat(DEEP), 3)
    rose("sheaf", head, head - tie + Vector((0, 0, .16)), .088 + .014 * (i % 3), ROSES[(0, 1, 0, 2, 1, 3, 0)[i]])
    for s in (-1, 1): blade("sheaf", tie.lerp(head, .55), Vector((math.cos(a + s), .5, math.sin(a + s) + .4)), .19, .042)
lathe("sheaf", [(.055, -.025), (.06, 0), (.055, .03)], tie, flat(TWINE), 7)

# for the tall stone: a garland about its shoulders, hung lowest in front
def about(a, r, y, dip=0): return Vector((math.sin(a) * r, y - dip * max(0, math.cos(a)) ** 2, math.cos(a) * r))
HANG = [about(k * math.tau / 18, .5, 2.42, .3) for k in range(19)]
tube("stone", HANG, .035, flat(DEEP), 4)
for k in range(44):
    a = k * math.tau / 44
    p = about(a, .52, 2.42, .3)
    out = Vector((math.sin(a), 0, math.cos(a)))
    blade("stone", p, out * .5 + Vector((math.cos(a), random.uniform(-.6, .6), -math.sin(a))) * (1 if k % 2 else -1), .2, .05, out)
for k, hue in ((0, 1), (1, 0), (-1, 0), (2, 2), (-2, 3), (4, 1), (-4, 1), (7, 0), (-7, 2)):
    a = k * .3
    rose("stone", about(a, .56, 2.42, .3), Vector((math.sin(a), .15, math.cos(a))), .1 if k else .135, ROSES[hue])

# his belt, buckled about the stone below it: too big for a man, cracked, with the three notches of the tally tucked in it
def band(name, r, y0, y1, thick, shade, n=20):
    bm = bmesh.new()
    rows = [[bm.verts.new(about(k * math.tau / n, q, y)) for k in range(n)] for q, y in ((r, y0), (r + thick, y0), (r + thick, y1), (r, y1))]
    for a, b in zip(rows, rows[1:]):
        for k in range(n): bm.faces.new((a[k], a[(k + 1) % n], b[(k + 1) % n], b[k]))
    put(name, bm, shade)


def box(name, size, at, shade, turn=Matrix()):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1, matrix=Matrix.Translation(at) @ turn @ Matrix.Diagonal((*size, 1)))
    put(name, bm, shade)


band("stone", .49, .92, 1.09, .035, hide)
brass = lambda p, n: rgb(BRASS) * (.7 + .5 * wear(p, 12) + .2 * max(0, n.y))
for s in (-1, 1):
    box("stone", (.05, .3, .05), (s * .15, 1.005, .55), brass)
    box("stone", (.36, .06, .06), (0, 1.005 + s * .13, .55), brass)
box("stone", (.26, .035, .04), (.03, 1.005, .575), brass)
for a in (.55, .8, -.55, -.8, -1.05): lathe("stone", [(.022, 0), (.022, .02)], about(a, .53, 1.0), brass, 6)

# the slate between them, and on it the open hand that is cut along the old oath road
SY, SZ, TILT = 1.56, .565, Matrix.Rotation(-.05, 4, "X")
bm = bmesh.new()
rim = [(-.31, -.35), (.02, -.37), (.3, -.34), (.33, .05), (.29, .33), (-.05, .36), (-.3, .32), (-.33, 0)]
near = [bm.verts.new((x, SY + y, SZ + .03)) for x, y in rim]
far = [bm.verts.new((x, SY + y, SZ - .03)) for x, y in rim]
bm.faces.new(near), bm.faces.new(far[::-1])
for i in range(len(rim)): bm.faces.new((near[i], near[(i + 1) % len(rim)], far[(i + 1) % len(rim)], far[i]))
put("stone", bm, lambda p, n: rgb(SLATE) * (.75 + .5 * wear(p, 6)))
for s in (-1, 1): tube("stone", [Vector((s * .2, SY + .3, SZ)), Vector((s * .1, 2.13, .53))], .012, flat(TWINE), 4)


def wash(pts):
    bm = bmesh.new()
    bm.faces.new([bm.verts.new((x, SY + y, SZ + .036)) for x, y in pts])
    bm.normal_update()
    if next(iter(bm.faces)).normal.z < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces)
    put("stone", bm, flat(CHALK), 1, False)


def finger(x0, y0, deg, long, w):
    d = Vector((math.sin(math.radians(deg)), math.cos(math.radians(deg)))); s = Vector((d.y, -d.x)) * w
    a, b = Vector((x0, y0)), Vector((x0, y0)) + d * long
    wash([a - s, a + s, b + s * .9, b + d * w * .9, b - s * .9])


wash([(-.115, -.05), (-.1, -.2), (-.05, -.26), (.05, -.26), (.1, -.19), (.115, -.05), (.06, 0), (-.06, 0)])
for x, y, deg, long, w in ((-.093, -.035, -16, .15, .024), (-.034, .012, -5, .19, .026), (.03, .012, 5, .18, .026), (.09, -.035, 15, .14, .023), (.105, -.15, 52, .13, .027)): finger(x, y, deg, long, w)

mats = []
for name in ("frame", "glow"):
    mat = bpy.data.materials.new(name); mat.use_nodes = True
    mat.use_backface_culling = name == "glow"
    nt = mat.node_tree; b = nt.nodes["Principled BSDF"]; b.inputs["Roughness"].default_value = .85
    vc = nt.nodes.new("ShaderNodeVertexColor"); vc.layer_name = "Color"
    nt.links.new(vc.outputs[0], b.inputs["Base Color"])
    if name == "glow": nt.links.new(vc.outputs[0], b.inputs["Emission Color"])
    mats.append(mat)
for i, (name, bm) in enumerate(made.items()):
    bmesh.ops.triangulate(bm, faces=bm.faces)
    bm.transform(TO_BLENDER)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    me.color_attributes.active_color = me.color_attributes["Color"]
    for m in mats: me.materials.append(m)
    ob = bpy.data.objects.new(name, me)
    ob.location = (Vector((0, 0, 0)), Vector((1.1, 0, 0)), Vector((2.6, 0, 0)))[i]
    bpy.context.scene.collection.objects.link(ob)
    ob.select_set(True)
    print("TRIANGLES", name, len(me.polygons), "SIZE", [round(v, 2) for v in ob.dimensions])
bpy.ops.export_scene.gltf(filepath=arg("out"), export_format="GLB", export_yup=True, export_vertex_color="ACTIVE", export_texcoords=False, use_selection=True)

if arg("render"):
    sc = bpy.context.scene
    bpy.ops.mesh.primitive_plane_add(size=60)
    bpy.ops.mesh.primitive_cylinder_add(radius=.48, depth=4, location=(2.6, 0, 2))
    cam = bpy.data.objects.new("c", bpy.data.cameras.new("c")); sc.collection.objects.link(cam); sc.camera = cam
    cam.location = (1.3, -5.6, 1.8); cam.rotation_euler = (Vector((1.35, 0, 1.25)) - cam.location).to_track_quat("-Z", "Y").to_euler()
    sun = bpy.data.objects.new("s", bpy.data.lights.new("s", "SUN")); sun.data.energy = 3.2; sun.data.color = (1, .85, .65); sun.rotation_euler = (.9, .1, -.4); sc.collection.objects.link(sun)
    sc.world = bpy.data.worlds.new("w"); sc.world.use_nodes = True; sc.world.node_tree.nodes["Background"].inputs[0].default_value = (.3, .27, .4, 1)
    sc.render.engine = "CYCLES"; sc.cycles.samples = 16; sc.view_settings.view_transform = "Standard"
    sc.render.resolution_x = 1100; sc.render.resolution_y = 800; sc.render.filepath = arg("render")
    bpy.ops.render.render(write_still=True)
