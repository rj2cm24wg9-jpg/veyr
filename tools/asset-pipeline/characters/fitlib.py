"""Shared maths for the character pipeline: plain numpy arrays in, plain arrays out (runs inside Blender's Python)."""
import json, struct, zlib
import numpy as np
from mathutils.kdtree import KDTree
from mathutils.bvhtree import BVHTree


# ---------------------------------------------------------------- mesh helpers
def weld(P, eps=1e-5):
    """Vertex → welded vertex (glTF splits vertices at every UV seam)."""
    _, inv = np.unique(np.round(P / eps).astype(np.int64), axis=0, return_inverse=True)
    return inv.ravel()


def normals(P, F, w=None):
    """Smooth unit normals; `w` (a weld map) smooths across UV seams."""
    n = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]])
    G = F if w is None else w[F]
    N = np.zeros((len(P) if w is None else w.max() + 1, 3))
    for k in range(3):
        np.add.at(N, G[:, k], n)
    N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)
    return N if w is None else N[w]


def edges(F):
    e = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]); e.sort(1)
    return np.unique(e, axis=0)


def smooth(X, E, it, lam=0.5):
    """Laplacian smoothing of any per-vertex values over the edges E."""
    X = np.asarray(X, float); one = X.ndim == 1
    if one: X = X[:, None]
    deg = np.bincount(E.ravel(), minlength=len(X)).astype(float)[:, None]; ok = deg[:, 0] > 0
    for _ in range(it):
        S = np.zeros_like(X); np.add.at(S, E[:, 0], X[E[:, 1]]); np.add.at(S, E[:, 1], X[E[:, 0]])
        X = np.where(ok[:, None], (1 - lam) * X + lam * S / np.maximum(deg, 1), X)
    return X[:, 0] if one else X


def components(G, n):
    """Connected-component label per face (G indexes welded vertices)."""
    par = np.arange(n)
    while True:
        m = par[G].min(1); q = par.copy(); np.minimum.at(q, G.ravel(), np.repeat(m, 3)); q = q[q]
        if (q == par).all(): return par[G[:, 0]]
        par = q


def kdtree(P):
    t = KDTree(len(P))
    for i, p in enumerate(P): t.insert(p, i)
    t.balance(); return t


def unit(v):
    """One direction, or a list of them, each to length one."""
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)


# ---------------------------------------------------------------- posing one skeleton into another
SEG = [("torso", "pelvis", "neck", (0, -1, 0)), ("head", "neck", "top", (0, -1, 0))] + [
    (s + d, a + d, b + d, h) for d in "LR" for s, a, b, h in (
        ("arm", "shoulder", "elbow", (0, -1, 0)), ("fore", "elbow", "wrist", (0, -1, 0)), ("hand", "wrist", "hand", (0, -1, 0)),
        ("thigh", "hip", "knee", (0, -1, 0)), ("shin", "knee", "ankle", (0, -1, 0)), ("foot", "ankle", "toe", (0, 0, 1)))]
SEGI = {s[0]: i for i, s in enumerate(SEG)}


def bone_segment(name):
    n = str(name).split(":")[-1]
    if n in ("Neck", "Head"): return SEGI["head"]
    d = "L" if n.startswith("Left") else "R"
    for k, s in (("UpLeg", "thigh"), ("Leg", "shin"), ("Foot", "foot"), ("Toe", "foot"), ("ForeArm", "fore"), ("Hand", "hand")):
        if k in n: return SEGI[s + d]
    if n.endswith("Arm"): return SEGI["arm" + d]
    return SEGI["torso"]


def body_joints(bones, H, T):
    i = {str(b).split(":")[-1]: k for k, b in enumerate(bones)}
    j = {"neck": H[i["Neck"]], "top": T[i["Head"]], "pelvis": (H[i["LeftUpLeg"]] + H[i["RightUpLeg"]]) / 2}
    for d, s in (("L", "Left"), ("R", "Right")):
        j.update({"shoulder" + d: H[i[s + "Arm"]], "elbow" + d: H[i[s + "ForeArm"]], "wrist" + d: H[i[s + "Hand"]], "hand" + d: H[i[s + "HandMiddle1"]],
                  "hip" + d: H[i[s + "UpLeg"]], "knee" + d: H[i[s + "Leg"]], "ankle" + d: H[i[s + "Foot"]], "toe" + d: T[i[s + "ToeBase"]]})
    return {k: np.array(v, float) for k, v in j.items()}


