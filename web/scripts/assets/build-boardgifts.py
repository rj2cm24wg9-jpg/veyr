"""Two more of the noticeboard's keepsakes: Cookie's battered top hat, perched on the ridge (--kind hat), and Captain Bramble's
watch-fire in a stone bowl, at the board's foot (--kind fire).

  blender --background --python web/scripts/assets/build-boardgifts.py -- --kind hat --out hat.glb [--render h.png]

Modelled from nothing (no third-party mesh, texture or font), painted on the vertices. Both share the board's origin sideways
and front to back; noticeboard.ts lifts each by the BASE printed here. The embers sit on a second material, "glow", which the game draws unlit.
"""
import math, random, sys
import bpy, bmesh
from mathutils import Matrix, Vector, noise

argv = sys.argv[sys.argv.index("--") + 1:]
arg = lambda k: argv[argv.index("--" + k) + 1] if "--" + k in argv else None
lin = lambda c: c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4
rgb = lambda h: Vector([lin((h >> s & 255) / 255) for s in (16, 8, 0)])
kind = arg("kind"); rnd = random.Random(9)
FELT, FELT_WORN, RED, CREAM, BRASS = 0x25202a, 0x4a4148, 0x9c2f2a, 0xd8c8a4, 0xb98a3c
STONE, STONE_LIT, SOOT, MOSS, CUT, EMBER, FLAME = 0x7a7368, 0xa39a88, 0x2a2422, 0x5f6a3e, 0x3c3630, 0xe8581c, 0xffb347

bpy.ops.wm.read_factory_settings(use_empty=True)
bm = bmesh.new()
col = bm.loops.layers.float_color.new("Color")


def paint(faces, a, b=None, k=.14, glow=False):
    a = rgb(a); b = rgb(b) if b else a
    for f in faces:
        f.material_index = 1 if glow else 0
        for l in f.loops:
            c = a.lerp(b, noise.noise(l.vert.co * 13) * .5 + .5) * (1 + k * noise.noise(l.vert.co * 31))
            l[col] = (*[max(0, min(1, v)) for v in c], 1)


def lathe(profile, seg, tone, bend=lambda v: v, close=False):
    rings = [[bm.verts.new(bend(Vector((r * math.cos(t), r * math.sin(t), z)))) for t in (2 * math.pi * k / seg for k in range(seg))] for r, z in profile]
    for i in range(len(rings) - 1):
        for k in range(seg):
            paint([bm.faces.new((rings[i][k], rings[i][(k + 1) % seg], rings[i + 1][(k + 1) % seg], rings[i + 1][k]))], *tone(i, k))
    if close: paint([bm.faces.new(rings[-1])], *tone(len(rings) - 2, 0))
    return rings


if kind == "hat":
    # a curled brim, a striped band in the castle's red and cream, a crown that flares and has been sat on
    tilt = Matrix.Translation((.66, -.02, 2.435)) @ Matrix.Rotation(.2, 4, "Y") @ Matrix.Rotation(-.14, 4, "X")
    def bend(v):
        r = math.hypot(v.x, v.y); v = v.copy()
        if r > .2: v.z += .5 * (r - .2) * (v.x / r) ** 2 * 1.5  # the brim rolls up at the sides
        if v.z > .24: v.z -= .07 * max(0, v.x + .06) / .2 * (v.z - .24) / .14; v.x -= .03 * (v.z - .24) / .14
        return tilt @ v
    prof = [(.17, .012), (.29, 0), (.3, .012), (.292, .024), (.178, .034), (.18, .044), (.178, .11), (.172, .118), (.178, .26), (.198, .37), (.19, .384), (.12, .372)]
    def tone(i, k):
        if i == 5: return (RED, 0x7e2422) if k % 4 < 2 else (CREAM, 0xb8a684)
        if i in (2, 9): return (FELT_WORN, 0x6a5e60)
        return (FELT, FELT_WORN)
    lathe(prof, 20, tone, bend, True)
    # a brass bell on the band: he called with it
    for r0, z0, r1, z1 in ((.012, .1, .026, .085), (.026, .085, .034, .05), (.034, .05, .04, .044)):
        a = [bm.verts.new(tilt @ Vector((r0 * math.cos(t), -.2 + r0 * math.sin(t), z0))) for t in (math.tau * k / 8 for k in range(8))]
        b = [bm.verts.new(tilt @ Vector((r1 * math.cos(t), -.2 + r1 * math.sin(t), z1))) for t in (math.tau * k / 8 for k in range(8))]
        paint([bm.faces.new((a[k], a[(k + 1) % 8], b[(k + 1) % 8], b[k])) for k in range(8)], BRASS, 0xe0b860)
