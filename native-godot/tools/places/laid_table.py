"""The miner's wife's table, laid for two: three models from Drive on one picture, so that the table, the bowl that stays and the
stool are one draw, and the bowl she takes away is another. The abbey table loses its middle and stands table-high; each is
rebuilt with few triangles and its colours are baked across from the full model. Sources and licences: data/models.json.

blender --background --python laid_table.py -- <dir with table.glb, stool.glb, bowl.glb> <out dir>
Writes laid_table.glb, bowl.glb and laid_table_coat.png. Origin: the ground under the middle of the table, her side at -z.
"""
import bpy, bmesh, sys
import numpy as np
from mathutils import Matrix, Vector

SRC, OUT = sys.argv[sys.argv.index("--") + 1:]
TOP = .79  # the table's top; the live game's (web/src/game/world/second-bell.ts, secondBellSet), like the places below
LONG, DEEP = 1.25, .70
# triangles, saturation, power, light, tint; how much of the picture for its size
LOOKS = {
    "table": (1100, .55, 1.0, .62, (1.0, .93, .88), 1.0),
    "stool": (1050, .85, .85, .95, (1.0, .96, .94), 1.3),
    "bowl": (420, .72, 1.05, .74, (1.0, .92, .84), 1.9),
}


def grade(img, sat, lift, light, tint):
    w, h = img.size
    p = np.empty(w * h * 4, np.float32); img.pixels.foreach_get(p); p = p.reshape(-1, 4)
    grey = p[:, :3] @ np.array([.3, .59, .11], np.float32)
    p[:, :3] = np.clip((grey[:, None] + (p[:, :3] - grey[:, None]) * sat).clip(0, 1) ** lift * light * np.array(tint, np.float32), 0, 1)
    img.pixels.foreach_set(p.ravel()); img.update()


def box(ob):
    v = np.array([p.co[:] for p in ob.data.vertices])
    return Vector(v.min(0)), Vector(v.max(0))


def tris(ob):
    return sum(len(p.vertices) - 2 for p in ob.data.polygons)


bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
full, few = {}, {}
for name, (count, sat, lift, light, tint, _) in LOOKS.items():
    old = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=f"{SRC}/{name}.glb")
    ob = [o for o in set(bpy.data.objects) - old if o.type == "MESH"][0]
    ob.data.transform(ob.matrix_world); ob.parent = None; ob.matrix_world = Matrix()
    shader = next(n for n in ob.data.materials[0].node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    node = shader.inputs["Base Color"].links[0].from_node
    while node.type != "TEX_IMAGE": node = next(i for i in node.inputs if i.links).links[0].from_node
    grade(node.image, sat, lift, light, tint)
    shader.inputs["Metallic"].default_value = 0
    for l in list(shader.inputs["Metallic"].links): ob.data.materials[0].node_tree.links.remove(l)
    lo, hi = box(ob); mid = (lo + hi) / 2
    ob.data.transform(Matrix.Translation((-mid.x, -mid.y, -lo.z)))
    if name == "table":
        k = TOP / (hi.z - lo.z)
        ob.data.transform(Matrix.Diagonal((k, DEEP / (hi.y - lo.y), k, 1)))
        half = (hi.x - lo.x) * k / 2
        ends = []
        for side in (-1, 1):
            bm = bmesh.new(); bm.from_mesh(ob.data)
            at = side * (half - LONG / 2)
            bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(at, 0, 0), plane_no=(-side, 0, 0), clear_outer=True)
            bmesh.ops.translate(bm, verts=bm.verts, vec=(-at, 0, 0)); ends.append(bm)
        other = bpy.data.meshes.new("other"); ends[1].to_mesh(other); ends[0].from_mesh(other); ends[0].to_mesh(ob.data)
    elif name == "stool":
        ob.data.transform(Matrix.Scale(.475 / (hi.z - lo.z), 4))
    else:  # as wide over the rim as the live bowl, and nearly as shallow; its spoon lies to her right
        rim = max(v.co.y for v in ob.data.vertices) - min(v.co.y for v in ob.data.vertices)
        ob.data.transform(Matrix.Diagonal((.40 / rim, .40 / rim, .30 / rim, 1)))
    ob.data.update()
    low = ob.copy(); low.data = ob.data.copy(); scene.collection.objects.link(low)
    bm = bmesh.new(); bm.from_mesh(low.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=2e-4); bm.to_mesh(low.data); bm.free()
    bpy.context.view_layer.objects.active = low
    if name == "stool":  # its cracks would tear so few triangles: a whole skin round it, and the cracks come across as colour
        m = low.modifiers.new("skin", "REMESH"); m.mode = "VOXEL"; m.voxel_size = .009
        bpy.ops.object.modifier_apply(modifier=m.name)
    m = low.modifiers.new("fewer", "DECIMATE"); m.ratio = min(1, count / tris(low))
    bpy.ops.object.modifier_apply(modifier=m.name)
    full[name], few[name] = ob, low

