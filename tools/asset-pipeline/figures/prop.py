"""A still thing without bones (a helm) is made ready for pack.mjs: its stand cut away, set on its lowest point, sized, and how open each point lies.

blender --background --python tools/asset-pipeline/figures/prop.py -- <figures.json> <name,name> <raw dir> <stage dir>
"""
import bmesh, bpy, json, os, sys
import numpy as np
from mathutils import Matrix
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from figure import coat, crumbs, shade, within


def make(name, spec, raw, stage):
    bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=f"{raw}/{spec['src']}"); bpy.context.view_layer.update()
    o = max((o for o in bpy.data.objects if o.type == "MESH"), key=lambda o: len(o.data.vertices)); me = o.data
    me.transform(o.matrix_world); o.parent = None; o.matrix_world = Matrix(); coat(me); me.materials.clear()
    for x in [x for x in bpy.data.objects if x is not o]: bpy.data.objects.remove(x)
    if me.has_custom_normals: bpy.context.view_layer.objects.active = o; bpy.ops.mesh.customdata_custom_splitnormals_clear()
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5); low = min(v.co.z for v in bm.verts)
    for v in bm.verts: v.co.z -= low
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if any(within(d, np.array(f.calc_center_median())[None])[0] for d in spec.get("drop", []))], context="FACES")
    crumbs(bm, spec.get("crumbs", 40)); low = min(v.co.z for v in bm.verts); edge = float(np.cos(np.radians(spec.get("crease", 50))))
    for f in bm.faces: f.smooth = True
    for e in bm.edges: e.smooth = len(e.link_faces) == 2 and e.link_faces[0].normal.dot(e.link_faces[1].normal) > edge
    bm.to_mesh(me); bm.free(); me.transform(Matrix.Scale(spec["scale"], 4) @ Matrix.Translation((0, 0, -low)))
    o.name = name; shade(o, reach=.15); P = np.array([v.co for v in me.vertices])
    bpy.ops.export_scene.gltf(filepath=f"{stage}/{name}.glb", export_format="GLB", export_yup=True, export_animations=False, export_materials="NONE", export_texcoords=True, export_normals=True, export_attributes=True)
    me.calc_loop_triangles(); print("FIGURE", name, len(me.loop_triangles), "triangles", "box", P.min(0).round(3).tolist(), P.max(0).round(3).tolist(), flush=True)


if __name__ == "__main__":
    spec_file, only, raw, stage = sys.argv[sys.argv.index("--") + 1:][:4]; specs = json.load(open(spec_file)); os.makedirs(stage, exist_ok=True)
    for name in only.split(","): make(name, specs[name], raw, stage)
