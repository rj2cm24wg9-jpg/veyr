"""Bram's coat of bark for the Godot game: a suit of wood and leaves from Drive, cut into the pieces that move apart (chest, two
shoulders, skirt), fitted to the body he wears (art/people/penn.glb, at rest) and brought into the game's dusk.

blender --background --python native-godot/tools/bosses/bram.py -- <Meshy_AI_Forest_Guardian_Armor.glb> <penn.glb> <out dir> [picture.png]
"""
import bpy, bmesh, math, os, sys
import numpy as np
from mathutils import Matrix, Vector

SRC, BODY, OUT, *SHOT = sys.argv[sys.argv.index("--") + 1:]
BIG = Vector((1.13, 1.42, 1.2))  # wider front to back than it was made: there is a man in it
UP = 1.075
TRIS = {"chest": 2600, "shoulder_l": 1100, "shoulder_r": 1100, "skirt": 2200}

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=SRC)
ob = [o for o in bpy.data.objects if o.type == "MESH"][0]
ob.data.transform(ob.matrix_world); ob.parent = None; ob.matrix_world = Matrix()
shader = next(n for n in ob.data.materials[0].node_tree.nodes if n.type == "BSDF_PRINCIPLED")
node = shader.inputs["Base Color"].links[0].from_node
while node.type != "TEX_IMAGE": node = next(i for i in node.inputs if i.links).links[0].from_node
img = node.image; w, h = img.size; k = max(1, w // 1024)
p = np.empty(w * h * 4, np.float32); img.pixels.foreach_get(p); p = p.reshape(h, w, 4)[:h // k * k, :w // k * k].reshape(h // k, k, w // k, k, 4).mean((1, 3))
grey = (p[..., :3] @ np.array([.3, .59, .11], np.float32))[..., None]
leaf = np.clip((p[..., 1:2] - p[..., 0:1]) * 8, 0, 1)
bark = (grey + (p[..., :3] - grey) * .34) * np.array([.62, .55, .48], np.float32)
moss = (grey + (p[..., :3] - grey) * .4) * np.array([.74, .66, .42], np.float32)
p[..., :3] = np.clip(bark * (1 - leaf) + moss * leaf, 0, 1); p[..., 3] = 1
coat = bpy.data.images.new("coat", w // k, h // k); coat.pixels.foreach_set(p.astype(np.float32).ravel())
coat.filepath_raw = f"{OUT}/bram_bark_coat.png"; coat.file_format = "PNG"; coat.save()
mat = bpy.data.materials.new("bark"); mat.use_nodes = True
t = mat.node_tree.nodes.new("ShaderNodeTexImage"); t.image = coat; mat.node_tree.links.new(t.outputs[0], mat.node_tree.nodes["Principled BSDF"].inputs["Base Color"])

bm = bmesh.new(); bm.from_mesh(ob.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
of, seen = {}, set()
for v in bm.verts:
    if v in seen: continue
    part, todo = [], [v]; seen.add(v)
    while todo:
        q = todo.pop(); part.append(q)
        for e in q.link_edges:
            o = e.other_vert(q)
            if o not in seen: seen.add(o); todo.append(o)
    mid = sum((q.co for q in part), Vector()) / len(part)
    name = "shoulder_l" if mid.x > .24 else "shoulder_r" if mid.x < -.24 else "skirt" if mid.z < -.03 else "chest"
    for q in part: of[q.index] = name
bm.to_mesh(ob.data); bm.free()

made = []
for name, most in TRIS.items():
    me = ob.data.copy(); o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
    bm = bmesh.new(); bm.from_mesh(me); bm.verts.ensure_lookup_table()
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if of[v.index] != name], context="VERTS"); bm.to_mesh(me); bm.free()
    have = sum(len(f.vertices) - 2 for f in me.polygons)
    if have > most:
        bpy.context.view_layer.objects.active = o; m = o.modifiers.new("fewer", "DECIMATE"); m.ratio = most / have; bpy.ops.object.modifier_apply(modifier=m.name)
    o.data.transform(Matrix.Translation((0, 0.02, UP)) @ Matrix.Diagonal((*BIG, 1)))
    if name.startswith("shoulder"):  # hung from the arm, which stands a little out from the side
        s = 1 if name.endswith("l") else -1; at = Vector((s * .335, .02, 1.42))
        o.data.transform(Matrix.Translation((-s * .075, 0, .0)) @ Matrix.Translation(at) @ Matrix.Rotation(-s * .32, 4, "Y") @ Matrix.Translation(-at))
    o.data.materials.clear(); o.data.materials.append(mat); made.append(o)
    print("BRAM", name, "tris", sum(len(f.vertices) - 2 for f in o.data.polygons), "size", [round(v, 2) for v in o.dimensions])
bpy.data.objects.remove(ob)
bpy.ops.object.select_all(action="DESELECT")
for o in made: o.select_set(True)
bpy.ops.export_scene.gltf(filepath=f"{OUT}/bram_bark.glb", export_format="GLB", export_yup=True, use_selection=True, export_materials="NONE", export_animations=False)

if SHOT:
    old = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=BODY); skin = bpy.data.materials.new("skin"); skin.use_nodes = True
    t = skin.node_tree.nodes.new("ShaderNodeTexImage"); t.image = bpy.data.images.load(BODY.replace(".glb", "_coat.webp")); skin.node_tree.links.new(t.outputs[0], skin.node_tree.nodes["Principled BSDF"].inputs["Base Color"])
    for o in set(bpy.data.objects) - old:
        if o.type == "MESH": o.data.materials.clear(); o.data.materials.append(skin)
        if o.type == "ARMATURE":
            o.data.pose_position = "REST"
            for b in o.data.bones: print("BONE", b.name, [round(c, 2) for c in o.matrix_world @ b.head_local])
    sc = bpy.context.scene; sc.render.engine = "CYCLES"; sc.cycles.samples = 16; sc.world = bpy.data.worlds.new("w"); sc.world.use_nodes = True
    bg = [x for x in sc.world.node_tree.nodes if x.type == "BACKGROUND"][0]; bg.inputs[0].default_value = (1, 1, 1, 1); bg.inputs[1].default_value = 1.3
    sc.view_settings.view_transform = "Standard"; sc.render.resolution_x = 500; sc.render.resolution_y = 620
    cam = bpy.data.objects.new("c", bpy.data.cameras.new("c")); sc.collection.objects.link(cam); sc.camera = cam; cam.data.type = "ORTHO"; cam.data.ortho_scale = 2.0
    for i, a in enumerate((0, 60, 180)):
        cam.location = (8 * math.sin(math.radians(a)), -8 * math.cos(math.radians(a)), .9); cam.rotation_euler = (math.pi / 2, 0, math.radians(a))
        sc.render.filepath = SHOT[0].replace(".png", f"_{i}.png"); bpy.ops.render.render(write_still=True)
