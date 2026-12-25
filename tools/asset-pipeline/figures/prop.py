"""A still thing without bones (a helm) is made ready for pack.mjs: its stand cut away, set on its lowest point, sized, and how open each point lies.

blender --background --python tools/asset-pipeline/figures/prop.py -- <figures.json> <name,name> <raw dir> <stage dir>
"""
import bmesh, bpy, json, os, sys
import numpy as np
from mathutils import Matrix
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from figure import coat, crumbs, shade, within


def lining(me, strips, S=512):
    """Closes a thing from inside: a strip of plate `tall` metres high along `path` (left to right as one faces it, metres of the
    finished thing), on a corner of the coat that nothing else uses, so that `spots` can paint it alone."""
    bm = bmesh.new(); bm.from_mesh(me); uv = bm.loops.layers.uv.active
    for strip in strips:
        held = np.zeros((S, S), bool)
        for f in bm.faces:
            q = np.array([l[uv].uv for l in f.loops]) * S; a = np.clip(np.floor(q.min(0)).astype(int) - 1, 0, S); b = np.clip(np.ceil(q.max(0)).astype(int) + 2, 0, S); held[a[1]:b[1], a[0]:b[0]] = True
        sums = np.pad(held.astype(int).cumsum(0).cumsum(1), ((1, 0), (1, 0)))
        for w in range(96, 11, -4):
            free = np.argwhere(sums[w:, w:] - sums[:-w, w:] - sums[w:, :-w] + sums[:-w, :-w] == 0)
            if len(free): break
        else: raise SystemExit("no room on the coat for the lining")
        v0, u0 = free[0]; path = np.array(strip["path"], float); run = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))]); run /= run[-1]; rows = strip.get("rows", 3); C = []
        for r in range(rows + 1): C.append([bm.verts.new((*p[:2], p[2] + strip["tall"] * (r / rows - .5))) for p in path])
        for r in range(rows):
            for i in range(len(path) - 1):
                f = bm.faces.new((C[r][i], C[r][i + 1], C[r + 1][i + 1], C[r + 1][i])); f.smooth = True
                for l, (a, b) in zip(f.loops, ((i, r), (i + 1, r), (i + 1, r + 1), (i, r + 1))): l[uv].uv = ((u0 + 2 + run[a] * (w - 4)) / S, (v0 + 2 + b / rows * (w - 4)) / S)
        print("LINING", w, "of", S, flush=True)
    bm.to_mesh(me); bm.free()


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
    if spec.get("lining"): lining(me, spec["lining"])
    o.name = name; shade(o, reach=.15); P = np.array([v.co for v in me.vertices])
    bpy.ops.export_scene.gltf(filepath=f"{stage}/{name}.glb", export_format="GLB", export_yup=True, export_animations=False, export_materials="NONE", export_texcoords=True, export_normals=True, export_attributes=True)
    me.calc_loop_triangles(); print("FIGURE", name, len(me.loop_triangles), "triangles", "box", P.min(0).round(3).tolist(), P.max(0).round(3).tolist(), flush=True)


if __name__ == "__main__":
    spec_file, only, raw, stage = sys.argv[sys.argv.index("--") + 1:][:4]; specs = json.load(open(spec_file)); os.makedirs(stage, exist_ok=True)
    for name in only.split(","): make(name, specs[name], raw, stage)