def figure_joints(spec):
    """Joints read off the measured views, left side only unless the figure is lopsided ("elbowR": ...)."""
    j = {}
    for k, v in spec.items():
        v = np.array(v, float)
        if k in ("pelvis", "neck", "top") or k[-1] in "LR": j[k] = v
        else: j[k + "L"] = v; j.setdefault(k + "R", v * [-1, 1, 1])
    for k, v in spec.items():
        if k[-1] in "LR": j[k] = np.array(v, float)
    return j


def frame(axis, hint):
    z = unit(axis); x = unit(np.array(hint, float) - np.dot(hint, z) * z)
    return np.stack([x, np.cross(z, x), z], 1)


def segment_maps(jr, jf, lat):
    """Per segment: x_figure = b + A (x_body - a). Along the limb the lengths match; across it, `lat`."""
    out = []
    for name, p, q, hint in SEG:
        a, b = jr[p], jf[p]; la, lb = np.linalg.norm(jr[q] - a), np.linalg.norm(jf[q] - b)
        k = lat.get(name, lat.get(name[:-1], lat["all"])); k = [k, k] if np.isscalar(k) else k
        A = frame(jf[q] - b, hint) @ np.diag([k[0], k[1], lb / la]) @ frame(jr[q] - a, hint).T
        out.append((A, a, b))
    return out


def pose(P, S, maps):
    """Blend by segment weights S (n, segments)."""
    R = np.zeros_like(P, float)
    for k, (A, a, b) in enumerate(maps):
        m = S[:, k] > 1e-4
        if m.any(): R[m] += S[m, k][:, None] * ((P[m] - a) @ A.T + b)
    return R


def unpose(P, S, maps):
    R = np.zeros_like(P, float)
    for k, (A, a, b) in enumerate(maps):
        m = S[:, k] > 1e-4
        if m.any(): R[m] += S[m, k][:, None] * ((P[m] - b) @ np.linalg.inv(A).T + a)
    return R


# ---------------------------------------------------------------- body lookups
class Body:
    """The drawn body: nearest points that face the same way, so a sleeve never copies from the ribs beside it."""

    def __init__(self, P, F, keep):
        self.id = np.flatnonzero(keep); self.P = P; self.N = normals(P, F)
        self.tree = kdtree(P[self.id]); self.bvh = BVHTree.FromPolygons([tuple(p) for p in P], [tuple(f) for f in F])

    def near(self, p, n, k=24, sigma=0.03, slack=0.03, face=0.1):
        """Indices and weights of body vertices around p facing along n; also the best facing found."""
        r = self.tree.find_n(p, k); d = np.array([x[2] for x in r]); i = self.id[[x[1] for x in r]]
        dot = self.N[i] @ n; ok = d < d[0] * 1.6 + slack; best = dot[ok].max()
        m = ok & (dot > face)
        if not m.any(): m = ok
        w = np.exp(-((d[m] - d[m].min()) / sigma) ** 2) * np.maximum(dot[m], 0.05); return i[m], w / w.sum(), best

    def gap(self, p, n):
        """Signed distance from the skin along the outward side, nearest point facing the same way."""
        q, qn, _, d = self.bvh.find_nearest(p)
        qn = np.array(qn); v = p - np.array(q)
        return float(v @ qn) if abs(v @ qn) > 0.3 * (d or 1e-9) else float(np.sign(v @ qn) * d), qn

    def depth(self, p):
        """Distance from the skin, below nought inside the body. Mouth and nostrils do not deceive it: most ways out of a body cross the skin an odd number of times."""
        odd = 0
        for way in ((0, -1, 0.01), (0, 1, 0.01), (1, 0, 0.01), (-1, 0, 0.01), (0.1, 0.1, 1)):
            at, n = np.array(p, float), 0
            while n < 30:
                q = self.bvh.ray_cast(at, way)[0]
                if q is None: break
                n += 1; at = np.array(q) + np.array(way) * 1e-5
            odd += n % 2
        return float(self.bvh.find_nearest(p)[3]) * (-1 if odd > 2 else 1)


