"""The waystone by the Green Gate: Bram's belt cut round it with his name on the plate, the chalk marks put on it once Cookie is
down (her button, an arrow, a paw), and what is laid at its foot when he is at rest.

  blender --background --python web/scripts/assets/build-beltstone.py -- --out stone.glb [--render a.png]

Modelled from nothing, painted on the vertices. "glow" is drawn unlit. Game axes: x right, y up; the plate faces +z.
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
ROCK, DARK, MOSS, CUT, LIP, CHALK, PETAL, LEAF = 0x74706e, 0x34323c, 0x64733a, 0x3e302c, 0x9c8c78, 0xf4ecd8, 0xd98a94, 0x7f9a48
TO_BLENDER = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))
wear = lambda p, k: noise.noise(p * k) * .5 + .5
mixed = lambda a, b, k: a.lerp(b, max(0, min(1, k)))
random.seed(5)
bpy.ops.wm.read_factory_settings(use_empty=True)
made = {}


def put(name, bm, shade, slot=0, solid=True):
    if name not in made:
        made[name] = bmesh.new(); made[name].loops.layers.float_color.new("Color")
    col = bm.loops.layers.float_color.get("Color") or bm.loops.layers.float_color.new("Color")
    if solid: bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    else: bm.normal_update()
    for f in bm.faces:
        f.material_index = slot
        for l in f.loops: l[col] = (*[max(0, min(1, v)) for v in shade(l.vert.co, f.normal)], 1)
    me = bpy.data.meshes.new("part"); bm.to_mesh(me); made[name].from_mesh(me)


# the slab: rings of a squared-off oval, uneven, narrower to a slanting top, with the belt cut in round its middle
N, BELT, TOP = 28, 1.62, 2.75
def ring(y, inset=0., top=False):
    out = []
    k = 1 - .09 * y / TOP - (.16 if top else 0) + .12 * math.exp(-y * 3)
    for i in range(N):
        a = i * math.tau / N; s, c = math.sin(a), math.cos(a)
        sq = (abs(s) ** 3.4 + abs(c) ** 3.4) ** (-1 / 3.4)
        x, z = s * sq * .84 * k, c * sq * .42 * k
        # the face with the plate on it was dressed flat; the rest was not
        rough = .13 * (noise.noise(Vector((x * 1.7, y * 1.5, z * 1.7 + 4))) ) * (.15 if c > .6 else 1)
        r = 1 + rough - inset / math.hypot(x, z)
        out.append(Vector((x * r, y + (.22 * x + .08 * math.sin(a * 3) if top else 0), z * r)))
    return out


def rock(p, n):
    c = mixed(rgb(DARK), rgb(ROCK), .35 + .8 * wear(p, 2.2)) * (.82 + .3 * wear(p, 8))
    c = mixed(c, rgb(MOSS), 1.1 * max(0, n.y) * wear(p, 3) + (.75 * wear(p, 2.6) if p.y < .55 else 0) + .3 * max(0, -n.z) * wear(p, 1.6))
    band = abs(p.y - BELT)
    if band < .19 and abs(n.y) < .8: c = rgb(CUT) * (.7 + .5 * wear(p, 6))
    elif band < .27: c = mixed(c, rgb(LIP), .75)
    return c * (.62 + .38 * min(1, p.y / .6))


rows = [ring(0), ring(.25), ring(.62), ring(1.02), ring(BELT - .26), ring(BELT - .2, -.03), ring(BELT - .17, .05), ring(BELT + .17, .05), ring(BELT + .2, -.03), ring(BELT + .26), ring(2.2), ring(2.5), ring(TOP, 0, True)]
bm = bmesh.new()
vs = [[bm.verts.new(p) for p in r] for r in rows]
for a, b in zip(vs, vs[1:]):
    for k in range(N): bm.faces.new((a[k], a[(k + 1) % N], b[(k + 1) % N], b[k]))
bm.faces.new(vs[-1])
put("stone", bm, rock)
FACE = max(p.z for p in ring(BELT))


def box(name, size, at, shade, slot=0, turn=Matrix()):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1, matrix=Matrix.Translation(at) @ turn @ Matrix.Diagonal((*size, 1)))
    put(name, bm, shade, slot)


cut = lambda p, n: mixed(rgb(CUT), rgb(LIP), .55 + .4 * wear(p, 7)) * (.85 + .3 * max(0, n.y))
Z = FACE + .02
# the buckle, left standing proud: a frame round the plate, and studs either way along the belt
box("stone", (.96, .46, .05), (0, BELT, Z), lambda p, n: rgb(0x3a2c2a) * (.8 + .4 * wear(p, 7)))
for s in (-1, 1):
    box("stone", (.08, .6, .11), (s * .5, BELT, Z), cut); box("stone", (1.08, .08, .11), (0, BELT + s * .27, Z), cut)
    for y in (-1, 1): box("stone", (.12, .12, .15), (s * .5, BELT + y * .27, Z), cut, 0, Matrix.Rotation(math.pi / 4, 4, "Z"))
    box("stone", (.09, .09, .07), (s * .67, BELT, Z - .04), cut, 0, Matrix.Rotation(math.pi / 4, 4, "Z"))
# two stones to hold it up
for x, z, s in ((-.75, .4, .24), (.86, .22, .3), (.55, .5, .15), (-.95, -.1, .2)):
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=1, radius=s)
    for v in bm.verts: v.co *= random.uniform(.8, 1.15)
    bm.transform(Matrix.Translation((x, s * .45, z))); put("stone", bm, rock)

LAID = [0]
def stroke(name, a, b, w, z, shade, slot=1):
    LAID[0] += 1
    a, b = Vector(a), Vector(b); d = (b - a).normalized(); s = Vector((d.y, -d.x)) * w / 2; e = d * w * .35
    bm = bmesh.new()
    bm.faces.new([bm.verts.new((p.x, p.y, z + .0006 * LAID[0])) for p in (a - e - s, a - e + s, b + e + s, b + e - s)])
    bm.normal_update()
    if next(iter(bm.faces)).normal.z < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces)
    put(name, bm, shade, slot, False)
H = .15
GLYPH = {"B": (((0, -H), (0, H)), ((0, H), (.11, .1)), ((.11, .1), (0, .005)), ((0, .005), (.13, -.07)), ((.13, -.07), (0, -H))),
         "R": (((0, -H), (0, H)), ((0, H), (.13, .08)), ((.13, .08), (0, .0)), ((0, .0), (.13, -H))),
         "A": (((0, -H), (.075, H)), ((.075, H), (.15, -H)), ((.03, -.045), (.12, -.045))),
         "M": (((0, -H), (.01, H)), ((.01, H), (.085, -.03)), ((.085, -.03), (.16, H)), ((.16, H), (.17, -H)))}
at = -.41
for ch, w in zip("BRAM", (.22, .215, .23, .17)):
    for a, b in GLYPH[ch]: stroke("name", (at + a[0], BELT + a[1]), (at + b[0], BELT + b[1]), .036, Z + .028, lambda p, n: rgb(0xffdf9c))
    at += w

# in chalk: a button with its four holes, an arrow down to the belt, and under it a bear's paw
LAID[0] = 0
chalk = lambda p, n: rgb(CHALK) * (.7 + .5 * wear(p, 14))
def disc(x, y, rx, ry, n=9):
    bm = bmesh.new(); LAID[0] += 1
    bm.faces.new([bm.verts.new((x + math.cos(k * math.tau / n) * rx, y + math.sin(k * math.tau / n) * ry, CZ(y) + .0006 * LAID[0])) for k in range(n)])
    put("chalk", bm, chalk, 1, False)
def CZ(y): return max(p.z for p in ring(y)) + .012
for k in range(14):
    a, b = [(math.cos(t * math.tau / 14) * .135, 2.41 + math.sin(t * math.tau / 14) * .135) for t in (k, k + 1)]; stroke("chalk", a, b, .034, CZ(2.3), chalk)
for x in (-.045, .045):
    for y in (-.045, .045): disc(x, 2.41 + y, .021, .021, 6)
for a, b in (((0, 2.24), (0, 2.0)), ((0, 1.98), (-.075, 2.07)), ((0, 1.98), (.075, 2.07))): stroke("chalk", a, b, .034, CZ(2.0) + .01, chalk)
disc(0, .84, .15, .115)
for x, y, r in ((-.175, 1.0, .05), (-.065, 1.09, .055), (.065, 1.09, .055), (.175, 1.0, .05)): disc(x, y, r, r * 1.25, 8)
# and somebody's hand under it, too small to read from the road
for i, words in enumerate(((3, 4, 2), (5, 2, 4), (4,))):
    x = -.36 + (.3 if i == 2 else 0)
    for n in words:
        for k in range(n): stroke("chalk", (x, .6 - i * .1 + (.045 if k % 2 else 0)), (x + .042, .6 - i * .1 + (0 if k % 2 else .045)), .015, CZ(.6), chalk); x += .042
        x += .06

# laid at its foot, and grown over its shoulder, when he is at rest
def leaf(at, way, long, wide, k):
    way = way.normalized(); side = way.cross(Vector((0, 1, .01))).normalized() * wide; up = side.cross(way).normalized() * wide * .4
    bm = bmesh.new()
    a, l, r, t, m = [bm.verts.new(p) for p in (at, at + way * long * .5 + side + up, at + way * long * .5 - side + up, at + way * long, at + way * long * .5)]
    for f in ((a, l, m), (l, t, m), (a, m, r), (m, t, r)): bm.faces.new(f)
    put("rest", bm, lambda p, n: mixed(rgb(0x5d7a3c), rgb(LEAF), k) * (.8 + .5 * (p - at).length / long))
def rose(at, s, k):
    for r, y, n, turn in ((1, 0, 6, 0), (.62, .3, 5, .5), (.3, .55, 3, .2)):
        bm = bmesh.new()
        c = bm.verts.new(at + Vector((0, (y - .25) * s, 0)))
        rim = [bm.verts.new(at + Vector((math.cos(t) * r * s, (y + (.18 if j % 2 else .02)) * s, math.sin(t) * r * s))) for j in range(n * 2) for t in [turn + j * math.pi / n]]
        for j in range(n * 2): bm.faces.new((c, rim[(j + 1) % (n * 2)], rim[j]))
        put("rest", bm, lambda p, n_: mixed(rgb(0xa84f5e), rgb(PETAL if k else 0xf0d6a8), .3 + y + (p - at).length / s * .5), 0, False)
for i in range(13):
    x = -1.0 + i * .165 + random.uniform(-.04, .04); at = Vector((x, .13 + random.uniform(0, .1), .62 + .16 * math.cos(x * 1.4) + random.uniform(-.1, .1)))
    for _ in range(3): leaf(at - Vector((0, .1, 0)), Vector((random.uniform(-1, 1), .35, random.uniform(-.6, 1))), .24, .06, random.random())
    rose(at, random.uniform(.095, .135), i % 3)
for i in range(16):
    t = i / 15; p = Vector((-.6 + 1.25 * t, 2.62 + .2 * (t - .5) + .1 * math.sin(t * 9) - .5 * max(0, .25 - t) * 3, .3))
    for _ in range(2): leaf(p, Vector((random.uniform(-.7, .7), random.uniform(-.9, .3), 1)), .26, .07, random.random())
    if i % 4 == 1: rose(p + Vector((0, .02, .1)), .1, i % 3)

for v in made["stone"].verts: v.co.y = max(v.co.y, 0)
mats = []
for name in ("frame", "glow"):
    mat = bpy.data.materials.new(name); mat.use_nodes = True; mat.use_backface_culling = name == "glow"
    nt = mat.node_tree; b = nt.nodes["Principled BSDF"]; b.inputs["Roughness"].default_value = .85
    vc = nt.nodes.new("ShaderNodeVertexColor"); vc.layer_name = "Color"
    nt.links.new(vc.outputs[0], b.inputs["Base Color"])
    if name == "glow": nt.links.new(vc.outputs[0], b.inputs["Emission Color"])
    mats.append(mat)
for name, bm in made.items():
    bmesh.ops.triangulate(bm, faces=bm.faces); bm.transform(TO_BLENDER)
    me = bpy.data.meshes.new(name); bm.to_mesh(me)
    me.color_attributes.active_color = me.color_attributes["Color"]
    for m in mats: me.materials.append(m)
    ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob); ob.select_set(True)
    print("TRIANGLES", name, len(me.polygons), "SIZE", [round(v, 2) for v in ob.dimensions])
bpy.ops.export_scene.gltf(filepath=arg("out"), export_format="GLB", export_yup=True, export_vertex_color="ACTIVE", export_texcoords=False, use_selection=True)

if arg("render"):
    sc = bpy.context.scene
    for o in list(sc.objects):
        c = o.copy(); c.location.x = -2.6; sc.collection.objects.link(c)
        if o.name == "rest": bpy.data.objects.remove(o)
    mats[1].node_tree.nodes["Principled BSDF"].inputs["Emission Strength"].default_value = 1
    bpy.ops.mesh.primitive_plane_add(size=80)
    cam = bpy.data.objects.new("c", bpy.data.cameras.new("c")); sc.collection.objects.link(cam); sc.camera = cam
    cam.location = (-1.3, -8.6, 2.3); cam.rotation_euler = (Vector((-1.3, 0, 1.3)) - cam.location).to_track_quat("-Z", "Y").to_euler()
    sun = bpy.data.objects.new("s", bpy.data.lights.new("s", "SUN")); sun.data.energy = 3; sun.data.color = (1, .85, .65); sun.rotation_euler = (.9, .1, -.5); sc.collection.objects.link(sun)
    sc.world = bpy.data.worlds.new("w"); sc.world.use_nodes = True; sc.world.node_tree.nodes["Background"].inputs[0].default_value = (.3, .27, .4, 1)
    sc.render.engine = "CYCLES"; sc.cycles.samples = 14; sc.view_settings.view_transform = "Standard"
    sc.render.resolution_x = 1100; sc.render.resolution_y = 760; sc.render.filepath = arg("render"); bpy.ops.render.render(write_still=True)
