"""Build the playable people: blender -b -P build_people.py -- BODIES.npz OUT_DIR id[,id]   (needs the MPFB add-on and its CC0 packs)

Each person becomes one GLB: skin, eyes and everyday clothes in one opaque mesh, hair in one alpha mesh, both cut into sections
the game can hide, on the shared 52-joint `mixamorig:` skeleton. Skin that clothes always cover is not shipped."""
import bpy, json, os, sys
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from fitlib import *
from people_lib import DATA, asset, make_person, quiet

FACE, SCALP, FOREARM, HAND_SKIN, EYE, NECK, TORSO, ARM, SLEEVE, BELT, THIGH, SHIN, KNEE, SHAFT, FOOT, HAIR, BEARD, BROW, LASH = 0, 1, 2, 3, 4, 5, 10, 11, 12, 13, 30, 31, 32, 40, 41, 50, 51, 52, 53
DRESS = ("rehmanpolanski_viking_tunic", "rehmanpolanski_viking_pants", "rehmanpolanski_viking_boots")
DENSITY = {FACE: 2.5, SCALP: 1.0, FOREARM: 1.0, HAND_SKIN: 1.7, EYE: 2.4, NECK: 2.5, TORSO: 1.15, ARM: 1.15, SLEEVE: 1.0, BELT: 1.15, THIGH: .85, SHIN: .85, KNEE: .85, SHAFT: 1.0, FOOT: 1.0}


def image(path):
    im = bpy.data.images.load(path); a = np.empty(im.size[0] * im.size[1] * 4, np.float32); im.pixels.foreach_get(a); a = a.reshape(im.size[1], im.size[0], 4).copy(); bpy.data.images.remove(im); return a


def texture_of(kind, name):
    for l in open(asset(kind, name, "mhmat")):
        if l.startswith("diffuseTexture"): return os.path.join(DATA, kind, name, l.split(None, 1)[1].strip())


def part(o, bones):
    """A fitted garment as arrays, with a vertex per UV corner."""
    me = o.data; me.calc_loop_triangles(); M = np.array(o.matrix_world); V = np.array([v.co for v in me.vertices]) @ M[:3, :3].T + M[:3, 3]
    vi = np.array([t.vertices[:] for t in me.loop_triangles]); li = np.array([t.loops[:] for t in me.loop_triangles]); uv = np.empty(len(me.loops) * 2, np.float32); me.uv_layers[0].data.foreach_get("uv", uv); uv = uv.reshape(-1, 2)[li]
    gi = {g.index: bones.index(g.name) for g in o.vertex_groups if g.name in bones}; W = np.zeros((len(V), len(bones)))
    for v in me.vertices:
        for g in v.groups:
            if g.group in gi: W[v.index, gi[g.group]] = g.weight
    return corner_verts(V, vi, uv, W)


def corner_verts(V, vi, uv, W):
    key = np.concatenate([vi.reshape(-1, 1), np.round(uv.reshape(-1, 2) * 1e5).astype(np.int64)], 1); _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); v = vi.ravel()[first]
    return dict(P=V[v], N=normals(V, vi)[v], F=inv.ravel().reshape(-1, 3), UV=uv.reshape(-1, 2)[first].astype(float), W=W[v], vid=v)


def islands(F, UV, P, dens):
    """Give every UV island the texture its section deserves, before packing."""
    lab = components(F, len(P)); a3 = np.linalg.norm(np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]), axis=1); e, f = UV[F[:, 1]] - UV[F[:, 0]], UV[F[:, 2]] - UV[F[:, 0]]; a2 = np.abs(e[:, 0] * f[:, 1] - e[:, 1] * f[:, 0]); R = UV.copy(); x = 0.0
    for c in np.unique(lab):
        m = lab == c; v = np.unique(F[m]); k = np.sqrt((a3[m] * dens[m] ** 2).sum() / max(a2[m].sum(), 1e-12)); u = (UV[v] - UV[v].min(0)) * k; R[v] = u + [x, 0]; x += u[:, 0].max() + .02
    return R


def blur(a, r):
    for ax in (0, 1):
        k = np.exp(-(np.arange(-2 * r, 2 * r + 1) / r) ** 2 / 2); k /= k.sum(); a = sum(np.roll(a, i, ax) * w for i, w in zip(range(-2 * r, 2 * r + 1), k))
    return a