def carry(P, N, body_ref, V_to, E=None, k=40, sigma=0.05, it=6):
    """Move points fitted to the reference body onto another body of the same topology."""
    D = np.zeros_like(P)
    for v in range(len(P)):
        i, w, _ = body_ref.near(P[v], N[v], k, sigma, slack=0.06); D[v] = w @ (V_to[i] - body_ref.P[i])
    if E is not None: D = smooth(D, E, it)
    return P + D


def similarity(A, B):
    """Least-squares scale, rotation and shift from A onto B (for rigid things: helms)."""
    ca, cb = A.mean(0), B.mean(0); X, Y = A - ca, B - cb
    U, s, Vt = np.linalg.svd(Y.T @ X); d = np.sign(np.linalg.det(U @ Vt)); R = U @ np.diag([1, 1, d]) @ Vt
    k = (s * [1, 1, d]).sum() / (X ** 2).sum(); return k, R, cb - k * R @ ca


def push_out(P, N, body, gap, E, rounds=3, it=6):
    """Lift points that lie closer to the skin than `gap`, feathered so no dent or ridge shows."""
    P = P.copy(); gap = np.broadcast_to(gap, len(P))
    for _ in range(rounds):
        need = np.zeros(len(P)); dirs = np.zeros_like(P)
        for v in range(len(P)):
            d, n = body.gap(P[v], N[v]); dirs[v] = n; need[v] = max(0.0, gap[v] - d) if d > -0.08 else 0.0
        if need.max() < 1e-4: break
        s = np.maximum(need, smooth(need, E, it)); dirs = smooth(dirs, E, 2); dirs /= np.maximum(np.linalg.norm(dirs, axis=1, keepdims=True), 1e-9)
        P += s[:, None] * dirs
    return P


# ---------------------------------------------------------------- textures
def bilinear(img, uv):
    """img[row 0 = bottom] sampled at uv with wrap."""
    h, w = img.shape[:2]; x = uv[:, 0] * w - 0.5; y = uv[:, 1] * h - 0.5
    x0 = np.floor(x).astype(int); y0 = np.floor(y).astype(int); fx = (x - x0)[:, None]; fy = (y - y0)[:, None]
    a = img[y0 % h, x0 % w]; b = img[y0 % h, (x0 + 1) % w]; c = img[(y0 + 1) % h, x0 % w]; d = img[(y0 + 1) % h, (x0 + 1) % w]
    return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy


def raster(UV, F, size, attrs, out=None, mask=None):
    """Interpolate per-corner `attrs` (faces, 3, k) over the UV layout. Returns (size, size, k) and a coverage mask. A face whose corners share one point of the sheet, being all of one colour, paints that point."""
    k = attrs.shape[2]; out = np.zeros((size, size, k), np.float32) if out is None else out
    mask = np.zeros((size, size), bool) if mask is None else mask
    T = UV[F] * size - 0.5
    for f in range(len(F)):
        a, b, c = T[f]; x0, y0 = np.floor(np.minimum(np.minimum(a, b), c)).astype(int); x1, y1 = np.ceil(np.maximum(np.maximum(a, b), c)).astype(int)
        x0, y0, x1, y1 = max(x0, 0), max(y0, 0), min(x1, size - 1), min(y1, size - 1)
        if x1 < x0 or y1 < y0: continue
        den = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
        if abs(den) < 1e-12:
            x, y = np.clip(np.round(a).astype(int), 0, size - 1)
            if not mask[y, x]: out[y, x] = attrs[f, 0]; mask[y, x] = True
            continue
        X, Y = np.meshgrid(np.arange(x0, x1 + 1), np.arange(y0, y1 + 1))
        v = ((X - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (Y - a[1])) / den; w = ((b[0] - a[0]) * (Y - a[1]) - (X - a[0]) * (b[1] - a[1])) / den; u = 1 - v - w
        m = (u > -0.02) & (v > -0.02) & (w > -0.02)
        if not m.any(): continue
        B = np.stack([u[m], v[m], w[m]], 1); yy, xx = Y[m], X[m]; out[yy, xx] = B @ attrs[f]; mask[yy, xx] = True
    return out, mask


def bleed(img, mask, n=8):
    """Grow the painted texels outwards so mip levels never pull in background."""
    img = img.copy(); mask = mask.copy()
    for _ in range(n):
        acc = np.zeros_like(img); cnt = np.zeros(mask.shape, np.float32)
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0), (1, 1), (-1, -1), (1, -1), (-1, 1)):
            m = np.roll(mask, (dy, dx), (0, 1)); acc += np.roll(img, (dy, dx), (0, 1)) * m[..., None]; cnt += m
        new = ~mask & (cnt > 0); img[new] = acc[new] / cnt[new][:, None]; mask |= new
    return img


