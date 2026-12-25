"""A still, sculpted beast on four legs becomes a body for the game: it takes the bones and the clips of a beast that has them.

blender --background --python tools/asset-pipeline/figures/fourlegs.py -- <figures.json> <name,name> <raw dir> <stage dir>

`kit` in the spec names that beast's file in the raw dir. The joints are read off gridded side views as [y, z], or [x, y, z]
where the beast's middle or the middle of its leg will not do; it faces -Y with +X on its left. Writes <stage dir>/<name>.glb
without textures; pack.mjs does the rest.

How it works: both beasts stand on straight legs, so each of our bones takes the turn that the kit's bone makes away from its
rest. The skin is weighed on a watertight copy, with ribs under the spine that hold the belly while the legs go by.
"""
import bmesh, bpy, json, math, os, sys
import numpy as np
from mathutils import Matrix, Quaternion, Vector
from mathutils.bvhtree import BVHTree
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from figure import arc, arr, crumbs, shade, turn_of, unit
from rigged import load, only

# our joint: the kit's bone that turns there, its parent, and the joint its far end lies at
LINE = {"Hips": ("hips", None, "back"), "Spine2": ("back", "Hips", "chest"), "Chest": ("chest", "Spine2", "neck"), "Neck1": ("neck", "Chest", "nape"), "Neck2": ("nape", "Neck1", "head"), "Head": ("head", "Neck2", "nose")}
LINE.update({f"Tail{i}": (f"tail{i}", f"Tail{i - 1}" if i > 1 else "Hips", f"tail{i + 1}") for i in range(1, 6)})
LEG = {"Scapula": ("blade", "Chest", "shoulder"), "UpperArm": ("shoulder", "Scapula", "elbow"), "Forearm": ("elbow", "UpperArm", "wrist"), "FrontPaw": ("wrist", "Forearm", "toe"), "FrontToes": ("toe", "FrontPaw", "tip"),
       "Thigh": ("hip", "Hips", "knee"), "Shin": ("knee", "Thigh", "hock"), "HindFoot": ("hock", "Shin", "hindtoe"), "HindToes": ("hindtoe", "HindFoot", "hindtip"), "Ear": ("ear", "Head", "eartip")}
for side in "LR":
    for b, (at, up, to) in LEG.items(): LINE[b + side] = (f"{at}.{side}", up + side if up in LEG else up, f"{to}.{side}")
LINE["Jaw"] = ("corner", "Head", "lip")
LOOPS = ("Idle", "Walk", "Trot", "Run")
# what a mouth shows has no place on the sculptor's coat: these marks stand for one, and pack.mjs paints a few pixels for each
GUM, TONGUE, TOOTH = (-1, -1), (-2, -2), (-3, -3)


def sculpt(path):
    """The still beast, upright on z = 0 and one unit high."""
    old = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=path); new = [o for o in bpy.data.objects if o not in old]
    o = max((o for o in new if o.type == "MESH"), key=lambda o: len(o.data.vertices)); bpy.context.view_layer.update(); o.data.transform(o.matrix_world); o.parent = None; o.matrix_world = Matrix(); o.modifiers.clear(); o.vertex_groups.clear()
    for x in new:
        if x is not o: bpy.data.objects.remove(x)
    me = o.data; me.materials.clear()
    if me.has_custom_normals: only(o); bpy.ops.mesh.customdata_custom_splitnormals_clear()
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5); crumbs(bm, 40)
    for f in bm.faces: f.smooth = True
    bm.to_mesh(me); bm.free(); low = min(v.co.z for v in me.vertices); me.transform(Matrix.Translation((0, 0, -low))); return o