def person(pid, spec, D, out, size=2048):
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    quiet(); got = make_person(spec, dress=DRESS + ((spec["moustache"],) if spec.get("moustache") else ())); bones = [str(b) for b in D["bones"]]; V = D["V_" + pid].astype(float); H = D["H_" + pid].astype(float); W = D["W"].astype(float); gn = list(D["groups"]); jr = body_joints(bones, D["H_" + pid], D["T_" + pid])
    # skin: head, neck and collar, forearms and hands
    head, arm, hand, tf = shown_skin(D, pid)
    F, UV3 = D["F"], D["FUV"].astype(float); keep = head[F].all(1) | arm[F].all(1); s = corner_verts(V, F[keep], UV3[keep], W); s["N"] = normals(V, F)[s["vid"]]; f = s["vid"][s["F"]]; g = lambda n: D["G"][:, gn.index(n)]
    sec = np.where(arm[f].all(1), np.where((hand[f].mean(1) > .5) | (tf[f].mean(1) > .97), HAND_SKIN, FOREARM), np.where(g("scalp")[f].all(1), SCALP, np.where(W[f][..., bones.index("mixamorig:Head")].mean(1) < .5, NECK, FACE))); parts = [(s, sec, image(texture_of("skins", spec["skin"])))]
    m = g("lips") & (np.abs(V[:, 0]) < .012); jr["lip"] = np.array([0, 0, V[m][:, 2].max()]); lips = g("lips")[s["vid"]].astype(float); marks = [np.concatenate([lips[:, None], V[s["vid"]]], 1)]
    e = part(got["eyes"], bones); ei = image(os.path.join(DATA, "eyes", "materials", spec["eyes"] + "_eye.png")); see = bilinear(ei, e["UV"][e["F"]].mean(1))[:, 3] > .3; e["F"] = e["F"][see]; e["W"][:] = 0; e["W"][:, bones.index("mixamorig:Head")] = 1; parts.append((e, np.full(len(e["F"]), EYE), ei))
    for name in DRESS:
        q = part(got[name], bones); w = q["W"][q["F"]].mean(1); c = q["P"][q["F"]].mean(1); S = lambda *n: w[:, [i for i, x in enumerate(bones) if any(x.endswith(k) for k in n)]].sum(1); d = np.where(c[:, 0] > 0, "L", "R")
        al = lambda a, z: np.array([((p - jr[a + k]) @ (jr[z + k] - jr[a + k])) / ((jr[z + k] - jr[a + k]) ** 2).sum() for p, k in zip(c, d)])
        if "tunic" in name: sec = np.where(S("Arm", "Hand") > .5, np.where(q["UV"][q["F"]][..., 1].mean(1) < .287, SLEEVE, ARM), TORSO); sec[(q["UV"][q["F"]][..., 0].mean(1) > .86) & (sec == TORSO)] = BELT
        elif "pants" in name: sec = np.where((al("knee", "ankle") > .55) & (S("Leg", "Foot") > .5), SHIN, np.where(al("hip", "knee") > .5, KNEE, THIGH))
        else: sec = np.where(al("knee", "ankle") > .86, FOOT, SHAFT)
        im = image(texture_of("clothes", name)); parts.append((q, sec, wool(im) if "tunic" in name else im))
    o = 0; P, N, UV, WW, FF, SE, IM, M4 = ([] for _ in range(8))
    for k, (q, sec, im) in enumerate(parts):
        P.append(q["P"]); N.append(q["N"]); UV.append(q["UV"]); WW.append(q["W"]); FF.append(q["F"] + o); SE.append(sec); IM.append(np.full(len(q["F"]), k)); M4.append(marks[0] if k == 0 else np.concatenate([np.zeros((len(q["P"]), 1)), q["P"]], 1)); o += len(q["P"])
    P, N, UV, WW, FF, SE, IM, M4 = (np.concatenate(x) for x in (P, N, UV, WW, FF, SE, IM, M4))
    UV0 = UV; pre = islands(FF, UV, P, np.array([DENSITY[int(q)] for q in SE])); C = pack_uv(P, FF, pre, .0025); ex = np.concatenate([UV0[FF], np.repeat(IM[:, None, None], 3, 1), np.repeat(SE[:, None, None], 3, 1), M4[FF]], 2)
    FF, new, P, N, WW = resplit(FF, C, P, N, WW); A, mask = raster(new, FF, size, ex); im_id = np.round(A[..., 2]).astype(int); se = np.round(A[..., 3]).astype(int); col = np.zeros((size, size, 3), np.float32)
    for k, (_, _, im) in enumerate(parts): m = mask & (im_id == k); col[m] = bilinear(im, A[m][:, :2])[:, :3]
    m = mask & (se == EYE); col[m] = np.clip(col[m], 0, 1) ** 1.35
    # relief from the photographs themselves: pores, lines and weave are the fine part of their brightness
    skin = mask & (se < TORSO) & (se != EYE); cloth = mask & (se >= TORSO); eye = mask & (se == EYE); lip = np.clip(A[..., 4], 0, 1) * skin; full = bleed(col, mask, 12); lum = full.mean(-1); fine = lum - blur(lum, 5); p3 = A[..., 5:8]
    col = finish_skin(spec, col, skin & np.isin(se, (FACE, SCALP, NECK)), p3, jr, lip); H_ = np.where(skin, fine * .85 * spec.get("relief", 1), np.where(cloth, fine * 2.0, 0)); nrm = height_to_normal(H_, mask, size / 256)
    rough = np.where(skin, np.clip(.57 - .9 * fine, .42, .7), np.where(eye, .1, np.where(se >= SHAFT, .62 - fine, .92))); rough = rough * (1 - lip) + .36 * lip
    ao = np.clip(1 + 3.0 * np.minimum(lum - blur(lum, 14), 0), .55, 1); orm = np.stack([np.where(eye, 1, ao), rough, np.zeros_like(ao)], -1)
    key = np.stack([FF.ravel(), np.repeat(SE, 3)], 1); u, inv = np.unique(key, axis=0, return_inverse=True); FF = inv.ravel().reshape(-1, 3); vs = u[:, 1]; i = u[:, 0]
    G = Glb(); joints = []; par = D["parent"]   # rest rotations are identity, so a finger curl or a retarget is just a rotation in body axes
    for k, n in enumerate(bones):
        G.j["nodes"].append({"name": n, "translation": y_up((H[k] - (H[par[k]] if par[k] >= 0 else 0))[None])[0].tolist()}); joints.append(k)
        if par[k] >= 0: G.j["nodes"][par[k]].setdefault("children", []).append(k)
    ib = np.tile(np.eye(4, dtype=np.float32), (len(bones), 1, 1)); ib[:, 3, :3] = -y_up(H); G.j["skins"] = [{"joints": joints, "skeleton": 0, "inverseBindMatrices": G.acc(ib.reshape(-1, 16), "MAT4", target=None)}]; G.j["scenes"][0]["nodes"].append(0)
    WW = WW / np.maximum(WW.sum(1, keepdims=True), 1e-9); J, w4 = top4(WW[i]); im = lambda n, a: G.image(png(bleed(a, mask, 12)), f"{pid}_{n}")
    G.mesh("body", P[i], N[i], new[i], FF, J, w4, vs, G.material("body", im("base", col), im("normal", nrm), im("orm", orm)), skin=0); nb = len(FF); nh = hair(pid, spec, got, D, bones, G, jr, V)
    G.j["asset"]["extras"] = {"person": pid, "height": round(float(V[D["body"]][:, 2].max()), 3)}; path = os.path.join(out, pid + ".glb"); G.save(path)
    print("OUT", pid, "body tris", nb, {int(k): int((SE == k).sum()) for k in np.unique(SE)}, "hair tris", nh, os.path.getsize(path) >> 10, "kB")


