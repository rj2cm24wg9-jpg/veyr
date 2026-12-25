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
        plate = np.array(g["plate"]) * (.82 + .25 * broad + .12 * (wear - .5) - .28 * np.exp(-(f / .07) ** 2) + .08 * np.exp(-((1 - f) / .1) ** 2))[..., None]
        col = col * (1 - on[..., None]) + plate * on[..., None]; h = h * (1 - on) + on * (1.6 + .9 * f); rough = rough * (1 - on) + on * (g.get("rough", .34) + .16 * wear); metal = on * g.get("metal", .85)
    return np.clip(col, 0, 1), h, np.clip(rough, .05, 1), metal


def breeches(Q, G, fc, sec, may, jf, side):
    """Of the faces that could be either, those a skirt hides: they face away from the leg with nothing of the figure beneath them, and the skirt lies further out. The skirt then ends at its own hem, not in rags of what is worn under it."""
    fn = np.cross(Q[G[:, 1]] - Q[G[:, 0]], Q[G[:, 2]] - Q[G[:, 0]]); fn /= np.maximum(np.linalg.norm(fn, axis=1, keepdims=True), 1e-12); axis, u = np.zeros_like(fc), np.zeros(len(G))
    for d in "LR": m = side == d; a = jf["hip" + d]; x = jf["knee" + d] - a; u[m] = np.clip((fc[m] - a) @ x / (x @ x), 0, 1); axis[m] = fc[m] - a - u[m][:, None] * x
    r = np.linalg.norm(axis, axis=1); axis /= np.maximum(r, 1e-12)[:, None]; tree = lambda m: BVHTree.FromPolygons([tuple(p) for p in Q], [tuple(int(i) for i in f) for f in G[m]]); every, cloth = tree(np.ones(len(G), bool)), tree(sec == TORSO)
    def meets(t, c, d, far, way): h = t.ray_cast(tuple(c + d * .004), tuple(d), max(far, .001)); return h[0] is not None and np.dot(h[1], d) * way > .2
    k = np.flatnonzero(may & ((axis * fn).sum(1) > .2)); k = k[[not meets(every, fc[i], -axis[i], r[i] - .01, -1) for i in k]]; may = np.zeros(len(G), bool); may[k] = True
    hid = np.zeros(len(G), bool); hid[k] = [meets(cloth, fc[i], fn[i], .3, 1) or meets(cloth, fc[i], axis[i], .3, 1) for i in k]; pairs = neighbours(G)
    under = tidy(hid & (u > .35), pairs, 2) & may   # higher up, what hangs from the belt lies over the skirt as the skirt does over the breeches
    bins = np.linspace(0, 1, 9); at = np.clip(np.digitize(u, bins) - 1, 0, 7); far = np.array([np.quantile(r[under & (at == b)], .9) if (under & (at == b)).sum() > 3 else np.nan for b in range(8)]); ok = ~np.isnan(far)
    if not ok.any(): return np.zeros(len(G), bool)
    may &= r < np.interp(u, (bins[:-1] + bins[1:])[ok] / 2, far[ok]) * 1.12 + .008   # and round the leg to where no skirt lies over it, no further out than those
    for _ in range(40): under |= grow(under, pairs, 1) & may
    print("   breeches under the skirt", int(under.sum())); return under


