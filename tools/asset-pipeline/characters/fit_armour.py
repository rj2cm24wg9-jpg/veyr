"""Turn a static armoured figure into armour every character can wear.
   blender -b --factory-startup -P fit_armour.py -- BODIES.npz FIGURES_DIR OUT_DIR set[,set]

The figure's joints (armour_sources.json) pose our reference body into the figure; the figure then takes that body's skin
weights, is moved back to the rest pose, loses its inner lining, is cut into the five equipment slots and is carried to each
character's own body. See Docs/art/CHARACTER_PIPELINE.md."""
import bpy, json, os, sys
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from fitlib import *

HELM, TORSO, ARM, SLEEVE, CUFF, HAND, THIGH, SHIN, SHAFT, FOOT = 0, 10, 11, 12, 20, 21, 30, 31, 40, 41
SLOT = {"head": (HELM,), "chest": (TORSO, ARM, SLEEVE), "hands": (CUFF, HAND), "legs": (THIGH, SHIN), "feet": (SHAFT, FOOT)}
GAP = {HELM: .004, TORSO: .016, ARM: .012, SLEEVE: .008, CUFF: .017, HAND: .003, THIGH: .010, SHIN: .007, SHAFT: .015, FOOT: .006}


def load_figure(path):
    bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=path); bpy.context.view_layer.update()
    o = max((o for o in bpy.data.objects if o.type == "MESH"), key=lambda o: len(o.data.vertices)); me = o.data
    P = np.array([o.matrix_world @ v.co for v in me.vertices]); P[:, 2] -= P[:, 2].min(); me.calc_loop_triangles()
    F = np.array([t.vertices[:] for t in me.loop_triangles]); uv = np.zeros((len(P), 2)); L = me.uv_layers[0].data
    for l in me.loops: uv[l.vertex_index] = L[l.index].uv
    img = {}
    for im in bpy.data.images:
        if im.size[0]:
            a = np.empty(im.size[0] * im.size[1] * 4, np.float32); im.pixels.foreach_get(a); img[im.name.split(".")[0]] = a.reshape(im.size[1], im.size[0], 4)[..., :3]
    return P, F, uv, img


def compact(F, *arrs):
    u, inv = np.unique(F, return_inverse=True); return (inv.reshape(F.shape),) + tuple(a[u] for a in arrs)


PEOPLE = ("hallam", "edric", "aldric", "corin", "isolde")


def glove(D, thick):
    """Our own left hand as a glove: five jointed fingers, which the fused figures never have."""
    bones, W, V, FB = D["bones"], D["W"].astype(float), D["V__ref"].astype(float), D["F"]; jr = body_joints(bones, D["H__ref"], D["T__ref"])
    hand = W[:, [i for i, b in enumerate(bones) if "LeftHand" in str(b)]].sum(1); ax = jr["wristL"] - jr["elbowL"]; t = ((V - jr["elbowL"]) @ ax) / (ax @ ax)
    m = D["body"] & (V[:, 0] > 0) & ((hand > .5) | ((t > .84) & (W[:, list(bones).index("mixamorig:LeftForeArm")] > .3))); keep = m[FB].all(1); F, UV3 = FB[keep], D["FUV"][keep]
    key = np.concatenate([F.reshape(-1, 1), np.round(UV3.reshape(-1, 2) * 1e5).astype(np.int64)], 1); _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    vid = F.ravel()[first]; G = inv.ravel().reshape(-1, 3); UV = UV3.reshape(-1, 2)[first]; pos = {}
    for k in ("_ref",) + PEOPLE: B = D["V_" + k].astype(float); N = normals(B, FB); pos[k] = B[vid] + N[vid] * (thick * np.clip((t[vid] - .82) / .1, .35, 1))[:, None]
    # how far along the hand each point lies: 0 wrist, 1 knuckle, 2 and 3 the finger joints, 4 the tip
    i = {str(b).split(":")[-1]: k for k, b in enumerate(bones)}; H, T = D["H__ref"].astype(float), D["T__ref"].astype(float); along = np.zeros(len(vid)); hb = [k for k, b in enumerate(bones) if "LeftHand" in str(b)]
    own = np.array(hb)[W[vid][:, hb].argmax(1)]
    for k in hb:
        n = str(bones[k]); s = own == k; h, q = H[k], (H[i["LeftHandMiddle1"]] if n.endswith("LeftHand") else T[k]); a = q - h; u = np.clip(((V[vid[s]] - h) @ a) / (a @ a), 0, 1); along[s] = u + (0 if n.endswith("LeftHand") else int(n[-1]))
    E = edges(weld(V[vid])[G]); wv = weld(V[vid]); a2 = np.zeros(wv.max() + 1); a2[wv] = along; along = smooth(a2, E, 2)[wv]
    back = unit(np.cross(H[i["LeftHandIndex1"]] - H[i["LeftHand"]], H[i["LeftHandPinky1"]] - H[i["LeftHand"]])); nv = normals(V, FB)[vid]
    if (nv[own == i["LeftHand"]] @ back).mean() == 0 or back @ np.array([1, 0, 0]) < 0: back = -back
    return dict(F=G, UV=UV, pos=pos, W=W[vid], along=along, back=nv @ back, thumb=np.array(["Thumb" in str(bones[k]) for k in own]))