def wool(im):
    """The CC0 tunic is painted as mail with a raven badge. Everyday clothes are plain wool: carry the folds of its lower half
    over the chest, and lift the cloth to a neutral grey that the player's coat colour can tint."""
    im = im.copy(); n = im.shape[0]; at = lambda x, y: (int(x / 700 * n), int((700 - y) / 700 * n)); src = im.copy()
    for x0, x1 in ((40, 290), (368, 598)):
        (a, y1), (b, y0) = at(x0, 96), at(x1, 324); t0, t1 = at(0, 446)[1], at(0, 332)[1]; h = t1 - t0
        lo, hi = at(x0 + 14, 0)[0], at(x1 - 36, 0)[0]; w = hi - lo; c = (np.arange(a, b) - lo) % (2 * w); c = lo + np.where(c < w, c, 2 * w - 1 - c)   # folded back inside the skirt panel, which is narrower than the shoulders
        for y in range(y0, y1): k = (y - y0) % (2 * h); im[y, a:b, :3] = src[t0 + (k if k < h else 2 * h - 1 - k), c, :3]
        ink = src[y0:y1, a:b, 3:] > .5; im[y0:y1, a:b, :3] = np.where(ink, im[y0:y1, a:b, :3], src[y0:y1, a:b, :3])
    top = at(0, 498)[1]; belt = at(604, 0)[0]; c = im[top:, :belt, :3]; l = c.mean(-1, keepdims=True); trim = np.clip((c[..., :1] - c[..., 2:] - .07) / .08, 0, 1); im[top:, :belt, :3] = np.clip((.50 + (l - .155) * 1.25) * [1.0, .985, .955], .06, .92) * (1 - trim) + np.clip(c * 1.9 + .08, 0, 1) * trim
    c = im[top:, belt:, :3]; im[top:, belt:, :3] = np.clip(c.mean(-1, keepdims=True) * np.array([1.9, 1.2, .72]), 0, 1); c = im[:top, :, :3]; im[:top, :, :3] = np.clip(c.mean(-1, keepdims=True) * np.array([1.75, 1.6, 1.4]), 0, 1)
    return im