def fit(sid, spec, D, figures):
    """One figure → rest-pose armour for every person, as arrays."""
    P, F, UV, img = load_figure(os.path.join(figures, spec["src"] + ".glb"))
    P += np.array(spec.get("shift", [0, 0, 0]))
    if spec.get("flip"): P[:, 0] *= -1; F = F[:, ::-1]   # the good arm is always worked on as the left one
    boxes = [[[-9, 9], [-9, 9], [-9, spec["floor"]]]] if "floor" in spec else []
    for box in boxes + spec.get("drop", []):   # plinths, weapons, capes: boxes in figure space, cut along their own faces
        F, _, P, UV = carve(F, P, box, UV)
    for box in spec.get("cap", []):   # sawn-off horns: cut like a drop box, then close the hole
        lo, hi = np.array(box, float).T; ax = int(np.argmax(np.abs(lo) < 8) if (np.abs(lo) < 8).any() else np.argmax(np.abs(hi) < 8)); v = lo[ax] if abs(lo[ax]) < 8 else hi[ax]
        F, _, P, UV = split(F, P[:, ax] - v, np.ones(len(F), bool), P, UV); c = P[F].mean(1); F = F[~((c >= lo) & (c <= hi)).all(1)]; w = weld(P); e = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]); k = w[e]; key = np.sort(k, 1) @ [len(P), 1]; _, inv, cnt = np.unique(key, return_inverse=True, return_counts=True)
        rim = e[(cnt[inv.ravel()] == 1) & (np.abs(P[e][..., ax] - v) < 1e-4).all(1)]
        if len(rim): P = np.concatenate([P, P[rim].mean((0, 1))[None]]); UV = np.concatenate([UV, UV[rim[0]].mean(0)[None]]); F = np.concatenate([F, np.stack([rim[:, 1], rim[:, 0], np.full(len(rim), len(P) - 1)], 1)])
    for box in spec.get("press", []):   # what stands out of a smooth surface, such as the tongue of a strap: its points are drawn in between those round the box
        lo, hi = np.array(box, float).T; w = weld(P); first = np.zeros(w.max() + 1, int); first[w] = np.arange(len(P)); Q = P[first]; e = edges(w[F]); free = ((Q > lo) & (Q < hi)).all(1); e = e[free[e].any(1)]; deg = np.maximum(np.bincount(e.ravel(), minlength=len(Q)), 1)[:, None]
        for _ in range(800): s = np.zeros_like(Q); np.add.at(s, e[:, 0], Q[e[:, 1]]); np.add.at(s, e[:, 1], Q[e[:, 0]]); Q[free] = (s / deg)[free]
        print("   pressed flat", int(free.sum()), "points, the furthest by", np.linalg.norm(Q[w] - P, axis=1).max().round(3)); P = Q[w]
    if spec.get("soles"):   # boots sawn off a plinth are open below: each loop of that edge is closed over its middle, in one colour of the boot
        w = weld(P); e = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]); _, inv, cnt = np.unique(np.sort(w[e], 1) @ [len(P), 1], return_inverse=True, return_counts=True)
        rim = e[(cnt[inv.ravel()] == 1) & (np.abs(P[e][..., 2] - spec["floor"]) < 1e-4).all(1)]; loop = components(w[rim][:, [0, 1, 1]], w.max() + 1); made = 0
        for k in np.unique(loop):
            r = rim[loop == k]; o = len(P)
            if len(r) < 8: continue
            P = np.concatenate([P, np.stack([P[r[:, 1]], P[r[:, 0]], np.repeat(P[r].mean((0, 1))[None], len(r), 0)], 1).reshape(-1, 3)]); shade = bilinear(img["diffuse"], UV[r[:, 0]]).sum(1); UV = np.concatenate([UV, np.repeat(UV[r[np.argsort(shade)[len(r) // 3], 0]][None], 3 * len(r), 0)]); F = np.concatenate([F, np.arange(o, len(P)).reshape(-1, 3)]); made += len(r)
        print("   soles", made)
    def toned(tests):   # faces by colour: `chroma` is red over blue, `hue` 0 red, .5 brown, 1 yellow, `green` or `blue` over the other two, `light` the least green
        c = bilinear(img["diffuse"], UV[F].mean(1)); f = P[F].mean(1); bad = np.zeros(len(F), bool); ch = c[:, 0] - c[:, 2]; hue = (c[:, 1] - c[:, 2]) / np.maximum(ch, 1e-3)
        for t in tests:
            lo, hi = np.array(t.get("box", [[-9, 9]] * 3), float).T; on = c[:, 1] - np.maximum(c[:, 0], c[:, 2]) > t["green"] if "green" in t else c[:, 2] - np.maximum(c[:, 0], c[:, 1]) > t["blue"] if "blue" in t else (ch > t["chroma"]) & (hue >= t.get("hue", [-9, 9])[0]) & (hue <= t.get("hue", [-9, 9])[1])
            bad |= on & (c[:, 1] > t.get("light", -1)) & ((f >= lo) & (f <= hi)).all(1)
        return tidy(bad, neighbours(weld(P)[F]))
    if "drop_tone" in spec: F, _, P, UV = parted(F, toned(spec["drop_tone"]), P, UV)   # faces, hair, bare bone and capes
    for box in spec.get("plug", []):   # a hole, such as the one an ear leaves in a hood: its edge is drawn together over the middle, and it is given a piece of the picture that looks like the cloth round it
        lo, hi = np.array(box, float).T; w = weld(P); e = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]); _, inv, cnt = np.unique(np.sort(w[e], 1) @ [len(P), 1], return_inverse=True, return_counts=True)
        rim = e[(cnt[inv.ravel()] == 1) & ((P[e] >= lo) & (P[e] <= hi)).all((1, 2))]
        if not len(rim): raise SystemExit("nothing to plug in %s" % box)
        n = np.cross(P[rim[:, 1]] - P[rim[0, 0]], P[rim[:, 0]] - P[rim[0, 0]]).sum(0); n /= np.linalg.norm(n); mid = P[rim].mean((0, 1)) + n * .004; T = np.stack([P[rim[:, 1]], P[rim[:, 0]], np.repeat(mid[None], len(rim), 0)], 1).reshape(-1, 3)
        c = P[F].mean(1); by = F[((c > lo - .05) & (c < hi + .05)).all(1)]; q, t = P[by], UV[by]; size = lambda a, b: a[:, 0] * b[:, 1] - a[:, 1] * b[:, 0]; turn = size(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]); wide = np.sqrt(np.abs(turn).sum() / np.linalg.norm(np.cross(q[:, 1] - q[:, 0], q[:, 2] - q[:, 0]), axis=1).sum())
        a = P[rim[0, 0]] - mid; a -= n * (a @ n); a /= np.linalg.norm(a); flat = np.stack([(T - mid) @ a, (T - mid) @ np.cross(n, a) * np.sign(np.median(turn))], 1) * wide * .4; at = t.mean(1); look = bilinear(img["diffuse"], (at[:, None] + flat[None]).reshape(-1, 2)).reshape(len(at), len(flat), 3); usual = np.median(bilinear(img["diffuse"], at), 0)
        k = np.abs(look - usual).sum(-1).max(1).argmin(); o = len(P); print("   plugged", len(rim), "edges at", np.round(mid, 3).tolist(), "in the colour", np.round(look[k].mean(0), 3).tolist(), "of", np.round(usual, 3).tolist()); P = np.concatenate([P, T]); UV = np.concatenate([UV, at[k] + flat]); F = np.concatenate([F, np.arange(o, len(P)).reshape(-1, 3)])
    if "patch_tone" in spec:   # the figure's own skin showing in the cloth: painted like the nearest face that is not
        bad = np.flatnonzero(toned(spec["patch_tone"])); good = np.setdiff1d(np.arange(len(F)), bad); c = P[F].mean(1); print("   patched", len(bad))
        if len(bad): t = kdtree(c[good]); o = len(P); UV = np.concatenate([UV, np.repeat(np.array([UV[F[good[t.find(c[i])[1]]]].mean(0) for i in bad]), 3, 0)]); P = np.concatenate([P, P[F[bad]].reshape(-1, 3)]); F = F.copy(); F[bad] = np.arange(o, o + 3 * len(bad)).reshape(-1, 3)
    F, P, UV = compact(F, P, UV)
    jf = figure_joints(spec["joints"]); side = lambda p: np.where(p[:, 0] > 0, "L", "R")
    def along(p, a, b):
        r = np.zeros(len(p))
        for d in "LR": m = side(p) == d; x = jf[b + d] - jf[a + d]; r[m] = ((p[m] - jf[a + d]) @ x) / (x @ x)
        return r
    def near_limb(p, a, b, r): t = np.clip(along(p, a, b), 0, 1); return np.array([np.linalg.norm(q - (jf[a + d] * (1 - k) + jf[b + d] * k)) < r for q, k, d in zip(p, t, side(p))])
    half = "L" if spec.get("mirror", True) else None
    for a, b, ts, r in (("elbow", "wrist", (spec["cuff"], spec.get("wrist", .93)), .13), ("knee", "ankle", (.55, spec["boot"], .9), .2)):
        for t in ts:
            F, _, P, UV = split(F, along(P, a, b) - t, near_limb(P[F].mean(1), a, b, r), P, UV)
    if "waist" in spec: F, _, P, UV = split(F, P[:, 2] - spec["hem"], np.abs(P[F].mean(1)[:, 0]) < .34, P, UV)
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
    for box in spec.get("skirt", []): lo, hi = np.array(box, float).T; keep |= ((fc >= lo) & (fc <= hi)).all(1) & (fn[:, 1] * np.sign(fc[:, 1] - jf["pelvis"][1]) > .3)   # cloth hanging free has no skin behind it: its outer side stays
    gone = np.flatnonzero(~keep); lab = components(G[gone], n); ids, cnt = np.unique(lab, return_counts=True); fold = gone[np.isin(lab, ids[cnt <= 12])]; keep[fold] = True; print("   folds kept", len(fold))   # a crease of the outside, not a lining: without it there is a slit
    lab = components(G[keep], n); ids, cnt = np.unique(lab, return_counts=True)
    print("FIT", sid, "tris", len(F), "outer", int(keep.sum()), "shells", len(ids))
    for c in ids[np.argsort(-cnt)][:12]:
        q = Q[G[keep][lab == c]].reshape(-1, 3); print("   shell", int((lab == c).sum()), np.round(q.min(0), 2).tolist(), np.round(q.max(0), 2).tolist())
    idx = np.flatnonzero(keep); small = np.isin(lab, ids[cnt < spec.get("crumbs", 60)]); F, G = F[idx[~small]], G[idx[~small]]
    E = edges(G); BW = smooth(BW, E, spec.get("soft", 6)); S = BW @ group
    if spec.get("collar", 9) < 9:   # the helm comes away from the collar along a line, not from face to face
        v = BW[w]; F, _, P, UV, v = split(F, (v @ group)[:, SEGI["head"]] - .5, P[F][:, :, 2].max(1) > spec["collar"], P, UV, v); F, _, P, UV, v = split(F, P[:, 2] - spec["collar"], (v @ group)[:, SEGI["head"]][F].mean(1) > .5, P, UV, v)
        w = weld(P); n = w.max() + 1; first = np.zeros(n, int); first[w] = np.arange(len(P)); Q = P[first]; G = w[F]; BW = v[first]; E = edges(G); S = BW @ group
    fs = S[G].mean(1); s = lambda k: fs[:, SEGI[k + "L"]] + fs[:, SEGI[k + "R"]]; fc = Q[G].mean(1)
    tf, ts = along(fc, "elbow", "wrist"), along(fc, "knee", "ankle"); sec = np.full(len(F), TORSO)
    arm = s("arm") + s("fore") + s("hand"); leg = s("thigh") + s("shin") + s("foot")
    sec[arm > .5] = ARM; sec[(arm > .5) & (tf > .02)] = SLEEVE; sec[(s("fore") + s("hand") > .5) & (tf > spec["cuff"])] = CUFF; sec[(s("fore") + s("hand") > .5) & (tf > spec.get("wrist", .93))] = HAND
    sec[leg > .5] = THIGH; sec[(s("shin") + s("foot") > .5) & (ts > .55)] = SHIN; sec[(s("shin") + s("foot") > .5) & (ts > spec["boot"])] = SHAFT; sec[(s("foot") > .5) & (ts > .9)] = FOOT
    sec[(fs[:, SEGI["head"]] > .5) & (fc[:, 2] > spec.get("collar", 9))] = HELM
    lab = components(G, n)   # a skirt hangs from the waist: any shell that reaches it is chest armour however close to the thigh it hangs
    if "waist" in spec:
        for c in np.unique(lab[(leg > .5) & (fc[:, 2] > spec["hem"])]):
            m = lab == c
            if fc[m][:, 2].max() > spec["waist"] and "legs_below" not in spec: sec[m & (sec >= THIGH) & (fc[:, 2] > spec["hem"])] = TORSO
    if "legs_below" in spec: sec[(sec == TORSO) & (fc[:, 2] < spec["legs_below"])] = THIGH   # trousers that run into the belt
    for box in spec.get("skirt", []): lo, hi = np.array(box, float).T; sec[((fc >= lo) & (fc <= hi)).all(1)] = TORSO   # loincloths and tabards
    if "waist" in spec and spec.get("breeches", True): sec[breeches(Q, G, fc, sec, (sec == TORSO) & (leg > .5) & (fc[:, 2] < spec["waist"]), jf, side(fc))] = THIGH
    print("   sections", {int(k): int((sec == k).sum()) for k in np.unique(sec)})
    ok = np.isin(sec, [k for sl in spec["slots"] for k in SLOT[sl] if k != HAND and k in spec.get("sections", range(99))]); F, G, sec = F[ok], G[ok], sec[ok]
    # back to the rest pose. Skirts move with the torso here, and share the thighs' swing once worn
    S = BW @ group; skirt = np.zeros(n, bool); skirt[G[sec == TORSO]] = True; skirt &= S[:, [SEGI[k + d] for k in ("thigh", "shin") for d in "LR"]].sum(1) > .02
    S[skirt] = np.eye(len(SEG))[SEGI["torso"]]; R = unpose(Q, S, maps); bi = {str(b).split(":")[-1]: k for k, b in enumerate(bones)}
    k = np.clip((jr["pelvis"][2] + .05 - R[:, 2]) / .2, 0, 1) * spec.get("swing", .85); l = np.clip(R[:, 0] / .16 + .5, 0, 1); X = np.zeros_like(BW); X[:, bi["Hips"]] = 1 - k; X[:, bi["LeftUpLeg"]] = k * l; X[:, bi["RightUpLeg"]] = k * (1 - l)
    low = skirt & (R[:, 2] < jr["pelvis"][2] + .1); BW[low] = X[low]; E = edges(G); BW = smooth(BW, E, 2)
    ref = Body(V, FB, body); a = np.unique(G[np.isin(sec, (ARM, SLEEVE))]); stray = np.zeros(n, bool); stray[a] = [ref.bvh.find_nearest(R[i])[3] > .12 for i in a]   # shreds of a cape or a strap that hang off the arm
    ok = ~(stray[G].any(1) & np.isin(sec, (ARM, SLEEVE))); F, G, sec = F[ok], G[ok], sec[ok]; E = edges(G); print("   stray", int((~ok).sum()))
    if "open" in spec or "comb" in spec:   # boxes on the body at rest: where another figure's plate takes over, and where rags of a cape hang
        r, v, was = R[w], BW[w], len(F)
        for how, a in [(carve, [b]) for b in spec.get("open", [])] + [(comb, b) for b in spec.get("comb", []) if not spec.get("under")]: F, i, r, P, UV, v = how(F, r, *a, P, UV, v); sec = sec[i]
        for box, _ in spec.get("comb", []) if not spec.get("under") else []: r = hemmed(F, r, box, r)
        w = weld(P); n = w.max() + 1; first = np.zeros(n, int); first[w] = np.arange(len(P)); G = w[F]; R, BW = r[first], v[first]; E = edges(G); print("   opened and combed: %d faces, now %d" % (was, len(F)))
    laid = np.zeros(n)   # an edge left there comes down to `lay` off the skin, not from one point to the next but over 6 cm
    if "lay" in spec:
        far = np.full(n, np.inf); _, at, _, e = rims(G, R); e = at[e]
        for box in spec["open"] + [b for b, _ in spec.get("comb", [])]: lo, hi = np.array(box, float).T; far[e[((R[e] > lo - .02) & (R[e] < hi + .02)).all((1, 2))]] = 0
        laid = np.clip(1.15 - reach(E, np.linalg.norm(R[E[:, 0]] - R[E[:, 1]], axis=1), far) / .06, 0, 1)
    vs = np.full(n, -1); vs[G.ravel()] = np.repeat(sec, 3); gap = np.array([GAP.get(int(q), 0) for q in vs]) + spec.get("loose", 0); used = np.unique(G)
    helm = vs == HELM; gap[helm] = -1
    lift = lambda p, b: (lambda q: np.where((vs == FOOT)[:, None], np.stack([p[:, 0], p[:, 1], np.maximum(p[:, 2], 0)], 1), q))(push_out(p, normals(p, G), b, gap, E))
    gn = list(D["groups"]); head = np.flatnonzero((D["G"][:, gn.index("scalp")] | D["G"][:, gn.index("ears")]) & body)
    if helm.any():   # a helm is rigid: grow it evenly until it clears the skull, never dent it
        hv = np.flatnonzero(helm); hN = normals(R, G); mid = V[head].mean(0); up = V[head][:, 2].min(); k = spec.get("helm", 1.0)
        for _ in range(30):
            q = mid + (R[hv] - mid) * k; g = np.array([ref.gap(a, b)[0] for a, b in zip(q[::3], hN[hv[::3]]) if a[2] > up and (a - mid) @ b > .3 * np.linalg.norm(a - mid)])   # its outside only
            if not len(g) or np.quantile(g, .04) > .004: break
            k += .01
        R[hv] = mid + (R[hv] - mid) * k + np.array(spec.get("helm_at", [0, 0, 0])); BW[hv] = 0; BW[hv, bi["Head"]] = 1; print("    helm scale %.2f" % k)
        if "cowl" in spec: own = components(G[sec == HELM], n); ids, cnt = np.unique(own, return_counts=True); R[np.unique(G[sec == HELM][own != ids[cnt.argmax()]]), 1] += spec["cowl"]   # dark cloth inside a hood goes back behind the wearer's brow
        if "brim" in spec:   # a hat pulled over the eyes goes up, from its brim on; the hood under it stretches along
            z, rise, crown = spec["brim"]; h = R[hv, 2] - jr["neck"][2] - z; R[hv, 2] += np.clip(h / .085 + 1, 0, 1) ** 1.3 * (rise - np.maximum(h, 0) * (1 - crown)); print("    brim at %.3f, neck joint at %.3f" % (jr["neck"][2] + z, jr["neck"][2]))
        if "brow" in spec:   # the edge over the brow, ragged where the figure's face was cut away, becomes one line
            z, wide, rise = spec["brow"]; e = G[sec == HELM]; e = np.sort(np.concatenate([e[:, [0, 1]], e[:, [1, 2]], e[:, [2, 0]]]), 1); u, cnt = np.unique(e, axis=0, return_counts=True); v = np.unique(u[(cnt == 1) & (np.abs(R[u][:, :, 0]).max(1) > 1e-5)]); goal = jr["neck"][2] + z + rise * (R[:, 0] / wide) ** 2
            v = v[(np.abs(R[v, 0]) < wide) & (R[v, 1] < mid[1]) & (np.abs(R[v, 2] - goal[v]) < .04)]
            if not len(v): raise SystemExit("no edge of the helm within 4 cm of the brow line at %.3f" % (jr["neck"][2] + z))
            print("    brow: %d points moved by up to %.3f" % (len(v), np.abs(R[v, 2] - goal[v]).max())); R[v, 2] = goal[v]
    trunk = FB[((W @ group)[:, [SEGI[k + d] for k in ("arm", "fore", "hand") for d in "LR"]].sum(1) < .5)[FB].all(1)]
    def settle(p, b):
        p = lift(p, b)
        if laid.any():
            c = Body(b.P, trunk, body); N = normals(p, G); d = np.zeros_like(p)
            for i in np.flatnonzero(laid * ~helm): a, q = (c if vs[i] == TORSO else b).gap(p[i], N[i]); d[i] = q * max(0, a - spec["lay"]) * laid[i]
            p = p - smooth(d, E, 2)
        if "hug" not in spec: return p
        b = Body(b.P, trunk, body); N = normals(p, G); g = [b.gap(a, n) for a, n in zip(p, N)]; d = np.array([max(0, x[0] - spec["hug"]) for x in g]); return p - smooth(np.array([x[1] for x in g]) * d[:, None], E, 3)   # borrowed plates lie close, under the figure's own
    R = settle(R, ref); NR = normals(R, G); pos = {"_ref": R}
    for p in PEOPLE:
        T = D["V_" + p].astype(float); c = carry(R, NR, ref, T, E)
        if helm.any(): a, M, t = similarity(V[head], T[head]); c = np.where(helm[:, None], a * R @ M.T + t, c)
        pos[p] = settle(c, Body(T, FB, body))
        if "nasal" in spec and helm.any():   # the bar before the nose stands off it, as far as this nose needs
            wide, top, tip = spec["nasal"]; h = R[:, 2] - jr["neck"][2]; t = np.clip((top - h) / (top - tip), 0, 1) * (helm & (np.abs(R[:, 0]) < wide) & (h > tip - .03) & (R[:, 1] < V[head][:, 1].min())); k = np.flatnonzero(t > .5); b = Body(T, FB, body)
            if not len(k): raise SystemExit("no nose bar at %s" % spec["nasal"])
            was = pos[p][:, 1].copy()
            for _ in range(8): pos[p][:, 1] -= t * max(0, max(.004 - b.depth(pos[p][i]) for i in k))
            print("    nose bar of", len(k), "points forward by %.3f" % (was - pos[p][:, 1]).max())
        d = np.linalg.norm(pos[p] - R, axis=1)[used]; print("   ", p, "moved mean %.3f max %.3f" % (d.mean(), d.max()))
    return dict(F=F, UV=UV, W=BW[w], sec=sec, mid=np.abs(P[:, 0]) < 1e-5, pos={k: v[w] for k, v in pos.items()}, img=img, spec=spec)


def tree_of(P, F):
    """Both halves of a one-sided mesh, for "is anything in front of this" tests."""
    n = len(P); return BVHTree.FromPolygons([tuple(p) for p in np.concatenate([P, P * [-1, 1, 1]])], [tuple(int(i) for i in f) for f in np.concatenate([F, F[:, ::-1] + n])])


def covered(tree, c, n, back=.0, reach=.14):
    """For points c facing n: does the armour lie over them, straight ahead or to most sides? A plate met from its outer side lies beside them, as the ribs' does for an arm."""
    out = np.zeros(len(c), bool)
    def over(p, way): q = tree.ray_cast(tuple(p), tuple(way), reach + back); return q[0] is not None and np.dot(q[1], way) > 0
    for i, (p, d) in enumerate(zip(c, n)):
        u = unit(np.cross(d, [0, 0, 1.0]) + [1e-6, 0, 0]); v = np.cross(d, u); hit = [over(p + d * (.001 - back), unit(d + k)) for k in (0 * u, .6 * u, -.6 * u, .6 * v, -.6 * v)]; out[i] = hit[0] and sum(hit) >= 3
    return out


def lining(D, slots, P, F, sec, cape):
    """The body's own surface as arming clothes, only where a set leaves a hole: skin never shows through armour. `cape`: how far down the back, from the neck joint, what hangs 5 cm off or more covers nothing."""
    bones, W, V, FB = D["bones"], D["W"].astype(float), D["V__ref"].astype(float), D["F"]; jr = body_joints(bones, D["H__ref"], D["T__ref"]); _, arm, _, tf = shown_skin(D, "_ref"); N = normals(V, FB); head = W[:, [i for i, b in enumerate(bones) if str(b).endswith(("Neck", "Head"))]].sum(1) > .35
    grp = np.zeros((len(bones), len(SEG))); grp[np.arange(len(bones)), [bone_segment(b) for b in bones]] = 1; S = W @ grp; s = lambda k: S[:, SEGI[k + "L"]] + S[:, SEGI[k + "R"]]
    cloth = D["body"] & ~head & ~arm & (V[:, 0] > -1e-4); legs = s("thigh") + s("shin"); x = jr["ankleL"] - jr["kneeL"]; ts = ((V - jr["kneeL"]) @ x) / (x @ x); fc, fn = V[FB].mean(1), np.cross(V[FB[:, 1]] - V[FB[:, 0]], V[FB[:, 2]] - V[FB[:, 0]]); fn /= np.maximum(np.linalg.norm(fn, axis=1, keepdims=True), 1e-12)
    out = []; low = jr["pelvis"][2]
    for slot, kind, want in (("chest", 2, (fc[:, 2] > low - .06) & (tf[FB].mean(1) < .03) & (legs[FB].mean(1) < .75)), ("legs", 3, (fc[:, 2] < low + .10) & (ts[FB].mean(1) < 1.0) & (s("foot")[FB].mean(1) < .5) & (legs[FB].mean(1) > .02))):
        if slot not in slots: continue
        idx = np.flatnonzero(want & cloth[FB].all(1)); own = np.isin(sec, SLOT[slot])
        t = tree_of(P, F[own]) if own.any() else None; bare = ~covered(t, fc[idx], fn[idx]) if t else np.ones(len(idx), bool); k = np.flatnonzero((fn[idx][:, 1] > .3) & (fc[idx][:, 2] > jr["neck"][2] - cape))
        if t and len(k): bare[k] |= ~covered(t, fc[idx[k]], fn[idx[k]], reach=.05)
        pairs = neighbours(FB[idx]); seen = tidy(bare, pairs, 2); bare = grow(seen, pairs, 2); f = idx[bare]
        if not len(f): continue
        key = np.concatenate([FB[f].reshape(-1, 1), np.round(D["FUV"][f].reshape(-1, 2) * 1e5).astype(np.int64)], 1); _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); v = FB[f].ravel()[first]; q = {}
        off = np.where(np.isin(v, FB[idx[seen]]), .0035, -.002)[:, None]   # under a plate it sinks, or it would come through where the two lie close
        for k in ("_ref",) + PEOPLE: B = D["V_" + k].astype(float); q[k] = B[v] + normals(B, FB)[v] * off
        a, t = S[v][:, [SEGI["armL"], SEGI["foreL"]]].sum(1), ts[v]; out.append(dict(F=inv.ravel().reshape(-1, 3), UV=D["FUV"][f].reshape(-1, 2)[first].astype(float), W=W[v], pos=q, sec=np.where(a > .5, ARM, TORSO) if kind == 2 else np.where(t > .55, SHIN, THIGH), kind=kind)); print("   lining", slot, "tris", len(f), "of", len(idx))
    return out


def trim_neck(jr, cut, F, sec, src, arrs, P):
    """Plates end at a clean line round the neck: what a figure's own helm leaves behind above it goes. `z` over the neck joint at its middle, `tilt` higher at the back, `r` how far out, `back` how far out behind."""
    y = lambda q: q[:, 1] - jr["neck"][1]; over = lambda q: q[:, 2] - (jr["neck"][2] + cut.get("z", 0) + cut.get("tilt", .3) * y(q)); out = lambda q: np.hypot(q[:, 0], y(q)) - cut.get("r", .15) - (cut.get("back", cut.get("r", .15)) - cut.get("r", .15)) * np.clip(y(q) / .06, 0, 1); own = np.isin(sec, (TORSO, ARM))
    F, i, *arrs = split(F, over(P), own & (out(P)[F] < 0).any(1), *arrs); sec, src, own = sec[i], src[i], own[i]; P = arrs[-1]
    F, i, *arrs = split(F, out(P), own & (over(P)[F] > -1e-5).all(1), *arrs); sec, src, own = sec[i], src[i], own[i]; P = arrs[-1]
    gone = own & (over(P)[F].mean(1) > 0) & (out(P)[F].mean(1) < 0); F, sec, src = F[~gone], sec[~gone], src[~gone]; cutaway = int(gone.sum())
    if "helm" in cut:   # and the helm at a line of its own: [z, tilt]
        z, tilt = cut["helm"]; low = lambda q: q[:, 2] - (jr["neck"][2] + z + tilt * y(q)); F, i, *arrs = split(F, low(P), sec == HELM, *arrs); sec, src = sec[i], src[i]; P = arrs[-1]; gone = (sec == HELM) & (low(P)[F].mean(1) < 0); F, sec, src = F[~gone], sec[~gone], src[~gone]; cutaway += int(gone.sum())
    # scraps: helm that never reaches the face, and islands of plate about the neck
    w = weld(P); n = w.max() + 1; T = P[F]; top = T[:, :, 2].max(1); size = np.linalg.norm(np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]), axis=1) / 2; about = (np.hypot(T.mean(1)[:, 0], y(T.mean(1))) < .32) & (T.mean(1)[:, 2] > jr["neck"][2] - .13); gone = np.zeros(len(F), bool)
    for own, bad in ((sec == HELM, lambda m: top[m].max() < jr["neck"][2] + cut.get("reach", .07)), (np.isin(sec, (TORSO, ARM)), lambda m: about[m].all() and size[m].sum() < .0022)):
        k = np.flatnonzero(own); lab = components(w[F[k]], n)
        for c in np.unique(lab): m = k[lab == c]; gone[m] = bad(m)
    print("   neck: cut away", cutaway, "scraps", int(gone.sum())); return F[~gone], sec[~gone], src[~gone], arrs


