"""Build the playable people: blender -b -P build_people.py -- BODIES.npz OUT_DIR id[,id] OUTFITS_DIR   (needs the MPFB add-on and its CC0 packs, and what outfits.py wrote)

Each person becomes one GLB: skin, eyes and everyday clothes in one opaque mesh, hair in one alpha mesh, both cut into sections
the game can hide, on the shared 52-joint `mixamorig:` skeleton. Skin that clothes always cover is not shipped."""
import bpy, json, os, sys
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from fitlib import *
from people_lib import DATA, asset, make_person, quiet

FACE, SCALP, FOREARM, HAND_SKIN, EYE, NECK, TORSO, ARM, SLEEVE, BELT, THIGH, SHIN, KNEE, SHAFT, FOOT, HAIR, BEARD, BROW, LASH = 0, 1, 2, 3, 4, 5, 10, 11, 12, 13, 30, 31, 32, 40, 41, 50, 51, 52, 53
TROUSERS = "toigo_wool_pants"   # CC0, by MRT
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


def garments(pid, folder):
    """The person's own outfit as outfits.py fitted it: arrays, the section of each face, the pictures, and the recipe with its colours."""
    z = np.load(os.path.join(folder, pid + ".npz")); book = json.load(open(os.path.join(HERE, "outfits.json")))["people"][pid]; out = []
    for n, how in enumerate(book["parts"]):
        q = {k: z["%d_%s" % (n, k)].astype(t) for k, t in (("P", float), ("F", int), ("UV", float), ("W", float))}; q["N"] = normals(q["P"], q["F"], weld(q["P"]))
        out.append((q, z["%d_sec" % n].astype(int), {k: z["%d_%s" % (n, k)].astype(np.float32) / 255 for k in ("diffuse", "normal") if "%d_%s" % (n, k) in z}, how))
    return out, book


def told(rules, sec, p, c):
    """How far each spot of a garment belongs to something, 0 to 1. The rules count one after the other: `in` which sections, `box` where on the wearer (across, depth, up; any of several), `light` and `warm` (red less blue) between two values with soft edges; `off` takes away again."""
    k = np.zeros(len(sec))
    for r in rules:
        on = np.isin(sec, r["in"]).astype(float)
        if "box" in r: on *= np.any([((p >= np.array(b)[:, 0]) & (p <= np.array(b)[:, 1])).all(1) for b in r["box"]], 0)
        for n, v in (("light", c @ LIGHT), ("warm", c[:, 0] - c[:, 2])):
            if n in r: on *= np.clip((v - r[n][0]) / .04 + .5, 0, 1) * np.clip((r[n][1] - v) / .04 + .5, 0, 1)
        k = k * (1 - on) if r.get("off") else np.maximum(k, on)
    return k


def soft(im, n=4):
    """A picture with its weave blurred away, for telling cloth from cloth."""
    h, w = im.shape[0] // n * n, im.shape[1] // n * n; return im[:h, :w].reshape(h // n, n, w // n, n, -1).mean((1, 3))


def seen(tree, p, n, far=.14, any_side=False):
    """How far above the skin at p the inside of what lies over it is (or its nearest side at all); endless where nothing does."""
    hit = tree.ray_cast(p, n, far); return hit[3] if hit[0] is not None and (any_side or np.array(hit[1]) @ n > 0) else np.inf


def over(worn, secs):
    P, F, o = [np.zeros((3, 3))], [np.array([[0, 1, 2]])], 3
    for q, sec, _, _ in worn: P.append(q["P"]); F.append(q["F"][np.isin(sec, secs)] + o); o += len(q["P"])
    return BVHTree.FromPolygons([tuple(p) for p in np.concatenate(P)], [tuple(int(i) for i in f) for f in np.concatenate(F)])


def on_skin(q, body):
    """A garment with its seams closed: point → closed point, points, faces, how far off the skin, which way, and the place on the skin below."""
    w = weld(q["P"]); at = np.zeros(w.max() + 1, int); at[w] = np.arange(len(q["P"])); Q, G = q["P"][at], w[q["F"]]; N = normals(Q, G); far, out = np.zeros(len(Q)), np.zeros_like(Q)
    for i in np.unique(G): far[i], out[i] = body.gap(Q[i], N[i])
    return w, Q, G, far, out, Q - out * far[:, None]