# ------------------------------------------------------------------ one picture for all three
sheet = bpy.data.images.new("coat", 1024, 1024)
paint = bpy.data.materials.new("coat"); paint.use_nodes = True
into = paint.node_tree.nodes.new("ShaderNodeTexImage"); into.image = sheet; paint.node_tree.nodes.active = into
for name, low in few.items():
    low.data.materials.clear(); low.data.materials.append(paint)
    while low.data.uv_layers: low.data.uv_layers.remove(low.data.uv_layers[0])
    low.data.uv_layers.new(name="UVMap")
bpy.ops.object.select_all(action="DESELECT")
for low in few.values(): low.select_set(True)
bpy.context.view_layer.objects.active = few["table"]
bpy.ops.object.mode_set(mode="EDIT"); bpy.ops.mesh.select_all(action="SELECT")
bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=.004); bpy.ops.uv.average_islands_scale()
bpy.ops.object.mode_set(mode="OBJECT")
for name, low in few.items():
    for uv in low.data.uv_layers[0].data: uv.uv *= LOOKS[name][5]
bpy.ops.object.mode_set(mode="EDIT"); bpy.ops.mesh.select_all(action="SELECT")
bpy.ops.uv.select_all(action="SELECT"); bpy.ops.uv.pack_islands(margin=.004, rotate=True)
bpy.ops.object.mode_set(mode="OBJECT")

scene.render.engine = "CYCLES"; scene.cycles.samples = 16; scene.render.bake.margin = 8
layers = {}
for kind in ("DIFFUSE", "AO"):
    for i, (name, low) in enumerate(few.items()):
        for ob in [*full.values(), *few.values()]: ob.hide_render = ob not in (full[name], low); ob.select_set(ob in (full[name], low))
        bpy.context.view_layer.objects.active = low
        more = {"pass_filter": {"COLOR"}} if kind == "DIFFUSE" else {}
        bpy.ops.object.bake(type=kind, use_selected_to_active=True, cage_extrusion=.012, max_ray_distance=.04, use_clear=i == 0, margin=8, **more)
    p = np.empty(1024 * 1024 * 4, np.float32); sheet.pixels.foreach_get(p); layers[kind] = p.reshape(1024, 1024, 4).copy()
coat = layers["DIFFUSE"]; coat[..., :3] *= .45 + .55 * layers["AO"][..., :1]; coat[..., 3] = 1
sheet.pixels.foreach_set(coat.ravel()); sheet.filepath_raw = f"{OUT}/laid_table_coat.png"; sheet.file_format = "PNG"; sheet.save()

# ------------------------------------------------------------------ laid as the live game lays it; in Blender the web's z is -y
def lay(name, x, y, z, turn=0.0):
    low = few[name].copy(); low.data = few[name].data.copy(); scene.collection.objects.link(low)
    low.data.transform(Matrix.Translation((x, -z, y)) @ Matrix.Rotation(turn, 4, "Z")); return low


def ship(name, obs):
    bpy.ops.object.select_all(action="DESELECT")
    for ob in obs: ob.select_set(True); ob.data.materials.clear()
    bpy.context.view_layer.objects.active = obs[0]
    if len(obs) > 1: bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active; ob.name = ob.data.name = name; ob.data.validate()
    bpy.ops.export_scene.gltf(filepath=f"{OUT}/{name}.glb", export_format="GLB", export_yup=True, use_selection=True, export_materials="NONE", export_vertex_color="NONE")
    print("PLACE", name, "tris", tris(ob), "size", [round(v, 2) for v in ob.dimensions])


ship("laid_table", [lay("table", 0, 0, 0), lay("stool", .02, 0, .72, .4), lay("bowl", -.23, .80, -.04, 2.6)])
ship("bowl", [lay("bowl", 0, 0, 0)])