def joints(spec, P):
    """All joints in x, y, z, both sides. The x of a leg is the middle of the leg where it stands free."""
    J = {k: arr(v) for k, v in spec["joints"].items()}; out = {}
    def mid(p, r=.04):
        near = P[(P[:, 0] > .005) & (np.hypot(P[:, 1] - p[0], P[:, 2] - p[1]) < r)][:, 0]; return (near.min() + near.max()) / 2
    fore, hind = (np.mean([mid(J[q]) for q in pair]) for pair in (("wrist.l", "toe.l"), ("hock.l", "hindtoe.l")))
    x = {"blade": .55 * fore, "shoulder": .95 * fore, "elbow": fore, "wrist": fore, "toe": fore, "tip": fore, "hip": .8 * hind, "knee": hind, "hock": hind, "hindtoe": hind, "hindtip": hind}
    if "blade.l" not in J: J["blade.l"] = J["shoulder.l"] * .35 + J["chest"] * .65 + (.0, .05)
    for a, b in (("toe.l", "tip.l"), ("hindtoe.l", "hindtip.l")): J.setdefault(b, J[a] + (-.07, -.02))
    for k, v in J.items():
        q, _, s = k.partition(".")
        if not s: out[k] = arr([0, *v]) if len(v) == 2 else v; continue
        w = arr([x[q], *v]) if len(v) == 2 else v; out[f"{q}.L"] = w; out[f"{q}.R"] = w * (-1, 1, 1)
    return out