def png(img):
    """8-bit PNG bytes; row 0 of `img` is the bottom row, as Blender stores it."""
    a = np.clip(np.round(img[::-1] * 255), 0, 255).astype(np.uint8); h, w, c = a.shape
    raw = np.concatenate([np.zeros((h, 1), np.uint8), a.reshape(h, -1)], 1).tobytes()
    ch = lambda t, d: struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d))
    return b"\x89PNG\r\n\x1a\n" + ch(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, {1: 0, 3: 2, 4: 6}[c], 0, 0, 0)) + ch(b"IDAT", zlib.compress(raw, 3)) + ch(b"IEND", b"")


# ---------------------------------------------------------------- glTF out (Blender axes → glTF axes: x, z, -y)
def y_up(P):
    P = np.asarray(P, np.float32); return np.stack([P[:, 0], P[:, 2], -P[:, 1]], 1)


class Glb:
    """Just enough of a GLB writer to keep custom attributes and named morph targets exactly as authored."""

    def __init__(self):
        self.j = {"asset": {"version": "2.0", "generator": "veyrmarch character pipeline"}, "scene": 0, "scenes": [{"nodes": []}], "nodes": [], "meshes": [],
                  "accessors": [], "bufferViews": [], "materials": [], "textures": [], "images": [], "samplers": [{"magFilter": 9729, "minFilter": 9987, "wrapS": 10497, "wrapT": 10497}]}
        self.b = bytearray()

    def view(self, data, target=None):
        while len(self.b) % 4: self.b.append(0)
        v = {"buffer": 0, "byteOffset": len(self.b), "byteLength": len(data)}
        if target: v["target"] = target
        self.b += data; self.j["bufferViews"].append(v); return len(self.j["bufferViews"]) - 1

    def acc(self, a, kind, norm=False, target=34962, bounds=False):
        a = np.ascontiguousarray(a); ct = {"f": 5126, "B": 5121, "H": 5123, "I": 5125, "b": 5120, "h": 5122}[a.dtype.char if a.dtype.char != "L" else "I"]
        d = {"bufferView": self.view(a.tobytes(), target), "componentType": ct, "count": len(a), "type": kind}
        if norm: d["normalized"] = True
        if bounds: d["min"] = a.min(0).tolist(); d["max"] = a.max(0).tolist()
        self.j["accessors"].append(d); return len(self.j["accessors"]) - 1

    def image(self, data, name):
        self.j["images"].append({"bufferView": self.view(data), "mimeType": "image/png", "name": name}); self.j["textures"].append({"sampler": 0, "source": len(self.j["images"]) - 1})
        return len(self.j["textures"]) - 1

    def material(self, name, base=None, normal=None, orm=None, metal=None, **kw):
        m = {"name": name, "pbrMetallicRoughness": {}}; p = m["pbrMetallicRoughness"]
        if metal is not None: p["metallicFactor"] = metal
        if base is not None: p["baseColorTexture"] = {"index": base}
        if orm is not None: p["metallicRoughnessTexture"] = {"index": orm}; m["occlusionTexture"] = {"index": orm}
        else: p["metallicFactor"] = 0; p["roughnessFactor"] = kw.pop("rough", 0.8)
        if normal is not None: m["normalTexture"] = {"index": normal}
        m.update(kw); self.j["materials"].append(m); return len(self.j["materials"]) - 1

    def mesh(self, name, P, N, UV, F, J, W, section, material, targets=None, extras=None, parent=None, skin=None, colour=None):
        at = {"POSITION": self.acc(y_up(P), "VEC3", bounds=True), "NORMAL": self.acc(y_up(N), "VEC3"), "TEXCOORD_0": self.acc(np.stack([UV[:, 0], 1 - UV[:, 1]], 1).astype(np.float32), "VEC2"),
              "JOINTS_0": self.acc(J.astype(np.uint8), "VEC4"), "WEIGHTS_0": self.acc(W.astype(np.float32), "VEC4"), "_SECTION": self.acc(section.astype(np.float32)[:, None], "SCALAR")}
        if colour is not None: at["COLOR_0"] = self.acc(colour.astype(np.float32), "VEC4")
        pr = {"attributes": at, "indices": self.acc(F.astype(np.uint32).ravel()[:, None], "SCALAR", target=34963), "material": material}
        me = {"name": name, "primitives": [pr]}
        if targets:
            pr["targets"] = [{"POSITION": self.acc(y_up(t - P), "VEC3", bounds=True)} for t in targets.values()]; me["extras"] = {"targetNames": list(targets)}
        self.j["meshes"].append(me); nd = {"name": name, "mesh": len(self.j["meshes"]) - 1}
        if extras: nd["extras"] = extras
        if skin is not None: nd["skin"] = skin
        self.j["nodes"].append(nd); self.j["scenes"][0]["nodes"].append(len(self.j["nodes"]) - 1)

    def save(self, path):
        j = {k: v for k, v in self.j.items() if v != []}; j["buffers"] = [{"byteLength": len(self.b)}]
        s = json.dumps(j, separators=(",", ":")).encode(); s += b" " * (-len(s) % 4); b = bytes(self.b) + b"\0" * (-len(self.b) % 4)
        with open(path, "wb") as f: f.write(struct.pack("<III", 0x46546C67, 2, 28 + len(s) + len(b)) + struct.pack("<II", len(s), 0x4E4F534A) + s + struct.pack("<II", len(b), 0x004E4942) + b)