def standard(D, reach, nape=.22):
    """A standing collar on the wearer's own neck, under the plates and above them: the neckline of any suit ends against it. `reach`: how far below the neck joint it goes; `nape`: how steeply it rises behind."""
    bones, W, V, FB = D["bones"], D["W"].astype(float), D["V__ref"].astype(float), D["F"]; jr = body_joints(bones, D["H__ref"], D["T__ref"]); y = V[:, 1] - jr["neck"][1]
    top, low = V[:, 2] - (jr["neck"][2] + .058 + np.where(y > 0, nape, .22) * y), V[:, 2] - (jr["neck"][2] - reach + .3 * y); ok = D["body"] & (V[:, 0] > -1e-4) & (np.hypot(V[:, 0], y) < .16)
    f = np.flatnonzero(ok[FB].all(1) & (top[FB].min(1) < 0) & (low[FB].max(1) > 0)); key = np.concatenate([FB[f].reshape(-1, 1), np.round(D["FUV"][f].reshape(-1, 2) * 1e5).astype(np.int64)], 1); _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); v = FB[f].ravel()[first]; F = inv.ravel().reshape(-1, 3)
    names = ("_ref",) + PEOPLE; at, dn = [], []
    for k in names: B = D["V_" + k].astype(float); N = normals(B, FB)[v]; at.append(B[v] + N * .0065); dn.append(N)
    arrs = [D["FUV"][f].reshape(-1, 2)[first].astype(float), W[v], top[v], low[v], *at, *dn]
    F, _, *arrs = split(F, arrs[2], np.ones(len(F), bool), *arrs); F, _, *arrs = split(F, arrs[3], np.ones(len(F), bool), *arrs); F = F[(arrs[2][F].mean(1) < 0) & (arrs[3][F].mean(1) > 0)]
    # its upper edge turns in to the skin, so it has a thickness
    e = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]); e = e[(np.abs(arrs[2][e]) < 1e-5).all(1)]; u, k = np.unique(e, return_inverse=True); k = k.reshape(-1, 2); o = len(arrs[0]); n = len(names)
    rim = [a[u] for a in arrs]; rim[0] = rim[0] + [0, .006]
    for j in range(n): rim[4 + j] = rim[4 + j] - rim[4 + n + j] * .0075 - [0, 0, .002]
    F = np.concatenate([F, np.stack([e[:, 1], e[:, 0], k[:, 0] + o], 1), np.stack([e[:, 1], k[:, 0] + o, k[:, 1] + o], 1)]); arrs = [np.concatenate([a, b]) for a, b in zip(arrs, rim)]; print("   collar tris", len(F))
    return dict(F=F, UV=arrs[0], W=arrs[1], pos=dict(zip(names, arrs[4:4 + n])), sec=np.full(len(F), TORSO), kind=2)