def mouth(o, j, m):
    """Opens a mouth that was sculpted shut. Cuts the muzzle along the lips, from the corner forward, closes both halves, and sets
    teeth and a tongue between them. Returns how far each point goes with the jaw. `teeth`: length of the fangs, `wide`: of the tongue."""
    a, b = Vector(j["corner"]), Vector(j["lip"]); ahead = (b - a).normalized(); up = ahead.cross(Vector((1, 0, 0))); reach = (b - a).length; bm = bmesh.new(); bm.from_mesh(o.data); uv = bm.loops.layers.uv.active; low = bm.verts.layers.float.new("jaw")
    fwd, high = (lambda p: (p - a).dot(ahead)), (lambda p: (p - a).dot(up))
    near = [f for f in bm.faces if all(fwd(v.co) > 0 and abs(high(v.co)) < .2 for v in f.verts)]
    cut = bmesh.ops.bisect_plane(bm, geom=near + list({e for f in near for e in f.edges}) + list({v for f in near for v in f.verts}), dist=1e-5, plane_co=a, plane_no=up)["geom_cut"]; cut = {e for e in cut if isinstance(e, bmesh.types.BMEdge)}
    # the lips are the longest line of the cut: the others are folds
    lines = []
    while cut:
        line, open_ = {cut.pop()}, True
        while open_: more = {e for f in line for v in f.verts for e in v.link_edges if e in cut}; cut -= more; line |= more; open_ = bool(more)
        lines.append(line)
    line = max(lines, key=lambda l: sum(e.calc_length() for e in l)); ends = [v for v in {v for e in line for v in e.verts} if sum(e in line for e in v.link_edges) == 1]; assert len(ends) == 2, f"the lips have {len(ends)} ends"
    walk, at, left = [max(ends, key=lambda v: v.co.x)], None, set(line)
    while left: e = next(e for e in walk[-1].link_edges if e in left); left.discard(e); walk.append(e.other_vert(walk[-1]))
    path = [v.co.copy() for v in walk]; first, last = walk[0], walk[-1]; bmesh.ops.split_edges(bm, edges=list(line)); lips = {}
    for v in bm.verts:
        for i, p in enumerate(path):
            if 0 < i < len(path) - 1 and (v.co - p).length < 1e-7 and v.link_faces: lips.setdefault(sum(high(f.calc_center_median()) for f in v.link_faces) < 0, {})[i] = v
    for v in bm.verts:  # all of the chin, less and less of the throat behind it, and nothing that hangs further below than the jaw is long: paws
        f, h = fwd(v.co), high(v.co); v[low] = 0 if h > -1e-6 or h < -.95 * reach else 1 if f > 0 else max(0, 1 + f / (.55 * reach)) * min(1, -h / (.2 * reach)) * (abs(v.co.x) < .9 * reach)
    # a hinge, a lid on each half, and a hair's breadth between them
    def lid(rim, face):
        f = bm.faces.new(rim); f.normal_update()
        if f.normal.dot(face) < 0: f.normal_flip()
        for q in bmesh.ops.triangulate(bm, faces=[f], ngon_method="EAR_CLIP")["faces"]:
            q.smooth = False
            for l in q.loops: l[uv].uv = GUM
    for lower in (False, True):
        rim = [first] + [lips[lower][i] for i in range(1, len(path) - 1)] + [last]
        for v in rim[1:-1]:
            v[low] = float(lower)
            if lower: v.co -= up * .0005
        lid(rim, up if lower else -up)
    s = [0.]
    for p, q in zip(path, path[1:]): s.append(s[-1] + (q - p).length)
    front = max(range(len(path)), key=lambda i: fwd(path[i])); deep = fwd(path[front]); mid = lambda f: a + ahead * f
    def lip(q, side):
        """The point of the lips at a share of the way from the corner to the front, on one side."""
        run = path[:front + 1] if side > 0 else path[front:][::-1]
        for p, r in zip(run, run[1:]):
            if fwd(p) <= q * deep <= fwd(r): return p.lerp(r, (q * deep - fwd(p)) / max(1e-6, fwd(r) - fwd(p)))
        return run[-1]
    def solid(ring, tip, mark, jaw):
        vs = [bm.verts.new(p) for p in ring] + [bm.verts.new(tip)]; c = sum((v.co for v in vs), Vector()) / 4
        for v in vs: v[low] = jaw
        for i in range(3):
            f = bm.faces.new((vs[i], vs[(i + 1) % 3], vs[3])); f.normal_update(); f.smooth = False
            if f.normal.dot(f.calc_center_median() - c) < 0: f.normal_flip()
            for l in f.loops: l[uv].uv = mark
    def tooth(q, side, long, thick, lower):
        p = lip(q, side); inn = (mid(max(0, q - .16) * deep) - p); inn = (inn - up * inn.dot(up)).normalized(); c = p + inn * (thick * 1.1 + .0015); way = up if lower else -up; out = -inn; along = out.cross(up)
        solid([c - way * .003 + out * thick, c - way * .003 - out * thick * .6 + along * thick * .8, c - way * .003 - out * thick * .6 - along * thick * .8], c + way * long + inn * long * .12, TOOTH, float(lower))
    fang = m.get("teeth", .03)
    for side in (1, -1):
        for q, long, thick in ((.84, 1, .24), (.62, .5, .2), (.44, .46, .2), (.26, .36, .18), (.975, .34, .13)): tooth(q, side, fang * long, fang * thick, False)
        for q, long, thick in ((.93, .86, .22), (.55, .42, .19), (.36, .4, .19)): tooth(q, side, fang * long, fang * thick, True)
    rows = []
    for i in range(5):
        q = .12 + .165 * i; w = (lip(q, 1) - lip(q, -1)).length * .5 * m.get("wide", .52) * (1 if i < 4 else .55); c = mid(q * deep) + up * (.004 + .05 * reach * math.sin(math.pi * i / 4.4)); rows.append([bm.verts.new(p) for p in (c + Vector((w, 0, 0)), c - up * .16 * w, c - Vector((w, 0, 0)))])
    for r in rows:
        for v in r: v[low] = 1
    for r, t in zip(rows, rows[1:]):
        for i in (0, 1):
            f = bm.faces.new((r[i], r[i + 1], t[i + 1], t[i])); f.normal_update(); f.smooth = True
            if f.normal.dot(up) < 0: f.normal_flip()
            for l in f.loops: l[uv].uv = TONGUE
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 3]); bm.to_mesh(o.data); bm.free(); o.data.update()
    jaw = np.empty(len(o.data.vertices), np.float32); o.data.attributes["jaw"].data.foreach_get("value", jaw); o.data.attributes.remove(o.data.attributes["jaw"]); print("MOUTH", len(path), "points of lip,", len(lines), "lines cut, deep", round(deep, 3)); return jaw


def slim(P, W, j, bones, by):
    """Thinner limbs: `{"Forearm": 0.85}` draws the flesh of that bone, on both sides, in towards the line it lies on."""
    out = P.copy()
    for i, b in enumerate(bones):
        k = by.get(b.rstrip("LR") if b[:-1] in LEG else b)
        if not k: continue
        a, d = arr(j[LINE[b][0]]), unit(arr(j[LINE[b][2]]) - arr(j[LINE[b][0]])); off = P - a; off = off - np.outer(off @ d, d); out += off * (k - 1) * W[:, i:i + 1]
    return out