def finish_skin(spec, col, m, p, jr, lip):
    """Stubble and scars, painted in body space so they sit on the face whatever the UV layout does."""
    col = col.copy(); t = spec.get("stubble")
    if t:
        h = (p[..., 2] - jr["neck"][2]) / (jr["top"][2] - jr["neck"][2]); ax = np.abs(p[..., 0]); front = np.clip((-(p[..., 1] - jr["neck"][1]) + .04) / .06, 0, 1); ease = lambda x: np.clip(x, 0, 1) ** 2 * (3 - 2 * np.clip(x, 0, 1))
        line = .27 + .24 * ease((ax - .044) / .026); jaw = ease((line - h) / .09) * ease((h + .02) / .14); up = p[..., 2] - jr["lip"][2]; moust = ease((.036 - ax) / .010) * ease((up + .002 + .9 * np.maximum(ax - .020, 0)) / .004) * ease((.0135 - .25 * ax - up) / .004)
        k = np.zeros(m.shape); q = m & (np.maximum(jaw, moust) * front > .01); k[q] = np.clip((np.maximum(jaw, moust * spec.get("moust", 1)) * front * (1 - lip))[q] * (.4 + .6 * noise(p[q] * [1, 1, .25] if "moust" in spec else p[q], 1500)) * t, 0, 1.25); col = col * (1 - k[..., None] * (1 - np.array([.50, .45, .43])))
    for a, b, w in spec.get("scars", []):   # pale line with a darker lip, given as two points on the head: across, up (0 neck, 1 crown)
        q = np.stack([p[..., 0], (p[..., 2] - jr["neck"][2]) / (jr["top"][2] - jr["neck"][2]) * .25], -1); a, b = np.array(a) * [1, .25], np.array(b) * [1, .25]; d = b - a; s = np.clip(((q - a) @ d) / (d @ d), 0, 1); r = np.linalg.norm(q - a - s[..., None] * d , axis=-1); f = m & (p[..., 1] < jr["neck"][1]); k = np.exp(-(r / w) ** 2) * f; e = np.exp(-((r - 1.7 * w) / (.7 * w)) ** 2) * f
        col = col * (1 - .22 * e[..., None]); col = col * (1 - .55 * k[..., None]) + np.array([.80, .60, .54]) * .55 * k[..., None]
    return np.clip(col, 0, 1)