def trousers(q, worn, body, jr):
    """Plain wool trousers from the waist into the boots, under whatever is worn: so nothing put on or taken off ever uncovers a gap. They are close at the hips and where something lies over them, and hang free where they show.
    Trousers the outfit has of its own stay on top; only what they cover well is left out here."""
    w, Q, G, far, out, foot = on_skin(q, body); ease = lambda x: np.clip(x, 0, 1) ** 2 * (3 - 2 * np.clip(x, 0, 1)); hip = (jr["hipL"][2] + jr["hipR"][2]) / 2; every, own = over(worn, (10, 13, 30, 31, 32, 40, 41)), over(worn, (30, 31, 32)); n = range(len(Q))
    room = np.array([seen(every, foot[i], out[i]) for i in n]); hid = np.array([np.isfinite(seen(own, foot[i], out[i])) for i in n]); boots = over(worn, (40, 41)); boot = np.array([seen(boots, foot[i], out[i], .06, True) if Q[i, 2] < jr["kneeL"][2] + .06 else np.inf for i in n])
    t = kdtree(foot[np.isfinite(room)]); near = room[np.isfinite(room)]; room = np.array([min([room[i]] + [near[j] + .5 * d for _, j, d in t.find_n(foot[i], 8)]) for i in n]); most = np.minimum(.007 + .05 * ease((hip - .06 - Q[:, 2]) / .14), np.maximum(room - .005, .002)); most = np.where(np.isfinite(boot), np.minimum(.004, np.maximum(boot - .008, .001)), most); need = np.maximum(0, far - most); d = need.copy()
    for _ in range(4): d = np.maximum(need, smooth(d, edges(G), 1))
    d = np.minimum(d, np.maximum(far - .001, 0)); inside = np.flatnonzero(np.isfinite(boot[G]).any(1))
    for turn in range(3):   # and no face of theirs comes out between its corners
        X = Q - out * d[:, None]; more = np.zeros(len(Q))
        for f in inside:
            for a, b, c in ((0, 1, 2), (0, 1, 1), (1, 2, 2), (2, 0, 0)):
                i = G[f][[a, b, c]]; m, o = X[i].mean(0), unit(out[i].mean(0)); hit = boots.ray_cast(m - o * .03, o, .06); short = .003 - (hit[3] - .03) if hit[0] is not None else 0
                if short > 0: more[i] = np.maximum(more[i], short)
        if not more.any(): break
        d = np.minimum(d + more, np.maximum(far - .0005, 0))
    q["P"] = q["P"] - (out * d[:, None])[w]; tall = [p[f[s == SHAFT]][..., 2].max() for p, f, s in ((x["P"], x["F"], y) for x, y, _, _ in worn) if (s == SHAFT).any()]; k = (Q[G][..., 2] > max(tall) - .12).any(1) | ~np.isfinite(boot[G]).all(1); q["F"], G = q["F"][k], G[k]   # deep in the boots nobody ever sees them: every armour's tall boots reach as high
    if hid.any(): t = kdtree(foot[~hid]); deep = np.array([hid[i] and t.find(foot[i])[2] > .05 for i in n]); q["F"] = q["F"][~deep[G].all(1)]
    q["N"] = normals(q["P"], q["F"], weld(q["P"])); return q


def tucked(worn, body):
    """The outfit's own trousers under its coat and in its boots: nowhere further out than what covers them, and where they end in there their edge lies down on the leg, so with the coat off it is no ledge."""
    tree = over(worn, (10, 13, 40))
    for q, sec, _, _ in worn:
        leg = np.isin(sec, (30, 31, 32))
        if not leg.any(): continue
        w, Q, G, far, out, foot = on_skin(q, body); rim = rims(q["F"], q["P"])[3]; legs = np.setdiff1d(np.unique(G[leg]), np.unique(G[~leg])); cover = np.full(len(Q), np.inf)
        for i in legs: cover[i] = seen(tree, foot[i], out[i])
        need = np.where(np.isfinite(cover), np.maximum(0, far - np.maximum(cover - .006, .002)), 0); e = np.unique(rim); e = e[np.isin(e, legs)]; e = e[(far[e] + .004 < cover[e]) & np.isfinite(cover[e])]
        if len(e):
            t = kdtree(Q[e])
            for i in legs: need[i] = max([need[i]] + [max(0, far[e[j]] - .006) * max(0, 1 - r / .07) for _, j, r in t.find_range(Q[i], .07)])
        d = need.copy(); E = edges(G); free = np.isin(np.arange(len(Q)), legs)
        for _ in range(3): d = np.maximum(need, smooth(d, E, 1)) * free
        q["P"] = q["P"] - (out * np.minimum(d, np.maximum(far - .002, 0))[:, None])[w]; q["N"] = normals(q["P"], q["F"], w); print("   own trousers in by up to %.3f" % d.max())


def together(worn, body, wide=.07):
    """A shirt under a sleeveless coat moves as the coat does wherever that lies over it, and turns back to its own ways within `wide` beyond the coat's edge: or every arm that rises would pull it out through the coat."""
    q, sec = worn[0][:2]; w, Q, G, far, out, foot = on_skin(q, body); G = G[np.isin(sec, (10, 11, 13))]; W = np.zeros((len(Q), q["W"].shape[1])); W[w] = q["W"]; tree = BVHTree.FromPolygons([tuple(p) for p in Q], [tuple(int(i) for i in f) for f in G]); e = np.unique(rims(G, Q)[3]); near = kdtree(foot[e])
    for q, sec, _, _ in worn[1:]:
        if not np.isin(sec, (10, 11, 13)).any(): continue
        w, R, H, far, out, foot = on_skin(q, body); own = np.zeros((len(R), W.shape[1])); own[w] = q["W"]; t, to = np.zeros(len(R)), own.copy()
        for i in np.unique(H):
            hit = tree.ray_cast(foot[i], out[i], .14)
            if hit[0] is not None and np.array(hit[1]) @ out[i] > 0 and hit[3] > far[i] - .003:
                g = G[hit[2]]; d = 1 / (np.linalg.norm(Q[g] - np.array(hit[0]), axis=1) + 1e-4); t[i], to[i] = 1, d @ W[g] / d.sum(); continue
            m = near.find_n(foot[i], 6); d = np.array([1 / (r + .004) ** 2 for _, _, r in m]); r = m[0][2]
            if r < wide: x = 1 - r / wide; t[i], to[i] = x * x * (3 - 2 * x), d @ W[e[[j for _, j, _ in m]]] / d.sum()
        E = edges(H); to = np.where(t[:, None] > 0, smooth(to, E, 2), to); W2 = own + (to - own) * t[:, None]; q["W"] = (W2 / np.maximum(W2.sum(1, keepdims=True), 1e-9))[w]; print("   moves with the coat over it", int((t == 1).sum()), "of", len(np.unique(H)), "points")