def weigh(o, j, bones, spec, solid=None):
    """How much each bone moves each point, found on a watertight copy (of `solid`, if the beast's own mouth is cut open) by the heat its bones give off."""
    me = o.data; P = np.array([v.co for v in me.vertices]); size = P[:, 2].max()
    copy = (solid or o).copy(); copy.data = copy.data.copy(); bpy.context.scene.collection.objects.link(copy); m = copy.modifiers.new("tight", "REMESH"); m.mode = "VOXEL"; m.voxel_size = .016 * size; only(copy); bpy.ops.object.modifier_apply(modifier="tight")
    belly = lambda y: P[(abs(P[:, 0]) < .05 * size) & (abs(P[:, 1] - y) < .04 * size)][:, 2].min()
    ribs = []; line = [("Hips", j["hips"], j["back"]), ("Spine2", j["back"], j["chest"]), ("Chest", j["chest"], j["neck"])]
    for b, p, q in line:
        for share in (.18, .5):  # low, and half way up
            low = lambda p: arr([0, p[1], belly(p[1]) * (1 - share) + p[2] * share]); ribs.append((b, low(p), low(q)))
    arm = bpy.data.objects.new("heat", bpy.data.armatures.new("heat")); bpy.context.scene.collection.objects.link(arm); only(arm); bpy.ops.object.mode_set(mode="EDIT"); E = arm.data.edit_bones; of = {}
    for b in bones:
        if b != "Jaw": e = E.new(b); e.head, e.tail = Vector(j[LINE[b][0]]), Vector(j[LINE[b][2]]); of[e.name] = b
    for i, (b, p, q) in enumerate(ribs): e = E.new(f"rib{i}"); e.head, e.tail = Vector(p), Vector(q); of[e.name] = b
    bpy.ops.object.mode_set(mode="OBJECT"); only(copy, arm); bpy.ops.object.parent_set(type="ARMATURE_AUTO")
    n = len(copy.data.vertices); W = np.zeros((n, len(bones))); at = {b: i for i, b in enumerate(bones)}; name = {g.index: g.name for g in copy.vertex_groups}
    for v in copy.data.vertices:
        for g in v.groups: W[v.index, at[of[name[g.group]]]] += g.weight
    cold = W.sum(1) < 1e-4; assert cold.mean() < .02, f"{cold.sum()} of {n} points stayed cold"
    tree = BVHTree.FromPolygons([v.co for v in copy.data.vertices], [tuple(p.vertices) for p in copy.data.polygons]); Q = np.array([v.co for v in copy.data.vertices]); faces = [list(p.vertices) for p in copy.data.polygons]; out = np.zeros((len(P), len(bones)))
    for i, p in enumerate(P):
        at_, _, f, _ = tree.find_nearest(Vector(p)); vs = faces[f]; w = 1 / np.maximum(np.linalg.norm(Q[vs] - np.array(at_), axis=1), 1e-5); out[i] = (w[:, None] * W[vs]).sum(0) / w.sum()
    for x in (copy, arm): bpy.data.objects.remove(x)
    ends = np.empty(len(me.edges) * 2, int); me.edges.foreach_get("vertices", ends); ends = ends.reshape(-1, 2); deg = np.bincount(ends.ravel(), minlength=len(P))[:, None]
    for _ in range(spec.get("spread", 12)): S = np.zeros_like(out); np.add.at(S, ends[:, 0], out[ends[:, 1]]); np.add.at(S, ends[:, 1], out[ends[:, 0]]); out = .5 * out + .5 * S / np.maximum(deg, 1)
    for i, b in enumerate(bones):  # nothing on one side of the beast goes with a leg of the other
        if b[-1] in "LR" and b[:-1] in LEG: out[(P[:, 0] if b[-1] == "L" else -P[:, 0]) < -.01 * size, i] = 0
    np.put_along_axis(out, np.argsort(-out, 1)[:, 4:], 0, 1); out[out < .02] = 0; return P, out / np.maximum(out.sum(1, keepdims=True), 1e-9)


