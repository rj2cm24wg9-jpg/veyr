import bpy, mathutils
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath="/tmp/npc02/archer.glb")
arm = [o for o in bpy.data.objects if o.type == "ARMATURE"][0]
print("ARM", arm.name, tuple(arm.scale), tuple(arm.rotation_euler))
for a in bpy.data.actions: print("ACT", a.name, tuple(a.frame_range))
for b in arm.data.bones:
    if b.name.startswith("mixamorig"):
        m = arm.matrix_world @ b.matrix_local
        print("BONE", b.name, "head", tuple(round(v,3) for v in (arm.matrix_world @ b.head_local)), "y-axis", tuple(round(v,2) for v in m.to_3x3().col[1].normalized()), "x-axis", tuple(round(v,2) for v in m.to_3x3().col[0].normalized()))
print("FPS", bpy.context.scene.render.fps)
