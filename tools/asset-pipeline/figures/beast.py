"""An animal that comes with bones, clips and a coat of its own is made ready for pack.mjs: how open each point lies, and the spare bones left out.

blender --background --python tools/asset-pipeline/figures/beast.py -- <figures.json> <name,name> <raw dir> <stage dir>
"""
import bmesh, bpy, json, os, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from figure import shade
from rigged import load, one, only


def reshape(o, arm, spec):
    """`size`: bones made larger or smaller, {"Neck1": 1.2}, each skin point by its share of them. The bones themselves stay where they are."""
    want = spec.get("size", {}); idx = {g.index: g.name for g in o.vertex_groups}
    if not want: return
    at = {b: np.array(arm.matrix_world @ arm.data.bones[b].head_local) for b in want}; end = {b: np.array(arm.matrix_world @ arm.data.bones[b].tail_local) for b in want}
    for v in o.data.vertices:
        p = np.array(v.co); d = np.zeros(3)
        for g in v.groups:
            b = idx.get(g.group)
            if b in want: ab = end[b] - at[b]; t = min(1, max(0, (p - at[b]) @ ab / max(ab @ ab, 1e-9))); d += g.weight * (want[b] - 1) * (p - at[b] - t * ab)
        v.co = p + d


def drop(o, spec):
    """`above`: loose parts that reach over this height go (a hind has no antlers)."""
    if "above" not in spec: return
    bm = bmesh.new(); bm.from_mesh(o.data); key = {}; seat = [key.setdefault(tuple(round(c, 4) for c in v.co), len(key)) for v in bm.verts]; up = list(range(len(key)))
    def top(a):
        while up[a] != a: up[a] = up[up[a]]; a = up[a]
        return a
    for f in bm.faces:
        first = top(seat[f.verts[0].index])
        for v in f.verts[1:]: up[top(seat[v.index])] = first
    high = {}
    for v in bm.verts: q = top(seat[v.index]); high[q] = max(high.get(q, -9), v.co.z)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if high[top(seat[v.index])] > spec["above"]], context="VERTS"); bm.to_mesh(o.data); bm.free()


def make(name, spec, raw, stage):
    arm, parts = load(f"{raw}/{spec['src']}"); o = one(parts, arm) if len(parts) > 1 else parts[0]; drop(o, spec); reshape(o, arm, spec); used = {g.name for g in o.vertex_groups}; clips = spec.get("clips")
    arm.data.pose_position = "REST"; bpy.context.view_layer.update(); shade(o, reach=.5); arm.data.pose_position = "POSE"; o.data.materials.clear(); o.name = name
    for t in list(arm.animation_data.nla_tracks):
        if clips and t.name not in clips: arm.animation_data.nla_tracks.remove(t)
    only(arm); bpy.ops.object.mode_set(mode="EDIT"); E = arm.data.edit_bones
    while True:  # a socket nothing hangs in
        idle = [b for b in E if not b.children and b.name not in used]
        if not idle: break
        for b in idle: E.remove(b)
    bpy.ops.object.mode_set(mode="OBJECT"); only(arm, o)
    bpy.ops.export_scene.gltf(filepath=f"{stage}/{name}.glb", export_format="GLB", use_selection=True, export_yup=True, export_animations=True, export_animation_mode="NLA_TRACKS", export_materials="NONE", export_texcoords=True, export_normals=True, export_attributes=True, export_force_sampling=True, export_frame_step=2, export_optimize_animation_size=True)
    print("FIGURE", name, len(o.data.polygons), "faces", len(arm.data.bones), "bones", [t.name for t in arm.animation_data.nla_tracks], flush=True)


if __name__ == "__main__":
    spec_file, only_these, raw, stage = sys.argv[sys.argv.index("--") + 1:][:4]; specs = json.load(open(spec_file)); os.makedirs(stage, exist_ok=True)
    for name in only_these.split(","): make(name, specs[name], raw, stage)
