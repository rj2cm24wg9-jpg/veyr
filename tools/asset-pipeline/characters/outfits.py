"""Everyday clothes of their own for the five playable people, taken off finished figures and garments (outfits.json).
   blender -b --factory-startup -P outfits.py -- BODIES.npz SOURCES_DIR OUT_DIR who[,who]

Each garment is fitted to its wearer the way a piece of armour is (fit_armour.py): the figure's joints pose our body into it, it
takes over the skin weights and is moved back to the rest pose. What is not cloth (head, hands, props) goes first, and faces are
told apart by colour and place: a vest from the shirt under it, a belt from the tunic. Writes OUT_DIR/<who>.npz; build_people.py
sews them into the person."""
import bpy, json, os, sys
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import fit_armour as fa
from fitlib import *

WIDE = 4   # a face carries what it was told apart as in whole numbers of its picture coordinates, which wrap
CLOTH = {10: .007, 11: .005, 12: .005, 20: .005, 21: .003, 30: .007, 31: .006, 40: .008, 41: .005}   # how far cloth lies off the skin


def pictures(o):
    """Colour, relief and shade-roughness-metal of a figure, by what they are plugged into."""
    out = {}; px = lambda im: (lambda a: (im.pixels.foreach_get(a), a.reshape(im.size[1], im.size[0], 4)[..., :3])[1])(np.empty(im.size[0] * im.size[1] * 4, np.float32))
    def behind(s, n=0): return None if not s.links or n > 6 else s.links[0].from_node.image if s.links[0].from_node.type == "TEX_IMAGE" else next((i for i in (behind(q, n + 1) for q in s.links[0].from_node.inputs) if i), None)
    b = next(n for m in o.data.materials for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    for key, name in (("diffuse", "Base Color"), ("normal", "Normal"), ("orm", "Roughness")):
        im = behind(b.inputs[name])
        if im: out[key] = px(im)
    return out


def told(P, F, UV, img, rule):
    """The faces a rule means: in one of its boxes, and as light, as colourful and of the hue it says."""
    f = P[F].mean(1); c = bilinear(img["diffuse"], UV[F].mean(1)); lum = c @ [.3, .59, .11]; ch = c[:, 0] - c[:, 2]; hue = (c[:, 1] - c[:, 2]) / np.where(np.abs(ch) < 1e-3, 1e-3, ch)
    on = np.zeros(len(F), bool)
    for box in rule.get("box", [[[-9, 9]] * 3]): lo, hi = np.array(box, float).T; on |= ((f >= lo) & (f <= hi)).all(1)
    for key, v in (("light", lum), ("chroma", ch), ("hue", hue)):
        if key in rule: on &= (v >= rule[key][0]) & (v <= rule[key][1])
    return on


def within(Q, line):
    """How far points (across, up) lie inside a closed line; below nought outside it."""
    L = np.array(line, float); d = np.full(len(Q), np.inf); odd = np.zeros(len(Q), bool)
    for a, b in zip(L, np.roll(L, -1, 0)):
        e = b - a; t = np.clip((Q - a) @ e / max(e @ e, 1e-12), 0, 1); d = np.minimum(d, np.linalg.norm(Q - a - t[:, None] * e, axis=1))
        if abs(e[1]) > 1e-9: odd ^= ((a[1] > Q[:, 1]) != (b[1] > Q[:, 1])) & (Q[:, 0] < a[0] + (Q[:, 1] - a[1]) * e[0] / e[1])
    return np.where(odd, d, -d)


def figure(root, spec):
    """A source as `fit` wants it: metres, feet on the ground, only cloth, every face marked with what it is."""
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    bpy.ops.import_scene.gltf(filepath=os.path.join(root, spec["file"])); bpy.context.view_layer.update()
    o = max((o for o in bpy.data.objects if o.type == "MESH"), key=lambda o: len(o.data.vertices)); me = o.data; me.calc_loop_triangles(); img = pictures(o)
    P = np.array([o.matrix_world @ v.co for v in me.vertices]) * spec.get("scale", 1); P[:, 2] += spec.get("ground", 0) - P[:, 2].min(); P += np.array(spec.get("move", [0, 0, 0]))
    F = np.array([t.vertices[:] for t in me.loop_triangles]); UV = np.zeros((len(P), 2)); L = me.uv_layers[0].data
    for l in me.loops: UV[l.vertex_index] = L[l.index].uv
    for box in spec.get("drop", []): F, _, P, UV = carve(F, P, box, UV)
    for o in spec.get("outline", []):   # what is seen inside a line drawn on the front or the back goes: a neck in its collar, an arm in its armhole
        for side in (1, -1)[:1 + o.get("both", 0)]:
            lo, hi = o.get("y", [-9, 9]); s = within(P[:, [0, 2]] * [side, 1], o["line"]); y = P[F][..., 1].mean(1); F, _, s, P, UV = split(F, s, (y >= lo) & (y <= hi), s, P, UV)
            y = P[F][..., 1].mean(1); F = F[~((s[F].mean(1) > 0) & (y >= lo) & (y <= hi))]
    for ax, v, box in spec.get("cut", []):   # a straight line to tell two things apart by: a belt's edge, a boot's rim
        lo, hi = np.array(box, float).T; T = P[F]; F, _, P, UV = split(F, P[:, ax] - v, ((T.max(1) >= lo) & (T.min(1) <= hi)).all(1), P, UV)
    # as painted, faces of two kinds meet in teeth: the border is drawn as one smooth line, and the faces on it cut
    mark = np.zeros(len(F), int)
    for rule in spec.get("tell", []):
        on = told(P, F, UV, img, rule); pairs = neighbours(weld(P)[F]); on = tidy(on, pairs, rule.get("tidy", 3))
        if rule.get("grow"): on = grow(on, pairs, rule["grow"])
        if not on.any(): raise SystemExit("nothing is told apart by %s" % rule)
        if rule.get("line", True):
            w = weld(P); G = w[F]; size = np.linalg.norm(np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]), axis=1) + 1e-9; s, a = np.zeros(w.max() + 1), np.zeros(w.max() + 1)
            for k in range(3): np.add.at(s, G[:, k], np.where(on, size, -size)); np.add.at(a, G[:, k], size)
            s = smooth(s / np.maximum(a, 1e-12), edges(G), 1)[w]; F, i, s, P, UV = split(F, s, np.ones(len(F), bool), s, P, UV); mark = mark[i]; on = s[F].mean(1) > 0
        mark[on & (mark >= 0)] = rule["as"]; print("   told apart as", rule["as"], int(on.sum()), "faces")
    F, mark = F[mark >= 0], mark[mark >= 0]
    for box, wide in spec.get("trim", []):   # an edge cut through a coarse mesh: its narrow rags go, and what is left is drawn smooth
        if wide: F, i, P, UV = comb(F, P, box, wide, UV); mark = mark[i]
        P = hemmed(F, P, box, P)
    u, inv = np.unique(np.stack([F.ravel(), np.repeat(mark, 3)], 1), axis=0, return_inverse=True)
    print("FIGURE", spec["file"], "faces", len(F), {k: v.shape[:2] for k, v in img.items()}); return P[u[:, 0]], inv.ravel().reshape(-1, 3), UV[u[:, 0]] + WIDE * u[:, 1:], img


