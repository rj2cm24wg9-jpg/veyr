"""A still, sculpted figure becomes a body for the game: a skeleton, skin weights and the stock skeletons' clips.

blender --background --python tools/asset-pipeline/figures/figure.py -- <figures.json> <name,name> <raw dir> <models dir> <stage dir>

<raw dir> holds the figures as downloaded, <models dir> is web/public/models (for the stock clips). It writes
<stage dir>/<name>.glb, without textures; pack.mjs does the rest. In Blender a figure faces -Y with +X on its left; the
joints in figures.json are read off gridded views in those axes, before the plinth is cut away.

How it works: every clip is played on the stock skeleton. Each of our bones takes the turn of the stock bone beside it, after
being turned once from the way it was sculpted to the way the stock skeleton rests, so a figure sculpted leaning on a staff
walks and strikes like the rest. Cloaks and hems hang from chains of their own, swung by the motion while the clips are made.
"""
import bmesh, bpy, json, math, os, sys
import numpy as np
from mathutils import Matrix, Quaternion, Vector
from mathutils.geometry import tessellate_polygon

FPS = 24
TALL = 1.72  # play/mobs.ts scales a body by its height over this
KIT_BONE = {"hips": "hips", "spine": "spine", "chest": "chest", "head": "head"}
PARENT = {"hips": "root", "spine": "hips", "chest": "spine", "head": "chest"}
for s in "lr":
    for a, b in (("upperarm", "chest"), ("lowerarm", f"upperarm.{s}"), ("hand", f"lowerarm.{s}"), ("upperleg", "hips"), ("lowerleg", f"upperleg.{s}"), ("foot", f"lowerleg.{s}")):
        PARENT[f"{a}.{s}"], KIT_BONE[f"{a}.{s}"] = b, f"{a}.{s}"
# bone: the joints it runs between, and how thick the body is round it (m, for a figure 1.75 m tall)
LIMB = {"upperarm": ("shoulder", "elbow", .055), "lowerarm": ("elbow", "wrist", .045), "hand": ("wrist", "fist", .045), "upperleg": ("hip", "knee", .085), "lowerleg": ("knee", "ankle", .06), "foot": ("ankle", "toe", .05)}
LOOPS = ("Idle", "Walk", "Run", "Spellcasting")
arr = lambda v: np.array(v, float)
unit = lambda v: v / max(np.linalg.norm(v), 1e-12)
arc = lambda a, b: Vector(unit(a)).rotation_difference(Vector(unit(b)))


def frame(up, side):
    """A turn whose Z runs along `up` and whose X lies as near `side` as it can."""
    z = unit(up); x = unit(side - z * (side @ z)); y = np.cross(z, x)
    return Matrix(np.stack([x, y, z], 1).tolist()).to_quaternion()


# ---------------------------------------------------------------- the figure
def load(path, spec):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.render.fps = FPS
    bpy.ops.import_scene.gltf(filepath=path)
    o = max((o for o in bpy.data.objects if o.type == "MESH"), key=lambda o: len(o.data.vertices))
    bpy.context.view_layer.update()
    o.data.transform(o.matrix_world); o.parent = None; o.matrix_world = Matrix(); o.modifiers.clear(); o.vertex_groups.clear()
    for x in [x for x in bpy.data.objects if x is not o]: bpy.data.objects.remove(x)
    me = o.data; look = coat(me); me.materials.clear()
    if me.has_custom_normals:
        bpy.context.view_layer.objects.active = o; bpy.ops.mesh.customdata_custom_splitnormals_clear()
    bm = bmesh.new(); bm.from_mesh(me)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    low = min(v.co.z for v in bm.verts)
    for v in bm.verts: v.co.z -= low
    if spec.get("turn"): bmesh.ops.rotate(bm, verts=bm.verts, matrix=Matrix.Rotation(math.radians(spec["turn"]), 3, "Z"))
    if "shift" in spec: bmesh.ops.translate(bm, verts=bm.verts, vec=Vector(spec["shift"]))
    for s in spec.get("swell", []):  # a knob of the sculpt made smaller or larger about its middle, fading out at half its breadth again
        for v in bm.verts:
            d = v.co - Vector(s["at"]); far = d.length / s["r"]
            if far < 1.5: v.co = Vector(s["at"]) + d * (1 + (s["by"] - 1) * min(1, (1.5 - far) / .5))
    floor = spec.get("floor", 0)
    if floor: bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], dist=1e-6, plane_co=(0, 0, floor), plane_no=(0, 0, 1), clear_inner=True)
    if spec.get("drop"):
        gone = [f for f in bm.faces if any(within(d, np.array(f.calc_center_median())[None])[0] for d in spec["drop"])]; was = {e for e in bm.edges if e.is_boundary}
        bmesh.ops.delete(bm, geom=gone, context="FACES"); close(bm, was, look, ease=spec.get("ease", 3))
    crumbs(bm, spec.get("crumbs", 40))
    for f in bm.faces: f.smooth = True
    bm.to_mesh(me); bm.free()
    J = {q: arr(v) for q, v in spec["joints"].items()}; run = lambda *q: sum(np.linalg.norm(J[b] - J[a]) for a, b in zip(q, q[1:]))
    straight = J["ankle.l"][2] - floor + run("ankle.l", "knee.l", "hip.l") + J["hips"][2] - J["hip.l"][2] + run("hips", "chest", "neck", "top")
    k = TALL / min(max(straight, J["top"][2] - floor), 1.25 * (J["top"][2] - floor))
    me.transform(Matrix.Scale(k, 4) @ Matrix.Translation((0, 0, -floor)))
    fix = lambda p: (arr(p) - (0, 0, floor)) * k
    return o, k, fix, look


