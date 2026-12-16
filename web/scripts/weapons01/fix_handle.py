# Blender 5.3: straighten a held weapon so its grip runs up +Z (glTF +Y) through the origin, foot at 0.
# Usage: blender -b -P fix_handle.py -- src.glb dst.glb [grip_z0 grip_z1]  (the grip band to fit the axis to, metres)
# The source file is never overwritten. Geometry and UVs only; the KTX2 texture is re-attached byte-for-byte afterwards (Blender cannot read KTX2).
import bpy, sys, numpy as np
from mathutils import Matrix, Vector
args = sys.argv[sys.argv.index("--")+1:]
src, dst = args[:2]
z0, z1 = (float(args[2]), float(args[3])) if len(args) > 3 else (0.04, 0.32)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
o = [x for x in bpy.data.objects if x.type == "MESH"][0]
P = np.array([o.matrix_world @ v.co for v in o.data.vertices])
cs = []
for a in np.arange(z0, z1 - 0.039, 0.04):
    s = P[(P[:, 2] >= a) & (P[:, 2] < a + 0.04)]
    cs.append((s.min(0) + s.max(0)) / 2)
cs = np.array(cs); c = cs.mean(0)
ax = np.linalg.svd(cs - c)[2][0]; ax = ax if ax[2] > 0 else -ax
print("handle axis", ax.round(4), "tilt deg", round(float(np.degrees(np.arccos(ax[2]))), 2), "handle centre", c.round(4))
R = Vector(ax).rotation_difference(Vector((0, 0, 1))).to_matrix().to_4x4()
o.data.transform(R @ Matrix.Translation(-Vector(c)))
Q = np.array([v.co for v in o.data.vertices])
o.data.transform(Matrix.Translation((0, 0, -Q[:, 2].min())))
o.data.update()
Q = np.array([v.co for v in o.data.vertices])
print("after: min", Q.min(0).round(3), "max", Q.max(0).round(3), "tris", sum(len(p.vertices) - 2 for p in o.data.polygons))
for a in (z0, (z0 + z1) / 2, z1 - 0.04):
    s = Q[(Q[:, 2] >= a) & (Q[:, 2] < a + 0.04)]; print("  handle slice z=%.2f centre %s radius %.3f" % (a, ((s.min(0) + s.max(0)) / 2).round(3)[:2], (s.max(0) - s.min(0))[:2].max() / 2))
for m in o.data.materials:
    for n in [n for n in m.node_tree.nodes if n.type == "TEX_IMAGE"]: m.node_tree.nodes.remove(n)
for i in list(bpy.data.images): bpy.data.images.remove(i)
bpy.ops.export_scene.gltf(filepath=dst, export_format="GLB", export_apply=True, export_yup=True, export_normals=True, export_texcoords=True, export_materials="EXPORT")
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=dst)
r = [x for x in bpy.data.objects if x.type == "MESH"][0]
print("re-import: tris", sum(len(p.vertices) - 2 for p in r.data.polygons), "uv layers", len(r.data.uv_layers), "materials", [m.name for m in r.data.materials])