def closed(who, D, r):
    """A garment on its wearer with its seams closed, and where its points lie over the skin: point → closed point, points, faces, how far off and which way."""
    P, F = r["pos"][who], r["F"]; w = weld(P); at = np.zeros(w.max() + 1, int); at[w] = np.arange(len(P)); Q, G = P[at], w[F]; b = Body(D["V_" + who].astype(float), D["F"], D["body"]); N = normals(Q, G); far, out = np.zeros(len(Q)), np.zeros_like(Q)
    for i in np.unique(G): far[i], out[i] = b.gap(Q[i], N[i])
    return w, at, Q, G, far, out


def closer(who, spec, D, r, sec):
    """The shoulders of a coat made for spread arms come down to `close` off the skin."""
    w, at, Q, G, far, out = closed(who, D, r); neck = body_joints([str(b) for b in D["bones"]], D["H_" + who], D["T_" + who])["neck"]
    need = np.maximum(0, far - spec["close"] - .1 * ease((neck[2] - Q[:, 2] - .10) / .12) - .1 * ease((.13 - np.abs(Q[:, 0])) / .05)); d = need.copy()
    for _ in range(4): d = np.maximum(need, smooth(d, edges(G), 1))
    r["pos"][who] = r["pos"][who] - (out * d[:, None])[w]; return r["F"], sec


