"""The head of the old mine in Harrenvale's quarry: the wheel over the shaft, the timbered mouth, a hand winch, the miners' tally
board, and the pick board that points the way there from Bram's stones.

  blender --background --python web/scripts/assets/build-minehead.py -- --wheel sheave-wheel-stand.glb --tally tally-board.glb \\
    --out minehead.glb [--render a.png]

The wheel and the tally board are from "Underground Mine and Shaft Works" (3dassets.dev, CC0 1.0), in the Drive library: one wheel
off its concrete stand, thinned, and the board with its eighteen tags, all repainted on the vertices as old iron, oak and brass. A
nineteenth tag hangs apart. The headframe, mouth, winch, cable and pick board are modelled here. "glow" is drawn unlit.
Built in the game's own axes (x right, y up, z into the hill; whoever arrives looks along +z) and turned for Blender at the end.
"""
import math
import sys
import bpy, bmesh
from mathutils import Matrix, Vector, noise

argv = sys.argv[sys.argv.index("--") + 1:]
arg = lambda k: argv[argv.index("--" + k) + 1] if "--" + k in argv else None
lin = lambda c: c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4
rgb = lambda h: Vector([lin((h >> s & 255) / 255) for s in (16, 8, 0)])
OAK, PALE, IRON, RUST, BRASS, CHALK, DARK, MOSS = 0x6b5038, 0xa98659, 0x4b4744, 0x8a5434, 0xd2a04c, 0xffefc6, 0x0b0a10, 0x5f6b3a
TO_BLENDER = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))  # game (x, y, z) -> blender (x, -z, y)
wear = lambda p, k: noise.noise(p * k) * .5 + .5
mixed = lambda a, b, k: a.lerp(b, max(0, min(1, k)))
oak = lambda p, n: mixed(mixed(rgb(OAK) * .7, rgb(PALE), wear(p, 5) * .7 + max(0, n.y) * .3), rgb(MOSS), max(0, .7 - p.y) * wear(p, 3))
pale = lambda p, n: mixed(rgb(OAK), rgb(PALE), .45 + .6 * wear(p, 5))
iron = lambda p, n: mixed(rgb(IRON), rgb(RUST), wear(p, 4) * 1.1 - .2) * (.8 + .35 * max(0, n.y))
brass = lambda p, n: rgb(BRASS) * (.75 + .5 * wear(p, 23))
flat = lambda h: lambda p, n: rgb(h) * (1 + .15 * noise.noise(p * 11))
inner = lambda p, n: mixed(oak(p, n), rgb(DARK), (p.z + 1.7) / 2.3)  # the further in, the darker

bpy.ops.wm.read_factory_settings(use_empty=True)
made = {}


def put(name, bm, shade, slot=0, solid=True):
    if name not in made:
        made[name] = bmesh.new()
        made[name].loops.layers.float_color.new("Color")
    col = bm.loops.layers.float_color.get("Color") or bm.loops.layers.float_color.new("Color")
    if solid: bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    else: bm.normal_update()  # one flat face has no outside to find: it faces the way it was wound
    for f in bm.faces:
        f.material_index = slot
        for l in f.loops: l[col] = (*[max(0, min(1, v)) for v in shade(l.vert.co, f.normal)], 1)
    me = bpy.data.meshes.new("part")
    bm.to_mesh(me)
    made[name].from_mesh(me)


def box(name, size, at, shade, turn=Matrix(), slot=0):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1, matrix=Matrix.Translation(at) @ turn @ Matrix.Diagonal((*size, 1)))
    put(name, bm, shade, slot)


def beam(name, a, b, w, d, shade):
    """A squared timber from one point to another."""
    a, b = Vector(a), Vector(b)
    box(name, (w, d, (b - a).length), (a + b) / 2, shade, (b - a).to_track_quat("Z", "Y").to_matrix().to_4x4())


def rod(name, a, b, r, shade, n=6):
    a, b = Vector(a), Vector(b)
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=n, radius1=r, radius2=r, depth=(b - a).length,
                          matrix=Matrix.Translation((a + b) / 2) @ (b - a).to_track_quat("Z", "Y").to_matrix().to_4x4())
    put(name, bm, shade)


def coin(name, x, y, z, r, shade, slot=0, n=8):
    bm = bmesh.new()
    bm.faces.new([bm.verts.new((x + math.cos(k * math.tau / n) * r, y + math.sin(k * math.tau / n) * r, z)) for k in range(n)][::-1])
    put(name, bm, shade, slot, False)


def pack(path, keep):
    bpy.ops.import_scene.gltf(filepath=path)
    bpy.context.view_layer.update()
    out = bmesh.new()
    for o in [o for o in bpy.data.objects if o.type == "MESH" and keep(o)]:
        me = o.data.copy()
        me.transform(TO_BLENDER.inverted() @ o.matrix_world)
        out.from_mesh(me)
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    bmesh.ops.remove_doubles(out, verts=out.verts, dist=1e-4)
    for l in list(out.loops.layers.uv): out.loops.layers.uv.remove(l)
    return out


