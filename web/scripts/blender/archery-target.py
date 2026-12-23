# The homestead archery target from the CC0 "Archery Butt" (3dassets.dev): blue ring and bare middle become Painted Dusk red
# and antique gold, colours warmed, everything else as it came. Input is the original decoded to plain glTF.
#   blender -b --factory-startup -P scripts/blender/archery-target.py -- <plain.glb> <out.glb>
import math
import sys
import bpy

src, out = sys.argv[sys.argv.index("--") + 1:][:2]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
COLOUR = {"timber": (0.216, 0.085, 0.033), "straw": (0.45, 0.28, 0.085), "canvas": (0.66, 0.56, 0.38), "cloth": (0.27, 0.035, 0.02)}
for m in bpy.data.materials:
    if m.name in COLOUR:
        m.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (*COLOUR[m.name], 1)
gold = bpy.data.materials.new("gold")
gold.use_nodes = True
gold.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.75, 0.42, 0.07, 1)
# glTF +z is Blender -y: a shallow boss over the hole in the middle of the face
bpy.ops.mesh.primitive_cone_add(vertices=16, radius1=0.1, radius2=0.085, depth=0.03, location=(0, -0.412, 1.32), rotation=(math.pi / 2, 0, 0))
bpy.context.object.name = "gold"
bpy.context.object.data.materials.append(gold)
for o in [o for o in bpy.data.objects if o.type == "MESH"]:
    o.select_set(True)
bpy.ops.object.parent_clear(type="CLEAR_KEEP_TRANSFORM")
for o in [o for o in bpy.data.objects if o.type != "MESH"]:
    bpy.data.objects.remove(o)
bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", export_texcoords=False, export_animations=False)