def build(o, j, bones, W):
    arm = bpy.data.objects.new("rig", bpy.data.armatures.new("rig")); bpy.context.scene.collection.objects.link(arm); only(arm); bpy.ops.object.mode_set(mode="EDIT"); E = arm.data.edit_bones
    root = E.new("Root"); root.head, root.tail = (0, 0, 0), (0, .1, 0); root.use_deform = False
    for b in bones: e = E.new(b); e.head = Vector(j[LINE[b][0]]); e.tail = e.head + Vector((0, .1, 0)); e.parent = E[LINE[b][1] or "Root"]
    bpy.ops.object.mode_set(mode="OBJECT")
    for i, b in enumerate(bones):
        g = o.vertex_groups.new(name=b); w = W[:, i]
        for v in np.flatnonzero(w): g.add([int(v)], float(w[v]), "REPLACE")
    o.parent = arm; o.modifiers.new("rig", "ARMATURE").object = arm; return arm


def bake(arm, karm, j, bones, P, W, clips, spec):
    """Plays each clip on the kit and turns our bones with it. The feet keep the ground: our legs are not as long as the kit's."""
    at = lambda b: np.array(karm.matrix_world @ karm.data.bones[b].head_local); rest = {b: turn_of(karm.matrix_world @ karm.data.bones[b].matrix_local) for b in bones}; s = j["hips"][2] / at("Hips")[2]; head = {b: j[LINE[b][0]] for b in bones}
    soles = {q: np.flatnonzero((W[:, [bones.index(b + e) for b in q for e in "LR"]].sum(1) > .6) & (P[:, 2] < .04 * P[:, 2].max())) for q in (("FrontPaw", "FrontToes"), ("HindFoot", "HindToes"))}; body = np.arange(0, len(P), 5); toes = {q: [q[1] + e for e in "LR"] for q in soles}
    hang = {b: arc(j[LINE[b][2]] - head[b], (at(f"Tail{int(b[-1]) + 1}") if b != "Tail5" else 2 * at("Tail5") - at("Tail4")) - at(b)) for b in bones if b.startswith("Tail")}; sc = bpy.context.scene; arm.animation_data_create()
    def pose(turn, hips):
        pos = {}
        for b in bones: up = LINE[b][1]; pos[b] = hips if up is None else pos[up] + np.array(turn[up] @ Vector(head[b] - head[up]))
        return pos
    def low(pick, turn, pos):
        out = np.zeros((len(pick), 3))
        for i, b in enumerate(bones):
            w = W[pick, i]
            if w.any(): out += w[:, None] * ((P[pick] - head[b]) @ np.array(turn[b].to_matrix()).T + pos[b])
        return out[:, 2].min()
    for called in clips:
        src = next(a for a in bpy.data.actions if a.name.split("|")[-1] == called); karm.animation_data.action = src
        if src.slots: karm.animation_data.action_slot = src.slots[0]
        first, last = src.frame_range; secs = (last - first) / sc.render.fps; n = max(8, round(secs * (12 if secs > 1.9 else 20))); lie = called.startswith("Death"); frames = []
        for i in range(n + 1):
            f = first + (last - first) * i / n; sc.frame_set(int(f), subframe=f - int(f)); now = lambda b: karm.matrix_world @ karm.pose.bones[b].matrix; turn = {}
            for b in bones:
                turn[b] = turn_of(now(b)) @ rest[b].inverted()
                if b in hang: turn[b] = turn[b] @ Quaternion().slerp(hang[b], spec.get("hang", .6))
                calm = spec.get("calm", {}).get(b.rstrip("LR") if b[:-1] in LEG else b)
                if calm: turn[b] = turn[b].slerp(turn[LINE[b][1]], calm)
            hips = head["Hips"] + (np.array(now("Hips").translation) - at("Hips")) * s; pos = pose(turn, hips)
            if lie: fall = i / n; pos_low = low(body, turn, pos); lift = -pos_low
            else: lift = min(np.array(now(b).translation)[2] - at(b)[2] for q in toes.values() for b in q) * s * (called not in LOOPS or called == "Run"); lift = max(0, lift) - min(low(pick, turn, pos) for pick in soles.values())
            for b in pos: pos[b] = pos[b] + arr([0, 0, lift])
            frames.append((1 + f - first, turn, pos))
        if called in LOOPS: frames[-1] = (frames[-1][0], frames[0][1], frames[0][2])
        act = bpy.data.actions.new(called + "."); act.use_fake_user = True; arm.animation_data.action = act; was = {}
        for f, turn, pos in frames:
            for b in bones:
                up = LINE[b][1]; q = (turn[up].inverted() if up else Quaternion()) @ turn[b]; pb = arm.pose.bones[b]; pb.rotation_mode = "QUATERNION"
                if b in was and q.dot(was[b]) < 0: q = -q
                was[b] = q.copy(); own = arm.data.bones[b].matrix_local.to_quaternion(); pb.rotation_quaternion = own.inverted() @ q @ own; pb.keyframe_insert("rotation_quaternion", frame=f)
                if up is None: pb.location = own.inverted() @ Vector(pos[b] - head[b]); pb.keyframe_insert("location", frame=f)
        tr = arm.animation_data.nla_tracks.new(); tr.name = called; tr.strips.new(called, 1, act); tr.mute = True; arm.animation_data.action = None