def paint_glove(spec, p, along, back, thumb, mask):
    """Leather, or leather backed with riveted plates. Returns colour, height, roughness and metal per texel."""
    g = spec["glove"]; base = np.array(g["leather"]); fine, broad = noise(p, 900), noise(p, 60, 3); col = base * (.72 + .35 * broad + .22 * (fine - .5))[..., None]; h = .25 * fine + .3 * noise(p, 260, 5); rough = .78 - .12 * broad; metal = np.zeros(mask.shape)
    crease = np.minimum.reduce([np.abs(along - k) for k in (1, 2, 3)]); h -= .9 * np.exp(-(crease / .05) ** 2); col *= (1 - .3 * np.exp(-(crease / .07) ** 2))[..., None]
    if "plate" in g:
        on = np.clip((back - .12) / .08, 0, 1); n = np.where(along < 1, 5.0, 3.0); f = (along * n) % 1; edge = np.exp(-((1 - f) / .09) ** 2) + np.exp(-(f / .05) ** 2); wear = noise(p, 420, 9)
        plate = np.array(g["plate"]) * (.82 + .25 * broad + .12 * (wear - .5) - .45 * np.exp(-(f / .07) ** 2) + .18 * np.exp(-((1 - f) / .1) ** 2))[..., None]
        col = col * (1 - on[..., None]) + plate * on[..., None]; h = h * (1 - on) + on * (2.2 + 1.6 * f); rough = rough * (1 - on) + on * (g.get("rough", .34) + .16 * wear); metal = on * g.get("metal", .85)
    return np.clip(col, 0, 1), h, np.clip(rough, .05, 1), metal