def clear(who, spec, D, r):
    """Nowhere less than `least` off the skin, between its points neither: a coat of few wide faces lets a chest through in their middle."""
    b = Body(D["V_" + who].astype(float), D["F"], D["body"]); part = np.array([[1, 1, 1], [1, 1, 0], [1, 0, 1], [0, 1, 1], [4, 1, 1], [1, 4, 1], [1, 1, 4]], float); part /= part.sum(1, keepdims=True)
    for turn in range(3):
        w, at, Q, G, far, out = closed(who, D, r); E = edges(G); low = np.array([min(b.gap(x, None)[0] for x in part @ Q[g]) for g in G]); need = np.zeros(len(Q)); u = np.unique(G); need[u] = np.maximum(0, spec["least"] - far[u])
        for k in range(3): np.maximum.at(need, G[:, k], np.maximum(0, spec["least"] - low))
        d = need.copy()
        for _ in range(3): d = np.maximum(need, smooth(d, E, 1))
        print("   off the skin", int((need > .0005).sum()), "points, by up to %.3f" % need.max()); r["pos"][who] = r["pos"][who] + (out * d[:, None])[w]


SINK = .012   # how much lower than just under the coat a shirt lies, three centimetres in from its edge
ease = lambda x: np.clip(x, 0, 1) ** 2 * (3 - 2 * np.clip(x, 0, 1))


def below(who, D, r, coat):
    """What is worn under a coat goes below it, and beside the coat's edge no higher than that edge: from there it may swell out as it gets further away. Moves the garment; returns its points closed, its faces, where each lies over the skin, and which points nothing covers."""
    w, at, Q, G, far, out = closed(who, D, r); E = edges(G); tree = BVHTree.FromPolygons([tuple(p) for p in coat["P"]], [tuple(int(i) for i in f) for f in coat["F"]]); room = np.full(len(Q), np.inf); foot = Q - out * far[:, None]; used = np.unique(G)
    for i in used:
        hit = tree.ray_cast(foot[i], out[i], .2)   # met from within, the coat covers it; from without, it is another part of the coat, across the armpit
        if hit[0] is not None and np.array(hit[1]) @ out[i] > 0: room[i] = hit[3]
    _, _, C, H, cf, co = closed(who, D, dict(pos={who: coat["P"]}, F=coat["F"])); e = np.unique(rims(H, C)[3]); near = kdtree((C - co * cf[:, None])[e]); most = room - .007
    for i in used: most[i] = min([most[i]] + [max(cf[e[k]] - .006, .002) + .7 * d for _, k, d in near.find_n(foot[i], 10)])
    most -= SINK * np.array([ease(near.find(p)[2] / .03) if h else 0 for p, h in zip(foot, np.isfinite(room))]); need = np.maximum(0, far - np.maximum(most, .0015)); d = need.copy()   # nobody sees it there, and no move can bring it out
    for _ in range(4): d = np.maximum(need, smooth(d, E, 1))
    d = np.where(far - d < .0015, np.maximum(far - .0015, 0), d); way = smooth(out, E, 1); way /= np.maximum(np.linalg.norm(way, axis=1, keepdims=True), 1e-9)
    print("   below the coat", int((need > 0).sum()), "points, the furthest by %.3f" % need.max()); r["pos"][who] = r["pos"][who] - (way * d[:, None])[w]; return Q, G, foot, ~np.isfinite(room) & np.isin(np.arange(len(Q)), G)


def armpits(D, who):
    """For each arm: the point under it, and the way out between arm and side."""
    j = body_joints([str(b) for b in D["bones"]], D["H_" + who], D["T_" + who])
    for s in "LR": way = unit(unit(j["elbow" + s] - j["shoulder" + s]) - [0, 0, 1]); yield j["shoulder" + s] + .09 * way, way