def top4(W):
    """Four strongest joints per vertex, renormalised."""
    J = np.argsort(-W, 1)[:, :4]; w = np.take_along_axis(W, J, 1); w = np.where(w < 0.01, 0, w); return np.where(w > 0, J, 0), w / w.sum(1, keepdims=True)


# ---------------------------------------------------------------- cutting and mirroring
def split(F, field, mask, *arrs):
    """Cut the masked faces along field == 0, adding vertices on the line, so every cut edge is straight."""
    field = np.where(np.abs(field) < 1e-6, 1e-6, field); pos = field > 0; arrs = [list(a) for a in arrs]; f2 = list(field); made = {}; out = []; src = []
    def mid(a, b):
        k = (min(a, b), max(a, b))
        if k not in made:
            t = f2[k[0]] / (f2[k[0]] - f2[k[1]]); made[k] = len(f2)
            for A in arrs: A.append(A[k[0]] * (1 - t) + A[k[1]] * t)
            f2.append(0.0)
        return made[k]
    for fi, (f, m) in enumerate(zip(F, mask)):
        s = pos[f]
        if not m or s.all() or not s.any(): out.append(tuple(f)); src.append(fi); continue
        k = int(np.flatnonzero(s == (s.sum() == 1))[0]); a, b, c = f[k], f[(k + 1) % 3], f[(k + 2) % 3]; ab, ac = mid(a, b), mid(a, c)
        out += [(a, ab, ac), (ab, b, c), (ab, c, ac)]; src += [fi] * 3
    return (np.array(out), np.array(src)) + tuple(np.array(A) for A in arrs)