def fit(sid, spec, D, figures):
    """One figure → rest-pose armour for every person, as arrays."""
    P, F, UV, img = load_figure(os.path.join(figures, spec["src"] + ".glb"))
    P += np.array(spec.get("shift", [0, 0, 0]))
    if spec.get("flip"): P[:, 0] *= -1; F = F[:, ::-1]   # the good arm is always worked on as the left one
    if "drop_tone" in spec:   # faces, bare bone and the like, by colour
        c = bilinear(img["diffuse"], UV[F].mean(1)); f = P[F].mean(1); bad = np.zeros(len(F), bool)
        for t in spec["drop_tone"]: lo, hi = np.array(t.get("box", [[-9, 9]] * 3), float).T; bad |= (np.linalg.norm(c - np.array(t["rgb"]), axis=1) < t["r"]) & ((f >= lo) & (f <= hi)).all(1)
        F = F[~bad]
    for b in spec.get("drop", []):   # weapons, plinths, capes: boxes in figure space
        lo, hi = np.array(b, float).T; c = P[F].mean(1); F = F[~((c >= lo) & (c <= hi)).all(1)]
    F, P, UV = compact(F, P, UV)
    jf = figure_joints(spec["joints"]); side = lambda p: np.where(p[:, 0] > 0, "L", "R")
    def along(p, a, b):
        r = np.zeros(len(p))
        for d in "LR": m = side(p) == d; x = jf[b + d] - jf[a + d]; r[m] = ((p[m] - jf[a + d]) @ x) / (x @ x)
        return r
    def near_limb(p, a, b, r): t = np.clip(along(p, a, b), 0, 1); return np.array([np.linalg.norm(q - (jf[a + d] * (1 - k) + jf[b + d] * k)) < r for q, k, d in zip(p, t, side(p))])
    half = "L" if spec.get("mirror", True) else None
    for a, b, ts, r in (("elbow", "wrist", (spec["cuff"], .93), .13), ("knee", "ankle", (.55, spec["boot"], .9), .2)):
        for t in ts:
            F, _, P, UV = split(F, along(P, a, b) - t, near_limb(P[F].mean(1), a, b, r), P, UV)
    if half: F, _, P, UV = split(F, P[:, 0], np.ones(len(F), bool), P, UV); F = F[(P[F].mean(1)[:, 0] > 0) == (half == "L")]; F, P, UV = compact(F, P, UV)
    bones, W, V, FB, body = D["bones"], D["W"].astype(float), D["V__ref"].astype(float), D["F"], D["body"]
    jr = body_joints(bones, D["H__ref"], D["T__ref"]); maps = segment_maps(jr, jf, spec["lat"])
    seg = np.array([bone_segment(b) for b in bones]); group = np.zeros((len(bones), len(SEG))); group[np.arange(len(bones)), seg] = 1
    posed = Body(pose(V, W @ group, maps), FB, body)
    w = weld(P); n = w.max() + 1; first = np.zeros(n, int); first[w] = np.arange(len(P)); Q = P[first]; G = w[F]; NQ = normals(Q, G)
    BW = np.zeros((n, len(bones))); face = np.zeros(n)
    for v in range(n):
        i, a, face[v] = posed.near(Q[v], NQ[v]); BW[v] = a @ W[i]
    # inner lining: faces that look at the skin with no skin nearby looking the same way
    fn = np.cross(Q[G[:, 1]] - Q[G[:, 0]], Q[G[:, 2]] - Q[G[:, 0]]); fn /= np.maximum(np.linalg.norm(fn, axis=1, keepdims=True), 1e-12); fc = Q[G].mean(1)
    keep = np.array([posed.near(c, m)[2] > -0.1 for c, m in zip(fc, fn)])
    lab = components(G[keep], n); ids, cnt = np.unique(lab, return_counts=True)
    print("FIT", sid, "tris", len(F), "outer", int(keep.sum()), "shells", len(ids))
    for c in ids[np.argsort(-cnt)][:12]:
        q = Q[G[keep][lab == c]].reshape(-1, 3); print("   shell", int((lab == c).sum()), np.round(q.min(0), 2).tolist(), np.round(q.max(0), 2).tolist())
    idx = np.flatnonzero(keep); small = np.isin(lab, ids[cnt < spec.get("crumbs", 60)]); F, G = F[idx[~small]], G[idx[~small]]
    E = edges(G); BW = smooth(BW, E, spec.get("soft", 6)); S = BW @ group
    fs = S[G].mean(1); s = lambda k: fs[:, SEGI[k + "L"]] + fs[:, SEGI[k + "R"]]; fc = Q[G].mean(1)
    tf, ts = along(fc, "elbow", "wrist"), along(fc, "knee", "ankle"); sec = np.full(len(F), TORSO)
    arm = s("arm") + s("fore") + s("hand"); leg = s("thigh") + s("shin") + s("foot")
    sec[arm > .5] = ARM; sec[(arm > .5) & (tf > .02)] = SLEEVE; sec[(s("fore") + s("hand") > .5) & (tf > spec["cuff"])] = CUFF; sec[(s("fore") + s("hand") > .5) & (tf > .93)] = HAND
    sec[leg > .5] = THIGH; sec[(s("shin") + s("foot") > .5) & (ts > .55)] = SHIN; sec[(s("shin") + s("foot") > .5) & (ts > spec["boot"])] = SHAFT; sec[(s("foot") > .5) & (ts > .9)] = FOOT
    sec[(fs[:, SEGI["head"]] > .5) & (fc[:, 2] > spec.get("collar", 9))] = HELM
    lab = components(G, n)   # a skirt hangs from the waist: any shell that reaches it is chest armour however close to the thigh it hangs
    if "waist" in spec:
        for c in np.unique(lab[(leg > .5) & (fc[:, 2] > spec["hem"])]):
            m = lab == c
            if fc[m][:, 2].max() > spec["waist"] and "legs_below" not in spec: sec[m & (sec >= THIGH) & (fc[:, 2] > spec["hem"])] = TORSO
    if "legs_below" in spec: sec[(sec == TORSO) & (fc[:, 2] < spec["legs_below"])] = THIGH   # trousers that run into the belt
    print("   sections", {int(k): int((sec == k).sum()) for k in np.unique(sec)})
    ok = np.isin(sec, [k for sl in spec["slots"] for k in SLOT[sl] if k != HAND]); F, G, sec = F[ok], G[ok], sec[ok]
    # back to the rest pose. Skirts move with the torso here, and share the thighs' swing once worn
    S = BW @ group; skirt = np.zeros(n, bool); skirt[G[sec == TORSO]] = True; skirt &= S[:, SEGI["thighL"]] + S[:, SEGI["thighR"]] > .02
    S[skirt] = np.eye(len(SEG))[SEGI["torso"]]; R = unpose(Q, S, maps); bi = {str(b).split(":")[-1]: k for k, b in enumerate(bones)}
    k = np.clip((jr["pelvis"][2] + .04 - R[:, 2]) / .3, 0, 1) * spec.get("swing", .55); l = np.clip(R[:, 0] / .16 + .5, 0, 1); X = np.zeros_like(BW); X[:, bi["Hips"]] = 1 - k; X[:, bi["LeftUpLeg"]] = k * l; X[:, bi["RightUpLeg"]] = k * (1 - l)
    low = skirt & (R[:, 2] < jr["pelvis"][2] + .1); BW[low] = X[low]; E = edges(G); BW = smooth(BW, E, 2)
    vs = np.full(n, -1); vs[G.ravel()] = np.repeat(sec, 3); gap = np.array([GAP.get(int(q), 0) for q in vs]) + spec.get("loose", 0); used = np.unique(G)
    ref = Body(V, FB, body); helm = vs == HELM; gap[helm] = -1
    lift = lambda p, b: (lambda q: np.where((vs == FOOT)[:, None], np.stack([p[:, 0], p[:, 1], np.maximum(p[:, 2], 0)], 1), q))(push_out(p, normals(p, G), b, gap, E))
    gn = list(D["groups"]); head = np.flatnonzero((D["G"][:, gn.index("scalp")] | D["G"][:, gn.index("ears")]) & body)
    if helm.any():   # a helm is rigid: grow it evenly until it clears the skull, never dent it
        hv = np.flatnonzero(helm); hN = normals(R, G); mid = V[head].mean(0); up = V[head][:, 2].min(); k = spec.get("helm", 1.0)
        for _ in range(30):
            q = mid + (R[hv] - mid) * k; g = np.array([ref.gap(a, b)[0] for a, b in zip(q[::3], hN[hv[::3]]) if a[2] > up])
            if np.quantile(g, .04) > .004: break
            k += .01
        R[hv] = mid + (R[hv] - mid) * k + np.array(spec.get("helm_at", [0, 0, 0])); BW[hv] = 0; BW[hv, bi["Head"]] = 1; print("    helm scale %.2f" % k)
    R = lift(R, ref); NR = normals(R, G); pos = {"_ref": R}
    for p in PEOPLE:
        T = D["V_" + p].astype(float); c = carry(R, NR, ref, T, E)
        if helm.any(): a, M, t = similarity(V[head], T[head]); c = np.where(helm[:, None], a * R @ M.T + t, c)
        pos[p] = lift(c, Body(T, FB, body)); d = np.linalg.norm(pos[p] - R, axis=1)[used]; print("   ", p, "moved mean %.3f max %.3f" % (d.mean(), d.max()))
    return dict(F=F, UV=UV, W=BW[w], sec=sec, pos={k: v[w] for k, v in pos.items()}, img=img, spec=spec)


