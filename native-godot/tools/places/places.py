"""Makes the things that stand about in the quest places out of existing models: fewer triangles, metres, the foot of the thing at the
origin, colours brought into the game's dusk. Sources and licences: native-godot/data/models.json.

blender --background --python places.py -- <dir of source models> <out dir> [names]
Sources: fire_pit.glb, tent.glb, over_rock_boulder_namaqualand3_lod1.glb, over_prop_tinlid_a.glb and over_prop_honeyshelf_a.glb, their geometry uncompressed;
pictures that are not inside a model lie beside it as <model>_coat.png.
"""
import bpy, bmesh, math, os, sys
import numpy as np
from mathutils import Matrix, Vector

SRC, OUT, *ONLY = sys.argv[sys.argv.index("--") + 1:]
# source, triangles, size in metres (along which axis, z up), turn before measuring, picture size, saturation, power, light, tint
PLACES = {
    "fire": ("fire_pit", 2600, (2.3, 0), None, 512, .62, 1, .86, (1.04, .98, .94)),
    "hide": ("tent", 2600, (2.6, 0), None, 512, .8, 1, .82, (1.03, .97, .95)),
    "stone": ("over_rock_boulder_namaqualand3_lod1", 700, (1.0, 2), Matrix.Rotation(math.radians(-90), 4, "X"), 512, .3, .55, 1.15, (.98, .95, 1.06)),
    "lid": ("over_prop_tinlid_a", 0, (.399, 0), None, 0, 1, 1, 1, (1, 1, 1)),
    "skep": ("over_prop_honeyshelf_a", 0, (.72, 0), None, 0, 1, 1, 1, (1, 1, 1)),
}


def picture(img, path, size, sat, lift, light, tint):
    w, h = img.size
    p = np.empty(w * h * 4, np.float32); img.pixels.foreach_get(p); p = p.reshape(h, w, 4)
    k = max(1, w // size); p = p[:h // k * k, :w // k * k].reshape(h // k, k, w // k, k, 4).mean((1, 3))
    grey = p[..., :3] @ np.array([.3, .59, .11], np.float32)
    p[..., :3] = np.clip((grey[..., None] + (p[..., :3] - grey[..., None]) * sat).clip(0, 1) ** lift * light * np.array(tint, np.float32), 0, 1)
    p[..., 3] = 1
    new = bpy.data.images.new("coat", w // k, h // k)
    new.pixels.foreach_set(p.astype(np.float32).ravel()); new.filepath_raw = path; new.file_format = "PNG"; new.save()


for name, (src, tris, (long, axis), turn, size, sat, lift, light, tint) in PLACES.items():
    if ONLY and name not in ONLY: continue
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=f"{SRC}/{src}.glb")
    ob = [o for o in bpy.context.scene.objects if o.type == "MESH"][0]
    ob.data.transform(ob.matrix_world); ob.parent = None; ob.matrix_world = Matrix()
    if size:
        beside = f"{SRC}/{src}_coat.png"
        img = bpy.data.images.load(beside) if os.path.exists(beside) else None
        if not img:
            shader = next(n for n in ob.data.materials[0].node_tree.nodes if n.type == "BSDF_PRINCIPLED")
            node = shader.inputs["Base Color"].links[0].from_node
            while node.type != "TEX_IMAGE": node = next(i for i in node.inputs if i.links).links[0].from_node
            img = node.image
        picture(img, f"{OUT}/{name}_coat.png", size, sat, lift, light, tint)
    if turn: ob.data.transform(turn)
    bm = bmesh.new(); bm.from_mesh(ob.data)
    if name == "skep":  # the hive alone, off its shelf: every loose part whose middle is over its place on the board
        top = max(bm.verts, key=lambda v: v.co.z).co.copy(); bm.verts.ensure_lookup_table(); seen, away = set(), []
        for v in bm.verts:
            if v in seen: continue
            part, todo = [], [v]; seen.add(v)
            while todo:
                q = todo.pop(); part.append(q)
                for e in q.link_edges:
                    o = e.other_vert(q)
                    if o not in seen: seen.add(o); todo.append(o)
            box = [(min(q.co[i] for q in part), max(q.co[i] for q in part)) for i in range(3)]
            if box[0][1] - box[0][0] > .5 or abs(sum(box[0]) / 2 - top.x) > .19: away += part
        bmesh.ops.delete(bm, geom=away, context="VERTS")
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bm.to_mesh(ob.data); bm.free()
    have = sum(len(p.vertices) - 2 for p in ob.data.polygons)
    if tris and have > tris:
        bpy.context.view_layer.objects.active = ob
        m = ob.modifiers.new("fewer", "DECIMATE"); m.ratio = tris / have
        bpy.ops.object.modifier_apply(modifier=m.name)
    lo, hi = (Vector([f(v.co[i] for v in ob.data.vertices) for i in range(3)]) for f in (min, max))
    ob.data.transform(Matrix.Scale(long / (hi - lo)[axis], 4) @ Matrix.Translation(-Vector(((lo.x + hi.x) / 2, (lo.y + hi.y) / 2, lo.z))))
    ob.data.materials.clear(); ob.data.update()
    bpy.ops.object.select_all(action="DESELECT"); ob.select_set(True)
    bpy.ops.export_scene.gltf(filepath=f"{OUT}/{name}.glb", export_format="GLB", export_yup=True, use_selection=True, export_materials="NONE",
        export_vertex_color="ACTIVE" if not size else "NONE", export_all_vertex_colors=False)
    print("PLACE", name, "tris", sum(len(p.vertices) - 2 for p in ob.data.polygons), "size", [round(v, 2) for v in ob.dimensions])