def coat(me):
    """The sculptor's coat as a table of colours, to patch a hole in the colour of the skin round it."""
    img = next((n.image for m in me.materials if m and m.use_nodes for n in m.node_tree.nodes if n.type == "TEX_IMAGE" and n.image and n.image.colorspace_settings.name == "sRGB"), None)
    if img is None: return lambda uv: np.zeros((len(uv), 3))
    w, h = img.size; a = np.empty(w * h * 4, np.float32); img.pixels.foreach_get(a); a = a.reshape(h, w, 4)[..., :3]
    return lambda uv: a[(uv[:, 1] % 1 * h).astype(int).clip(0, h - 1), (uv[:, 0] % 1 * w).astype(int).clip(0, w - 1)]


def within(d, P):
    """Which points lie in a box [[x,x],[y,y],[z,z]] or within `r` of the line a-b, or on the side of a plane that its normal points to. `keep`: a second such shape left out of it."""
    if "box" in d:
        lo, hi = arr(d["box"]).T; m = ((P >= lo) & (P <= hi)).all(1)
    elif "disc" in d:
        n = unit(arr(d["normal"])); h = (P - arr(d["disc"])) @ n; m = (abs(h) < d["deep"]) & (np.linalg.norm(P - arr(d["disc"]) - h[:, None] * n, axis=1) < d["r"])
    elif "side" in d: m = (P - arr(d["side"])) @ arr(d["normal"]) > 0
    elif "path" in d: m = np.min([along(P, arr(a), arr(b))[0] for a, b in zip(d["path"], d["path"][1:])], 0) < d["r"]
    else: m = along(P, arr(d["a"]), arr(d["b"]))[0] < d["r"]
    return m & ~within(d["keep"], P) if "keep" in d else m


def along(P, a, b):
    """Distance from each point to the line a-b, and how far along it the nearest point lies."""
    ab = b - a; t = np.clip((P - a) @ ab / max(ab @ ab, 1e-12), 0, 1); c = a + t[:, None] * ab
    return np.linalg.norm(P - c, axis=1), t, c