def face_beard(spec, D, V, jr, W):
    """A close full beard grown from the face's own skin: thin shells whose strands thin out towards the tips and the edges."""
    c = {"layers": 6, "faces": 360, "cheek": .010, "chin": .026, **spec["shell_beard"]}; F, gn = D["F"], list(D["groups"]); N = normals(V, F); lips = D["G"][:, gn.index("lips")]; ease = lambda x: np.clip(x, 0, 1) ** 2 * (3 - 2 * np.clip(x, 0, 1))
    m = lips & (np.abs(V[:, 0]) < .012); mouth, low_lip = V[m][:, 2].max(), V[m][:, 2].min(); ax = np.abs(V[:, 0]); fr = -(V[:, 1] - jr["neck"][1]); up = V[:, 2] - mouth; chin = V[D["body"] & (ax < .01) & (fr > .06) & (up < 0) & (up > -.09)][:, 2].min()
    line = -.012 + .075 * ease((ax - .036) / .034); jaw = ease((line - up) / .012) * ease((V[:, 2] - chin + .014) / .02) * ease((fr + .01) / .03); near = ease((ax - .030) / .008)
    k = ease((jaw * np.maximum(near, ease((low_lip - .004 - V[:, 2]) / .006)) - .12) / .5) * D["body"] * ~lips
    keep = (k[F] > .01).any(1) & D["body"][F].all(1) & ~lips[F].all(1); v, inv = np.unique(F[keep], return_inverse=True); f = inv.reshape(-1, 3)
    me = bpy.data.meshes.new("beard"); me.from_pydata([tuple(p) for p in V[v]], [], [tuple(int(i) for i in t) for t in f]); o = bpy.data.objects.new("beard", me); bpy.context.scene.collection.objects.link(o); q = o.modifiers.new("d", "DECIMATE"); q.ratio = min(1, c["faces"] / len(f)); g = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); g.calc_loop_triangles()
    P0 = np.array([x.co for x in g.vertices]); f = np.array([t.vertices[:] for t in g.loop_triangles]); tree = kdtree(V[v]); src = v[[tree.find(p)[1] for p in P0]]; k = k[src]; n = N[src]
    front = ease((fr[src] - .03) / .05); low = ease((mouth - .02 - P0[:, 2]) / .03); L = k * (c["cheek"] + (c["chin"] - c["cheek"]) * front * low); d = n * .8 + np.array([0, -.10, -.6]) * (.3 + .7 * low)[:, None]; d /= np.linalg.norm(d, axis=1, keepdims=True)
    P, Fs, T, R = [], [], [], []
    for i in range(c["layers"]): t = (i + .5) / c["layers"]; P.append(P0 + (n * (1 - t * .5) + d * t * .5) * (L * t)[:, None] + n * .0008); Fs.append(f + i * len(P0)); T.append(np.full(len(P0), t)); R.append(np.clip(1 - (1 - t) * np.clip(k * 1.15, 0, 1), 0, .999))
    return dict(P=np.concatenate(P), F=np.concatenate(Fs), t=np.concatenate(R), N=np.tile(n, (c["layers"], 1)), W=np.tile(W[src], (c["layers"], 1)))


def even(im):
    """Hair painted ever darker towards the tips gets one brightness from root to tip; its strands keep one contrast."""
    a = (im[..., 3] > .5).astype(float); g = im[..., :3] @ [.3, .59, .11]; r = im.shape[0] // 24
    def blur(x):
        for _ in range(3):
            for ax in (0, 1): c = np.cumsum(np.pad(x, [(r + 1, r) if k == ax else (0, 0) for k in (0, 1)], mode="edge"), ax); x = (np.take(c, range(2 * r + 1, c.shape[ax]), ax) - np.take(c, range(c.shape[ax] - 2 * r - 1), ax)) / (2 * r + 1)
        return x
    w = np.maximum(blur(a), 1e-4); low = blur(g * a) / w; rough = np.sqrt(blur((g - low) ** 2 * a) / w); on = a > 0
    out = im.copy(); out[..., :3] = np.clip(np.median(g[on]) + (g - low) * np.clip(np.median(rough[on]) / np.maximum(rough, 1e-4), .5, 4), 0, 1)[..., None]; return out