def assemble(sid, spec, D, parts, out, size=1024):
    """Glove, mirrored halves, one packed atlas, one GLB with a morph target per person."""
    F, UV, W, sec, src = [], [], [], [], []; pos = {k: [] for k in parts[0]["pos"]}; o = 0
    for n, r in enumerate(parts):
        f, uv, w4, *ps = compact(r["F"], r["UV"], r["W"], *r["pos"].values()); F.append(f + o); UV.append(uv); W.append(w4); sec.append(r["sec"]); src.append(np.full(len(f), n)); o += len(uv)
        for k, v in zip(pos, ps): pos[k].append(v)
    F, UV, W, sec, src = (np.concatenate(x) for x in (F, UV, W, sec, src)); pos = {k: np.concatenate(v) for k, v in pos.items()}; nf = len(F)
    # a vertex shared by two sections is doubled, so a section can be shown on its own
    u, inv = np.unique(np.stack([F.ravel(), np.repeat(sec, 3)], 1), axis=0, return_inverse=True); F = inv.ravel().reshape(-1, 3); vsec = u[:, 1]; UV, W = UV[u[:, 0]], W[u[:, 0]]; pos = {k: v[u[:, 0]] for k, v in pos.items()}; old = UV.copy(); gl = None
    # figures were textured at different scales: even them out, then pack
    for n in range(len(parts)): m = np.unique(F[:nf][src == n]); f = F[:nf][src == n]; P = pos["_ref"]; a2 = np.abs(np.cross(np.pad(UV[f[:, 1]] - UV[f[:, 0]], ((0, 0), (0, 1))), np.pad(UV[f[:, 2]] - UV[f[:, 0]], ((0, 0), (0, 1))))[:, 2]).sum(); a3 = np.linalg.norm(np.cross(P[f[:, 1]] - P[f[:, 0]], P[f[:, 2]] - P[f[:, 0]]), axis=1).sum(); UV[m] = UV[m] * np.sqrt(a3 / a2) + [5 * n, 0]
    if "glove" in spec:
        gl = glove(D, spec["glove"].get("thick", .004)); o = len(UV); a = lambda f, x: np.sqrt(np.linalg.norm(np.cross(x[f[:, 1]] - x[f[:, 0]], x[f[:, 2]] - x[f[:, 0]]), axis=1).sum())
        k = a(gl["F"], gl["pos"]["_ref"]) / a(gl["F"], np.pad(gl["UV"], ((0, 0), (0, 1)))) * 1.25   # a little more texture on the hands: first person looks straight at them
        F = np.concatenate([F, gl["F"] + o]); UV = np.concatenate([UV, gl["UV"] * k - 9]); W = np.concatenate([W, gl["W"]]); vsec = np.concatenate([vsec, np.full(len(gl["UV"]), HAND)]); pos = {p: np.concatenate([v, gl["pos"][p]]) for p, v in pos.items()}
    new = pack_uv(pos["_ref"], F, UV); tex = {}; ex = np.zeros((len(F), 3, 9)); ex[:nf, :, :2] = old[F[:nf]]; ex[:nf, :, 8] = src[:, None]
    if gl: g3 = gl["F"]; ex[nf:, :, 2:5] = gl["pos"]["_ref"][g3]; ex[nf:, :, 5] = gl["along"][g3]; ex[nf:, :, 6] = gl["back"][g3]; ex[nf:, :, 7] = 1
    A, mask = raster(new, F, size, ex); fig = mask & (A[..., 7] < .5); hand = mask & ~fig
    col, nrm, orm = (np.zeros((size, size, 3), np.float32) for _ in range(3)); nrm[...] = (.5, .5, 1)
    for n, r in enumerate(parts):
        m = fig & (np.round(A[..., 8]) == n)
        if m.any(): col[m], nrm[m], orm[m] = (bilinear(r["img"][k], A[m][:, :2]) for k in ("diffuse", "normal", "orm")); col, orm = recolour(r["spec"], col, orm, m)
    if hand.any():
        c, h, ro, me = paint_glove(spec, A[..., 2:5], A[..., 5], A[..., 6], None, hand); col[hand] = c[hand]; orm[hand] = np.stack([np.ones_like(ro), ro, me], -1)[hand]; nrm[hand] = height_to_normal(h, hand, spec["glove"].get("bump", .55))[hand]
    tex = {k: png(bleed(v, mask, 10)) for k, v in (("base", col), ("normal", nrm), ("orm", orm))}; UV = new
    flip = np.concatenate([np.array([p["spec"].get("mirror", True) for p in parts])[src], np.ones(len(F) - nf, bool)])   # left halves and the left glove make the right ones
    F2 = F[flip]; u, inv = np.unique(F2, return_inverse=True); o = len(UV); sw = swap_sides(D["bones"]); F = np.concatenate([F, inv.reshape(-1, 3)[:, ::-1] + o]); UV = np.concatenate([UV, UV[u]]); W = np.concatenate([W, W[u][:, sw]]); vsec = np.concatenate([vsec, vsec[u]])
    pos = {k: np.concatenate([v, v[u] * [-1, 1, 1]]) for k, v in pos.items()}
    for v in pos.values(): v[np.abs(v[:, 0]) < 1e-3, 0] = 0
    F, UV, W, vsec, *ps = merge_same(F, [(pos["_ref"], 1e-5), (UV, 1e-6), (vsec, 1)], UV, W, vsec, *pos.values()); pos = dict(zip(pos, ps)); mid = np.abs(pos["_ref"][:, 0]) < 1e-9; W[mid] = (W[mid] + W[mid][:, sw]) / 2
    P = pos.pop("_ref"); N = normals(P, F, weld(P)); J, w4 = top4(W); g = Glb(); mat = g.material(sid, *(g.image(tex[k], sid + "_" + k) for k in ("base", "normal", "orm")), doubleSided=True)
    g.mesh(sid, P, N, UV, F, J, w4, vsec, mat, targets=pos, extras={"bones": [str(b) for b in D["bones"]]}); path = os.path.join(out, sid + ".glb"); g.save(path)
    print("OUT", sid, "verts", len(P), "tris", len(F), "tris by section", {int(k): int((vsec[F[:, 0]] == k).sum()) for k in np.unique(vsec)}, os.path.getsize(path) >> 10, "kB")


