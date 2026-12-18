"""Headless Blender: build or convert a model and write a game-ready GLB.

  blender --background --python export_glb.py -- --out <file.glb> [--in <model.glb|.fbx|.obj>]
                                                 [--decimate 0.5] [--scale 1.0]

Without --in it writes a 1 m test cube (the toolchain self-test). With --in it imports the model,
optionally decimates and scales it, puts the lowest point on y=0 (the asset gate's pivot rule),
applies transforms and exports. It prints one JSON line: {"out", "objects", "triangles"}.
"""
import json
import sys

import bpy


def arg(name, default=None):
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    return argv[argv.index(name) + 1] if name in argv else default


out, src = arg("--out"), arg("--in")
if not out:
    sys.exit("usage: blender --background --python export_glb.py -- --out file.glb [--in model]")

bpy.ops.wm.read_factory_settings(use_empty=True)
if src is None:
    bpy.ops.mesh.primitive_cube_add(size=1.0)
    bpy.context.object.name = "selftest_cube"
elif src.lower().endswith((".glb", ".gltf")):
    bpy.ops.import_scene.gltf(filepath=src)
elif src.lower().endswith(".fbx"):
    bpy.ops.import_scene.fbx(filepath=src)
elif src.lower().endswith(".obj"):
    bpy.ops.wm.obj_import(filepath=src)
else:
    sys.exit("unsupported input: " + src)

meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
ratio, scale = float(arg("--decimate", "1")), float(arg("--scale", "1"))
skinned = any(m.type == "ARMATURE" for o in meshes for m in o.modifiers)
for o in meshes:
    bpy.context.view_layer.objects.active = o
    if o.data.users > 1:  # instanced meshes share data; a modifier can only be applied to a single-user copy
        o.data = o.data.copy()
    if ratio < 1:
        mod = o.modifiers.new("decimate", "DECIMATE")
        mod.ratio = ratio
        bpy.ops.object.modifier_apply(modifier=mod.name)
    if scale != 1 and not skinned:
        o.scale = [s * scale for s in o.scale]

# unskinned models stand on the ground: lowest vertex at z=0 in Blender, which is y=0 in glTF
if meshes and not skinned:
    bpy.context.view_layer.update()
    low = min((o.matrix_world @ v.co).z for o in meshes for v in o.data.vertices)
    for o in meshes:
        if o.parent is None:
            o.location.z -= low
    bpy.ops.object.select_all(action="DESELECT")
    for o in meshes:
        o.select_set(True)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

tris = sum(len(p.vertices) - 2 for o in meshes for p in o.data.polygons)
bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", export_apply=True, export_yup=True)
print(json.dumps({"out": out, "objects": len(meshes), "triangles": tris}))
