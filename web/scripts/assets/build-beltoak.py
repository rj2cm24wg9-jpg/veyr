"""The oak on the grove road with Bram's belt grown into it: the broken tree, the belt and its name plate, the leaf it puts out
once he is at rest, and one knuckle of root that heaves out of the road.

  blender --background --python web/scripts/assets/build-beltoak.py -- --out oak.glb [--render a.png]

Modelled from nothing, painted on the vertices. "glow" is drawn unlit. Game axes: x right, y up; the belt's plate faces +z.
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
BARK, DEEP, MOSS, HEART, HIDE, BRASS, EARTH, LEAF = 0x74685a, 0x2b2824, 0x64763e, 0xc09a68, 0x6b3f26, 0xe0a852, 0x5a4030, 0xa9c24a
TO_BLENDER = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))
wear = lambda p, k: noise.noise(p * k) * .5 + .5
mixed = lambda a, b, k: a.lerp(b, max(0, min(1, k)))
random.seed(11)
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


def skin(name, rows, shade, cap=True, loop=True):
    bm = bmesh.new()
    vs = [[bm.verts.new(p) for p in row] for row in rows]
    n = len(rows[0])
    for a, b in zip(vs, vs[1:]):
        for k in range(n if loop else n - 1): bm.faces.new((a[k], a[(k + 1) % n], b[(k + 1) % n], b[k]))
    if cap: bm.faces.new(vs[0][::-1]); bm.faces.new(vs[-1])
    put(name, bm, shade)


def tube(name, pts, radii, shade, n=6, flat=1):
    rows = []
    for i, p in enumerate(pts):
        d = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
        q = d.to_track_quat("Z", "Y")
        rows.append([p + q @ Vector((math.cos(k * math.tau / n) * radii[i], math.sin(k * math.tau / n) * radii[i] * flat, 0)) for k in range(n)])
    skin(name, rows, shade)


def bark(p, n):
    a = math.atan2(p.x, p.z)
    seam = .5 - .5 * math.cos(a * N / 2)
    c = mixed(rgb(DEEP), rgb(BARK), .25 + .75 * seam) * (.8 + .45 * wear(p, 3))
    # moss on its shoulders and its shaded side, damp at the foot
    c = mixed(c, rgb(MOSS), .9 * max(0, n.y) + .5 * max(0, -n.x) * wear(p, 2))
    return c * (.6 + .4 * min(1, p.y / .7))


# the bole: lobed, spread at the foot, nipped in where the belt has held it, broken off slantwise
N, BELT = 22, 2.12
def girth(y): return .74 + .5 * math.exp(-y * 2.1) + .07 * math.sin(y * 1.1) - .1 * math.exp(-((y - BELT) / .16) ** 2) + .07 * math.exp(-((abs(y - BELT) - .34) / .14) ** 2)
def ring(y, top=None):
    out = []
    for k in range(N):
        a = k * math.tau / N
        r = girth(y) * (1 + (.06 + .2 * math.exp(-y * 2.6)) * math.sin(a * 5 + .6) + .05 * math.sin(a * 3 + y) + (.035 if k % 2 else -.035))
        h = y if top is None else top + .5 * math.sin(a + .7) + (.34 if k % 2 else -.1) * (.6 + .4 * math.sin(k * 2.3))
        out.append(Vector((math.sin(a) * r + .09 * y * .5, h, math.cos(a) * r)))
    return out
rows = [ring(y) for y in (0, .12, .32, .62, 1.1, BELT - .56, BELT - .36, BELT - .18, BELT, BELT + .18, BELT + .36, BELT + .6, 3.05)] + [ring(3.3, 3.75)]
skin("oak", rows, bark, cap=False)
# its broken heart: down inside from the splintered rim, pale where it tore
inner = [Vector((v.x * .78 + .03, v.y - .06, v.z * .78)) for v in rows[-1]]
low = [Vector((v.x * .5 + .06, 2.9, v.z * .5)) for v in rows[-1]]
bm = bmesh.new()
vs = [[bm.verts.new(p) for p in r] for r in (rows[-1], inner, low)]
for a, b in zip(vs, vs[1:]):
    for k in range(N): bm.faces.new((a[k], a[(k + 1) % N], b[(k + 1) % N], b[k]))
bm.faces.new(vs[-1])
put("oak", bm, lambda p, n: mixed(rgb(DEEP), rgb(HEART), (p.y - 2.95) / .8) * (.75 + .5 * wear(p, 7)))
# three great limbs, two torn short, one still reaching over the road
for a, y, pts, r in ((1.9, 2.75, ((.5, .35), (1.1, .95), (1.55, 1.75), (1.7, 2.3)), .3), (-1.5, 2.45, ((.5, .25), (1.0, .7), (1.3, 1.25)), .27), (-2.9, 3.0, ((.4, .4), (.75, 1.0)), .24)):
    d = Vector((math.sin(a), 0, math.cos(a)))
    line = [d * .5 + Vector((0, y, 0))] + [d * (.35 + out) + Vector((0, y + up, 0)) for out, up in pts]
    tube("oak", line, [r * (1 - .62 * i / (len(line) - 1)) for i in range(len(line))], bark, 7)
for a in (.55, 1.75, 2.9, -1.95, -.8):
    d = Vector((math.sin(a), 0, math.cos(a))); s = Vector((d.z, 0, -d.x))
    tube("oak", [d * .6 + Vector((0, .5, 0)), d * 1.12 + Vector((0, .27, 0)) + s * .06, d * 1.62 + Vector((0, .08, 0)) + s * .2, d * 2.05 + Vector((0, -.05, 0)) + s * .12], [.27, .22, .14, .06], bark, 6)

# the belt, sunk between two rolls of bark
def about(a, r, y): return Vector((math.sin(a) * r + .045 * y, y, math.cos(a) * r))
def hide(p, n): return rgb(HIDE) * (.65 + .75 * wear(p, 6)) * (1.25 if abs(abs(p.y - BELT) - .13) < .02 else 1)
def held(a): return girth(BELT) * (1 + .066 * math.sin(a * 5 + .6) + .05 * math.sin(a * 3 + BELT)) + .012
M = 30
skin("belt", [[about(k * math.tau / M, held(k * math.tau / M) + out, BELT + y) for k in range(M)] for out, y in ((-.03, -.14), (.06, -.13), (.075, 0), (.06, .13), (-.03, .14))], hide, cap=False)
brass = lambda p, n: rgb(BRASS) * (.62 + .5 * wear(p, 9) + .25 * max(0, n.y))


def box(name, size, at, shade, slot=0, turn=Matrix()):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1, matrix=Matrix.Translation(at) @ turn @ Matrix.Diagonal((*size, 1)))
    put(name, bm, shade, slot)


Z, X = held(0) + .13, .045 * BELT
box("belt", (.92, .4, .06), (X, BELT, Z), lambda p, n: rgb(0x3a2417) * (.8 + .4 * wear(p, 8)))
for s in (-1, 1):
    box("belt", (.07, .52, .1), (X + s * .46, BELT, Z), brass)
    box("belt", (.99, .07, .1), (X, BELT + s * .23, Z), brass)
    for y in (-1, 1): box("belt", (.1, .1, .13), (X + s * .46, BELT + y * .23, Z), brass, 0, Matrix.Rotation(math.pi / 4, 4, "Z"))
for a in (.85, 1.2, 1.55, -.85, -1.2, -1.55, 2.6, -2.6):
    p = about(a, held(a) + .08, BELT); box("belt", (.07, .07, .05), p, brass, 0, Matrix.Rotation(a, 4, "Y") @ Matrix.Rotation(math.pi / 4, 4, "Z"))


# BRAM, cut in the plate and still bright
LAID = [0]
def stroke(a, b, w=.026):
    LAID[0] += 1
    a, b = Vector(a), Vector(b); d = (b - a).normalized(); s = Vector((d.y, -d.x)) * w / 2; e = d * w * .35
    bm = bmesh.new()
    bm.faces.new([bm.verts.new((X + p.x, BELT + p.y, Z + .032 + .0006 * LAID[0])) for p in (a - e - s, a - e + s, b + e + s, b + e - s)])
    bm.normal_update()
    if next(iter(bm.faces)).normal.z < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces)
    put("belt", bm, lambda p, n: rgb(0xffdf9c), 1, False)
H = .115
GLYPH = {"B": (((0, -H), (0, H)), ((0, H), (.085, .08)), ((.085, .08), (0, .005)), ((0, .005), (.1, -.055)), ((.1, -.055), (0, -H))),
         "R": (((0, -H), (0, H)), ((0, H), (.1, .06)), ((.1, .06), (0, .0)), ((0, .0), (.1, -H))),
         "A": (((0, -H), (.06, H)), ((.06, H), (.12, -H)), ((.025, -.035), (.095, -.035))),
         "M": (((0, -H), (.01, H)), ((.01, H), (.07, -.02)), ((.07, -.02), (.13, H)), ((.13, H), (.14, -H)))}
at = -.36
for ch, w in zip("BRAM", (.2, .2, .215, .14)):
    for a, b in GLYPH[ch]: stroke((at + a[0], a[1]), (at + b[0], b[1]))
    at += w

# the leaf it puts out when he is at rest: sprays from the rim and the torn limbs, and where the belt had been
def leaf(at, way, long, wide, k):
    way = way.normalized(); side = way.cross(Vector((0, 1, .01))).normalized() * wide; up = side.cross(way).normalized() * wide * .4
    bm = bmesh.new()
    a, l, r, t = [bm.verts.new(p) for p in (at, at + way * long * .5 + side + up, at + way * long * .5 - side + up, at + way * long)]
    m = bm.verts.new(at + way * long * .5)
    for f in ((a, l, m), (l, t, m), (a, m, r), (m, t, r)): bm.faces.new(f)
    put("green", bm, lambda p, n: mixed(rgb(0x6d9440), rgb(LEAF), k) * (.9 + .5 * (p - at).length / long))
def spray(at, way, n, size):
    for _ in range(n):
        size *= random.uniform(.94, 1.07)
        w = way + Vector((random.uniform(-1, 1), random.uniform(-.5, .9), random.uniform(-1, 1))) * .95
        leaf(at + w * size * .2, w, size * random.uniform(.8, 1.25), size * .34, random.random())
for a in range(0, N, 2): spray(rows[-1][a] + Vector((0, -.12, 0)), Vector((math.sin(a * math.tau / N), .35, math.cos(a * math.tau / N))), 6, .66)
for a, r, y in ((1.9, 2.0, 5.0), (1.9, 1.75, 4.4), (1.9, 1.35, 3.7), (-1.5, 1.62, 3.65), (-1.5, 1.25, 3.1), (-2.9, 1.1, 3.95)):
    d = Vector((math.sin(a), .5, math.cos(a))); spray(Vector((d.x * r, y, d.z * r)), d, 12, .82)
for a in (-1.5, -.9, -.45, .1, .6, 1.2): spray(about(a, held(a) + .02, BELT - .02), Vector((math.sin(a), .5, math.cos(a))), 5, .36)

# one knuckle of root, up out of broken earth; it runs along x
arch = [Vector((x, .34 * math.cos(x * 1.75) - .06 + .03 * math.sin(x * 7), .1 * math.sin(x * 3))) for x in (-1, -.72, -.4, -.05, .3, .65, 1)]
tube("root", arch, [.05, .1, .135, .15, .13, .1, .045], lambda p, n: mixed(rgb(0x4a3327), rgb(0xa5774f), .2 + .9 * max(0, n.y) * wear(p, 5)), 7)
tube("root", [arch[2], arch[2] + Vector((.12, -.08, .24)), arch[2] + Vector((.3, -.32, .46))], [.075, .06, .03], lambda p, n: mixed(rgb(0x4a3327), rgb(0xa5774f), .2 + .7 * max(0, n.y)), 5)
for i in range(15):
    a = random.uniform(-1, 1); s = random.uniform(.07, .17); side = 1 if i % 2 else -1
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=1, radius=s)
    for v in bm.verts: v.co *= random.uniform(.75, 1.2)
    bm.transform(Matrix.Translation((a, s * .3 - .02, side * (.12 + random.uniform(0, .26)))))
    put("root", bm, lambda p, n: rgb(EARTH) * (.65 + .6 * wear(p, 8)))
# its underside is never seen
for name in ("root", "oak"):
    bm = made[name]
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if max(v.co.y for v in f.verts) < -.02], context="FACES")
lowest = {n: min(v.co.y for v in b.verts) for n, b in made.items()}
for n in ("root", "oak"):
    for v in made[n].verts: v.co.y = max(v.co.y, 0)

mats = []
for name in ("frame", "glow"):
    mat = bpy.data.materials.new(name); mat.use_nodes = True
    mat.use_backface_culling = name == "glow"
    nt = mat.node_tree; b = nt.nodes["Principled BSDF"]; b.inputs["Roughness"].default_value = .85
    vc = nt.nodes.new("ShaderNodeVertexColor"); vc.layer_name = "Color"
    nt.links.new(vc.outputs[0], b.inputs["Base Color"])
    if name == "glow": nt.links.new(vc.outputs[0], b.inputs["Emission Color"])
    mats.append(mat)
for name, bm in made.items():
    bmesh.ops.triangulate(bm, faces=bm.faces)
    bm.transform(TO_BLENDER)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    me.color_attributes.active_color = me.color_attributes["Color"]
    for m in mats: me.materials.append(m)
    ob = bpy.data.objects.new(name, me)
    ob.location = Vector((4 if name == "root" else 0, 0, 0))
    bpy.context.scene.collection.objects.link(ob); ob.select_set(True)
    print("TRIANGLES", name, len(me.polygons), "SIZE", [round(v, 2) for v in ob.dimensions])
bpy.ops.export_scene.gltf(filepath=arg("out"), export_format="GLB", export_yup=True, export_vertex_color="ACTIVE", export_texcoords=False, use_selection=True)

if arg("render"):
    sc = bpy.context.scene
    g = bpy.data.objects["green"]; g.location.x = -4.4
    o = bpy.data.objects["oak"].copy(); o.location.x = -4.4; sc.collection.objects.link(o)
    bpy.ops.mesh.primitive_plane_add(size=60)
    cam = bpy.data.objects.new("c", bpy.data.cameras.new("c")); sc.collection.objects.link(cam); sc.camera = cam
    cam.location = (-.4, -10.5, 2.6); cam.rotation_euler = (Vector((-.4, 0, 2.2)) - cam.location).to_track_quat("-Z", "Y").to_euler()
    sun = bpy.data.objects.new("s", bpy.data.lights.new("s", "SUN")); sun.data.energy = 3.2; sun.data.color = (1, .85, .65); sun.rotation_euler = (.9, .1, -.4); sc.collection.objects.link(sun)
    sc.world = bpy.data.worlds.new("w"); sc.world.use_nodes = True; sc.world.node_tree.nodes["Background"].inputs[0].default_value = (.3, .27, .4, 1)
    sc.render.engine = "CYCLES"; sc.cycles.samples = 12; sc.view_settings.view_transform = "Standard"
    sc.render.resolution_x = 1300; sc.render.resolution_y = 800; sc.render.filepath = arg("render")
    bpy.ops.render.render(write_still=True)
