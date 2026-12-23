"""A painted tin toy soldier, lost on the road (Hearthfen's side lead, src/game/world/toy-find.ts). Own work, CC0.
Run: blender --background --python scripts/model-toy-soldier.py -- public/models/over_prop_toysoldier_a.glb
One mesh, one material, colour in the vertices. It is modelled standing and exported lying on its back."""
import bpy, math, sys
from mathutils import Matrix

out = sys.argv[sys.argv.index("--") + 1]
bpy.ops.wm.read_factory_settings(use_empty=True)
mat = bpy.data.materials.new("tin")
mat.use_nodes = True
bsdf = mat.node_tree.nodes["Principled BSDF"]
bsdf.inputs["Roughness"].default_value = 0.55
bsdf.inputs["Metallic"].default_value = 0.15
attr = mat.node_tree.nodes.new("ShaderNodeVertexColor")
attr.layer_name = "Color"
mat.node_tree.links.new(attr.outputs["Color"], bsdf.inputs["Base Color"])
parts = []

def paint(ob, rgb):
    col = ob.data.color_attributes.new("Color", "FLOAT_COLOR", "CORNER")
    for d in col.data:
        d.color = (*rgb, 1)
    ob.data.materials.append(mat)
    parts.append(ob)

def box(size, at, rgb):
    bpy.ops.mesh.primitive_cube_add(size=1, location=at)
    ob = bpy.context.object
    ob.scale = size
    paint(ob, rgb)

def cyl(r, depth, at, rgb, verts=8, r2=None):
    bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=r, radius2=r if r2 is None else r2, depth=depth, location=at)
    paint(bpy.context.object, rgb)

RED, BLUE, BLACK, GOLD, SKIN, WOOD, TIN = (0.42, 0.03, 0.02), (0.03, 0.06, 0.2), (0.015, 0.013, 0.012), (0.75, 0.45, 0.07), (0.62, 0.36, 0.22), (0.14, 0.07, 0.03), (0.36, 0.38, 0.4)
cyl(0.13, 0.03, (0, 0, 0.015), (0.05, 0.14, 0.05), 10)                     # the little green stand
for x in (-0.045, 0.045):
    box((0.06, 0.075, 0.03), (x, -0.008, 0.045), BLACK)                    # boots
    box((0.055, 0.06, 0.15), (x, 0, 0.135), BLUE)                          # legs
box((0.17, 0.095, 0.16), (0, 0, 0.29), RED)                                 # coat
box((0.176, 0.1, 0.025), (0, 0, 0.225), GOLD)                               # belt
for z in (0.265, 0.305, 0.345):
    box((0.022, 0.012, 0.018), (0, -0.052, z), GOLD)                        # buttons
for x in (-0.11, 0.11):
    box((0.045, 0.055, 0.15), (x, 0, 0.285), RED)                           # arms
    box((0.04, 0.045, 0.035), (x, 0, 0.19), SKIN)                           # hands
    box((0.06, 0.075, 0.022), (x, 0, 0.372), GOLD)                          # epaulettes
cyl(0.055, 0.08, (0, 0, 0.41), SKIN)                                        # head
for x in (-0.02, 0.02):
    box((0.012, 0.008, 0.012), (x, -0.055, 0.42), BLACK)                    # eyes
cyl(0.062, 0.1, (0, 0, 0.5), BLACK, 10)                                     # shako
cyl(0.068, 0.014, (0, 0, 0.452), GOLD, 10)
cyl(0.02, 0.05, (0, -0.02, 0.575), RED, 6, 0.004)                           # plume
box((0.026, 0.026, 0.3), (0.14, -0.03, 0.3), WOOD)                          # musket
box((0.012, 0.012, 0.13), (0.155, -0.03, 0.51), TIN)                        # bayonet, knocked askew
parts[-1].rotation_euler.y = 0.35

bpy.ops.object.select_all(action="DESELECT")
for p in parts:
    p.select_set(True)
bpy.context.view_layer.objects.active = parts[0]
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
bpy.ops.object.join()
ob = bpy.context.object
ob.data.transform(Matrix.Rotation(-math.pi / 2, 4, "X"))                    # onto its back
ob.data.transform(Matrix.Translation((0, 0, -min(v.co.z for v in ob.data.vertices))))
ob.name = "toy_soldier"
ob.data.calc_loop_triangles()
print("TRIS", len(ob.data.loop_triangles))
bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", export_yup=True, export_apply=True)