def strip(D, pid, body, box, off, scale):
    """Cloth on the skin inside a box (across, up), on the front: what one sees through an open slit or behind a lacing."""
    V, F = D["V_" + pid].astype(float), D["F"]; (x0, x1), (z0, z1) = box; on = D["body"] & (V[:, 0] >= x0) & (V[:, 0] <= x1) & (V[:, 2] >= z0) & (V[:, 2] <= z1) & (body.N[:, 1] < -.2); F = F[on[F].all(1)]; u, inv = np.unique(F, return_inverse=True); P = V[u] + body.N[u] * off
    return dict(P=P, N=body.N[u], F=inv.reshape(-1, 3), UV=P[:, [0, 2]] * scale, W=D["W"].astype(float)[u])


def about(q, sec, how, im, it=14):
    """The brightness of the coat's cloth round each point, seams closed: light and shade as they were painted, without the weave and without belt or shirt."""
    w = weld(q["P"]); G, T, X = w[q["F"]], q["UV"][q["F"]], q["P"][q["F"]]; small = soft(im); f = n = 0
    for c in range(3):
        for k in (.25, .7): uv, x = (Y.mean(1) * (1 - k) + Y[:, c] * k for Y in (T, X)); y = bilinear(small, uv); m = told(how["coat"], sec, x, y); f = f + m * (y @ LIGHT); n = n + m
    a = np.linalg.norm(np.cross(X[:, 1] - X[:, 0], X[:, 2] - X[:, 0]), axis=1) + 1e-9; s, m = np.zeros(w.max() + 1), np.zeros(w.max() + 1)
    for k in range(3): np.add.at(s, G[:, k], f * a); np.add.at(m, G[:, k], n * a)
    E = edges(G); s, m = smooth(s, E, it), smooth(m, E, it); return np.maximum(np.where(m > 1e-9, s / np.maximum(m, 1e-12), (f * a).sum() / max((n * a).sum(), 1e-12)), .02)[w]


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


LIGHT = np.array([.3, .59, .11]); GREY = .48   # what the player's coat colour is laid over
hexed = lambda c: np.array([int(c[i:i + 2], 16) / 255 for i in (0, 2, 4)])


def sunk(s, sec, worn, clear=.006, back=.012, deep=.012):
    """The skin of neck and forearms under cloth gives way: by as much as the cloth needs to lie clear of it, and further in from the cloth's edge by `deep` more, so that no move brings it out. Nobody sees it there."""
    t = over(worn, (10, 11, 12, 13)); mine = np.isin(sec, (NECK, FOREARM)); w = weld(s["P"]); m = w.max() + 1; need, bare, fixed = np.zeros(m), np.zeros(m, bool), np.zeros(m, bool); G = w[s["F"]]; E = edges(G[mine]); at = np.zeros(m, int); at[w] = np.arange(len(w)); P = s["P"][at]
    for i in np.unique(s["F"][mine]):
        n = s["N"][i]; hit = t.ray_cast(s["P"][i] - n * back, n, back + .05)
        if hit[0] is None: bare[w[i]] = True
        else: need[w[i]] = max(need[w[i]], clear + back - hit[3])
    far = reach(E, np.linalg.norm(P[E[:, 0]] - P[E[:, 1]], axis=1), np.where(bare, 0, np.inf)); x = np.clip(np.minimum(far, 9) / .035, 0, 1); need = np.where(bare, 0, need + deep * x * x * (3 - 2 * x)); need[np.setdiff1d(np.arange(m), np.unique(G[mine]))] = 0; d = need.copy()
    for _ in range(3): d = np.maximum(need, smooth(d, E, 1))
    fixed[G[~mine]] = True; d[fixed] = 0; print("   skin under cloth gives way at", int((need > 0).sum()), "points, by up to %.4f" % need.max()); return s["P"] - s["N"] * d[w][:, None]