def carve(F, P, box, *arrs):
    """Take out what lies in a box, cut along the box's own faces. Returns the same as `parted`."""
    lo, hi = np.array(box, float).T; src = np.arange(len(F))
    for ax in range(3):
        for v in (lo[ax], hi[ax]):
            if abs(v) < 8: T = P[F]; F, i, P, *arrs = split(F, P[:, ax] - v, ((T.max(1) >= lo) & (T.min(1) <= hi)).all(1), P, *arrs); src = src[i]
    c = P[F].mean(1); stay = ~((c >= lo) & (c <= hi)).all(1); return (F[stay], src[stay], P) + tuple(arrs)


def parted(F, gone, P, *arrs, n=3):
    """Take the faces `gone` away along a smooth line, not from face to face: the edge that is left has no teeth. `P` finds the points that lie together at seams; it is cut along with `arrs`.
    Returns the faces that stay, the old number of each, the points, and the arrays."""
    if not gone.any(): return (F, np.arange(len(F)), P) + arrs
    w = weld(P); G = w[F]; T = P[F]; size = np.linalg.norm(np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]), axis=1) + 1e-9; s, a = np.zeros(w.max() + 1), np.zeros(w.max() + 1)
    for k in range(3): np.add.at(s, G[:, k], np.where(gone, -size, size)); np.add.at(a, G[:, k], size)
    s = smooth(s / np.maximum(a, 1e-12), edges(G), n)[w]
    F, i, s, P, *arrs = split(F, s, np.ones(len(F), bool), s, P, *arrs); stay = s[F].mean(1) > 0
    return (F[stay], i[stay], P) + tuple(arrs)


def reach(E, L, d):
    """Distances along the edges E of lengths L, from the values `d` already known (inf: not known)."""
    while True:
        q = d.copy(); np.minimum.at(q, E[:, 0], d[E[:, 1]] + L); np.minimum.at(q, E[:, 1], d[E[:, 0]] + L)
        if (q >= d - 1e-7).all(): return q
        d = q


def rims(F, P):
    """The mesh with its seams closed: point → closed point, a point of each, the edges, and those with one face only. The middle, where a half is mirrored, is no such edge."""
    w = weld(P); at = np.zeros(w.max() + 1, int); at[w] = np.arange(len(P)); G = w[F]; E, cnt = np.unique(np.sort(np.concatenate([G[:, [0, 1]], G[:, [1, 2]], G[:, [2, 0]]]), 1), axis=0, return_counts=True)
    return w, at, E, E[(cnt == 1) & (np.abs(P[at][E][:, :, 0]).max(1) > 1e-5)]


def comb(F, P, box, wide, *arrs):
    """Take away what hangs at the open edges inside a box and is narrower than `wide`: rags of a cape, crumbs that a cut leaves. Returns the same as `parted`."""
    w, at, E, rim = rims(F, P); m = len(at); Q = P[at]; lo, hi = np.array(box, float).T; L = np.linalg.norm(Q[E[:, 0]] - Q[E[:, 1]], axis=1)
    deep = np.full(m, np.inf); deep[rim] = 0; deep = np.minimum(reach(E, L, deep), 9); h = wide / 2; back = np.where(deep >= h, 0, np.inf)   # how far in from the edge, and how far from there back out
    for a, b in ((0, 1), (1, 0)):
        k = (deep[E[:, a]] < h) & (deep[E[:, b]] >= h); u, v = E[k, a], E[k, b]; np.minimum.at(back, u, L[k] * (h - deep[u]) / (deep[v] - deep[u]))
    s = np.where(((Q >= lo) & (Q <= hi)).all(1), 1.2 * h - np.minimum(reach(E, L, back), 4 * h), h)[w]; F, i, s, P, *arrs = split(F, s, np.ones(len(F), bool), s, P, *arrs); stay = s[F].mean(1) > 0
    return (F[stay], i[stay], P) + tuple(arrs)