def recolour(spec, col, orm, m):
    """Per-figure grading. `swap` moves one cloth colour to another; metal in this world's weak sky light needs a mid-grey base."""
    c, o = col[m].astype(float), orm[m].copy()
    for w in spec.get("swap", []):
        a, b = np.array(w["from"], float), np.array(w["to"], float); d = c / np.maximum(c.sum(-1, keepdims=True), 1e-4) - a / a.sum(); k = np.clip(1.6 - np.linalg.norm(d, axis=-1) / w.get("r", .08), 0, 1)[:, None]; c = c * (1 - k) + k * np.clip(c.mean(-1, keepdims=True) / a.mean(), 0, 2.2) * b
    g = spec.get("grade", {}); lum = c.mean(-1, keepdims=True); me = np.minimum(o[:, 2], spec.get("metal_max", .85)); on = (me > .4)[:, None]; g2 = spec.get("grade_metal", g)
    for q, k in ((g, ~on), (g2, on)): x = lum + (c - lum) * q.get("sat", 1); x = np.clip(np.clip(x * np.array(q.get("tint", [1, 1, 1])), 0, 1) ** q.get("gamma", 1) * q.get("gain", 1), 0, 1); c = np.where(k, x, c)
    a, b = spec.get("rough", [1, 0]); o[:, 1] = np.clip(o[:, 1] * a + b, .05, 1); o[:, 2] = me; col[m] = c; orm[m] = o; return col, orm


if __name__ == "__main__":
    a = sys.argv[sys.argv.index("--") + 1:]; D = dict(np.load(a[0])); src = json.load(open(os.path.join(HERE, "armour_sources.json")))
    for sid in a[3].split(","):
        parts = [fit(sid, {**src["figures"][p["src"]], **p}, D, a[1]) for p in src["sets"][sid]["parts"]]; assemble(sid, src["sets"][sid], D, parts, a[2])