def person(pid, spec, D, out, folder, size=2048):
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    quiet(); got = make_person(spec, dress=(TROUSERS,)); bones = [str(b) for b in D["bones"]]; V = D["V_" + pid].astype(float); H = D["H_" + pid].astype(float); W = D["W"].astype(float); gn = list(D["groups"]); jr = body_joints(bones, D["H_" + pid], D["T_" + pid])
    # skin: head, neck and collar, forearms and hands
    head, arm, hand, tf = shown_skin(D, pid, spec.get("collar", .12))
    F, UV3 = D["F"], D["FUV"].astype(float); keep = head[F].all(1) | arm[F].all(1); s = corner_verts(V, F[keep], UV3[keep], W); s["N"] = normals(V, F)[s["vid"]]; f = s["vid"][s["F"]]; g = lambda n: D["G"][:, gn.index(n)]
    sec = np.where(arm[f].all(1), np.where((hand[f].mean(1) > .5) | (tf[f].mean(1) > .97), HAND_SKIN, FOREARM), np.where(g("scalp")[f].all(1), SCALP, np.where(W[f][..., bones.index("mixamorig:Head")].mean(1) < .5, NECK, FACE))); parts = [(s, sec, image(texture_of("skins", spec["skin"])))]; sec0 = sec
    m = g("lips") & (np.abs(V[:, 0]) < .012); jr["lip"] = np.array([0, 0, V[m][:, 2].max()]); lips = g("lips")[s["vid"]].astype(float); marks = [np.concatenate([lips[:, None], V[s["vid"]]], 1)]
    e = part(got["eyes"], bones); ei = image(os.path.join(DATA, "eyes", "materials", spec["eyes"] + "_eye.png")); see = bilinear(ei, e["UV"][e["F"]].mean(1))[:, 3] > .3; e["F"] = e["F"][see]; e["W"][:] = 0; e["W"][:, bones.index("mixamorig:Head")] = 1; parts.append((e, np.full(len(e["F"]), EYE), ei))
    # clothes: the outfit, plain trousers under it, and cloth behind what stands open
    body = Body(V, F, D["body"]); worn, book = garments(pid, folder); together(worn, body); tucked(worn, body); s["P"] = sunk(s, sec0, worn); wool = image(texture_of("clothes", TROUSERS))[..., :3]; q = trousers(part(got[TROUSERS], bones), worn, body, jr); c = q["P"][q["F"]].mean(1); d = np.where(c[:, 0] > 0, "L", "R"); weave = np.median(np.linalg.norm(q["UV"][q["F"][:, 1]] - q["UV"][q["F"][:, 0]], axis=1) / np.maximum(np.linalg.norm(q["P"][q["F"][:, 1]] - q["P"][q["F"][:, 0]], axis=1), 1e-6))
    al = lambda a, z: np.array([((p - jr[a + k]) @ (jr[z + k] - jr[a + k])) / ((jr[z + k] - jr[a + k]) ** 2).sum() for p, k in zip(c, d)]); sec = np.where(al("knee", "ankle") > .55, SHIN, np.where(al("hip", "knee") > .5, KNEE, THIGH)); worn.append((q, sec, {"diffuse": wool}, {"dye": [{"in": [THIGH, KNEE, SHIN], "as": book["trousers"]}], "relief": .7}))
    for b in book.get("strips", []): q = strip(D, pid, body, (b["across"], [jr["neck"][2] + z for z in b["up"]]), b["off"], weave); worn.append((q, np.full(len(q["F"]), BELT), {"diffuse": wool}, {"dye": [{"in": [BELT], "as": b["dye"]}], "relief": .7}))
    if book.get("strips"): together([worn[0]] + worn[-len(book["strips"]):], body)
    for q, sec, ims, how in worn: q["even"] = about(q, sec, how, ims["diffuse"]) if how.get("coat") else np.ones(len(q["P"])); parts.append((q, sec, ims))
    o = 0; P, N, UV, WW, FF, SE, IM, M4, EV = ([] for _ in range(9))
    for k, (q, sec, im) in enumerate(parts):
        P.append(q["P"]); N.append(q["N"]); UV.append(q["UV"]); WW.append(q["W"]); FF.append(q["F"] + o); SE.append(sec); IM.append(np.full(len(q["F"]), k)); M4.append(marks[0] if k == 0 else np.concatenate([np.zeros((len(q["P"]), 1)), q["P"]], 1)); EV.append(q.get("even", np.ones(len(q["P"])))); o += len(q["P"])
    P, N, UV, WW, FF, SE, IM, M4, EV = (np.concatenate(x) for x in (P, N, UV, WW, FF, SE, IM, M4, EV))
    UV0 = UV; pre = islands(FF, UV, P, np.array([DENSITY[int(q)] for q in SE])); C = pack_uv(P, FF, pre, .0025); ex = np.concatenate([UV0[FF], np.repeat(IM[:, None, None], 3, 1), np.repeat(SE[:, None, None], 3, 1), M4[FF], EV[FF][..., None]], 2)
    FF, new, P, N, WW = resplit(FF, C, P, N, WW); A, mask = raster(new, FF, size, ex); im_id = np.round(A[..., 2]).astype(int); se = np.round(A[..., 3]).astype(int); col = np.zeros((size, size, 3), np.float32)
    own = np.zeros((size, size, 3), np.float32); has = np.zeros(mask.shape, bool); matt = np.full(mask.shape, .92, np.float32); matt[se >= SHAFT] = .62; coat = np.zeros(mask.shape, np.float32); deep = np.full(mask.shape, 2.0, np.float32)
    for k, (_, _, im) in enumerate(parts):
        m = mask & (im_id == k); a = A[m]
        if not isinstance(im, dict): col[m] = bilinear(im, a[:, :2])[:, :3]; continue
        how = worn[k - 2][3]; c = bilinear(im["diffuse"], a[:, :2]); L = c @ LIGHT; y = bilinear(soft(im["diffuse"]), a[:, :2]); s_ = se[m]; on = told(how.get("coat", []), s_, a[:, 5:8], y); deep[m] = how.get("relief", 2.0)
        for d in how.get("dye", []): t = told([d], s_, a[:, 5:8], y); c = c + (np.clip(hexed(d["as"]) * (L / max(np.average(L, weights=t + 1e-6), 1e-3))[:, None], 0, 1) - c) * t[:, None]
        c = c + (np.clip(GREY * L / np.maximum(a[:, 8], .02), .06, .95)[:, None] - c) * on[:, None]; coat[m] = on   # the coat turns a plain grey with its weave, seams and trims, for the player's colour
        for i, r in how.get("rough", {}).items(): j = np.flatnonzero(m.ravel())[s_ == int(i)]; matt.ravel()[j] = r
        col[m] = c
        if "normal" in im: n = bilinear(im["normal"], a[:, :2]) * 2 - 1; own[m] = n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-6) * .5 + .5; has[m] = True
    m = mask & (se == EYE); col[m] = np.clip(col[m], 0, 1) ** 1.35
    # relief from the photographs themselves: pores, lines and weave are the fine part of their brightness
    skin = mask & (se < TORSO) & (se != EYE); cloth = mask & (se >= TORSO); eye = mask & (se == EYE); lip = np.clip(A[..., 4], 0, 1) * skin; full = bleed(col, mask, 12); lum = full.mean(-1); fine = lum - blur(lum, 5); p3 = A[..., 5:8]
    if "tone" in spec: col[skin] *= np.array(spec["tone"], np.float32)   # a darker or warmer skin than the picture has, hands and all
    col = finish_skin(spec, col, skin & np.isin(se, (FACE, SCALP, NECK)), p3, jr, lip); H_ = np.where(skin, fine * .85 * spec.get("relief", 1), np.where(cloth, fine * deep, 0)); nrm = height_to_normal(H_, mask, size / 256); nrm[has] = own[has]
    rough = np.where(skin, np.clip(.57 - .9 * fine, .42, .7), np.where(eye, .1, matt - np.where(se >= SHAFT, fine, 0))); rough = rough * (1 - lip) + .36 * lip
    ao = np.clip(1 + 3.0 * np.minimum(lum - blur(lum, 14), 0), .55, 1); orm = np.stack([np.where(eye, 1, ao), rough, coat], -1)   # nobody's skin or clothes are metal, so that place says what takes the colour of the coat
    key = np.stack([FF.ravel(), np.repeat(SE, 3)], 1); u, inv = np.unique(key, axis=0, return_inverse=True); FF = inv.ravel().reshape(-1, 3); vs = u[:, 1]; i = u[:, 0]
    G = Glb(); joints = []; par = D["parent"]   # rest rotations are identity, so a finger curl or a retarget is just a rotation in body axes
    for k, n in enumerate(bones):
        G.j["nodes"].append({"name": n, "translation": y_up((H[k] - (H[par[k]] if par[k] >= 0 else 0))[None])[0].tolist()}); joints.append(k)
        if par[k] >= 0: G.j["nodes"][par[k]].setdefault("children", []).append(k)
    ib = np.tile(np.eye(4, dtype=np.float32), (len(bones), 1, 1)); ib[:, 3, :3] = -y_up(H); G.j["skins"] = [{"joints": joints, "skeleton": 0, "inverseBindMatrices": G.acc(ib.reshape(-1, 16), "MAT4", target=None)}]; G.j["scenes"][0]["nodes"].append(0)
    WW = WW / np.maximum(WW.sum(1, keepdims=True), 1e-9); J, w4 = top4(WW[i]); im = lambda n, a: G.image(png(bleed(a, mask, 12)), f"{pid}_{n}")
    G.mesh("body", P[i], N[i], new[i], FF, J, w4, vs, G.material("body", im("base", col), im("normal", nrm), im("orm", orm), metal=0), skin=0); nb = len(FF); nh = hair(pid, spec, got, D, bones, G, jr, V, worn)
    G.j["asset"]["extras"] = {"person": pid, "height": round(float(V[D["body"]][:, 2].max()), 3)}; path = os.path.join(out, pid + ".glb"); G.save(path)
    print("OUT", pid, "body tris", nb, {int(k): int((SE == k).sum()) for k in np.unique(SE)}, "hair tris", nh, os.path.getsize(path) >> 10, "kB")