def close(bm, was, look, foe=None, most=160, ease=0):
    """Closes the holes whose rims are not among the edges that `was` open before. A patch takes a single point of the coat, the
    commonest colour of the skin round it: spread over several islands of the coat it would show all that lies between them.
    `foe(i, j)`: two corners that may not be joined; `ease`: how often a ragged rim is smoothed."""
    made = []
    for ring in rings([e for e in bm.edges if e.is_boundary and e not in was]):
        if len(ring) > most: continue
        for run in runs(ring, foe) if foe else [ring]: made += lid(bm, run)
    uv, fresh, todo = bm.loops.layers.uv.active, set(made), set(made)
    while todo:
        patch, more = [], [todo.pop()]
        while more:
            f = more.pop(); patch.append(f)
            for e in f.edges:
                for g in e.link_faces:
                    if g in todo: todo.discard(g); more.append(g)
        near = list({g for f in patch for v in f.verts for g in v.link_faces if g not in fresh})
        if not near: continue
        at = arr([np.mean([l[uv].uv for l in g.loops], 0) for g in near]); c = look(at); best = at[np.abs(c[:, None] - c[None]).sum(2).sum(1).argmin()]
        for f in patch:
            f.smooth = True
            for l in f.loops: l[uv].uv = best
    rim = list({v for f in made for v in f.verts})
    for _ in range(ease): bmesh.ops.smooth_vert(bm, verts=rim, factor=.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    return made


def rings(edges):
    """The closed loops that the open edges make. Where two of them touch in a corner they are taken apart."""
    left, out = set(edges), []
    while left:
        e = left.pop(); path, v = [e.verts[0]], e.verts[1]
        while path:
            if v in path: i = path.index(v); out.append(path[i:]); path = path[:i]
            if not path: break
            path.append(v); e = next((q for q in v.link_edges if q in left), None)
            if e is None: break
            left.discard(e); v = e.other_vert(v)
    return [q for q in out if len(q) > 2]


def runs(ring, foe):
    """A rim shared by parts that must come apart, cut into the stretch that belongs to each. Where a part that may touch both lies
    between them (the upper arm, between sleeve and robe), the two stretches meet in its middle: one lid over both would be a web."""
    n = len(ring); of = [foe.part(v.index) for v in ring]; first = [i for i in range(n) if of[i] != of[i - 1]]; at = lambda i: ring[i % n].index; ends = []
    for a, b in zip(first, first[1:] + [q + n for q in first[:1]]):
        if foe(at(a - 1), at(a)): ends.append((a - 1, a))
        elif foe(at(a - 1), at(b)) and not foe(at(b - 1), at(b)): ends.append(((a + b - 1) // 2,) * 2)
    if len(ends) < 2: return [ring]
    return [q for (_, a), (b, _) in zip(ends, ends[1:] + [(ends[0][0] + n, 0)]) for q in [[ring[i % n] for i in range(a, b + 1)]] if len(q) > 2]


def lid(bm, ring):
    """A patch over one rim, wound like the skin it joins."""
    e = next((e for a, b in zip(ring, ring[1:]) for e in [bm.edges.get((a, b))] if e and e.link_loops), None)
    if e is None: return []
    if ring.index(e.link_loops[0].vert) < ring.index(e.link_loops[0].link_loop_next.vert): ring = ring[::-1]
    up = sum((a.co.cross(b.co) for a, b in zip(ring, ring[1:] + ring[:1])), Vector()); out = []
    for t in tessellate_polygon([[v.co for v in ring]]):
        v = [ring[i] for i in t]
        if (v[1].co - v[0].co).cross(v[2].co - v[0].co).dot(up) < 0: v.reverse()
        if len(set(v)) == 3 and not bm.faces.get(v): out.append(bm.faces.new(v))
    return out


def crumbs(bm, least):
    seen = set()
    for f0 in list(bm.faces):
        if f0 in seen: continue
        part, todo = [], [f0]; seen.add(f0)
        while todo:
            f = todo.pop(); part.append(f)
            for e in f.edges:
                for g in e.link_faces:
                    if g not in seen: seen.add(g); todo.append(g)
        if len(part) < least: bmesh.ops.delete(bm, geom=part, context="FACES")
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context="VERTS")


def joints(spec, fix):
    """Both sides; one given for the left alone is mirrored."""
    j = {}
    for k, v in spec["joints"].items():
        j[k] = fix(v)
        if k.endswith(".l") and k[:-1] + "r" not in spec["joints"]: j[k[:-1] + "r"] = fix([-v[0], v[1], v[2]])
    return j


# ---------------------------------------------------------------- the skin
def weights(o, spec, j, k, fix, chains, look):
    """The body is cut into limbs by the nearest bone it wraps round, then the cuts are softened as heat spreads."""
    me = o.data; n = len(me.vertices); P = np.empty(n * 3); me.vertices.foreach_get("co", P); P = P.reshape(-1, 3)
    N = np.empty(n * 3); me.vertices.foreach_get("normal", N); N = N.reshape(-1, 3)
    E = np.empty(len(me.edges) * 2, int); me.edges.foreach_get("vertices", E); E = E.reshape(-1, 2)
    thick = spec.get("thick", {}); names, D, V = [], [], []
    grown = lambda g: {**g, **({"box": [[(v - (spec.get("floor", 0) if ax == 2 else 0)) * k for v in row] for ax, row in enumerate(g["box"])]} if "box" in g else {"disc": fix(g["disc"]), "deep": g["deep"] * k, "r": g["r"] * k} if "disc" in g else {"side": fix(g["side"])} if "side" in g else {"path": [fix(p) for p in g["path"]], "r": g["r"] * k} if "path" in g else {"a": fix(g["a"]), "b": fix(g["b"]), "r": g["r"] * k}), **({"keep": grown(g["keep"])} if "keep" in g else {})}
    size = k
    for s in "lr":
        for limb, (a, b, r) in LIMB.items():
            r = thick.get(f"{limb}.{s}", thick.get(limb, r)) * size; d, t, c = along(P, j[f"{a}.{s}"], j[f"{b}.{s}"])
            inward = ((P - c) * N).sum(1) < 0
            names.append(f"{limb}.{s}"); D.append(d - r + inward * .07 * size); V.append(d)
    trunk = [(j["hips"], j["chest"], thick.get("trunk", .13)), (j["chest"], j["neck"], thick.get("chest", .14)), (j["shoulder.l"] * .75 + j["shoulder.r"] * .25, j["shoulder.r"] * .75 + j["shoulder.l"] * .25, .1), (j["hip.l"], j["hip.r"], thick.get("hips", .1))]
    d = np.min([along(P, a, b)[0] - r * size for a, b, r in trunk], 0); names.append("trunk"); D.append(d); V.append(np.min([along(P, a, b)[0] for a, b, _ in trunk], 0))
    d, t, c = along(P, j["neck"] * .4 + j["top"] * .6, j["top"]); names.append("head"); D.append(d - thick.get("head", .1) * size); V.append(d)
    for ch in chains:
        gate = np.any([within(grown(g), P) for g in ch["gate"]], 0)
        pts = [fix(p) for p in ch["points"]]
        for i, (a, b) in enumerate(zip(pts, pts[1:])):
            d, t, c = along(P, a, b); names.append(f"{ch['name']}{i + 1}"); D.append(np.where(gate, d - .5, 9)); V.append(np.where(gate, np.maximum(d, .04), 9))
    D, V = np.stack(D, 1), np.stack(V, 1)
    for r in spec.get("bar", []): D[np.ix_(within(grown(r), P), [names.index(q) for q in r["of"]])] = 9
    lab = D.argmin(1)
    fixed, own = np.zeros(n, bool), np.full(n, -1)
    for i, r in enumerate(spec.get("rigid", [])): m = within(grown(r), P); fixed |= m; own[m] = i
    # a limb is one piece: patches of it stranded elsewhere take the name of what surrounds them
    lost = np.zeros(n, bool)
    for b in range(len(names)):
        m = (lab == b) & ~fixed
        if names[b] == "trunk" or not m.any(): continue
        comp = islands(E, m); ids, cnt = np.unique(comp[m], return_counts=True); best = ids[np.argmax([(c * (1 / (.01 + V[(comp == i) & m, b].mean()))) for i, c in zip(ids, cnt)])]
        lost |= m & (comp != best)
    for _ in range(400):
        if not lost.any(): break
        a, b = np.concatenate([E, E[:, ::-1]]).T; ok = lost[a] & ~lost[b] & ~fixed[b]
        if not ok.any(): lab[lost] = names.index("trunk"); break
        lab[a[ok]] = lab[b[ok]]; lost[a[ok]] = False
    # sculpted as one skin: a sleeve that rests on the hip, a staff that leans on the robe. What does not belong together is cut.
    kin = lambda q: "chain" if any(q.startswith(c["name"]) for c in chains) else q
    part = np.array([kin(q) for q in names])[lab]; hand = np.array([spec["rigid"][i]["bone"] if i >= 0 else "" for i in own]); a, b = E[:, 0], E[:, 1]
    split = lambda x, y: np.array([apart(u, v) for u, v in zip(x, y)]); pit = fix([0, 0, spec["armpit"]])[2] if "armpit" in spec else -1
    loose = lambda u, v: np.array([{x[:8], y[:8]} == {"upperarm", "trunk"} for x, y in zip(part[u], part[v])]) & (np.maximum(P[u, 2], P[v, 2]) < pit)
    cut = split(part[a], part[b]) | split(part[b], part[a]) | loose(a, b); near_hand = lambda q, h: np.array([u in (v, v.replace("hand", "lowerarm")) or u == "trunk" and v in ("hips", "spine", "chest") for u, v in zip(q, h)])
    for x, y in ((a, b), (b, a)): m = fixed[x] & ~fixed[y]; cut = np.where(m, ~near_hand(part[y], hand[x]), cut)
    def foe(u, v):
        if fixed[v]: u, v = v, u
        return not fixed[v] and bool(not near_hand(part[[v]], hand[[u]])[0] if fixed[u] else apart(part[u], part[v]) or apart(part[v], part[u]) or loose(arr([u]).astype(int), arr([v]).astype(int))[0])
    foe.part = lambda i: ("rigid", hand[i]) if fixed[i] else part[i]
    cut &= ~(fixed[a] & fixed[b]); sever(o, E[cut], spec.get("scraps", 160), look, foe); E = E[~cut]
    out = names[:]; out.remove("trunk"); out = ["hips", "spine", "chest"] + out; idx = {b: i for i, b in enumerate(out)}
    seed = np.zeros((n, len(out)))
    for i, b in enumerate(names):
        if b != "trunk": seed[lab == i, idx[b]] = 1
    m = lab == names.index("trunk"); up = unit(j["neck"] - j["hips"]); h = (P - j["hips"]) @ up; hs, hc = (j["spine"] - j["hips"]) @ up, (j["chest"] - j["hips"]) @ up; soft = .06 * size
    a, b = np.clip((h - hs) / (2 * soft) + .5, 0, 1), np.clip((h - hc) / (2 * soft) + .5, 0, 1); a, b = a * a * (3 - 2 * a), b * b * (3 - 2 * b)
    seed[m, idx["hips"]] = (1 - a)[m]; seed[m, idx["spine"]] = (a * (1 - b))[m]; seed[m, idx["chest"]] = (a * b)[m]
    near = np.maximum(V[np.arange(n), lab], .012 * size); ell = np.linalg.norm(P[E[:, 0]] - P[E[:, 1]], axis=1).mean()
    heat = (spec.get("heat", 1.0) * ell * ell / 4 / near ** 2)[:, None]
    for i, r in enumerate(spec.get("rigid", [])): m = own == i; seed[m] = 0; seed[m, idx[r["bone"]]] = 1
    W, deg = seed.copy(), np.bincount(E.ravel(), minlength=n).astype(float)[:, None]
    for _ in range(spec.get("spread", 160)):
        S = np.zeros_like(W); np.add.at(S, E[:, 0], W[E[:, 1]]); np.add.at(S, E[:, 1], W[E[:, 0]])
        W = (S / np.maximum(deg, 1) + heat * seed) / (1 + heat); W[fixed] = seed[fixed]
    for sk in spec.get("skirt", []): drape(W, P, idx, sk, j, k, fix, fixed)
    W[W < .02] = 0; keep = np.argsort(-W, 1)[:, 4:]; np.put_along_axis(W, keep, 0, 1); W /= np.maximum(W.sum(1, keepdims=True), 1e-9)
    return P, W, out


def apart(u, v):
    """Two parts that a sculptor may have let touch but that move on their own."""
    (a, s), (b, t) = (q.split(".") + [""] * (2 - len(q.split("."))) for q in (u, v)); arm = {"upperarm": 0, "lowerarm": 1, "hand": 2}
    if a not in arm: return False
    if b in arm: return s != t or abs(arm[a] - arm[b]) > 1
    return b != "chain" and (arm[a] > 0 or b not in ("trunk", "head"))


def sever(o, edges, scraps, look, foe):
    """Takes out the faces across the given edges and closes the holes that leaves."""
    if not len(edges): return
    bm = bmesh.new(); bm.from_mesh(o.data); bm.verts.ensure_lookup_table(); keep = len(bm.verts); was = {e for e in bm.edges if e.is_boundary}
    faces = {f for a, b in edges for f in (bm.edges.get((bm.verts[a], bm.verts[b])) or bm.edges[0]).link_faces if bm.edges.get((bm.verts[a], bm.verts[b]))}
    bmesh.ops.delete(bm, geom=list(faces), context="FACES_ONLY"); close(bm, was, look, foe, most=500)
    seen, parts = set(), []
    for f0 in bm.faces:
        if f0 in seen: continue
        part, todo = [], [f0]; seen.add(f0)
        while todo:
            f = todo.pop(); part.append(f)
            for e in f.edges:
                for g in e.link_faces:
                    if g not in seen: seen.add(g); todo.append(g)
        parts.append(part)
    bmesh.ops.delete(bm, geom=[f for q in parts if len(q) < scraps for f in q], context="FACES_ONLY")
    assert len(bm.verts) == keep; bm.to_mesh(o.data); bm.free()


def soles(o, look):
    """Closes the cut that parted the figure from its plinth: a lifted foot must not look hollow. Returns how many edges stay open."""
    bm = bmesh.new(); bm.from_mesh(o.data); close(bm, {e for e in bm.edges if e.is_boundary and max(v.co.z for v in e.verts) > .004}, look, most=240)
    left = sum(e.is_boundary for e in bm.edges); bm.to_mesh(o.data); bm.free(); return left


def islands(E, m):
    """A component number per vertex, over the edges that join two members of `m`."""
    par = np.arange(len(m)); e = E[m[E].all(1)]
    while True:
        q = par.copy(); lo = np.minimum(par[e[:, 0]], par[e[:, 1]]); np.minimum.at(q, e[:, 0], lo); np.minimum.at(q, e[:, 1], lo); q = q[q]
        if (q == par).all(): return par
        par = q


def drape(W, P, idx, sk, j, k, fix, fixed):
    """Cloth that hangs from the waist: it goes with both thighs a little, and more towards the hem, instead of splitting between them."""
    top, bottom = fix([0, 0, sk["top"]])[2], fix([0, 0, sk["bottom"]])[2]; legs = [idx[f"{b}.{s}"] for b in ("upperleg", "lowerleg") for s in "lr"]; feet = [idx["foot.l"], idx["foot.r"]]
    arms = [i for b, i in idx.items() if b[:-2] in ("upperarm", "lowerarm", "hand")]
    chain = [i for b, i in idx.items() if b not in PARENT]
    few = lambda of, lo, hi: (lambda x: 1 - x * x * (3 - 2 * x))(np.clip((W[:, of].sum(1) - lo) / (hi - lo), 0, 1))
    m = (P[:, 2] < top) & (P[:, 2] > bottom) & ~fixed; free = few(arms, .1, .5) * few(feet, .2, .8) * (few(chain, .2, .8) if chain else 1)
    t = np.clip((top - P[:, 2]) / max(top - bottom, 1e-6), 0, 1); share = sk.get("share", .6) * t * t * (3 - 2 * t); wide = sk.get("wide", .1) * k
    left = np.clip(P[:, 0] / (2 * wide) + .5, 0, 1); left = left * left * (3 - 2 * left); knee = np.clip((j["knee.l"][2] + .05 - P[:, 2]) / .3, 0, 1) * sk.get("shin", .5)
    new = np.zeros_like(W); new[:, idx["hips"]] = 1 - share
    for s, w in (("l", left), ("r", 1 - left)): new[:, idx[f"upperleg.{s}"]] = share * w * (1 - knee); new[:, idx[f"lowerleg.{s}"]] = share * w * knee
    e = (np.clip(t / .15, 0, 1) * free)[:, None]; W[m] = (W * (1 - e) + new * e)[m]


# ---------------------------------------------------------------- the stock skeleton
def kit(models, name):
    old = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=f"{models}/{name}.glb"); new = [o for o in bpy.data.objects if o not in old]
    arm = next(o for o in new if o.type == "ARMATURE")
    for o in new:
        if o is not arm: bpy.data.objects.remove(o)
    arm.animation_data_create()
    for t in list(arm.animation_data.nla_tracks): arm.animation_data.nla_tracks.remove(t)
    for pb in arm.pose.bones: pb.custom_shape = None
    at = lambda b: np.array(arm.matrix_world @ arm.data.bones[b].head_local); j = {"hips": at("hips"), "spine": at("spine"), "chest": at("chest"), "neck": at("head"), "top": np.array(arm.matrix_world @ arm.data.bones["head"].tail_local)}
    for s in "lr":
        for a, b in (("shoulder", "upperarm"), ("elbow", "lowerarm"), ("wrist", "wrist"), ("fist", "handslot"), ("hip", "upperleg"), ("knee", "lowerleg"), ("ankle", "foot"), ("toe", "toes")): j[f"{a}.{s}"] = at(f"{b}.{s}")
    return arm, j


turn_of = lambda m: m.to_3x3().normalized().to_quaternion()


def match(j, kj, spec):
    """Per bone: the turn from the way it was sculpted to the way the stock skeleton rests."""
    A = {"hips": frame(kj["chest"] - kj["hips"], kj["hip.l"] - kj["hip.r"]) @ frame(j["chest"] - j["hips"], j["hip.l"] - j["hip.r"]).inverted()}
    A["chest"] = frame(kj["neck"] - kj["chest"], kj["shoulder.l"] - kj["shoulder.r"]) @ frame(j["neck"] - j["chest"], j["shoulder.l"] - j["shoulder.r"]).inverted()
    A["spine"] = A["hips"].slerp(A["chest"], .5)
    look, tip = arr(spec.get("look", [0, -1, 0])), arr(spec.get("crown", [0, 0, 1])); A["head"] = (frame(look, tip) @ frame(arr([0, -1, 0]), arr([0, 0, 1])).inverted()).inverted()
    flat = lambda v: arr([v[0], v[1], 0])
    for s in "lr":
        d = lambda q, limb: q[f"{LIMB[limb][1]}.{s}"] - q[f"{LIMB[limb][0]}.{s}"]; put = lambda T, v: np.array(T @ Vector(v))
        # the arm is let down or raised with the chest, then the elbow is unbent about its own hinge: that brings the forearm's roll along
        T = arc(d(j, "upperarm"), d(kj, "upperarm")); A[f"upperarm.{s}"] = T
        T = T @ arc(d(j, "lowerarm"), d(j, "upperarm")); T = arc(put(T, d(j, "lowerarm")), d(kj, "lowerarm")) @ T; A[f"lowerarm.{s}"] = T
        A[f"hand.{s}"] = T  # the wrist keeps the bend it was sculpted with, so a fist stays closed on what it holds
        toe, ktoe = flat(d(j, "foot")), flat(d(kj, "foot")); A[f"foot.{s}"] = arc(toe, ktoe)
        A[f"lowerleg.{s}"] = frame(d(kj, "lowerleg"), ktoe) @ frame(d(j, "lowerleg"), toe).inverted()
        A[f"upperleg.{s}"] = arc(d(j, "upperleg"), d(kj, "upperleg")).slerp(frame(d(kj, "upperleg"), ktoe) @ frame(d(j, "upperleg"), toe).inverted(), .5)
        w = spec.get("wrist", {}).get(s)  # [axis x, y, z, degrees], about the arm once it is held out level
        if w: A[f"hand.{s}"] = Quaternion(Vector(w[:3]), math.radians(w[3])) @ A[f"hand.{s}"]
    return A


# ---------------------------------------------------------------- the clips
def build(o, spec, j, W, names, chains, fix, kj, karm, A):
    arm = bpy.data.objects.new("rig", bpy.data.armatures.new("rig")); bpy.context.scene.collection.objects.link(arm); bpy.context.view_layer.objects.active = arm
    head = {"root": arr([0, 0, 0]), "hips": j["hips"], "spine": j["spine"], "chest": j["chest"], "head": j["neck"]}; par = dict(PARENT); rest = {}
    for s in "lr":
        for limb, (a, _, _) in LIMB.items(): head[f"{limb}.{s}"] = j[f"{a}.{s}"]
        if s in spec.get("armed", ""): continue  # a hand that is sculpted holding something has no room: the game then hangs nothing in it
        head[f"handslot.{s}"] = j[f"fist.{s}"]; par[f"handslot.{s}"] = f"hand.{s}"
        rest[f"handslot.{s}"] = A[f"hand.{s}"].inverted() @ turn_of(karm.matrix_world @ karm.data.bones[f"handslot.{s}"].matrix_local)
    for ch in chains:
        up = ch.get("parent", "chest")
        for i, p in enumerate(ch["points"][:-1]): b = f"{ch['name']}{i + 1}"; head[b] = fix(p); par[b] = up; up = b
    order = ["root"] + [b for b in head if b != "root"]; order.sort(key=lambda b: depth(b, par))
    bpy.ops.object.mode_set(mode="EDIT")
    for b in order:
        e = arm.data.edit_bones.new(b); e.head, e.tail = (0, 0, 0), (0, .1, 0)
        m = rest.get(b, Quaternion()).to_matrix().to_4x4(); m.translation = Vector(head[b]); e.matrix = m
        if b != "root": e.parent = arm.data.edit_bones[par[b]]
        e.use_deform = not b.startswith("handslot") and b != "root"
    bpy.ops.object.mode_set(mode="OBJECT")
    for b in names:
        g = o.vertex_groups.new(name=b); w = W[:, names.index(b)]
        for i in np.flatnonzero(w): g.add([int(i)], float(w[i]), "REPLACE")
    o.parent = arm; o.modifiers.new("rig", "ARMATURE").object = arm
    return arm, order, head, par, {b: rest.get(b, Quaternion()) for b in order}


def depth(b, par):
    n = 0
    while b != "root": b = par[b]; n += 1
    return n


def bake(arm, order, head, par, rest, o, spec, j, P, W, names, chains, kj, karm, A, clips, actions):
    leg = lambda q: sum(np.linalg.norm(q[f"{b}.l"] - q[f"{a}.l"]) + np.linalg.norm(q[f"{b}.r"] - q[f"{a}.r"]) for a, b in (("hip", "knee"), ("knee", "ankle"))); scale = leg(j) / leg(kj)
    sc = bpy.context.scene; krest = {b: turn_of(karm.matrix_world @ karm.data.bones[k].matrix_local) for b, k in KIT_BONE.items()}
    foot = {b: np.array(karm.matrix_world @ karm.data.bones[b].head_local) for s in "lr" for b in (f"foot.{s}", f"toes.{s}")}
    feet = [names.index(f"foot.{s}") for s in "lr"]; sole = np.flatnonzero((W[:, feet].sum(1) > .6) & (P[:, 2] < .05)); body = np.flatnonzero(W[:, [i for i, b in enumerate(names) if b in PARENT]].sum(1) > .8)[::7]
    if not len(sole): sole = np.flatnonzero(P[:, 2] < .04)
    arm.animation_data_create(); spec = {**spec, "_rest": A, "_dir": {f"upperarm.{s}": unit(j[f"elbow.{s}"] - j[f"shoulder.{s}"]).tolist() for s in "lr"}}
    for called, clip in clips.items():
        src = actions[clip]; karm.animation_data.action = src
        if src.slots: karm.animation_data.action_slot = src.slots[0]
        first, last = src.frame_range; secs = (last - first) / FPS; n = max(8, round(secs * (12 if secs > 1.9 else 24))); loop = called.startswith(LOOPS); lie = called.startswith("Death")
        frames = []
        for i in range(n + 1):
            f = first + (last - first) * i / n; sc.frame_set(int(f), subframe=f - int(f)); mw = karm.matrix_world; world = {"root": Quaternion()}
            for b, kb in KIT_BONE.items(): world[b] = turn_of(mw @ karm.pose.bones[kb].matrix) @ krest[b].inverted() @ A[b] @ rest[b]
            manners(world, rest, called, spec)
            hold = spec.get("hold", {})
            if called in hold.get("clips", ()):
                chest = world["chest"] @ rest["chest"].inverted()
                for s in "lr":
                    if hold.get(s):
                        for limb in ("upperarm", "lowerarm", "hand"): b = f"{limb}.{s}"; world[b] = world[b].slerp(chest @ rest[b], hold[s]) if world[b].dot(chest @ rest[b]) > 0 else (-world[b]).slerp(chest @ rest[b], hold[s])
            strike(world, rest, called, i / n, spec, j)
            for s in "lr":
                if f"handslot.{s}" in rest: world[f"handslot.{s}"] = world[f"hand.{s}"] @ rest[f"hand.{s}"].inverted() @ rest[f"handslot.{s}"]
            shift = np.array(mw @ karm.pose.bones["hips"].head) - kj["hips"]; lift = min(np.array(mw @ karm.pose.bones[b].head)[2] - r[2] for b, r in foot.items())
            pos = place(order, head, par, rest, world, head["hips"] + shift * scale); pick = body if lie else sole
            low = skin(P[pick], W[pick], names, head, pos, world, rest)[:, 2].min(); drop = -low + (0 if lie else max(0, lift) * scale)
            for b in pos:
                if b != "root": pos[b] = pos[b] + arr([0, 0, drop])
            frames.append((1 + f - first, world, pos))
        for ch in chains: swing(ch, frames, head, par, rest, order, loop, (last - first) / FPS / n, called, spec)
        key(arm, order, par, rest, head, frames, called)
    arm.animation_data.action = None; bpy.data.objects.remove(karm)
    for pb in arm.pose.bones: pb.matrix_basis = Matrix()


def manners(world, rest, called, spec):
    """The stock clips are drawn for a toy: arms held wide of a barrel chest, and short legs thrown high. Ours have the reach of a man."""
    ease = called.startswith(("Idle", "Walk", "Run")); chest = world["chest"] @ rest["chest"].inverted(); side, fore, down = (np.array(chest @ Vector(v)) for v in ((1, 0, 0), (0, -1, 0), (0, 0, -1)))
    for s, out in (("l", side), ("r", -side)):
        u = np.array(world[f"upperarm.{s}"] @ rest[f"upperarm.{s}"].inverted() @ Vector(spec["_dir"][f"upperarm.{s}"])); wide = math.asin(max(-1, min(1, u @ out))); hang = min(1, max(0, (u @ down + .1) / .6))
        turn = wide * hang * spec.get("narrow", .5 if ease else .25); axis = np.cross(out, down)
        if wide > 0 and turn > 0:
            q = Quaternion(Vector(axis), turn)
            for limb in ("upperarm", "lowerarm", "hand"): world[f"{limb}.{s}"] = q @ world[f"{limb}.{s}"]
    if called.startswith("Walk"):
        hips = world["hips"] @ rest["hips"].inverted(); yaw = Quaternion((0, 0, 1), hips.to_euler("ZYX").z)
        for s in "lr":
            for limb, k in (("upperleg", .22), ("lowerleg", .3), ("foot", .3)): b = f"{limb}.{s}"; calm = yaw @ spec["_rest"][b] @ rest[b]; w = world[b]; world[b] = (w if w.dot(calm) > 0 else -w).slerp(calm, spec.get("calm", k))


def strike(world, rest, called, t, spec, j):
    """Arms set by hand for part of a clip, where no stock clip does the like (a bow drawn): `pose` gives each arm its two directions, from the chest."""
    p = spec.get("pose", {}).get(called)
    if not p: return
    (a, b), (c, d) = p.get("in", [-1, 0]), p.get("out", [2, 3]); ease = lambda x: x * x * (3 - 2 * x); w = ease(min(1, max(0, (t - a) / (b - a)))) * (1 - ease(min(1, max(0, (t - c) / (d - c))))); chest = world["chest"] @ rest["chest"].inverted(); up = arr([0, 0, 1])
    for s in "lr":
        if s not in p: continue
        for limb, to in zip(("upperarm", "lowerarm", "hand"), (p[s][0], p[s][1], p[s][-1])):
            ends = LIMB["lowerarm" if limb == "hand" else limb]; was = j[f"{ends[1]}.{s}"] - j[f"{ends[0]}.{s}"]; goal = np.array(chest @ Vector(unit(arr(to)))); name = f"{limb}.{s}"
            set_ = frame(goal, up) @ frame(was, up).inverted() @ rest[name]; cur = world[name]; world[name] = (cur if cur.dot(set_) > 0 else -cur).slerp(set_, w)


def place(order, head, par, rest, world, hips):
    pos = {"root": arr([0, 0, 0])}
    for b in order:
        if b == "hips": pos[b] = hips
        elif b != "root" and par[b] in world and par[b] in pos: q = world[par[b]] @ rest[par[b]].inverted(); pos[b] = pos[par[b]] + np.array(q @ Vector(head[b] - head[par[b]]))
    return pos


def skin(P, W, names, head, pos, world, rest):
    out = np.zeros_like(P)
    for i, b in enumerate(names):
        w = W[:, i]
        if not w.any(): continue
        q = world.get(b); up = b
        if q is None or b not in pos: continue  # a chain not yet swung
        R = np.array((q @ rest[b].inverted()).to_matrix()); out += w[:, None] * ((P - head[b]) @ R.T + pos[b])
    return out


def swing(ch, frames, head, par, rest, order, loop, dt, called, spec):
    """Hangs a chain (a cloak, a hem, a tail) from its parent and lets it swing: gravity, its own stiffness, and the air when it moves on."""
    names = [f"{ch['name']}{i + 1}" for i in range(len(ch["points"]) - 1)]; parent = par[names[0]]; k = np.linalg.norm(head[names[1]] - head[names[0]]) / max(np.linalg.norm(arr(ch["points"][1]) - arr(ch["points"][0])), 1e-9) if len(names) > 1 else 1
    pts = [head[b] for b in names]; tip = pts[-1] + (arr(ch["points"][-1]) - arr(ch["points"][-2])) * k; line = pts + [tip]; span = [np.linalg.norm(b - a) for a, b in zip(line, line[1:])]
    air = {"Run": 5.0, "Walk": 1.6}.get(called.split("_")[0][:3] if called.startswith("Run") else called.split("ing")[0][:4], 0) * ch.get("air", 1); stiff, damp = ch.get("stiff", 14), ch.get("damp", 3.5); sub = max(2, round(dt * 96)); h = dt / sub
    X = V = None
    for lap in range(4 if loop else 1):
        for i, (f, world, pos) in enumerate(frames if lap == 0 or not loop else frames[1:]):
            T = world[parent] @ rest[parent].inverted(); at = lambda p: pos[parent] + np.array(T @ Vector(p - head[parent])); goal = [at(p) for p in line]
            if X is None: X = [g.copy() for g in goal]; V = [np.zeros(3) for _ in goal]; last = goal
            for u in range(sub):
                a = (u + 1) / sub; X[0] = last[0] * (1 - a) + goal[0] * a
                for m in range(1, len(X)):
                    want = last[m] * (1 - a) + goal[m] * a; soft = stiff * (1 - .5 * (m - 1) / max(1, len(X) - 2)); F = soft * soft * (want - X[m]) + arr([0, air * 2.2 * (1 + .25 * math.sin(f * .9 + m)), -9.8 * .35]) - 2 * damp * V[m]
                    V[m] = V[m] + F * h; new = X[m] + V[m] * h; d = new - X[m - 1]; new = X[m - 1] + d / max(np.linalg.norm(d), 1e-9) * span[m - 1]; new[2] = max(new[2], .015); V[m] = (new - X[m]) / h * .995; X[m] = new
            last = goal
            if lap == (3 if loop else 0) or i == 0 and lap == 0:
                store(names, world, pos, X, line, T, rest, frames, i + (1 if loop and lap else 0), f)
    if loop:  # the first frame is the last one
        f0, w0, p0 = frames[0]; _, w1, p1 = frames[-1]
        for b in names: w0[b] = w1[b].copy(); p0[b] = p1[b].copy()


def store(names, world, pos, X, line, T, rest, frames, i, f):
    for m, b in enumerate(names):
        was = np.array(T @ Vector(line[m + 1] - line[m])); world[b] = arc(was, X[m + 1] - X[m]) @ T @ rest[b]; pos[b] = X[m].copy()


def key(arm, order, par, rest, head, frames, called):
    act = bpy.data.actions.new(called); act.use_fake_user = True; arm.animation_data.action = act; was = {}
    for f, world, pos in frames:
        for b in order:
            if b == "root" or b.startswith("handslot"): continue
            p = par[b]; up = world[p] @ rest[p].inverted() @ rest[b]; q = up.inverted() @ world[b]; pb = arm.pose.bones[b]; pb.rotation_mode = "QUATERNION"
            if b in was and q.dot(was[b]) < 0: q = -q
            was[b] = q.copy(); pb.rotation_quaternion = q; pb.keyframe_insert("rotation_quaternion", frame=f)
            if b == "hips": pb.location = rest[b].inverted() @ Vector(pos[b] - head[b]); pb.keyframe_insert("location", frame=f)
    tr = arm.animation_data.nla_tracks.new(); tr.name = called; tr.strips.new(called, 1, act); tr.mute = True; arm.animation_data.action = None


def shade(o, reach=.4, rays=40):
    """How open each point of the body lies to the sky round it, 0 to 1, for pack.mjs to paint into the coat (`_AO`)."""
    from mathutils.bvhtree import BVHTree
    me = o.data; me.calc_loop_triangles(); co = [v.co for v in me.vertices]; tree = BVHTree.FromPolygons(co, [tuple(t.vertices) for t in me.loop_triangles], all_triangles=True)
    g = math.pi * (3 - math.sqrt(5)); dirs = [Vector((math.sqrt(u) * math.cos(i * g), math.sqrt(u) * math.sin(i * g), math.sqrt(1 - u))) for i in range(rays) for u in [(i + .5) / rays]]; up = Vector((0, 0, 1)); out = []
    for v in me.vertices:
        q = up.rotation_difference(v.normal); at = v.co + v.normal * .006; open_ = 0
        for d in dirs:
            hit = tree.ray_cast(at, q @ d, reach)[3]; open_ += 1 if hit is None else min(1, hit / reach) ** 1.5
        out.append(open_ / rays)
    me.attributes.new("_AO", "FLOAT", "POINT").data.foreach_set("value", out)


FIGHT = ("Idle", "Idle_Combat", "Running_A", "1H_Melee_Attack_Slice_Diagonal", "2H_Melee_Attack_Chop", "Hit_A", "Death_A"); CAST = ("Spellcast_Raise", "Spellcast_Shoot"); DUEL = CAST + ("1H_Melee_Attack_Stab", "1H_Melee_Attack_Slice_Horizontal", "Blocking", "Dodge_Forward")
# the clips play/mobs.ts and play/bosses ask for, and the stock body they come from; what it lacks it borrows from the other, on the same rig
SETS = {
    "dead": ("skeleton_warrior", FIGHT + ("Walking_D_Skeletons", "1H_Melee_Attack_Chop", "1H_Melee_Attack_Stab")),
    "caster": ("skeleton_warrior", FIGHT + ("Walking_D_Skeletons", "1H_Melee_Attack_Chop") + CAST),
    "living": ("adv_knight", FIGHT + ("Walking_A", "1H_Melee_Attack_Chop", "1H_Melee_Attack_Stab")),
    "mage": ("adv_knight", FIGHT + ("Walking_A", "1H_Melee_Attack_Chop") + CAST),
    "boss": ("adv_knight", FIGHT + ("Walking_A",) + DUEL),
    "deadboss": ("skeleton_warrior", FIGHT + ("Walking_D_Skeletons",) + DUEL),
}


def make(name, spec, raw, models, stage):
    o, k, fix, look = load(f"{raw}/{spec['src']}", spec); j = joints(spec, fix); chains = spec.get("chains", [])
    j.setdefault("spine", j["hips"] * .55 + j["chest"] * .45)
    P, W, names = weights(o, spec, j, k, fix, chains, look); gaps = soles(o, look)
    which, clips = SETS[spec.get("clips", "dead")]; before = set(bpy.data.actions); karm, kj = kit(models, which); actions = {a.name.split("|")[-1]: a for a in bpy.data.actions if a not in before}
    if any(spec.get("from", {}).get(c, c) not in actions for c in clips):
        before = set(bpy.data.actions); other, _ = kit(models, "adv_knight" if which == "skeleton_warrior" else "skeleton_warrior"); bpy.data.objects.remove(other)
        for a in [a for a in bpy.data.actions if a not in before]: actions.setdefault(a.name.split("|")[-1].split(".")[0], a)
    clips = {n: spec.get("from", {}).get(n, n) for n in clips}  # a spearman's chop is a thrust
    A = match(j, kj, spec); arm, order, head, par, rest = build(o, spec, j, W, names, chains, fix, kj, karm, A)
    bake(arm, order, head, par, rest, o, spec, j, P, W, names, chains, kj, karm, A, clips, actions)
    for a in actions.values(): a.use_fake_user = False
    for a in [a for a in bpy.data.actions if a in actions.values() or a in before]: bpy.data.actions.remove(a)
    o.name = name; shade(o); o.data.calc_loop_triangles()
    bpy.ops.export_scene.gltf(filepath=f"{stage}/{name}.glb", export_format="GLB", export_yup=True, export_animations=True, export_animation_mode="NLA_TRACKS", export_materials="NONE", export_texcoords=True, export_normals=True, export_attributes=True, export_optimize_animation_size=True, export_force_sampling=True, export_frame_step=1)
    json.dump({b: [round(float(v), 4) for v in p] for b, p in j.items()}, open(f"{stage}/{name}.joints.json", "w"))
    print("FIGURE", name, len(o.data.loop_triangles), "triangles", len(names), "bones", len(clips), "clips", "box", np.round(P.min(0), 2).tolist(), np.round(P.max(0), 2).tolist(), "open edges", gaps, flush=True)


if __name__ == "__main__":
    spec_file, only, raw, models, stage = sys.argv[sys.argv.index("--") + 1:][:5]
    specs = json.load(open(spec_file)); os.makedirs(stage, exist_ok=True)
    for name in only.split(","): make(name, specs[name], raw, models, stage)