# the headframe: four raked legs astride the mouth, tied across, and the wheel hung between them with its face to the quarry
AXLE = Vector((0, 6.75, .3))
for s in (-1, 1):
    for z, foot in ((-.12, -2.3), (.72, 3.4)): beam("frame", (s * 2.85, -.25, foot), (s * 1.62, 8.2, z), .32, .32, oak)
    beam("frame", (s * 2.5, 2.1, -1.6), (s * 2.05, 5.0, 1.55), .16, .2, oak)
for z, y in ((-1.3, 3.75), (-.98, 4.95), (-.3, 6.75), (.9, 6.75), (-.3, 8.2), (.9, 8.2)):
    w = 2.85 - (y + .25) * 1.23 / 8.45
    beam("frame", (-w - .3, y, z), (w + .3, y, z), .22, .22, oak)
rod("frame", (0, 6.75, -.45), (0, 6.75, 1.05), .1, iron)
# a plank roof over the wheel
for s in (-1, 1): box("frame", (2.45, .08, 2.6), (s * 1.08, 8.72, .3), oak, Matrix.Rotation(-s * .36, 4, "Z"))

# the mouth: three sets of timber going in and down, each darker than the last, planked over, and stairs into nothing
for i, z in enumerate((-1.75, -.85, .05)):
    h, w = 2.95 - i * .1, 1.42 - i * .06
    for s in (-1, 1): box("frame", (.32, h + .2, .32), (s * w, h / 2 - .1, z), inner, Matrix.Rotation(s * .05, 4, "Z"))
    box("frame", (w * 2 + .75, .34, .36), (0, h + .12, z), inner)
for s in (-1, 1): box("frame", (.08, 2.8, 2.1), (s * 1.6, 1.4, -.75), inner)
box("frame", (3.4, .1, 2.3), (0, 3.22, -.8), inner)
box("frame", (3.1, 3.1, .05), (0, 1.55, .3), flat(DARK))
for i in range(4): box("frame", (2.4, .07, .2), (0, .44 - i * .13, .2 - i * .34), lambda p, n: mixed(pale(p, n), rgb(DARK), (p.z + 1.1) / 1.6))

# the cable: from the winch up over the wheel, and down through the roof of the mouth into the dark
WINCH = Vector((-3.55, .95, -2.6))
rod("frame", (1.34, 6.75, .3), (1.05, 3.2, -.6), .04, iron, 5)
rod("frame", WINCH + Vector((.3, .1, .15)), (-1.3, 7.05, .3), .04, iron, 5)

# the hand winch it runs to: the drum and its crank turn, and nobody is at them
for s in (-1, 1):
    beam("frame", WINCH + Vector((s * .62, -1.15, -.42)), WINCH + Vector((s * .62, .12, 0)), .14, .14, oak)
    beam("frame", WINCH + Vector((s * .62, -1.15, .42)), WINCH + Vector((s * .62, .12, 0)), .14, .14, oak)
rod("crank", (-.5, 0, 0), (.5, 0, 0), .24, lambda p, n: mixed(iron(p, n), rgb(PALE), .5 * (math.sin(p.x * 60) * .5 + .5)), 10)
for s in (-1, 1): rod("crank", (s * .5, 0, 0), (s * .56, 0, 0), .36, iron, 10)
for s in (-1, 1):
    k = .56 * s
    rod("crank", (s * .56, 0, 0), (s * .86, 0, 0), .045, iron, 5)
    beam("crank", (s * .84, -.02, 0), (s * .84, k, 0), .07, .1, iron)
    rod("crank", (s * .84, k, 0), (s * 1.18, k, 0), .055, pale, 6)

# the wheel, off its stand and thinned
bm = pack(arg("wheel"), lambda o: o.name.startswith("sheave-left"))
mid = sum((v.co for v in bm.verts), Vector()) / len(bm.verts)
bm.transform(Matrix.Diagonal((1.5, .92, .92, 1)) @ Matrix.Translation(-mid))
bmesh.ops.dissolve_limit(bm, angle_limit=math.radians(14), verts=bm.verts, edges=bm.edges)
bm.transform(Matrix.Rotation(math.pi / 2, 4, "Y"))
put("wheel", bm, lambda p, n: mixed(iron(p, n), rgb(BRASS), .3 * wear(p, 3)) * 1.25)

# the tally board: eighteen brass tags on their nails, in rows, and one more on a nail of its own
bm = pack(arg("tally"), lambda o: o.name.endswith("_0") or o.data.materials[0].name.startswith("timber"))
K = 1.55
bm.transform(Matrix.Scale(K, 4))
put("tally", bm, pale)
FRONT = -.07 * K
for r in range(3):
    for i in range(6): coin("tally", (-.4 + i * .16) * K, (1.27 - r * .19) * K, FRONT, .052 * K, brass)