def finish_skin(spec, col, m, p, jr, lip):
    """Stubble, freckles and scars, painted in body space so they sit on the face whatever the UV layout does."""
    col = col.copy(); t = spec.get("stubble")
    if spec.get("freckles"):   # small spots over the nose and cheeks, fewer towards the brow and jaw
        up = p[..., 2] - jr["lip"][2]; q = m & (p[..., 1] < jr["neck"][1]) & (np.abs(p[..., 0]) < .075) & (up > -.03) & (up < .13); x = p[q]; near = np.exp(-((x[:, 2] - jr["lip"][2] - .042) / .026) ** 2 - (np.abs(x[:, 0]) / .052) ** 4)
        spots = sum(np.clip((noise(x, size, seed) - at) / .10, 0, 1) for size, at, seed in ((520, .74, 3), (800, .78, 11))); k = np.clip(spots, 0, 1) * near * (1 - lip[q]) * spec["freckles"]; col[q] = col[q] * (1 - k[:, None] * (1 - np.array([.70, .54, .42])))
    if t:
        h = (p[..., 2] - jr["neck"][2]) / (jr["top"][2] - jr["neck"][2]); ax = np.abs(p[..., 0]); front = np.clip((-(p[..., 1] - jr["neck"][1]) + .04) / .06, 0, 1); ease = lambda x: np.clip(x, 0, 1) ** 2 * (3 - 2 * np.clip(x, 0, 1))
        line = .27 + .24 * ease((ax - .044) / .026); jaw = ease((line - h) / .09) * ease((h + .02) / .14); up = p[..., 2] - jr["lip"][2]; moust = ease((.036 - ax) / .010) * ease((up + .002 + .9 * np.maximum(ax - .020, 0)) / .004) * ease((.0135 - .25 * ax - up) / .004)
        k = np.zeros(m.shape); q = m & (np.maximum(jaw, moust) * front > .01); k[q] = np.clip((np.maximum(jaw, moust * spec.get("moust", 1)) * front * (1 - lip))[q] * (.4 + .6 * noise(p[q] * [1, 1, .25] if "moust" in spec else p[q], 1500)) * t, 0, 1.25); col = col * (1 - k[..., None] * (1 - np.array([.50, .45, .43]))) if "grizzled" not in spec else col + (np.array(spec["grizzled"]) - col) * np.clip(.62 * k, 0, 1)[..., None]
    for a, b, w in spec.get("scars", []):   # pale line with a darker lip, given as two points on the head: across, up (0 neck, 1 crown)
        q = np.stack([p[..., 0], (p[..., 2] - jr["neck"][2]) / (jr["top"][2] - jr["neck"][2]) * .25], -1); a, b = np.array(a) * [1, .25], np.array(b) * [1, .25]; d = b - a; s = np.clip(((q - a) @ d) / (d @ d), 0, 1); r = np.linalg.norm(q - a - s[..., None] * d , axis=-1); f = m & (p[..., 1] < jr["neck"][1]); k = np.exp(-(r / w) ** 2) * f; e = np.exp(-((r - 1.7 * w) / (.7 * w)) ** 2) * f
        col = col * (1 - .22 * e[..., None]); col = col * (1 - .55 * k[..., None]) + np.array([.80, .60, .54]) * .55 * k[..., None]
    return np.clip(col, 0, 1)