def hemmed(F, P, box, X, it=14):
    """Draw the open edges inside a box smooth: each point of an edge goes between its two neighbours there, and what lies next to it follows part of the way. `P` finds edges and box; the points moved are `X`."""
    w, at, E, rim = rims(F, P); m = len(at); lo, hi = np.array(box, float).T; two = np.concatenate([rim, rim[:, ::-1]]); two = two[np.argsort(two[:, 0], kind="stable")]; cnt = np.bincount(two[:, 0], minlength=m)
    on = np.flatnonzero((cnt == 2) & ((P[at] >= lo) & (P[at] <= hi)).all(1)); a = np.searchsorted(two[:, 0], on); a, b = two[a, 1], two[a + 1, 1]; old = X[at]; new = old.copy()
    for _ in range(it): new[on] = .5 * new[on] + .25 * (new[a] + new[b])
    d = new - old; s = d.copy()
    for _ in range(3): s = smooth(s, E, 1); s[cnt > 0] = 0; s[on] = d[on]
    return (old + s)[w]


def level(F, P, box, to, X, it=14):
    """A ragged hem comes down to one line: the open edges inside a box that end higher than `to` go there, and the cloth above follows. `P` finds edges and box; the points moved are `X`."""
    w, at, E, rim = rims(F, P); lo, hi = np.array(box, float).T; e = np.unique(rim); e = e[((P[at][e] >= lo) & (P[at][e] <= hi)).all(1)]; d = np.zeros(len(at)); down = np.minimum(to - P[at][e][:, 2], 0); d[e] = down
    for _ in range(it): d = smooth(d, E, 1); d[e] = down
    X = X.copy(); X[:, 2] += d[w]; return X


def swap_sides(bones):
    """Joint index → the same joint on the other side."""
    n = [str(b) for b in bones]; i = {b: k for k, b in enumerate(n)}
    return np.array([i[b.replace("Left", "\0").replace("Right", "Left").replace("\0", "Right")] for b in n])


def merge_same(F, keys, *arrs):
    """Fold vertices that agree in every key (after mirroring, the two halves meet in one vertex again)."""
    K = np.concatenate([np.round(np.asarray(k, float) / e).reshape(len(k), -1) for k, e in keys], 1).astype(np.int64)
    _, first, inv = np.unique(K, axis=0, return_index=True, return_inverse=True); return (inv.ravel()[F],) + tuple(a[first] for a in arrs)


def pack_uv(P, F, UV, margin=0.004):
    """Repack the islands that survived the cut, unrotated so tangent-space normals stay true. One UV per face corner:
    islands that touch at a single point move apart, so a vertex may need several (see resplit)."""
    import bpy
    me = bpy.data.meshes.new("pack"); me.from_pydata([tuple(p) for p in P], [], [tuple(int(i) for i in f) for f in F]); L = me.uv_layers.new(name="uv")
    idx = np.empty(len(me.loops), np.int32); me.loops.foreach_get("vertex_index", idx); L.data.foreach_set("uv", UV[idx].astype(np.float32).ravel())
    o = bpy.data.objects.new("pack", me); bpy.context.scene.collection.objects.link(o); bpy.context.view_layer.objects.active = o; o.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT"); bpy.ops.mesh.select_all(action="SELECT"); bpy.ops.uv.select_all(action="SELECT")
    bpy.ops.uv.pack_islands(rotate=False, scale=True, margin_method="FRACTION", margin=margin, shape_method="CONCAVE"); bpy.ops.object.mode_set(mode="OBJECT")
    now = np.empty(len(me.loops), np.int32); me.loops.foreach_get("vertex_index", now); assert (now == idx).all(), "packing changed the faces"
    uv = np.empty(len(me.loops) * 2, np.float32); me.uv_layers["uv"].data.foreach_get("uv", uv); bpy.data.objects.remove(o); return uv.reshape(-1, 3, 2)


