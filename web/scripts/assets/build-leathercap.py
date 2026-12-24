"""The first armour, for showing off where it was made: a stitched leather cap with ear flaps and a tie (world/loop-mark.ts).

  blender --background --python web/scripts/assets/build-leathercap.py -- --out cap.glb [--render c.png]

Modelled from nothing (no third-party mesh, texture or font), painted on the vertices. Real size, its lowest point at y = 0.
Pack it with tools/asset-pipeline/noticeboard.mjs.
"""
import math, sys
import bpy, bmesh
from mathutils import Matrix, Vector, noise

argv = sys.argv[sys.argv.index("--") + 1:]
arg = lambda k: argv[argv.index("--" + k) + 1] if "--" + k in argv else None
lin = lambda c: c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4
rgb = lambda h: Vector([lin((h >> s & 255) / 255) for s in (16, 8, 0)])
HIDE, HIDE_LIT, HIDE_DARK, THREAD, COPPER = 0x7a4a2a, 0xa0683a, 0x4a2c1a, 0xd8c8a4, 0xc07a42
SEG, R = 24, .15

bpy.ops.wm.read_factory_settings(use_empty=True)
bm = bmesh.new()
col = bm.loops.layers.float_color.new("Color")


def paint(faces, a, b=None, k=.16):
    a = rgb(a); b = rgb(b) if b else a
    for f in faces:
        for l in f.loops:
            c = a.lerp(b, noise.noise(l.vert.co * 23) * .5 + .5) * (1 + k * noise.noise(l.vert.co * 61))
            l[col] = (*[max(0, min(1, v)) for v in c], 1)


def ring(r, z, squash=1.08, seam=0.0):
    # four gores: the cloth pinches in a little along each seam
    out = []
    for i in range(SEG):
        t = math.tau * i / SEG
        s = 1 - seam * (i % (SEG // 4) == 0)
        out.append(bm.verts.new((r * s * math.cos(t), r * s * squash * math.sin(t), z)))
    return out


def skin(rings, tone):
    for i in range(len(rings) - 1):
        for k in range(len(rings[i])):
            n = len(rings[i])
            paint([bm.faces.new((rings[i][k], rings[i][(k + 1) % n], rings[i + 1][(k + 1) % n], rings[i + 1][k]))], *tone(i, k))


def box(at, size, tone, turn=Matrix.Identity(4)):
    m = Matrix.Translation(at) @ turn @ Matrix.Diagonal((*size, 1))
    vs = bmesh.ops.create_cube(bm, size=1, matrix=m)["verts"]
    paint({f for v in vs for f in v.link_faces}, *tone)


# the crown: a rolled band at the brow, then the dome
prof = [(R * .97, .0, 0), (R * 1.07, .008, 0), (R * 1.07, .032, 0), (R * .99, .042, .02), (R * .96, .072, .045), (R * .83, .112, .055), (R * .6, .142, .06), (R * .32, .16, .05), (R * .1, .166, 0)]
rings = [ring(r, z, seam=s) for r, z, s in prof]
skin(rings, lambda i, k: (HIDE_DARK, HIDE) if i < 3 else (HIDE, HIDE_LIT))
paint([bm.faces.new(rings[-1])], HIDE_DARK)
# the stitching: pale dashes up the four seams and round the band
for q in range(4):
    t = math.tau * q / 4
    for r, z, s in prof[3:8]:
        box(Vector((r * (1 - s + .015) * math.cos(t), r * (1 - s + .015) * 1.08 * math.sin(t), z + .004)), (.005, .005, .012), (THREAD,))
for i in range(SEG):
    t = math.tau * (i + .5) / SEG
    box(Vector((R * 1.075 * math.cos(t), R * 1.075 * 1.08 * math.sin(t), .021)), (.003, .018, .004), (THREAD,), Matrix.Rotation(t, 4, "Z"))
# the button on top
box(Vector((0, 0, .171)), (.026, .026, .012), (COPPER, 0xe0a060))
# ear flaps that hug the head from under the band, with a copper rivet and a hanging tie each
for side in (-1, 1):
    pts = [(.02, .0, .11), (-.03, .0, .10), (-.075, -.008, .072), (-.105, -.016, .032)]
    edge = [[bm.verts.new((side * (R * 1.03 * math.cos(y / (R * 1.08)) + out), R * 1.08 * math.sin(y / (R * 1.08)), z)) for y in (-w, -w / 2, 0, w / 2, w)] for z, out, w in pts]
    for i in range(len(edge) - 1):
        for k in range(4):
            paint([bm.faces.new((edge[i][k], edge[i][k + 1], edge[i + 1][k + 1], edge[i + 1][k]))], HIDE, HIDE_DARK)
    box(Vector((side * (R * 1.03 + .004), 0, -.035)), (.012, .022, .022), (COPPER, 0xe0a060))
    box(Vector((side * (R * 1.03 - .016), 0, -.145)), (.01, .012, .085), (HIDE_DARK,))

bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
bmesh.ops.triangulate(bm, faces=bm.faces)
low = min(v.co.z for v in bm.verts)
bmesh.ops.translate(bm, verts=bm.verts, vec=(0, 0, -low))
me = bpy.data.meshes.new("cap"); bm.to_mesh(me); bm.free()
mat = bpy.data.materials.new("hide"); mat.use_nodes = True; mat.use_backface_culling = False
nt = mat.node_tree; a = nt.nodes.new("ShaderNodeVertexColor"); a.layer_name = "Color"
bsdf = nt.nodes["Principled BSDF"]; bsdf.inputs["Roughness"].default_value = .85
nt.links.new(a.outputs["Color"], bsdf.inputs["Base Color"])
me.materials.append(mat)
ob = bpy.data.objects.new("over_prop_leathercap_a", me); bpy.context.scene.collection.objects.link(ob)
ob.select_set(True); bpy.context.view_layer.objects.active = ob
bpy.ops.export_scene.gltf(filepath=arg("out"), export_format="GLB", export_yup=True, export_vertex_color="ACTIVE", export_texcoords=False, use_selection=True)
print("triangles", len(me.polygons))
if arg("render"):
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam")); bpy.context.scene.collection.objects.link(cam); bpy.context.scene.camera = cam
    c = Vector((0, 0, .17)); cam.location = c + Vector((.45, -.8, .35)); cam.rotation_euler = (c - cam.location).to_track_quat("-Z", "Y").to_euler()
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN")); sun.data.energy = 3; sun.rotation_euler = (.7, .3, .5); bpy.context.scene.collection.objects.link(sun)
    w = bpy.data.worlds.new("w"); bpy.context.scene.world = w; w.use_nodes = True; w.node_tree.nodes["Background"].inputs["Color"].default_value = (.12, .1, .14, 1)
    s = bpy.context.scene; s.render.engine = "CYCLES"; s.cycles.samples = 24; s.render.resolution_x = s.render.resolution_y = 500; s.render.filepath = arg("render")
    bpy.ops.render.render(write_still=True)