def lining(who, D, at, way, scale, patch, coat, R=.215, off=.0025):
    """The shirt where arm and side meet: our own skin there, a little further out, in the cloth of `patch`. It moves as the skin does and nothing is stretched. Towards the coat's edge it rises until it lies just under the coat, so nobody looks in between."""
    V, F = D["V_" + who].astype(float), D["F"]; N = normals(V, F); W = D["W"].astype(float); names = [str(b) for b in D["bones"]]; arm = W[:, [i for i, b in enumerate(names) if "Arm" in b]].sum(1)
    on = D["body"] & (np.linalg.norm(V - at, axis=1) < R) & (N @ way > -.25); F = F[on[F].all(1)]; u, inv = np.unique(F, return_inverse=True); F = inv.reshape(-1, 3); side = np.sign(at[0]); q = V[u] - at
    p, n = V[u], N[u]; room = np.full(len(u), np.inf); E = edges(F); L = np.linalg.norm(p[E[:, 0]] - p[E[:, 1]], axis=1)
    for i in range(len(u)):
        hit = coat.ray_cast(p[i], n[i], .07)
        if hit[0] is not None and np.array(hit[1]) @ n[i] > 0: room[i] = hit[3] - .007
    far = reach(E, L, np.where(np.isfinite(room), np.inf, 0)); room = np.maximum(room - SINK * ease(far / .03), off)
    lift = np.where(np.isfinite(room), room, off); lift = -reach(E, L * .6, -lift)
    for _ in range(6): lift = np.minimum(smooth(lift, E, 1), room)
    lift = np.maximum(lift, off); k = (far[F] < .045).all(1); keep = np.unique(F[k]); F = np.searchsorted(keep, F[k]); u, q, p, n, lift = (x[keep] for x in (u, q, p, n, lift))
    along = q[:, 2] * (1 - arm[u]) + arm[u] * 1.4 * (q[:, 0] * side)   # down the side, and out along the arm
    UV = np.array(patch) + scale * np.stack([q[:, 1] * side, along], 1); return dict(F=F, P=p + n * lift[:, None], UV=UV, W=W[u], sec=np.where(arm[u][F].mean(1) > .5, 11, 13))


def beneath(who, spec, D, r, sec, uv, coat):
    """A shirt with a sleeveless coat over it. What is covered further in than `under` is left out, and nothing of its body is kept lower than `to` from the hips.
    Under the arm a shirt made for spread arms hangs like a web between sleeve and side: it goes there, and a lining close to the skin takes its place."""
    Q, G, foot, free = below(who, D, r, coat); t = kdtree(Q[free]); show = np.array([t.find(q)[2] < spec["under"] for q in Q]); hips = body_joints([str(b) for b in D["bones"]], D["H_" + who], D["T_" + who])["pelvis"][2]; F, P, W = r["F"], r["pos"][who], r["W"]
    side = lambda X: np.stack([np.linalg.norm(X[:, k] - X[:, k - 1], axis=1) for k in range(3)], 1); k = side(Q[G]) / np.maximum(side(uv[F]), 1e-5); scale = 1 / np.median(k); over = BVHTree.FromPolygons([tuple(p) for p in coat["P"]], [tuple(int(i) for i in f) for f in coat["F"]]); pits = list(armpits(D, who)); c = Q[G].mean(1)
    web = (k.max(1) * scale > spec.get("pull", 2.2)) | (side(foot[G]).max(1) > 1.8 * side(Q[G]).max(1) + .012); web &= np.min([np.linalg.norm(c - a, axis=1) for a, _ in pits], 0) < .2; pairs = neighbours(G)
    gone = ~show[G].all(1) | ((c[:, 2] < hips + spec.get("to", -9)) & (sec == 10)); web = grow(tidy(web, pairs, 2), pairs, 1); print("   left out", int(gone.sum()), "faces covered,", int((web & ~gone).sum()), "under the arms"); F, sec, web = F[~gone], sec[~gone], web[~gone]
    F, i, P, uv, W = parted(F, web, P, uv, W); sec = sec[i]; parts = []
    for a, way in pits:
        box = np.stack([a - .2, a + .2], 1); box[0] = sorted((np.sign(a[0]) * .1, np.sign(a[0]) * 9)); F, i, P, uv, W = comb(F, P, box, .035, uv, W); sec = sec[i]; P = hemmed(F, P, box, P)
        w, at, _, rim = rims(F, P); X = P[at]; e = np.unique(rim); e = e[np.linalg.norm(X[e] - a, axis=1) < .17]; b = Body(D["V_" + who].astype(float), D["F"], D["body"]); q = [b.gap(X[k], a) for k in e]; high = np.array([max(d - .005, 0) for d, _ in q]); t = kdtree(X[e]); move = np.zeros_like(X)
        for k in np.flatnonzero(np.linalg.norm(X - a, axis=1) < .24):   # the edge that is left lies down on the lining, and the cloth beside it follows
            m = [(high[j] * max(0, 1 - d / .06) ** 2, j) for _, j, d in t.find_range(X[k], .06)]
            if m: h, j = max(m); move[k] = -h * np.array(q[j][1])
        P = P + move[w]; parts.append(lining(who, D, a, way, scale, spec["patch"], over))
    w = weld(P); lab = components(w[F], w.max() + 1); T = P[F]; area = np.bincount(lab, np.linalg.norm(np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]), axis=1) / 2); big = area[lab] > .006; print("   crumbs", int((~big).sum())); F, sec = F[big], sec[big]
    for l in parts: F, sec, P, uv, W = np.concatenate([F, l["F"] + len(P)]), np.concatenate([sec, l["sec"]]), np.concatenate([P, l["P"]]), np.concatenate([uv, l["UV"]]), np.concatenate([W, l["W"]])
    return F, np.where(sec == 10, 13, sec), P, uv, W   # the shirt keeps its own colour where the coat takes the wearer's


