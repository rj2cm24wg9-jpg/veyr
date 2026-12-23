# The sharpening wheel on the homestead bench, from the KayKit "grindstone" (CC0): its atlas colours become flat Painted Dusk
# materials, and it is sized to sit on the bench top. `frame` is in the bench's space; `wheel` stands on the ground, as the
# asset gate wants, and the game lowers it to turn about its own middle.
#   blender -b --factory-startup -P scripts/blender/bench-wheel.py -- <plain.glb> <out.glb>
import math
import sys
import bpy
from mathutils import Matrix

src, out = sys.argv[sys.argv.index("--") + 1:][:2]
SCALE, AT_X, TOP, AXLE = 0.38, 0.34, 1.005, 0.8
RADIUS = 0.75 * SCALE
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
COLOUR = {"timber": (0.216, 0.085, 0.033), "oak": (0.58, 0.285, 0.088), "iron": (0.06, 0.074, 0.08), "stone": (0.3, 0.27, 0.215), "rim": (0.42, 0.385, 0.31)}
mats = {}
for n, c in COLOUR.items():
    m = bpy.data.materials.new(n)
    m.use_nodes = True
    m.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (*c, 1)
    mats[n] = m
objs = {o.name: o for o in bpy.data.objects if o.type == "MESH"}
for name, o in objs.items():
    me, wheel = o.data, "wheel" in o.name
    img = next(n.image for n in me.materials[0].node_tree.nodes if n.type == "TEX_IMAGE")
    w, h = img.size
    px = img.pixels[:]
    picks = []
    for p in me.polygons:
        uv = [me.uv_layers[0].data[i].uv for i in p.loop_indices]
        u, v = sum(x[0] for x in uv) / len(uv) % 1, sum(x[1] for x in uv) / len(uv) % 1
        i = (int(v * h) * w + int(u * w)) * 4
        r, g, b = px[i:i + 3]
        picks.append("oak" if r > b * 1.15 and g > 0.5 else "timber" if r > b * 1.15 else "iron" if not wheel or (r + g + b) / 3 < 0.38 else "rim" if p.normal.x ** 2 < 0.2 else "stone")
    me.materials.clear()
    names = sorted(set(picks))
    for n in names:
        me.materials.append(mats[n])
    for p, n in zip(me.polygons, picks):
        p.material_index = names.index(n)
    world = o.matrix_world.copy()
    o.parent = None
    turn = Matrix.Rotation(-math.pi / 2, 4, "Z") @ Matrix.Scale(SCALE, 4)
    o.matrix_world = Matrix.Identity(4)
    me.transform((Matrix.Translation((0, 0, RADIUS)) @ turn @ Matrix.Translation((0, 0, -AXLE)) if wheel else Matrix.Translation((AT_X, 0, TOP)) @ turn) @ world)
    o.name = me.name = "wheel" if wheel else "frame"
for o in list(bpy.data.objects):
    if o.type != "MESH":
        bpy.data.objects.remove(o)
bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", export_texcoords=False, export_animations=False)