coin("tally", 0, .66 * K, FRONT, .062 * K, flat(0xffc76a), 1)
box("tally", (1.12 * K, .012 * K, .01), (0, .775 * K, FRONT + .01), flat(CHALK))
for s in (-1, 1): box("tally", (.75 * K, .05 * K, .34 * K), (s * .33 * K, 1.6 * K, .02), oak, Matrix.Rotation(-s * .32, 4, "Z"))

# the pick board: a plank cut to a point, pointing along +x, with a pick in lime wash on both sides
Y, T, Z = 1.62, .035, -.16
rim = [(-.42, -.24), (.1, -.27), (.72, -.25), (1.1, 0), (.72, .26), (.2, .25), (-.44, .27), (-.39, .02)]
bm = bmesh.new()
near = [bm.verts.new((x, Y + y, Z - T)) for x, y in rim]
far = [bm.verts.new((x, Y + y, Z + T)) for x, y in rim]
bm.faces.new(near[::-1]), bm.faces.new(far)
for i in range(len(rim)): bm.faces.new((near[i], near[(i + 1) % len(rim)], far[(i + 1) % len(rim)], far[i]))
put("pick", bm, lambda p, n: pale(p, n) * (1.15 if abs(n.z) > .5 else .6))
box("pick", (.1, .16, .3), (0, Y, -.05), iron)
arc = [(.3 + math.cos(a) * .27, -.12 + math.sin(a) * .27) for a in [math.radians(d) for d in range(30, 151, 24)]]
head = arc + [(.3 + math.cos(a) * .19, -.1 + math.sin(a) * .2) for a in [math.radians(d) for d in range(140, 39, -25)]]
shapes = [head, [(.272, -.21), (.328, -.21), (.322, .13), (.278, .13)], [(.72, -.12), (.95, 0), (.72, .12), (.79, 0)]]
for side in (-1, 1):
    for s in shapes:
        bm = bmesh.new()
        bm.faces.new([bm.verts.new((x, Y + y, Z + side * (T + .007))) for x, y in s])
        put("pick", bm, flat(CHALK), 1)

mats = []
for name in ("frame", "glow"):
    mat = bpy.data.materials.new(name); mat.use_nodes = True
    if name == "glow": mat.use_backface_culling = False
    nt = mat.node_tree; b = nt.nodes["Principled BSDF"]; b.inputs["Roughness"].default_value = .85
    vc = nt.nodes.new("ShaderNodeVertexColor"); vc.layer_name = "Color"
    nt.links.new(vc.outputs[0], b.inputs["Base Color"])
    mats.append(mat)
AT = {"wheel": AXLE, "crank": WINCH, "tally": Vector((4.6, 0, -4)), "pick": Vector((-5.4, 0, -4))}
for name, bm in made.items():
    bmesh.ops.triangulate(bm, faces=bm.faces)
    bm.transform(TO_BLENDER)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    me.color_attributes.active_color = me.color_attributes["Color"]
    for m in mats: me.materials.append(m)
    ob = bpy.data.objects.new(name, me)
    ob.location = TO_BLENDER @ (AT.get(name, Vector()) + (Vector((0, .33, 0)) if name in ("frame", "wheel", "crank") else Vector()))
    bpy.context.scene.collection.objects.link(ob)
    ob.select_set(True)
    print("TRIANGLES", name, len(me.polygons), "GLOW", sum(p.material_index for p in me.polygons), "SIZE", [round(v, 2) for v in ob.dimensions])
bpy.ops.export_scene.gltf(filepath=arg("out"), export_format="GLB", export_yup=True, export_vertex_color="ACTIVE", export_texcoords=False, use_selection=True)

if arg("render"):
    sc = bpy.context.scene
    bpy.ops.mesh.primitive_plane_add(size=60)
    cam = bpy.data.objects.new("c", bpy.data.cameras.new("c")); sc.collection.objects.link(cam); sc.camera = cam
    cam.location = (-5, 15, 3.2); cam.rotation_euler = (Vector((0, 0, 4.2)) - cam.location).to_track_quat("-Z", "Y").to_euler()
    sun = bpy.data.objects.new("s", bpy.data.lights.new("s", "SUN")); sun.data.energy = 3.4; sun.data.color = (1, .85, .65); sun.rotation_euler = (-.9, .1, .4); sc.collection.objects.link(sun)
    sc.world = bpy.data.worlds.new("w"); sc.world.use_nodes = True; sc.world.node_tree.nodes["Background"].inputs[0].default_value = (.3, .27, .4, 1)
    sc.render.engine = "CYCLES"; sc.cycles.samples = 16; sc.view_settings.view_transform = "Standard"
    sc.render.resolution_x = 900; sc.render.resolution_y = 750; sc.render.filepath = arg("render")
    bpy.ops.render.render(write_still=True)