def welt(who, D, F, P, uv, W, sec, spec, turns=40, sides=6, wide=.0176):
    """A sewn edge round the armholes of a sleeveless coat: every layer the cut went through ends on one smooth line, and a roll of the coat's own stuff, from a plain `spot` of its picture, lies over them."""
    j = body_joints([str(b) for b in D["bones"]], D["H_" + who], D["T_" + who]); thick = spec.get("thick", .005); step = 2 * np.pi / turns; b = Body(D["V_" + who].astype(float), D["F"], D["body"]); scale = None
    X = P[F]; size = lambda T: np.linalg.norm(T[:, 1] - T[:, 0], axis=1); scale = np.median(size(uv[F]) / np.maximum(size(X), 1e-6)); parts = []
    for s in "LR":
        c = j["shoulder" + s]; ax = unit(j["elbow" + s] - c); up = unit(np.array([0, 0, 1.]) - ax * ax[2]); side = np.cross(ax, up); w, at, E, rim = rims(F, P); X = P[at]; e = np.unique(rim); q = X[e] - c; e = e[(np.linalg.norm(q, axis=1) < .2) & (np.abs(X[e][:, 0]) > spec["from"]) & (q[:, 0] * c[0] > -9)]; e = e[np.sign(X[e][:, 0]) == np.sign(c[0])]
        q = X[e] - c; a = np.arctan2(q @ side, q @ up); r = np.hypot(q @ side, q @ up); h = q @ ax; at_ = (np.arange(turns) + .5) * step - np.pi
        k = np.exp(-.5 * (((at_[:, None] - a[None] + np.pi) % (2 * np.pi) - np.pi) / (1.3 * step)) ** 2) + 1e-9; k *= np.exp((r - r.max()) / .012)   # of several layers the outermost counts
        line = np.stack([(k * r).sum(1), (k * h).sum(1)], 1) / k.sum(1)[:, None]
        for _ in range(3): line = .5 * line + .25 * (np.roll(line, 1, 0) + np.roll(line, -1, 0))
        Q = c + (np.cos(at_) * line[:, 0])[:, None] * up + (np.sin(at_) * line[:, 0])[:, None] * side + line[:, 1][:, None] * ax
        for _ in range(4):   # a line drawn smooth shrinks into the shoulder: it comes up again to where the coat lies
            g = [b.gap(x, None) for x in Q]; rise = np.array([max(0, spec["lift"] - v) for v, _ in g]); rise = np.maximum(rise, .5 * rise + .25 * (np.roll(rise, 1) + np.roll(rise, -1))); Q = Q + np.array([v for _, v in g]) * rise[:, None]; Q = .7 * Q + .15 * (np.roll(Q, 1, 0) + np.roll(Q, -1, 0))
        where = lambda t: np.stack([np.interp(t, at_, Q[:, n], period=2 * np.pi) for n in range(3)], 1); d = np.zeros_like(X); go = where(a) - X[e]; go *= np.minimum(1, .035 / np.maximum(np.linalg.norm(go, axis=1), 1e-9))[:, None]; d[e] = go; hold = np.zeros(len(X), bool); hold[np.unique(rim)] = True; m = d.copy()
        for _ in range(3): m = smooth(m, E, 1); m[hold] = 0; m[e] = go
        P = P + m[w]; Q = Q + np.array([b.gap(x, None)[1] for x in Q]) * thick * .35   # the roll sits a little proud of the coat
        t = unit(np.roll(Q, -1, 0) - np.roll(Q, 1, 0)); n0 = unit(Q - c - ((Q - c) * t).sum(1, keepdims=True) * t); n1 = np.cross(t, n0); turn = np.arange(sides + 1) / sides * 2 * np.pi; long = np.concatenate([[0], np.cumsum(np.linalg.norm(np.roll(Q, -1, 0) - Q, axis=1))])
        N = n0[:, None] * np.cos(turn)[None, :, None] + n1[:, None] * np.sin(turn)[None, :, None]; T = np.concatenate([Q[:, None] + thick * N, (Q[:1, None] + thick * N[:1])])   # last ring = first ring, with its own picture coordinates
        near = kdtree(X[e]); w8 = np.array([np.mean([W[at[e[i]]] for _, i, _ in near.find_n(x, 6)], 0) for x in Q]); w8 = np.concatenate([w8, w8[:1]])
        uvt = np.stack(np.broadcast_arrays((turn / np.pi - 1)[None] * min(wide * .9, thick * np.pi * scale), (2 * np.abs(((long * scale / (4 * wide * .9)) % 1) * 2 - 1) - 1)[:, None] * wide * .9), 2) + np.array(spec["spot"])
        g = np.arange((turns + 1) * (sides + 1)).reshape(turns + 1, sides + 1); A, B, C, G = g[:-1, :-1].ravel(), g[1:, :-1].ravel(), g[1:, 1:].ravel(), g[:-1, 1:].ravel(); f = np.concatenate([np.stack([A, B, C], 1), np.stack([A, C, G], 1)]); T = T.reshape(-1, 3); out = N.reshape(turns, sides + 1, 3); m = np.cross(T[f[:, 1]] - T[f[:, 0]], T[f[:, 2]] - T[f[:, 0]]); mid = np.concatenate([Q, Q[:1]]).repeat(sides + 1, 0)
        if ((T[f].mean(1) - mid[f].mean(1)) * m).sum() < 0: f = f[:, ::-1]
        parts.append(dict(F=f, P=T, UV=uvt.reshape(-1, 2), W=np.repeat(w8, sides + 1, 0))); print("   welt", s, "edge points", len(e), "moved up to %.3f" % np.linalg.norm(go, axis=1).max(), "round %.2f" % long[-1])
    for l in parts: F, sec, P, uv, W = np.concatenate([F, l["F"] + len(P)]), np.concatenate([sec, np.full(len(l["F"]), 10)]), np.concatenate([P, l["P"]]), np.concatenate([uv, l["UV"]]), np.concatenate([W, l["W"]])
    return F, P, uv, W, sec