def hair(pid, spec, got, D, bones, G, jr, V, size=1024):
    """Hair, beard, brows and lashes on one alpha sheet, greyed so the game can colour them."""
    slots = [("hair", "hair", spec.get("hair"), HAIR, (0, 0, .75, 1)), ("beard", "clothes", spec.get("beard"), BEARD, (.75, .5, 1, 1)), (spec.get("moustache"), "clothes", spec.get("moustache"), BEARD, (.75, .25, 1, .5)), ("eyebrows", "eyebrows", spec["eyebrows"], BROW, (.75, .125, 1, .25)), ("eyelashes", "eyelashes", spec.get("eyelashes", "eyelashes01"), LASH, (.75, 0, 1, .125))]
    sheet = np.zeros((size, size, 4), np.float32); sheet[..., :3] = .5; P, N, UV, W, F, S = ([] for _ in range(6)); o = 0; centre = np.array([0, jr["neck"][1] + .01, jr["neck"][2] + .62 * (jr["top"][2] - jr["neck"][2])])
    for key, kind, name, sec, (x0, y0, x1, y1) in slots:
        if not name: continue
        q = part(got[key], bones); im = image(texture_of(kind, name)); im = even(im) if key == "hair" and spec.get("even") else im; lo, hi = np.clip(q["UV"].min(0) - .004, 0, 1), np.clip(q["UV"].max(0) + .004, 0, 1); pad = 3 / size; a, b = np.array([x0 + pad, y0 + pad]), np.array([x1 - pad, y1 - pad])
        X, Y = np.meshgrid((np.arange(size) + .5) / size, (np.arange(size) + .5) / size); m = (X >= x0) & (X < x1) & (Y >= y0) & (Y < y1); t = np.clip((np.stack([X[m], Y[m]], 1) - a) / (b - a), 0, 1); k = im.shape[0] // size; im = im[: im.shape[0] // k * k, : im.shape[1] // k * k].reshape(im.shape[0] // k, k, im.shape[1] // k, k, 4).mean((1, 3)) if k > 1 else im
        px = bilinear(im, lo + t * (hi - lo)); al = px[:, 3]; g = px[:, :3] @ [.3, .59, .11]; on = al > .5; mean = np.median(g[on]) if on.any() else .5
        g = np.clip(.62 + (g - mean) * spec.get("strand", 1.0) * (.55 / max(np.std(g[on]) * 3, .12) if on.any() else 1), .12, 1); sheet[m] = np.concatenate([np.repeat(g[:, None], 3, 1), np.clip(al * {HAIR: 1.35, BEARD: 1.35, BROW: 2.6}.get(sec, 1.3), 0, 1)[:, None]], 1)
        n = q["P"] - centre   # hair is lit as one round mass: outwards from the head and, where it hangs lower, from the upright line below its middle
        if sec == HAIR: n[:, 2] = np.maximum(n[:, 2], 0)
        n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9); sg = np.sign((q["N"] * n).sum(1, keepdims=True)); n = n * .7 + q["N"] * np.where(sg == 0, 1, sg) * .3 if sec in (HAIR, BEARD) else n
        P.append(q["P"]); N.append(n / np.linalg.norm(n, axis=1, keepdims=True)); UV.append(a + (np.clip(q["UV"], lo, hi) - lo) / (hi - lo) * (b - a)); W.append(q["W"]); F.append(q["F"] + o); S.append(np.full(len(q["P"]), sec)); o += len(q["P"])
    if spec.get("shell_beard"):   # strands are drawn per shell in a strip of the beard's quarter of the sheet
        q = face_beard(spec, D, V, jr, D["W"].astype(float)); x0, y0, x1, y1 = .75, .5, 1, 1; n = 8; Y, X = np.mgrid[0:size, 0:size]; X, Y = X / size, Y / size; m = (X >= x0) & (Y >= y0); lev = np.clip(((Y[m] - y0) / (y1 - y0) * n).astype(int), 0, n - 1); u = (X[m] - x0) / (x1 - x0); r = np.random.default_rng(7)
        w = int(size * .25); h = size // 2 // n; col_ = r.random((h, w)); col_ = sum(np.roll(col_, i, 0) * a for i, a in ((0, .5), (1, .3), (2, .2))); st = col_[(np.arange(m.sum()) // w) % h, np.arange(m.sum()) % w]; st = (st - st.min()) / np.ptp(st); th = .30 + .42 * (lev + .5) / n; sheet[m] = np.stack([.42 + .38 * st + .12 * lev / n] * 3 + [np.clip((st - th) * 6 + .5, 0, 1)], 1); del u
        a = np.arctan2(q["P"][:, 0], -(q["P"][:, 1] - centre[1])) * .09; b_ = q["P"][:, 2]; li = np.clip((q["t"] * n).astype(int), 0, n - 1); tile = lambda t, s: np.abs(((t / s) % 2) - 1)   # mirrored tiling, so the strip never shows an edge
        P.append(q["P"]); N.append(q["N"]); UV.append(np.stack([x0 + .004 + tile(a, .125) * .242, y0 + (li + .06 + tile(b_, .031) * .88) / n * (y1 - y0)], 1)); W.append(q["W"]); F.append(q["F"] + o); S.append(np.full(len(q["P"]), BEARD)); o += len(q["P"])
    P, N, UV, W, F, S = (np.concatenate(x) for x in (P, N, UV, W, F, S)); bad = W.sum(1) < .1; W[bad, bones.index("mixamorig:Head")] = 1; J, w4 = top4(W / W.sum(1, keepdims=True))
    G.mesh("hair", P, N, UV, F, J, w4, S, G.material("hair", G.image(png(sheet), pid + "_hair"), rough=.55, alphaMode="MASK", alphaCutoff=.45, doubleSided=True), skin=0); return len(F)


if __name__ == "__main__":
    a = sys.argv[sys.argv.index("--") + 1:]; D = dict(np.load(a[0])); people = json.load(open(os.path.join(HERE, "people.json")))
    for pid in a[2].split(","): person(pid, people[pid], D, a[1])