def beard_field(D, V, jr):
    """Where a man's beard grows, 0 to 1 at every point of the body, with what places it: how far forward, how low, the mouth."""
    gn = list(D["groups"]); lips = D["G"][:, gn.index("lips")]; ears = D["G"][:, gn.index("ears")]; ease = lambda x: np.clip(x, 0, 1) ** 2 * (3 - 2 * np.clip(x, 0, 1))
    m = lips & (np.abs(V[:, 0]) < .012); mouth, low_lip = V[m][:, 2].max(), V[m][:, 2].min(); ax = np.abs(V[:, 0]); fr = -(V[:, 1] - jr["neck"][1]); up = V[:, 2] - mouth; chin = V[D["body"] & (ax < .01) & (fr > .06) & (up < 0) & (up > -.09)][:, 2].min()
    line = -.012 + .075 * ease((ax - .036) / .034); jaw = ease((line - up) / .012) * ease((V[:, 2] - chin + .014) / .02) * ease((fr + .01) / .03); near = ease((ax - .030) / .008)
    k = ease((jaw * np.maximum(near, ease((low_lip - .004 - V[:, 2]) / .006)) - .12) / .5) * D["body"] * ~lips * ~ears
    return dict(k=k, lips=lips, mouth=mouth, front=ease((fr - .03) / .05), low=ease((mouth - .02 - V[:, 2]) / .03), up=up, ax=ax, fr=fr)


LOCKS = ((35, 1150, 190, 1975), (215, 1200, 385, 1975), (925, 1130, 1080, 1985))   # left, top, right, bottom in ponytail01's picture


def locks(spec, D, V, jr, body, centre, seed=5):
    """What a long beard has over its shells, and the moustache: locks of hair that start on the skin, fall over the jaw and run out in strands."""
    c = {"apart": .0084, "lip": .0046, "cheek": .020, "chin": .060, "wide": .0135, **spec["locks"]}; r = np.random.default_rng(seed); b = beard_field(D, V, jr); F, N, W = D["F"], body.N, D["W"].astype(float); P, UV, Fs, Ns, Ws, o = [], [], [], [], [], 0; down = np.array([0, 0, -1.0]); ease = lambda x: np.clip(x, 0, 1) ** 2 * (3 - 2 * np.clip(x, 0, 1))
    a3 = np.linalg.norm(np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]), axis=1); f = D["body"][F].all(1); ax, up, fr = b["ax"], b["up"], b["fr"]
    beard = a3 * f * (b["k"][F].mean(1) > .3); out = (N[:, 1] < -.25) & ~b["lips"] & (fr > .09)
    over = out & (ax < .040) & (up < .0145 - .12 * ax) & (up > .0018 - 1.6 * np.maximum(ax - .021, 0)); lip = a3 * f * over[F].all(1)
    for weight, on_lip in ((beard, False), (lip, True)):
        have = np.zeros((0, 3)); tries = r.choice(len(F), 6000, p=weight / weight.sum()); apart = c["lip" if on_lip else "apart"]
        for i in tries:
            u = r.dirichlet((1, 1, 1)); v = F[i]; p, n = u @ V[v], unit(u @ N[v])
            if len(have) and np.min(np.linalg.norm(have - p, axis=1)) < apart: continue
            have = np.concatenate([have, p[None]]); side = np.sign(p[0]) or 1.0; x = abs(p[0]); lean = r.normal(0, .10, 3)
            if on_lip: k = ease(x / .034); L = r.uniform(.019, .025) + .012 * k; first = unit(n * .75 + np.array([side * (.25 + .75 * k), 0, -.35]) + lean); last = unit(np.array([side * (.55 - .35 * k), -.05, -.9]) + n * .12 + lean); rows, wide, rise = 5, .0095, .0035
            else: g = float(u @ (b["front"] * b["low"])[v]); L = (c["cheek"] + (c["chin"] - c["cheek"]) * g) * r.uniform(.72, 1.12) * (.55 + .45 * float(u @ b["k"][v])); first = unit(n * .55 + down * .85 + np.array([0, -.12, 0]) + lean); last = unit(down + np.array([-.35 * p[0] / .06, -.10, 0]) * g + n * .10 + lean * .7); rows, wide, rise = 5, c["wide"] * (.72 + .28 * g), .004 + .009 * g * r.uniform(.3, 1)
            at, turn = p + n * .0004, r.uniform(-.4, .4); card = r.integers(3); w = W[v[u.argmax()]]
            for j in range(rows):
                t = j / (rows - 1); way = unit(first * (1 - t ** .6) + last * t ** .6)
                if j:
                    at = at + way * L / (rows - 1); d, away = body.gap(at, n); need = .0012 + rise * t
                    if -.06 < d < need: at = at + away * (need - d)
                z = unit(np.cross(way, n)); y = np.cross(z, way); z = z * np.cos(turn) + y * np.sin(turn); h = wide * (.86 + .14 * np.sin(np.pi * t)) / 2; q = at - centre; q[2] = max(q[2], 0); m = unit(unit(q) * .65 + n * .35)
                for e in (-1, 1): P.append(at + z * e * h); UV.append((.75 + (card + .5 + e * .47) / 12, .5 - .004 - t * .242)); Ns.append(unit(m + z * e * .25)); Ws.append(w)
                if j: q = o + 2 * j; Fs += [(q - 2, q - 1, q + 1), (q - 2, q + 1, q)]
            o += 2 * rows
        print("   locks", "on the lip" if on_lip else "of the beard", len(have))
    return dict(P=np.array(P), UV=np.array(UV), F=np.array(Fs), N=np.array(Ns), W=np.array(Ws))