def resplit(F, C, *arrs):
    """Vertices again from per-corner UVs: one per (vertex, UV) pair. Returns faces, UVs and the arrays re-indexed."""
    key = np.concatenate([F.reshape(-1, 1), np.round(C.reshape(-1, 2) * 1e6).astype(np.int64)], 1); _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    v = F.ravel()[first]; return (inv.ravel().reshape(-1, 3), C.reshape(-1, 2)[first].astype(float)) + tuple(a[v] for a in arrs)


def neighbours(G):
    """Pairs of faces that share an edge."""
    e = np.sort(np.concatenate([G[:, [0, 1]], G[:, [1, 2]], G[:, [2, 0]]]), 1); f = np.tile(np.arange(len(G)), 3); o = np.lexsort((e[:, 1], e[:, 0])); e, f = e[o], f[o]; same = (e[1:] == e[:-1]).all(1); return np.stack([f[:-1][same], f[1:][same]], 1)


def tidy(bad, pairs, n=3):
    """Majority vote over neighbouring faces, so a colour test leaves a clean edge instead of crumbs."""
    bad = bad.copy(); deg = np.bincount(pairs.ravel(), minlength=len(bad))
    for _ in range(n):
        c = np.zeros(len(bad)); np.add.at(c, pairs[:, 0], bad[pairs[:, 1]]); np.add.at(c, pairs[:, 1], bad[pairs[:, 0]]); bad = np.where(c > deg / 2, True, np.where(c < deg / 2, False, bad))
    return bad


def grow(on, pairs, n):
    for _ in range(n): q = on.copy(); q[pairs[on[pairs[:, 0]], 1]] = True; q[pairs[on[pairs[:, 1]], 0]] = True; on = q
    return on


def shown_skin(D, pid, deep=.12):
    """The skin everyday clothes leave bare: head, neck and collar (as `deep` below the neck as the collar is open), and forearms with hands. Also how far along the forearm."""
    bones = [str(b) for b in D["bones"]]; V = D["V_" + pid].astype(float); W = D["W"].astype(float); jr = body_joints(bones, D["H_" + pid], D["T_" + pid]); b = lambda *n: W[:, [i for i, x in enumerate(bones) if any(x.endswith(k) for k in n)]].sum(1)
    hand = W[:, [i for i, x in enumerate(bones) if "Hand" in x]].sum(1); tf = np.zeros(len(V))
    for d, m in (("L", V[:, 0] > 0), ("R", V[:, 0] <= 0)): ax = jr["wrist" + d] - jr["elbow" + d]; tf[m] = ((V[m] - jr["elbow" + d]) @ ax) / (ax @ ax)
    collar = (V[:, 2] > jr["neck"][2] - deep) & (np.abs(V[:, 0]) < .13) & (b("Arm", "Shoulder") < .75)
    return D["body"] & ((b("Neck", "Head") > .1) | collar), D["body"] & (b("ForeArm") + hand > .6) & (tf > .3), hand, tf


# ---------------------------------------------------------------- painting
def noise(p, scale, seed=0):
    """Smooth 3D value noise in 0..1, so painted leather and steel never show a UV seam."""
    q = np.asarray(p) * scale; i = np.floor(q).astype(np.int64); f = q - i; f = f * f * (3 - 2 * f); r = 0.0
    for c in range(8):
        o = np.array([c & 1, c >> 1 & 1, c >> 2 & 1]); h = ((i + o) * [73856093, 19349663, 83492791]).sum(-1) + seed * 7919
        h = (h ^ (h >> 13)) * 1274126177 & 0x7FFFFFFF; h = (h ^ (h >> 16)) & 0xFFFF; r = r + h / 65535.0 * np.prod(np.where(o, f, 1 - f), -1)
    return r


def height_to_normal(H, mask, strength):
    """Tangent-space normal map from a painted height map (rows run upward, like the UVs)."""
    H = bleed(H[..., None].astype(np.float32), mask, 4)[..., 0]; dx = (np.roll(H, -1, 1) - np.roll(H, 1, 1)) * strength; dy = (np.roll(H, -1, 0) - np.roll(H, 1, 0)) * strength
    n = np.stack([-dx, -dy, np.ones_like(H)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True); return n * .5 + .5