def paint_lining(style, p, uv, broad):
    """Ring mail, a quilted arming coat, or plain hide. `uv` is in metres."""
    k, c = next(iter(style.items())); c = np.array(c); fine = noise(p, 700)
    if k == "mail":
        s = .0085; a, b = uv[..., 0] / s, uv[..., 1] / (s * .8); a = a + .5 * (np.floor(b) % 2); r = np.hypot(a % 1 - .5, (b % 1 - .5) * .9); ring = np.exp(-((r - .36) / .13) ** 2); return c * (.22 + .95 * ring)[..., None] * (.8 + .35 * broad)[..., None], 1.5 * ring, .42 + .2 * (1 - ring), .75 * np.clip(ring * 1.4, 0, 1)
    if k == "quilt":
        a, b = (uv[..., 0] + uv[..., 1]) / .052, (uv[..., 0] - uv[..., 1]) / .052; h = np.sqrt(np.abs(np.sin(np.pi * a)) * np.abs(np.sin(np.pi * b))); return c * (.55 + .5 * h + .2 * (broad - .5) + .16 * (fine - .5))[..., None], 2.4 * h + .3 * fine, .92 - .05 * h, 0 * h
    return c * (.78 + .34 * broad + .16 * (fine - .5))[..., None], .5 * fine + .4 * noise(p, 220, 5), .74 - .1 * broad, 0 * broad