def cards(size):
    """Three locks of hair side by side, whole at the root and running out in strands, off a picture of the MakeHuman team's (CC0), greyed. Rows run upward, the root on top."""
    im = image(texture_of("hair", "ponytail01")); h = w = size // 4; out = np.zeros((h, w, 4), np.float32); n = 4
    for k, (x0, y0, x1, y1) in enumerate(LOCKS):
        a, b = round(k * w / 3) + 1, round((k + 1) * w / 3) - 1; X, Y = np.meshgrid((np.arange((b - a) * n) + .5) / (b - a) / n, (np.arange(h * n) + .5) / h / n)
        q = bilinear(im, np.stack([(x0 + X * (x1 - x0)) / 2048, 1 - (y1 - Y * (y1 - y0)) / 2048], -1).reshape(-1, 2)).reshape(h * n, (b - a) * n, 4); al = q[..., 3:]; q = np.concatenate([q[..., :3] * al, al], 2).reshape(h, n, b - a, n, 4).mean((1, 3)); al = q[..., 3]; g = q[..., :3] @ LIGHT / np.maximum(al, 1e-3)
        row = (g * al).sum(1) / np.maximum(al.sum(1), 1e-3); row = np.convolve(np.pad(row, 12, "edge"), np.ones(25) / 25, "valid"); s = 1 - (np.arange(h) + .5) / h; g = g / np.maximum(row, .02)[:, None] - 1; thin = np.random.default_rng(k).random((9, b - a)); thin = np.stack([np.interp(np.linspace(0, 8, h), range(9), c) for c in thin.T], 1); thin = (thin - thin.min()) / np.ptp(thin)   # towards the tip one strand after the other ends
        al = np.clip(al * 1.35, 0, 1) * np.clip((thin + .9 - 1.05 * s[:, None] ** 1.6) * 5, 0, 1); g = np.clip(.62 + .8 * g + .22 * (thin - .5), .12, 1) * ((.66 + .36 * s ** .6) * (.92, 1, 1.07)[k])[:, None]
        out[:, a:b] = np.concatenate([np.repeat(g[..., None], 3, 2), al[..., None]], 2)
    return out