def make(name, spec, raw, stage):
    karm, parts = load(f"{raw}/{spec['kit']}")
    for o in parts: bpy.data.objects.remove(o)
    for t in list(karm.animation_data.nla_tracks): karm.animation_data.nla_tracks.remove(t)
    o = sculpt(f"{raw}/{spec['src']}"); P = np.array([v.co for v in o.data.vertices]); j = joints(spec, P); k = 1 / P[:, 2].max(); o.data.transform(Matrix.Scale(k, 4)); j = {q: v * k for q, v in j.items()}; whole = jaw = None
    if "mouth" in spec: whole = o.copy(); whole.data = o.data.copy(); j.update({q: arr([0, *spec["mouth"][q]]) for q in ("corner", "lip")}); jaw = mouth(o, j, spec["mouth"])
    bones = [b for b, (a, _, z) in LINE.items() if a in j and z in j]; bones.sort(key=lambda b: (lambda d: d(d, b))(lambda d, b: 0 if LINE[b][1] is None else 1 + d(d, LINE[b][1])))
    P, W = weigh(o, j, bones, spec, whole)
    if whole: bpy.data.objects.remove(whole); W *= 1 - jaw[:, None]; W[:, bones.index("Jaw")] = jaw; np.put_along_axis(W, np.argsort(-W, 1)[:, 4:], 0, 1); W /= W.sum(1, keepdims=True)
    if "slim" in spec: P = slim(P, W, j, bones, spec["slim"]); o.data.vertices.foreach_set("co", P.astype(np.float32).ravel()); o.data.update()
    arm = build(o, j, bones, W); bake(arm, karm, j, bones, P, W, spec["clips"], spec); bpy.data.objects.remove(karm)
    for a in [a for a in bpy.data.actions if not a.name.split("|")[-1].endswith(".")]: bpy.data.actions.remove(a)
    for pb in arm.pose.bones: pb.matrix_basis = Matrix()
    o.name = name; bpy.context.view_layer.update(); shade(o, reach=.4); only(arm, o); o.data.calc_loop_triangles()
    bpy.ops.export_scene.gltf(filepath=f"{stage}/{name}.glb", export_format="GLB", use_selection=True, export_yup=True, export_animations=True, export_animation_mode="NLA_TRACKS", export_materials="NONE", export_texcoords=True, export_normals=True, export_attributes=True, export_optimize_animation_size=True, export_force_sampling=True, export_frame_step=1)
    print("FIGURE", name, len(o.data.loop_triangles), "triangles", len(bones), "bones", spec["clips"], "box", np.round(P.min(0), 2).tolist(), np.round(P.max(0), 2).tolist(), flush=True)


if __name__ == "__main__":
    spec_file, only_these, raw, stage = sys.argv[sys.argv.index("--") + 1:][:4]; specs = json.load(open(spec_file)); os.makedirs(stage, exist_ok=True)
    for name in only_these.split(","): make(name, specs[name], raw, stage)