def assemble(sid, spec, D, parts, out, size=1024):
    """Glove, lining, mirrored halves, one packed atlas, one GLB with a morph target per person."""
    def cut(r, how, *a):   # one of the cuts of fitlib, on everything a part carries
        names, was = list(r["pos"]), len(r["F"]); r["F"], i, _, r["UV"], r["W"], mid, *ps = how(r["F"], *a, r["UV"], r["W"], r["mid"].astype(float), *r["pos"].values()); r["sec"], r["mid"], r["pos"] = r["sec"][i], mid > .999, dict(zip(names, ps)); return was - len(r["F"])
    def combed(r):
        for box, wide in r["spec"].get("comb", []): print("   combed", r["spec"]["src"], cut(r, lambda F, *a: comb(F, a[3], box, wide, *a))); r["pos"] = {k: hemmed(r["F"], r["pos"]["_ref"], box, v) for k, v in r["pos"].items()}
    main = [r for r in parts if not r["spec"].get("under")]; n = 0; cp, cf = [], []
    for r in main: cp.append(r["pos"]["_ref"]); cf.append(r["F"] + n); n += len(cp[-1])
    for r in parts:   # borrowed plates: only where the figure's own armour has a hole
        if r["spec"].get("under"):
            P, F = r["pos"]["_ref"], r["F"]; tree = tree_of(np.concatenate(cp), np.concatenate(cf)); fn = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]); fn /= np.maximum(np.linalg.norm(fn, axis=1, keepdims=True), 1e-12); pairs = neighbours(weld(P)[F])
            keep = grow(tidy(~covered(tree, P[F].mean(1), fn, .03, .10), pairs, 3), pairs, 4); print("   borrowed", int(keep.sum()), "of", len(F))
            cut(r, parted, ~keep, P); combed(r)
    F, UV, W, sec, src, seam = [], [], [], [], [], []; pos = {k: [] for k in parts[0]["pos"]}; o = 0
    for n, r in enumerate(parts):
        f, uv, w4, sm, *ps = compact(r["F"], r["UV"], r["W"], r["mid"] & r["spec"].get("mirror", True), *r["pos"].values()); F.append(f + o); seam.append(sm); UV.append(uv); W.append(w4); sec.append(r["sec"]); src.append(np.full(len(f), n)); o += len(uv)
        for k, v in zip(pos, ps): pos[k].append(v)
    F, UV, W, sec, src, seam = (np.concatenate(x) for x in (F, UV, W, sec, src, seam)); pos = {k: np.concatenate(v) for k, v in pos.items()}; nf = len(F)
    for v in pos.values(): v[seam, 0] = 0   # fitting nudges the cut edge off the middle: put it back, or the two halves part down the back
    if "neck" in spec:
        names = [k for k in pos if k != "_ref"]; F, sec, src, (UV, W, *ps) = trim_neck(body_joints(D["bones"], D["H__ref"], D["T__ref"]), spec["neck"], F, sec, src, [UV, W, *(pos[k] for k in names), pos["_ref"]], pos["_ref"]); pos = {"_ref": ps[-1], **dict(zip(names, ps))}; nf = len(F)
    for box in spec.get("hem", []): pos = {k: hemmed(F, pos["_ref"], box, v) for k, v in pos.items()}   # edges that come from a border between two pieces, drawn smooth
    for n, r in enumerate(parts):   # of the cloth in a hood, what runs on inside every wearer's head goes: nobody should see it, least of all through the corner of an eye
        if "cowl" in r["spec"]:
            own = (src == n) & (sec == HELM); v = np.unique(F[own]); deep = np.ones(len(UV)); deep[v] = -1
            for p in pos:
                if p != "_ref": b = Body(D["V_" + p].astype(float), D["F"], D["body"]); deep[v] = np.maximum(deep[v], [b.depth(pos[p][i]) for i in v])
            for p in pos:   # and round the eyes, whose sockets are open
                if p != "_ref":
                    for s in "lr": eye = D["V_" + p][D["G"][:, D["groups"].tolist().index("joint-%s-eye" % s)]].mean(0); deep[v] = np.minimum(deep[v], np.linalg.norm(pos[p][v] - eye, axis=1) - .024)
            F, i, UV, W, deep, *ps = split(F, deep + .002, own, UV, W, deep, *pos.values()); sec, src, own = sec[i], src[i], own[i]; pos = dict(zip(pos, ps)); gone = own & (deep[F].mean(1) < -.002); F, sec, src = F[~gone], sec[~gone], src[~gone]; nf = len(F); print("   cowl inside the head", int(gone.sum()))
    extra = lining(D, spec["slots"], pos["_ref"], F, sec, spec.get("cape", 0)) if "lining" in spec else []
    if spec.get("standard"): extra.append(standard(D, spec["standard"], spec.get("nape", .22)))
    # a vertex shared by two sections is doubled, so a section can be shown on its own
    u, inv = np.unique(np.stack([F.ravel(), np.repeat(sec, 3)], 1), axis=0, return_inverse=True); F = inv.ravel().reshape(-1, 3); vsec = u[:, 1]; UV, W = UV[u[:, 0]], W[u[:, 0]]; pos = {k: v[u[:, 0]] for k, v in pos.items()}; area = lambda f, x: np.sqrt(np.linalg.norm(np.cross(x[f[:, 1]] - x[f[:, 0]], x[f[:, 2]] - x[f[:, 0]]), axis=1).sum()); flat = lambda x: np.pad(x, ((0, 0), (0, 1)))
    ex = [np.zeros((nf, 3, 9))]; ex[0][:, :, :2] = UV[F]; ex[0][:, :, 8] = src[:, None]; UV = UV.copy()
    for n in range(len(parts)): m = np.unique(F[src == n]); f = F[src == n]; UV[m] = UV[m] * area(f, pos["_ref"]) / area(f, flat(UV)) + [5 * n, 0] if len(f) else UV[m]   # figures were textured at different scales: even them out, then pack
    if "glove" in spec: gl = glove(D, spec["glove"].get("thick", .004)); extra = [dict(gl, sec=np.full(len(gl["UV"]), HAND), kind=1)] + extra
    for n, e in enumerate(extra):   # hands get a little more texture (first person looks straight at them), linings less
        f = e["F"]; m = e["UV"] * area(f, e["pos"]["_ref"]) / area(f, flat(e["UV"])); x = np.zeros((len(f), 3, 9)); x[:, :, 2:5] = e["pos"]["_ref"][f]; x[:, :, 5:7] = np.stack([e["along"], e["back"]], 1)[f] if e["kind"] == 1 else m[f]; x[:, :, 7] = e["kind"]; ex.append(x)
        F = np.concatenate([F, f + len(UV)]); UV = np.concatenate([UV, m * {1: 1.25}.get(e["kind"], .8) - [9 + 5 * n, 9]]); W = np.concatenate([W, e["W"]]); vsec = np.concatenate([vsec, e["sec"]]); pos = {p: np.concatenate([v, e["pos"][p]]) for p, v in pos.items()}
    ex = np.concatenate(ex); C = pack_uv(pos["_ref"], F, UV); F, UV, W, vsec, *ps = resplit(F, C, W, vsec, *pos.values()); pos = dict(zip(pos, ps)); A, mask = raster(UV, F, size, ex); kind = np.where(mask, np.round(A[..., 7]), -1)
    col, nrm, orm = (np.zeros((size, size, 3), np.float32) for _ in range(3)); nrm[...] = (.5, .5, 1)
    for n, r in enumerate(parts):
        m = (kind == 0) & (np.round(A[..., 8]) == n)
        if m.any(): col[m], nrm[m], orm[m] = (bilinear(r["img"][k], A[m][:, :2]) for k in ("diffuse", "normal", "orm")); col, orm = recolour(r["spec"], col, orm, m)
    for k in (1, 2, 3):
        m = kind == k
        if not m.any(): continue
        c, h, ro, me = paint_glove(spec, A[..., 2:5], A[..., 5], A[..., 6], None, m) if k == 1 else paint_lining(spec["lining"], A[..., 2:5], A[..., 5:7], noise(A[..., 2:5], 40, 3))
        col[m] = np.clip(c, 0, 1)[m]; orm[m] = np.stack([np.ones_like(ro), ro, me], -1)[m]; nrm[m] = height_to_normal(h, m, spec["glove"].get("bump", .55) if k == 1 else .6)[m]
    tex = {k: png(bleed(v, mask, 10)) for k, v in (("base", col), ("normal", nrm), ("orm", orm))}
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
    if "cool_to" in spec: x = np.clip((c[:, 2] - c[:, 0] - .06) / .06, 0, 1)[:, None] * (me < .4)[:, None]; c = c * (1 - x) + x * c.mean(-1, keepdims=True) * np.array(spec["cool_to"])   # glowing vials and the like
    a, b = spec.get("rough", [1, 0]); o[:, 1] = np.clip(o[:, 1] * a + b, .05, 1); o[:, 2] = me; col[m] = c; orm[m] = o; return col, orm


if __name__ == "__main__":
    a = sys.argv[sys.argv.index("--") + 1:]; D = dict(np.load(a[0])); src = json.load(open(os.path.join(HERE, "armour_sources.json")))
    for sid in a[3].split(","):
        parts = [fit(sid, {**src["figures"][p["src"]], **p}, D, a[1]) for p in src["sets"][sid]["parts"]]; assemble(sid, src["sets"][sid], D, parts, a[2])
