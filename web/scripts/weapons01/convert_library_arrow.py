"""ARCHERY-02: the arrow a bow looses, from the asset library (Quaternius Medieval Weapons Pack, CC0).

Run: blender --background --python web/scripts/weapons01/convert_library_arrow.py -- <quaternius_arrow.glb> web/public/models

The source lies along Blender -Y with its steel head at the far end (-2.69) and its nock at the origin.
Out: one joined mesh, 0.75 m long, head tip at the origin pointing along glTF +Z (the way the hero faces at
yaw 0), shaft trailing back along -Z, lowest point on y = 0 (the asset gate's pivot rule). Colours kept.
"""
import sys
import bpy
from mathutils import Vector

src, out_dir = sys.argv[-2], sys.argv[-1]
LENGTH = 0.75

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
meshes = [o for o in bpy.data.objects if o.type == "MESH"]
for o in bpy.data.objects:
    o.select_set(o in meshes)
bpy.context.view_layer.objects.active = meshes[0]
bpy.ops.object.join()
ob = bpy.context.view_layer.objects.active
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

me = ob.data
ys = [v.co.y for v in me.vertices]
tip_y = min(ys)
s = LENGTH / (max(ys) - tip_y)
for v in me.vertices:
    v.co = (v.co - Vector((0, tip_y, 0))) * s  # tip at the origin, nock at +Y (Blender) = -Z (glTF)
zs = [v.co.z for v in me.vertices]
lo = min(zs)
for v in me.vertices:
    v.co.z -= lo  # Blender Z is glTF Y: lowest point on the ground plane
# tip at glTF +Z: Blender -Y is glTF +Z, and the shaft now runs along Blender +Y (glTF -Z)
ob.name = "shared_weapon_arrow_plain"
me.name = "shared_weapon_arrow_plain"
path = f"{out_dir}/shared_weapon_arrow_plain.glb"
bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=False, export_apply=True, export_yup=True)
me.calc_loop_triangles()
print(f"ARROW tris={len(me.loop_triangles)} length={LENGTH} -> {path}")