def laid(q, how, worn, jr):
    """Long hair with the wearer's own clothes. `tuck`: what falls lower than the first height from the neck is drawn up until it ends at the second, inside the collar. `over`: a braid keeps its form and lies outside collar and back."""
    P = q["P"].copy(); axis = np.array([0, jr["neck"][1], jr["neck"][2]]); tree = over(worn, (10, 11, 13))
    if "tuck" in how:
        a, b = (axis[2] + x for x in how["tuck"]); low = P[:, 2] < a; P[low, 2] = a - (a - P[low, 2]) * (a - b) / (a - P[:, 2].min()); turns, step = 48, .006; hs = np.arange(b - step, a + .05, step); lim = np.full((len(hs), turns), .4)
        for i, z in enumerate(hs):
            for k in range(turns):
                t = 2 * np.pi * k / turns; hit = tree.ray_cast((axis[0], axis[1], z), (np.cos(t), np.sin(t), 0), .4)
                if hit[0] is not None: lim[i, k] = max(hit[3] - .008, .05)
        lim = np.minimum(lim, np.minimum(np.roll(lim, 1, 1), np.roll(lim, -1, 1)))
        for i in range(1, len(hs)): lim[i] = np.minimum(lim[i], lim[i - 1] + 1.1 * step)
        d = P[:, :2] - axis[:2]; far = np.linalg.norm(d, axis=1); k = np.round(np.arctan2(d[:, 1], d[:, 0]) / (2 * np.pi) * turns).astype(int) % turns; i = np.clip(np.round((P[:, 2] - hs[0]) / step).astype(int), 0, len(hs) - 1); m = P[:, 2] < hs[-1]; most = np.where(m, lim[i, k], 9); P[:, :2] = axis[:2] + d * np.minimum(1, most / np.maximum(far, 1e-6))[:, None]
    if "over" in how:
        top = axis[2] + how["over"]; low = P[:, 2] < top; step = .01; hs = np.arange(P[:, 2].min() - step, top + step, step); need = np.zeros(len(hs))
        for p in P[low]:
            hit = tree.ray_cast((p[0], p[1] + .25, p[2]), (0, -1, 0), .25)   # from behind onto the back: how much of the braid is inside
            if hit[0] is not None: i = int(round((p[2] - hs[0]) / step)); need[i] = max(need[i], hit[0][1] + .003 - p[1])
        need = np.max([np.roll(np.pad(need, 3, "edge"), k)[3:-3] for k in (-2, -1, 0, 1, 2)], 0)
        for _ in range(6): need = np.convolve(np.pad(need, 1, "edge"), (.25, .5, .25), "valid")
        k = np.clip((top - P[:, 2]) / .03, 0, 1); P[:, 1] += np.interp(P[:, 2], hs, need) * k * k * (3 - 2 * k); print("   braid out by %.3f" % need.max())
    return P


def face_beard(spec, D, V, jr, W):
    """A close full beard grown from the face's own skin: thin shells whose strands thin out towards the tips and the edges."""
    c = {"layers": 6, "faces": 360, "cheek": .010, "chin": .026, "tile": .125, **spec["shell_beard"]}; F = D["F"]; N = normals(V, F); b = beard_field(D, V, jr); k, lips, mouth, fr = b["k"], b["lips"], b["mouth"], b["fr"]; ease = lambda x: np.clip(x, 0, 1) ** 2 * (3 - 2 * np.clip(x, 0, 1))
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


def hair(pid, spec, got, D, bones, G, jr, V, worn, size=1024):
    """Hair, beard, brows and lashes on one alpha sheet, greyed so the game can colour them."""
    slots = [("hair", "hair", spec.get("hair"), HAIR, (0, 0, .75, 1)), ("beard", "clothes", spec.get("beard"), BEARD, (.75, .5, 1, 1)), ("eyebrows", "eyebrows", spec["eyebrows"], BROW, (.75, .125, 1, .25)), ("eyelashes", "eyelashes", spec.get("eyelashes", "eyelashes01"), LASH, (.75, 0, 1, .125))]
    sheet = np.zeros((size, size, 4), np.float32); sheet[..., :3] = .5; P, N, UV, W, F, S = ([] for _ in range(6)); o = 0; centre = np.array([0, jr["neck"][1] + .01, jr["neck"][2] + .62 * (jr["top"][2] - jr["neck"][2])])
    for key, kind, name, sec, (x0, y0, x1, y1) in slots:
        if not name: continue
        q = part(got[key], bones); q["P"] = laid(q, spec["falls"], worn, jr) if key == "hair" and "falls" in spec else q["P"]; im = image(texture_of(kind, name)); im = even(im) if key == "hair" and spec.get("even") else im; lo, hi = np.clip(q["UV"].min(0) - .004, 0, 1), np.clip(q["UV"].max(0) + .004, 0, 1); pad = 3 / size; a, b = np.array([x0 + pad, y0 + pad]), np.array([x1 - pad, y1 - pad])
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
        tw = spec["shell_beard"].get("tile", .125)
        P.append(q["P"]); N.append(q["N"]); UV.append(np.stack([x0 + .004 + tile(a, tw) * .242, y0 + (li + .06 + tile(b_, tw / 4) * .88) / n * (y1 - y0)], 1)); W.append(q["W"]); F.append(q["F"] + o); S.append(np.full(len(q["P"]), BEARD)); o += len(q["P"])
    if "locks" in spec:
        q = locks(spec, D, V, jr, Body(V, D["F"], D["body"]), centre); m = cards(size); sheet[size // 4:size // 4 + m.shape[0], size * 3 // 4:size * 3 // 4 + m.shape[1]] = m
        P.append(q["P"]); N.append(q["N"]); UV.append(q["UV"]); W.append(q["W"]); F.append(q["F"] + o); S.append(np.full(len(q["P"]), BEARD)); o += len(q["P"])
    P, N, UV, W, F, S = (np.concatenate(x) for x in (P, N, UV, W, F, S)); bad = W.sum(1) < .1; W[bad, bones.index("mixamorig:Head")] = 1; J, w4 = top4(W / W.sum(1, keepdims=True))
    G.mesh("hair", P, N, UV, F, J, w4, S, G.material("hair", G.image(png(sheet), pid + "_hair"), rough=.55, alphaMode="MASK", alphaCutoff=.45, doubleSided=True), skin=0); return len(F)


if __name__ == "__main__":
    a = sys.argv[sys.argv.index("--") + 1:]; D = dict(np.load(a[0])); people = json.load(open(os.path.join(HERE, "people.json")))
    for pid in a[2].split(","): person(pid, people[pid], D, a[1], a[3])