def mended(F, P, uv, W, sec, im, most):
    """A pinhole in the cloth, a ring of open edges no longer than `most`, is darned in the brightest colour beside it. A small loose piece has such a ring too: that is left alone."""
    w = weld(P); G = w[F]; _, a, n = np.unique(np.sort(np.concatenate([G[:, [0, 1]], G[:, [1, 2]], G[:, [2, 0]]]), 1), axis=0, return_index=True, return_counts=True); a = a[n == 1]; m = len(F); part = components(G, w.max() + 1); big = np.bincount(part); step = {}
    for i in a: f, k = i % m, i // m; step[int(G[f, (k + 1) % 3])] = (int(G[f, k]), int(f), int(F[f, (k + 1) % 3]))   # round the hole the other way than the faces beside it go
    done = set()
    for s in list(step):
        ring, at = [], s
        while at in step and at not in done and len(ring) < 24: done.add(at); ring.append(at); at = step[at][0]
        if at != s or len(ring) < 3: continue
        own = [step[i][2] for i in ring]; X = P[own]; long = np.linalg.norm(X - np.roll(X, 1, 0), axis=1).sum(); f = step[ring[0]][1]
        if long > most or big[part[f]] < 200: continue
        X = np.vstack([X, X.mean(0)]); k = len(X) - 1; new = np.array([[i, (i + 1) % k, k] for i in range(k)]) + len(P); F, sec = np.vstack([F, new]), np.append(sec, np.full(k, sec[f])); b = own[int((bilinear(im, uv[own])[:, :3] @ [.3, .59, .11]).argmax())]; uv = np.vstack([uv, uv[b] + (X - X[0])[:, [0, 2]] * .01]); W = np.vstack([W, W[own], W[own].mean(0)[None]]); P = np.vstack([P, X]); print("   darned a hole of %.0f mm round at" % (long * 1e3), X[-1].round(3))
    return F, P, uv, W, sec


