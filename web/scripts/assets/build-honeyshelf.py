"""Penn's thanks on the noticeboard: a straw skep and a crock of honey on an oak shelf pegged to the two posts, under the notices.

  blender --background --python web/scripts/assets/build-honeyshelf.py -- --out honey.glb [--render h.png]

Modelled from nothing (no third-party mesh, texture or font), painted on the vertices. Shares the board's origin
sideways and front to back; noticeboard.ts lifts it by HANG.
"""
import math, random, sys
import bpy, bmesh
from mathutils import Matrix, Vector, noise

argv = sys.argv[sys.argv.index("--") + 1:]
arg = lambda k: argv[argv.index("--" + k) + 1] if "--" + k in argv else None
lin = lambda c: c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4
rgb = lambda h: Vector([lin((h >> s & 255) / 255) for s in (16, 8, 0)])
STRAW, STRAW_DARK, OAK, CLAY, CLOTH, TWINE, HONEY, DARK = 0xc79a52, 0x8a6430, 0x5a4632, 0x8c5a3c, 0xcfc0a0, 0x7a5c34, 0xe39a2a, 0x1c130b
rnd = random.Random(5)

bpy.ops.wm.read_factory_settings(use_empty=True)
bm = bmesh.new()
col = bm.loops.layers.float_color.new("Color")


def paint(faces, a, b=None, k=.16):
    a = rgb(a); b = rgb(b) if b else a
    for f in faces:
        for l in f.loops:
            n = noise.noise(l.vert.co * 14) * .5 + .5
            c = a.lerp(b, n) * (1 + k * noise.noise(l.vert.co * 37))
            l[col] = (*[max(0, min(1, v)) for v in c], 1)


def box(size, at, rot=0, hexes=OAK):
    m = Matrix.Translation(at) @ Matrix.Rotation(rot, 4, "X") @ Matrix.Diagonal((*size, 1))
    v = bmesh.ops.create_cube(bm, size=1, matrix=m)["verts"]
    paint({f for x in v for f in x.link_faces}, hexes)


def lathe(profile, at, seg, tone, cap=True):
    """rings of (radius, height); tone(i) gives the two colours of the band above ring i"""
    rings = [[bm.verts.new(Vector(at) + Vector((r * math.cos(t), r * math.sin(t), z))) for t in (2 * math.pi * k / seg for k in range(seg))] for r, z in profile]
    for i in range(len(rings) - 1):
        fs = [bm.faces.new((rings[i][k], rings[i][(k + 1) % seg], rings[i + 1][(k + 1) % seg], rings[i + 1][k])) for k in range(seg)]
        paint(fs, *tone(i))
    if cap: paint([bm.faces.new(rings[-1])], *tone(len(rings) - 2))


# the shelf, its lip and two brackets back to the rail
box((1.96, .3, .035), (0, -.17, .1))
box((1.96, .02, .05), (0, -.325, .115))
for s in (-1, 1): box((.05, .2, .035), (s * .9, -.13, .015), .75)

# skep: coils of straw, each a shallow bulge, with a dark door
R, H, N = .15, .29, 7
prof = []
for i in range(N):
    for t, bulge in ((0, .0), (.5, .011)):
        u = (i + t) / N
        prof.append((R * math.sqrt(max(0, 1 - u ** 2.6)) + bulge, .118 + u * H))
prof.append((.022, .118 + H)); prof.append((.016, .118 + H + .035))
lathe(prof, (-.32, -.17, 0), 12, lambda i: (STRAW_DARK, STRAW) if i % 2 else (STRAW, STRAW_DARK))
box((.066, .02, .044), (-.32, -.322, .142), 0, DARK)

# honey crock: clay, a cloth tied over it, a run of honey down the side; a smaller one beside it
for x, k in ((.2, 1), (.42, .74)):
    pot = [(.062, 0), (.088, .04), (.092, .1), (.074, .15)]
    lathe([(r * k, .118 + z * k) for r, z in pot], (x, -.18, 0), 12, lambda i: (CLAY, 0xa8704a))
    lathe([(r * k, .118 + z * k) for r, z in ((.096, .128), (.079, .152), (.08, .158), (.076, .176), (.04, .186))], (x, -.18, 0), 12, lambda i: (TWINE, TWINE) if i == 1 else (CLOTH, 0xe6dabd))
box((.02, .012, .06), (.2, -.274, .2), 0, HONEY)
box((.013, .012, .1), (.224, -.27, .185), 0, HONEY)
# smoke-wicks: her fibre, twisted and bundled
for i in range(4): box((.2, .026, .026), (.61, -.12 - i * .03, .132 + (i % 2) * .012), .4 * i, 0x8f8a56)
box((.022, .15, .06), (.61, -.165, .142), 0, TWINE)

bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
bmesh.ops.triangulate(bm, faces=bm.faces)
low = min(v.co.z for v in bm.verts)
bmesh.ops.translate(bm, verts=bm.verts, vec=(0, 0, -low))
me = bpy.data.meshes.new("honeyshelf"); bm.to_mesh(me)
me.color_attributes.active_color = me.color_attributes["Color"]
ob = bpy.data.objects.new("honeyshelf", me); bpy.context.scene.collection.objects.link(ob)
mat = bpy.data.materials.new("honeyshelf"); mat.use_nodes = True
nt = mat.node_tree; b = nt.nodes["Principled BSDF"]; b.inputs["Roughness"].default_value = .9
vc = nt.nodes.new("ShaderNodeVertexColor"); vc.layer_name = "Color"; nt.links.new(vc.outputs[0], b.inputs["Base Color"])
me.materials.append(mat)
print("TRIANGLES", len(me.polygons), "BASE", round(low, 3))
bpy.context.view_layer.objects.active = ob; ob.select_set(True)
bpy.ops.export_scene.gltf(filepath=arg("out"), export_format="GLB", export_yup=True, export_vertex_color="ACTIVE", export_texcoords=False, use_selection=True)

if arg("render"):
    sc = bpy.context.scene
    cam = bpy.data.objects.new("c", bpy.data.cameras.new("c")); sc.collection.objects.link(cam); sc.camera = cam
    cam.location = (.5, -2, .8); cam.rotation_euler = (Vector((0, -.1, .2)) - cam.location).to_track_quat("-Z", "Y").to_euler()
    sun = bpy.data.objects.new("s", bpy.data.lights.new("s", "SUN")); sun.data.energy = 3.4; sun.data.color = (1, .85, .65); sun.rotation_euler = (.9, .1, .6); sc.collection.objects.link(sun)
    sc.world = bpy.data.worlds.new("w"); sc.world.use_nodes = True; sc.world.node_tree.nodes["Background"].inputs[0].default_value = (.3, .27, .4, 1)
    sc.render.engine = "CYCLES"; sc.cycles.samples = 16; sc.view_settings.view_transform = "Standard"
    sc.render.resolution_x = 800; sc.render.resolution_y = 500; sc.render.filepath = arg("render")
    bpy.ops.render.render(write_still=True)