else:
    at = Vector((1.36, -.42, 0))
    def rough(v):
        n = noise.noise(v * 5 + Vector((3, 1, 7)))
        return at + Vector((v.x * 1.2 * (1 + .16 * n), v.y * .95 * (1 + .16 * n), v.z * (1 + .1 * n)))
    prof = [(.27, 0), (.29, .09), (.275, .17), (.25, .2), (.17, .205), (.15, .17), (.12, .15)]
    def tone(i, k):
        if i == 0: return (STONE, MOSS)
        if i == 1: return (CUT, 0x2e2925) if k % 3 == 0 else (STONE, STONE_LIT)  # the row of cut marks round its face
        if i >= 4: return (SOOT, CUT)
        return (STONE_LIT, STONE)
    lathe(prof, 18, tone, rough, True)
    for i in range(11):  # embers, heaped in the hollow
        t, r = rnd.uniform(0, math.tau), .1 * math.sqrt(rnd.random())
        m = Matrix.Translation(at + Vector((r * 1.15 * math.cos(t), r * .9 * math.sin(t), .185 + .05 * (1 - r / .1)))) @ Matrix.Rotation(t, 4, "Z") @ Matrix.Rotation(rnd.uniform(-.6, .6), 4, "X") @ Matrix.Diagonal((.075, .05, .045, 1))
        vs = bmesh.ops.create_cube(bm, size=1, matrix=m)["verts"]
        hot = i % 3 != 0
        paint({f for v in vs for f in v.link_faces}, EMBER if hot else SOOT, FLAME if hot else CUT, .2, hot)
    for x, rot in ((-.07, .5), (.06, -.7)):  # two charred sticks laid across it
        m = Matrix.Translation(at + Vector((x, 0, .245))) @ Matrix.Rotation(rot, 4, "Z") @ Matrix.Rotation(.16, 4, "Y") @ Matrix.Diagonal((.36, .036, .034, 1))
        vs = bmesh.ops.create_cube(bm, size=1, matrix=m)["verts"]
        paint({f for v in vs for f in v.link_faces}, 0x4a3524, SOOT)

bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
bmesh.ops.triangulate(bm, faces=bm.faces)
low = min(v.co.z for v in bm.verts)
bmesh.ops.translate(bm, verts=bm.verts, vec=(0, 0, -low))
me = bpy.data.meshes.new(kind); bm.to_mesh(me)
me.color_attributes.active_color = me.color_attributes["Color"]
ob = bpy.data.objects.new(kind, me); bpy.context.scene.collection.objects.link(ob)
for name in ("frame", "glow") if kind == "fire" else ("frame",):
    mat = bpy.data.materials.new(name); mat.use_nodes = True
    nt = mat.node_tree; b = nt.nodes["Principled BSDF"]; b.inputs["Roughness"].default_value = .9
    vc = nt.nodes.new("ShaderNodeVertexColor"); vc.layer_name = "Color"; nt.links.new(vc.outputs[0], b.inputs["Base Color"])
    if name == "glow": nt.links.new(vc.outputs[0], b.inputs["Emission Color"]); b.inputs["Emission Strength"].default_value = 1
    me.materials.append(mat)
print("TRIANGLES", len(me.polygons), "BASE", round(low, 3))
bpy.context.view_layer.objects.active = ob; ob.select_set(True)
bpy.ops.export_scene.gltf(filepath=arg("out"), export_format="GLB", export_yup=True, export_vertex_color="ACTIVE", export_texcoords=False, use_selection=True)

if arg("render"):
    sc = bpy.context.scene
    c = sum((v.co for v in me.vertices), Vector()) / len(me.vertices)
    cam = bpy.data.objects.new("c", bpy.data.cameras.new("c")); sc.collection.objects.link(cam); sc.camera = cam
    cam.location = c + Vector((.4, -1.35, .5 if kind == "hat" else .9)); cam.rotation_euler = (c - cam.location).to_track_quat("-Z", "Y").to_euler()
    sun = bpy.data.objects.new("s", bpy.data.lights.new("s", "SUN")); sun.data.energy = 3.4; sun.data.color = (1, .85, .65); sun.rotation_euler = (.9, .1, .6); sc.collection.objects.link(sun)
    sc.world = bpy.data.worlds.new("w"); sc.world.use_nodes = True; sc.world.node_tree.nodes["Background"].inputs[0].default_value = (.3, .27, .4, 1)
    sc.render.engine = "CYCLES"; sc.cycles.samples = 16; sc.view_settings.view_transform = "Standard"
    sc.render.resolution_x = 700; sc.render.resolution_y = 500; sc.render.filepath = arg("render")
    bpy.ops.render.render(write_still=True)
