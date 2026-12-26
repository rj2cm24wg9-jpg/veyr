"""The lid off the miner's lunch tin, found in the toy-wheel ruts (world/second-bell.ts). Only the lid: the tin itself belongs
to chapter three. A dented oval of tinned steel with a turned-down rim, rust at the edges and a crooked star scratched in it.

  blender --background --python web/scripts/assets/build-tinlid.py -- --out lid.glb [--render l.png]

Modelled from nothing (no third-party mesh, texture or font), painted on the vertices. Its lowest point is at y = 0.
Pack it with tools/asset-pipeline/noticeboard.mjs.
"""
import math, sys
import bpy, bmesh
from mathutils import Matrix, Vector, noise

argv = sys.argv[sys.argv.index("--") + 1:]
arg = lambda k: argv[argv.index("--" + k) + 1] if "--" + k in argv else None
lin = lambda c: c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4
rgb = lambda h: Vector([lin((h >> s & 255) / 255) for s in (16, 8, 0)])
TIN, TIN_DARK, RUST, SCRATCH, RIM = 0xaeb4ae, 0x6f7672, 0x8a4a28, 0xeef0e6, 0xc9a45a
SEG, A, B = 40, .19, .13

bpy.ops.wm.read_factory_settings(use_empty=True)
bm = bmesh.new()
col = bm.loops.layers.float_color.new("Color")


def paint(faces, a, b=None, k=.14):
    a = rgb(a); b = rgb(b) if b else a
    for f in faces:
        for l in f.loops:
            t = max(0, min(1, noise.noise(l.vert.co * 19) * 1.3 + .3))
            c = a.lerp(b, t) * (1 + k * noise.noise(l.vert.co * 57))
            l[col] = (*[max(0, min(1, v)) for v in c], 1)


def dent(x, y):
    return -.016 * math.exp(-(((x - .07) / .045) ** 2 + ((y + .03) / .04) ** 2))


def ring(k, z, dented=True):
    # a rounded oblong, as lunch tins are
    out = []
    for i in range(SEG):
        t = math.tau * i / SEG
        c, s = math.cos(t), math.sin(t)
        x, y = A * k * math.copysign(abs(c) ** .7, c), B * k * math.copysign(abs(s) ** .7, s)
        out.append(bm.verts.new((x, y, z + (dent(x, y) if dented else 0))))
    return out


rings = [ring(k, z) for k, z in ((.2, .052), (.45, .051), (.7, .05), (.84, .047), (.9, .056), (.98, .056), (1.04, .044), (1.05, .008), (1.0, 0))]
tones = [(TIN, None)] * 3 + [(TIN_DARK, None), (RIM, TIN), (TIN, RUST), (TIN_DARK, RUST), (RUST, TIN_DARK)]
for i, (a, b) in enumerate(tones):
    paint([bm.faces.new((rings[i][k], rings[i][(k + 1) % SEG], rings[i + 1][(k + 1) % SEG], rings[i + 1][k])) for k in range(SEG)], a, b)
paint([bm.faces.new(rings[0])], TIN)


def stroke(p, q, w=.009):
    p, q = Vector((*p, 0)), Vector((*q, 0))
    d = (q - p).normalized(); n = Vector((-d.y, d.x, 0)) * w / 2
    pts = [p + n, p - n, q - n * .3, q + n * .3]
    for v in pts:
        v.z = .0545 + dent(v.x, v.y)
    paint([bm.faces.new([bm.verts.new(v) for v in pts])], SCRATCH, k=0)


# the crooked star he scratched so nobody would swap it
star = [(.062 * math.cos(a) - .035, .06 * math.sin(a) + .004) for a in (1.66, 4.1, .42, 2.78, 5.3)]
for i in range(5):
    stroke(star[i], star[(i + 1) % 5])
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
me = bpy.data.meshes.new("lid"); bm.to_mesh(me)
me.color_attributes.active_color = me.color_attributes["Color"]
mat = bpy.data.materials.new("tin"); mat.use_nodes = True
nt = mat.node_tree; a = nt.nodes.new("ShaderNodeVertexColor"); a.layer_name = "Color"
bsdf = nt.nodes["Principled BSDF"]; bsdf.inputs["Roughness"].default_value = .55; bsdf.inputs["Metallic"].default_value = .25
nt.links.new(a.outputs["Color"], bsdf.inputs["Base Color"])
me.materials.append(mat)
ob = bpy.data.objects.new("over_prop_tinlid_a", me); bpy.context.scene.collection.objects.link(ob)
ob.select_set(True); bpy.context.view_layer.objects.active = ob
bpy.ops.export_scene.gltf(filepath=arg("out"), export_format="GLB", export_yup=True, export_vertex_color="ACTIVE", export_texcoords=False, use_selection=True)
print("triangles", sum(len(p.vertices) - 2 for p in me.polygons))
if arg("render"):
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam")); bpy.context.scene.collection.objects.link(cam); bpy.context.scene.camera = cam
    c = Vector((0, 0, .02)); cam.location = c + Vector((.15, -.6, .55)); cam.rotation_euler = (c - cam.location).to_track_quat("-Z", "Y").to_euler()
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN")); sun.data.energy = 3; sun.rotation_euler = (.6, .4, .3); bpy.context.scene.collection.objects.link(sun)
    w = bpy.data.worlds.new("w"); bpy.context.scene.world = w; w.use_nodes = True; w.node_tree.nodes["Background"].inputs["Color"].default_value = (.12, .1, .14, 1)
    s = bpy.context.scene; s.render.engine = "CYCLES"; s.cycles.samples = 24; s.render.resolution_x = s.render.resolution_y = 500; s.render.filepath = arg("render")
    bpy.ops.render.render(write_still=True)
