"""Mara's copper lantern on an iron-strapped oak arm off the noticeboard's far post: her answer to "Copper for Mara".

  blender --background --python web/scripts/assets/build-copperlantern.py -- --src pp_hanging-lantern_kay-lousberg.glb --out lantern.glb [--render l.png]

The lantern is Kay Lousberg's "Hanging Lantern" (KayKit Halloween Bits, CC0 1.0), from the Drive library. Its texture is read
once and dropped: the frame is repainted on the vertices as worked copper gone green in the corners, the panes keep their
own glow on a second material ("glow", which the game draws unlit). The arm is modelled here. Shares the board's origin
sideways; noticeboard.ts lifts it by HANG.
"""
import sys
import bpy, bmesh
from mathutils import Matrix, Vector, noise

argv = sys.argv[sys.argv.index("--") + 1:]
arg = lambda k: argv[argv.index("--" + k) + 1] if "--" + k in argv else None
lin = lambda c: c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4
rgb = lambda h: Vector([lin((h >> s & 255) / 255) for s in (16, 8, 0)])
COPPER, WORN, GREEN, IRON, OAK = 0xb0683a, 0xd9935a, 0x5f8f78, 0x3b3733, 0x5a4632
HANG, SCALE, X = 1.16, .52, 1.42

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=arg("src"))
bpy.context.view_layer.update()
src = next(o for o in bpy.context.scene.objects if o.type == "MESH")
img = bpy.data.images[0]
W, H = img.size
px = list(img.pixels)
texel = lambda uv: Vector([lin(c) for c in px[(int(uv.y % 1 * H) % H * W + int(uv.x % 1 * W) % W) * 4:][:3]])

bm = bmesh.new()
bm.from_mesh(src.data)
bm.transform(src.matrix_world)
uvl = bm.loops.layers.uv.active
low = min(v.co.z for v in bm.verts)
bm.transform(Matrix.Translation((X, 0, HANG)) @ Matrix.Scale(SCALE, 4) @ Matrix.Translation((0, 0, -low)))
col = bm.loops.layers.float_color.new("Color")
cap = max(v.co.z for v in bm.verts)
roof = HANG + (cap - HANG) * .62
bm.normal_update()
for f in bm.faces:
    tex = [texel(l[uvl].uv) for l in f.loops]
    m = sum(tex, Vector()) / len(tex)
    f.material_index = 1 if m.x > .3 and m.x - m.z > .2 else 0
    for l, t in zip(f.loops, tex):
        p = l.vert.co
        if f.material_index: c = t
        elif f.calc_center_median().z > roof: c = rgb(IRON)
        else:
            n = noise.noise(p * 13) * .5 + .5
            c = rgb(COPPER).lerp(rgb(WORN), max(0, f.normal.z) * .5 + n * .25).lerp(rgb(GREEN), max(0, noise.noise(p * 9 + Vector((3, 1, 7))) * 2.4))
        l[col] = (*[max(0, min(1, v)) for v in c], 1)


def bar(a, b, r, hexes, seg=6):
    a, b = Vector(a), Vector(b)
    m = Matrix.Translation((a + b) / 2) @ (b - a).to_track_quat("Z", "Y").to_matrix().to_4x4()
    v = bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r, radius2=r * .9, depth=(b - a).length, matrix=m)["verts"]
    for f in {f for x in v for f in x.link_faces}:
        for l in f.loops:
            l[col] = (*[c * (1 + .16 * noise.noise(l.vert.co * 11)) for c in rgb(hexes)], 1)


arm = cap - .02
bar((.9, 0, arm), (1.62, 0, arm + .03), .036, OAK, 7)
bar((.95, 0, arm - .4), (1.28, 0, arm - .02), .024, OAK, 5)
bar((X - .035, 0, arm + .015), (X + .035, 0, arm + .02), .046, IRON, 8)

bmesh.ops.triangulate(bm, faces=bm.faces)
bmesh.ops.translate(bm, verts=bm.verts, vec=(0, 0, -HANG))
bm.loops.layers.uv.remove(uvl)
me = bpy.data.meshes.new("copperlantern")
bm.to_mesh(me)
me.color_attributes.active_color = me.color_attributes["Color"]
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
ob = bpy.data.objects.new("copperlantern", me)
bpy.context.scene.collection.objects.link(ob)
for name, shine in (("frame", 0), ("glow", 1)):
    mat = bpy.data.materials.new(name); mat.use_nodes = True
    nt = mat.node_tree; b = nt.nodes["Principled BSDF"]; b.inputs["Roughness"].default_value = .8
    vc = nt.nodes.new("ShaderNodeVertexColor"); vc.layer_name = "Color"
    nt.links.new(vc.outputs[0], b.inputs["Base Color"])
    me.materials.append(mat)
print("TRIANGLES", len(me.polygons), "GLOW", sum(p.material_index for p in me.polygons), "LOWEST", round(min(v.co.z for v in me.vertices), 3), "TOP", round(arm, 2))
bpy.context.view_layer.objects.active = ob; ob.select_set(True)
bpy.ops.export_scene.gltf(filepath=arg("out"), export_format="GLB", export_yup=True, export_vertex_color="ACTIVE", export_texcoords=False, use_selection=True)

if arg("render"):
    sc = bpy.context.scene
    cam = bpy.data.objects.new("c", bpy.data.cameras.new("c")); sc.collection.objects.link(cam); sc.camera = cam
    cam.location = (1.9, -1.9, .7); cam.rotation_euler = (Vector((1.3, 0, .38)) - cam.location).to_track_quat("-Z", "Y").to_euler()
    sun = bpy.data.objects.new("s", bpy.data.lights.new("s", "SUN")); sun.data.energy = 3.4; sun.data.color = (1, .85, .65); sun.rotation_euler = (.9, .1, .6); sc.collection.objects.link(sun)
    sc.world = bpy.data.worlds.new("w"); sc.world.use_nodes = True; sc.world.node_tree.nodes["Background"].inputs[0].default_value = (.3, .27, .4, 1)
    sc.render.engine = "CYCLES"; sc.cycles.samples = 16; sc.view_settings.view_transform = "Standard"
    sc.render.resolution_x = 600; sc.render.resolution_y = 600; sc.render.filepath = arg("render")
    bpy.ops.render.render(write_still=True)
