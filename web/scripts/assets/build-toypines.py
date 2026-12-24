"""The toy pines on the castle hill, that lean when the gate sings: two of KayKit's, with joints enough to bend.

  blender --background --python web/scripts/assets/build-toypines.py -- --kit <folder of the pack's gltf files> --out pines.glb [--render a.png]

From "Forest Nature Pack" by Kay Lousberg (CC0 1.0), in the Drive library: Tree_4_B and Tree_4_C. The texture is dropped and the
trees repainted on the vertices; the trunks are cut into rings, and what is never seen is taken off. Game axes: y up, foot on 0.
"""
import math
import pathlib
import sys
import bpy, bmesh
from mathutils import Matrix, Vector, noise

argv = sys.argv[sys.argv.index("--") + 1:]
arg = lambda k: argv[argv.index("--" + k) + 1] if "--" + k in argv else None
lin = lambda c: c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4
rgb = lambda h: Vector([lin((h >> s & 255) / 255) for s in (16, 8, 0)])
mixed = lambda a, b, k: a.lerp(b, max(0, min(1, k)))
TALL = 8.6
bpy.ops.wm.read_factory_settings(use_empty=True)
mat = bpy.data.materials.new("frame"); mat.use_nodes = True
nt = mat.node_tree; b = nt.nodes["Principled BSDF"]; b.inputs["Roughness"].default_value = .85
vc = nt.nodes.new("ShaderNodeVertexColor"); vc.layer_name = "Color"
nt.links.new(vc.outputs[0], b.inputs["Base Color"])
done = []
for i, (name, piece, keep) in enumerate((("one", "Tree_4_B_Color1", 1), ("many", "Tree_4_C_Color1", .62))):
    bpy.ops.import_scene.gltf(filepath=str(next(pathlib.Path(arg("kit")).rglob(piece + ".gltf"))))
    bpy.context.view_layer.update()
    src = next(o for o in bpy.context.selected_objects if o.type == "MESH")
    img = next(n.image for n in src.data.materials[0].node_tree.nodes if n.type == "TEX_IMAGE")
    W, H, px = *img.size, img.pixels[:]
    bm = bmesh.new(); bm.from_mesh(src.data); bm.transform(src.matrix_world)
    uv = bm.loops.layers.uv.active
    wood = bm.faces.layers.int.new("wood")
    for f in bm.faces:
        u, v = [sum(l[uv].uv[k] for l in f.loops) / len(f.loops) for k in (0, 1)]
        at = (int((v % 1) * H) % H * W + int((u % 1) * W) % W) * 4
        f[wood] = int(px[at] > px[at + 1])
    bm.transform(Matrix.Translation((0, 0, -min(v.co.z for v in bm.verts))))
    bm.transform(Matrix.Scale(TALL / max(v.co.z for v in bm.verts), 4))
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    for k in range(1, 8): bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, 0, k * .95), plane_no=(0, 0, 1))
    bmesh.ops.triangulate(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name); bm.to_mesh(me)
    ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob)
    if keep < 1:
        m = ob.modifiers.new("thin", "DECIMATE"); m.ratio = keep
        me = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get())); ob.modifiers.clear(); ob.data = me
    bm = bmesh.new(); bm.from_mesh(me)
    wood = bm.faces.layers.int["wood"]
    for l in list(bm.loops.layers.uv): bm.loops.layers.uv.remove(l)
    col = bm.loops.layers.float_color.new("Color")
    # each skirt of needles is dark under its hem and gold at its crown, by the piece it belongs to
    seen, span = set(), {}
    for v in bm.verts:
        if v in seen: continue
        stack, part = [v], []
        seen.add(v)
        while stack:
            a = stack.pop(); part.append(a)
            for e in a.link_edges:
                o = e.other_vert(a)
                if o not in seen: seen.add(o); stack.append(o)
        lo, hi = min(a.co.z for a in part), max(a.co.z for a in part)
        for a in part: span[a] = (lo, hi)
    for f in bm.faces:
        for l in f.loops:
            p, n = l.vert.co, f.normal
            w = noise.noise(p * 2.3) * .5 + .5
            if f[wood]: c = mixed(rgb(0x3a2c2c), rgb(0x8a6650), .25 + .5 * w + .3 * max(0, n.x)) * (.7 + .3 * min(1, p.z / 1.2))
            else:
                lo, hi = span[l.vert]
                k = (p.z - lo) / max(.01, hi - lo)
                c = mixed(rgb(0x3f5a50), mixed(rgb(0x74994e), rgb(0xe2b455), k * 1.3 - .72), k * 1.25 + .3 * (w - .5) + .15 * n.z)
            l[col] = (*[max(0, min(1, v)) for v in c], 1)
    me = bpy.data.meshes.new(name); bm.to_mesh(me)
    for q in me.polygons: q.use_smooth = False
    me.color_attributes.active_color = me.color_attributes["Color"]
    me.materials.append(mat)
    ob.data = me; ob.location = (i * 6, 0, 0)
    bpy.data.objects.remove(src)
    done.append(ob)
    print("TRIANGLES", name, len(me.polygons), "SIZE", [round(v, 2) for v in ob.dimensions], "FOOT", round(min(v.co.z for v in me.vertices), 3))
bpy.ops.object.select_all(action="DESELECT")
for o in done: o.select_set(True)
bpy.ops.export_scene.gltf(filepath=arg("out"), export_format="GLB", export_yup=True, export_vertex_color="ACTIVE", export_texcoords=False, use_selection=True)

if arg("render"):
    sc = bpy.context.scene
    bpy.ops.mesh.primitive_plane_add(size=80)
    # and one bent as the game bends them
    c = done[1].copy(); c.data = c.data.copy(); c.location.x = 11; sc.collection.objects.link(c)
    for v in c.data.vertices: k = v.co.z / TALL; v.co.x += k * k * TALL * .5; v.co.z -= k ** 3 * TALL * .14
    cam = bpy.data.objects.new("c", bpy.data.cameras.new("c")); sc.collection.objects.link(cam); sc.camera = cam
    cam.location = (6, -24, 5); cam.rotation_euler = (Vector((6.5, 0, 4.2)) - cam.location).to_track_quat("-Z", "Y").to_euler()
    sun = bpy.data.objects.new("s", bpy.data.lights.new("s", "SUN")); sun.data.energy = 3.2; sun.data.color = (1, .85, .65); sun.rotation_euler = (.9, .1, -.4); sc.collection.objects.link(sun)
    sc.world = bpy.data.worlds.new("w"); sc.world.use_nodes = True; sc.world.node_tree.nodes["Background"].inputs[0].default_value = (.3, .27, .4, 1)
    sc.render.engine = "CYCLES"; sc.cycles.samples = 12; sc.view_settings.view_transform = "Standard"
    sc.render.resolution_x = 1100; sc.render.resolution_y = 640; sc.render.filepath = arg("render")
    bpy.ops.render.render(write_still=True)
