"""Every person as plain arrays: blender -b -P extract_bodies.py -- OUT.npz
Same vertex order for all (the MakeHuman base mesh), so a garment fitted to one can be carried to the others."""
import bpy, json, os, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from bl_ext.user_default.mpfb.services import HumanService, TargetService
from people_lib import quiet, target_files

quiet()
out = sys.argv[sys.argv.index("--") + 1]
people = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "people.json")))
data = {}
for pid, spec in people.items():
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o)
    macro = TargetService.get_default_macro_info_dict()
    macro.update({k: v for k, v in spec["macro"].items() if k != "race"}); macro["race"] = dict(spec["macro"]["race"])
    base = HumanService.create_human(mask_helpers=True, detailed_helpers=True, extra_vertex_groups=True, feet_on_ground=True, scale=0.1, macro_detail_dict=macro)
    for t, w in spec["targets"].items():
        for f in target_files(t):
            TargetService.load_target(base, f, weight=w)
    rig = HumanService.add_builtin_rig(base, "mixamo")
    n = len(base.data.vertices)
    kb = base.data.shape_keys.key_blocks
    ref = np.empty(n * 3, np.float32); kb[0].data.foreach_get("co", ref)
    co = ref.astype(np.float64).copy()
    for k in kb[1:]:
        if k.value and not k.mute:
            c = np.empty(n * 3, np.float32); k.data.foreach_get("co", c); co += (c - ref) * k.value
    co = co.reshape(-1, 3)
    gi = {g.index: g.name for g in base.vertex_groups}
    body = np.array([any(gi[g.group] == "body" for g in v.groups) for v in base.data.vertices])
    bones = [b.name for b in rig.data.bones]
    if "bones" not in data:
        data["bones"] = np.array(bones); data["parent"] = np.array([bones.index(b.parent.name) if b.parent else -1 for b in rig.data.bones])
        data["body"] = body
        W = np.zeros((n, len(bones)), np.float32)
        bi = {b: i for i, b in enumerate(bones)}
        for v in base.data.vertices:
            for g in v.groups:
                j = bi.get(gi[g.group])
                if j is not None: W[v.index, j] = g.weight
        s = W.sum(1, keepdims=True); W /= np.where(s > 0, s, 1)
        data["W"] = W
        me = base.data; me.calc_loop_triangles()
        T = np.array([t.vertices[:] for t in me.loop_triangles]); L = np.array([t.loops[:] for t in me.loop_triangles])
        uv = np.empty(len(me.loops) * 2, np.float32); me.uv_layers[0].data.foreach_get("uv", uv); uv = uv.reshape(-1, 2)
        keep = body[T].all(1); data["F"] = T[keep]; data["FUV"] = uv[L[keep]]
        # the named regions MakeHuman ships with the mesh
        names = [g.name for g in base.vertex_groups if g.name not in bones]
        data["groups"] = np.array(names)
        G = np.zeros((n, len(names)), bool); ni = {g: i for i, g in enumerate(names)}
        for v in base.data.vertices:
            for g in v.groups:
                j = ni.get(gi[g.group])
                if j is not None and g.weight > .5: G[v.index, j] = True
        data["G"] = G
    assert [b.name for b in rig.data.bones] == list(data["bones"])
    mw = np.array(rig.matrix_world)
    data["V_" + pid] = co.astype(np.float32)
    data["H_" + pid] = np.array([(mw @ np.array([*b.head_local, 1]))[:3] for b in rig.data.bones], np.float32)
    data["T_" + pid] = np.array([(mw @ np.array([*b.tail_local, 1]))[:3] for b in rig.data.bones], np.float32)
    zb = co[body]
    print("BODY", pid, "z", round(zb[:, 2].min(), 3), round(zb[:, 2].max(), 3), "unweighted", int((data["W"][body].sum(1) < .99).sum()))
np.savez_compressed(out, **data)
print("GROUPS", [g for g in data["groups"] if not g.startswith(("joint-", "helper-"))][:80])