def garment(who, spec, D, root, coat=None):
    """One part of an outfit on its wearer. What the recipe tells apart counts within the chest, the arms or the legs it lies on."""
    D = {**D, **{k + "__ref": D[k + "_" + who] for k in "VHT"}}   # fitted to the wearer's own body, so no fold is stretched from one body to another
    fa.PEOPLE = (); fa.GAP.update({**CLOTH, **{int(k): v for k, v in spec.get("gap", {}).items()}}); fa.load_figure = lambda _: figure(root, spec)
    r = fa.fit(who, {"mirror": False, "crumbs": 12, "lat": {"all": 1.0}, "cuff": .98, "wrist": .99, "breeches": True, "src": "", **spec, "drop": []}, D, ""); r["pos"][who] = r["pos"]["_ref"]
    mark = np.round(np.floor(r["UV"][r["F"]].min((1, 2)) / WIDE)).astype(int); uv = r["UV"] - WIDE * np.floor(r["UV"].min(1) / WIDE)[:, None]; sec = np.where(r["sec"] == fa.CUFF, 12, r["sec"])
    chest, arm, leg = np.isin(sec, (10, 13)), np.isin(sec, (11, 12)), sec >= 30
    sec = np.where((np.isin(mark, (10, 13)) & chest) | (np.isin(mark, (11, 12)) & arm) | ((mark >= 30) & leg & (sec != fa.FOOT)), mark, sec)
    for t in spec.get("retell", []):   # a hem that hangs over the thighs belongs to the coat all the same
        c = r["pos"][who][r["F"]].mean(1); m = uv[r["F"]]; L = np.mean([bilinear(r["img"]["diffuse"], (m.mean(1) + m[:, k]) / 2) for k in range(3)], 0)[:, :3]; warm = L[:, 0] - L[:, 2]; L = L @ [.3, .59, .11]; lo, hi = np.array(t["box"], float).T; w0, w1 = t.get("warm", (-9, 9))
        on = np.isin(sec, t["in"]) & ((c >= lo) & (c <= hi)).all(1) & (L >= t["light"][0]) & (L <= t["light"][1]) & (warm >= w0) & (warm <= w1); X = r["pos"][who][r["F"]]; on &= np.abs(unit(np.cross(X[:, 1] - X[:, 0], X[:, 2] - X[:, 0]))[:, 2]) >= t.get("flat", 0); pairs = neighbours(weld(r["pos"][who])[r["F"]]); on = (tidy(on, pairs, 2) if "flat" not in t else on) & np.isin(sec, t["in"]); print("   told again", int(on.sum()), "as", t["as"]); sec = np.where(on, t["as"], sec)
    if "only" in spec: k = np.isin(sec, spec["only"]); r["F"], sec = r["F"][k], sec[k]
    if "close" in spec: r["F"], sec = closer(who, spec, D, r, sec)
    if "least" in spec: clear(who, spec, D, r)
    F, P, W = r["F"], r["pos"][who], r["W"]
    if "under" in spec: F, sec, P, uv, W = beneath(who, spec, D, r, sec, uv, coat)
    for h in spec.get("level", []): P = level(F, P, h["box"], h["to"], P)
    for b in spec.get("smooth", []): P = hemmed(F, P, b, P, 40)   # a cut that went from face to face
    if "welt" in spec: F, P, uv, W, sec = welt(who, D, F, P, uv, W, sec, spec["welt"])
    if "mend" in spec: F, P, uv, W, sec = mended(F, P, uv, W, sec, r["img"]["diffuse"], spec["mend"])
    F, UV, W, P = fa.compact(F, uv, W, P); print("GARMENT", who, spec["file"], "faces", len(F), {int(k): int((sec == k).sum()) for k in np.unique(sec)})
    return dict(F=F, UV=UV, W=W.astype(np.float32), P=P, sec=sec, **{k: (np.clip(v, 0, 1) * 255 + .5).astype(np.uint8) for k, v in r["img"].items()})


if __name__ == "__main__":
    a = sys.argv[sys.argv.index("--") + 1:]; D = dict(np.load(a[0])); book = json.load(open(os.path.join(HERE, "outfits.json")))
    for who in a[3].split(","):
        out, coat = {}, None
        for n, p in enumerate(book["people"][who]["parts"]): g = garment(who, {**book["figures"][p["from"]], **p}, D, a[1], coat); coat = coat or g; out.update({"%d_%s" % (n, k): v for k, v in g.items()})
        np.savez(os.path.join(a[2], who + ".npz"), **out); print("OUT", who)
