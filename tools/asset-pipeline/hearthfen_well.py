"""Models Hearthfen's village well and the wash-day clutter beside it.

  blender --background --python tools/asset-pipeline/hearthfen_well.py -- web/src/game/world/hearthfen-well-meshes.ts

Original work, made here from primitives; no outside source. Baked and packed like the market (see hearthfen_kit.py).
WELL is centred on the shaft, windlass along x. YARD is in the village's own directions (+x east, +z north) from the
same point, and holds only what stands clear of where people walk and stop.
"""
import math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from hearthfen_kit import BONE, DARK, GOLD, IRON, MOSS, OAK, PALE, Piece, write

LIME, ROPE, DAMP = ((0xa6, 0x9d, 0x8a), (0x92, 0x8a, 0x7b), (0xb0, 0xa5, 0x8e), (0x86, 0x80, 0x74)), (0xb0, 0x92, 0x5c), (0x24, 0x34, 0x38)
LICHEN = (0x6b, 0x76, 0x44)
FLAG = ((0x6e, 0x69, 0x58), (0x62, 0x62, 0x4e), (0x74, 0x6b, 0x56), (0x5c, 0x5a, 0x4c))   # trodden, damp, a little green


def bucket(p, at, r=0.17, h=0.3, water=DAMP, hoop=True):
    p.lathe(at, [(0, r * 0.8), (h, r)], PALE, 7, water)
    if hoop: p.lathe((at[0], at[1] + h * 0.62, at[2]), [(0, r * 0.95), (0.045, r * 0.98)], IRON, 7)
    for a, b in (((-r, h, 0), (0, h * 1.75, 0)), ((0, h * 1.75, 0), (r, h, 0))):
        p.rod([at[k] + a[k] for k in range(3)], [at[k] + b[k] for k in range(3)], 0.012, IRON)


# ---- the well: a worn ring of capstones, a windlass with its rope wound on, a bucket; its roof is the village's own shingle
w, pail = Piece(5), Piece(6)                                                                    # the pail swings on its rope: the game moves it
w.lathe((0, 0, 0), [(0.36, 0.78)], DAMP, 10, DAMP)                                              # black water
n = 11
for i in range(n):
    a = 2 * math.pi * (i + 0.5) / n
    worn = i in (2, 3)                                                                          # where every bucket has been hauled over: dipped, and polished pale
    w.box((math.cos(a) * 0.95, (0.885 if worn else 0.93) + 0.012 * math.sin(i * 2.4), math.sin(a) * 0.95), (0.44 if worn else 0.42, 0.17, 0.52), (0xc6, 0xba, 0x9e) if worn else LIME[i % 4], (0, -a, 0.09 if worn else 0), 0.022, 0.95, skip=("bottom",))
w.lathe((0, 0.36, 0), [(0.54, 0.72), (0, 0.76)], (0x5a, 0x57, 0x50), 9)                          # the shaft's inside
for a, r, y in ((0.5, 1.08, 0.05), (2.3, 1.06, 0.12), (4.1, 1.09, 0.04), (5.2, 1.07, 0.2)):       # moss climbing out of the damp
    w.ball((math.cos(a) * r, y, math.sin(a) * r), 0.24, LICHEN, 0.6, 0)
for s in (-1, 1):
    w.box((s * 1.0, 1.28, 0), (0.17, 2.5, 0.19), DARK, (0, 0, s * 0.02), 0.01, skip=("bottom",))
    w.rod((s * 0.42, 2.74, 0), (s * 0.42, 2.72, 0.95), 0.024, IRON)                              # the arms its sign swings from
w.lathe((-1.12, 1.66, 0), [(0, 0.06), (0.75, 0.06)], OAK, 6, rot=(0, 0, -math.pi / 2))
w.lathe((-0.37, 1.66, 0), [(0, 0.09), (0.04, 0.135), (0.62, 0.135), (0.66, 0.09)], ROPE, 7, rot=(0, 0, -math.pi / 2))
w.lathe((0.29, 1.66, 0), [(0, 0.06), (0.86, 0.06)], OAK, 6, OAK, rot=(0, 0, -math.pi / 2))
w.box((1.2, 1.5, 0.0), (0.05, 0.4, 0.07), IRON)                                                 # the crank
w.rod((1.2, 1.32, 0), (1.42, 1.32, 0), 0.03, PALE)
pail.rod((0.1, 1.64, 0.13), (0.1, 1.28, 0.13), 0.034, (0x86, 0x68, 0x3c))
bucket(pail, (0.1, 0.77, 0.13), 0.19)
w.box((0.12, 0.07, 1.42), (0.95, 0.15, 0.42), FLAG[2], (0, 0.06, 0.012), 0.02, 0.93, skip=("bottom",))   # the step, hollowed by feet
hooks = Piece(8)                                                                                # two iron straps a sign hangs by, from 0 down to -0.1
for x in (-0.42, 0.42):
    hooks.sheet([(x - 0.016, -0.12, 0), (x + 0.016, -0.12, 0), (x + 0.016, 0.02, 0), (x - 0.016, 0.02, 0)], [(0, 1, 2, 3)], IRON)
w.box((0, 2.73, 0), (2.8, 0.09, 0.14), DARK, skip=("bottom",))
w.box((-1.3, 2.3, 0), (0.62, 0.05, 0.05), IRON)                                                 # the lantern's arm
w.near, pail.near = [pail], [w]
w.detail = True
for s in (-1, 1):                                                                               # braces under the eaves
    for t in (-1, 1): w.rod((s * 0.98, 1.85, t * 0.03), (s * 0.95, 2.28, t * 0.46), 0.045, DARK)
for a, r, y in ((1.2, 1.1, 0.06), (3.2, 1.08, 0.08), (3.5, 1.05, 0.34)): w.ball((math.cos(a) * r, y, math.sin(a) * r), 0.18, MOSS, 0.6, 0)

# ---- round it: trodden flags, the water carrier's yoke, and a wash hung out to dry
y = Piece(9)
for i, (a, r, s) in enumerate(((-2.75, 1.5, 0.34), (-2.2, 1.62, 0.4), (-1.65, 1.5, 0.36), (-1.1, 1.62, 0.42), (-0.55, 1.5, 0.36), (0.0, 1.62, 0.38), (-1.35, 2.28, 0.36), (-0.75, 2.3, 0.33), (-1.95, 2.3, 0.3))):
    y.detail = i > 6
    c = (math.cos(a) * r, 0, math.sin(a) * r)
    pts = [(c[0] + math.cos(q) * s * y.r.uniform(0.8, 1.08), h, c[2] + math.sin(q) * s * y.r.uniform(0.75, 0.95)) for h in (-0.03, 0.02) for q in [2 * math.pi * k / 6 + a for k in range(6)]]
    pts = [(p[0], p[1], p[2]) if k < 6 else (pts[k - 6][0] * 0.94 + c[0] * 0.06, 0.02, pts[k - 6][2] * 0.94 + c[2] * 0.06) for k, p in enumerate(pts)]
    y.add(pts, [tuple(range(11, 5, -1))] + [(6 + k, 6 + (k + 1) % 6, (k + 1) % 6, k) for k in range(6)], FLAG[i % 4], 0.05)
y.detail = False
bucket(y, (-1.15, 0, -1.9), hoop=False)                                                                     # yoke and two full pails, clear of the walk round the well
bucket(y, (-0.5, 0, -2.16), hoop=False)
y.rod((-1.15, 0.55, -1.9), (-0.82, 0.6, -2.07), 0.045, OAK)
y.rod((-0.82, 0.6, -2.07), (-0.5, 0.55, -2.16), 0.045, OAK)
# the washing line, west of the well: forked poles, a slack rope, a sheet, a shirt and an apron
A, B = (-2.75, 0.4), (-2.95, -2.6)
for x, z in (A, B):
    y.box((x, 1.02, z), (0.1, 2.1, 0.1), OAK, (0, 0.4, 0.03), 0.01, 0.75, skip=("bottom",))
    for s in (-1, 1): y.rod((x, 1.95, z), (x + s * 0.02, 2.16, z + s * 0.13), 0.03, OAK)


def line(t):
    return (A[0] + (B[0] - A[0]) * t, 2.02 - 0.2 * math.sin(math.pi * t), A[1] + (B[1] - A[1]) * t)


for k in range(4): y.rod(line(k / 4), line((k + 1) / 4), 0.012, ROPE)


def hang(t0, t1, drop, color, blow=0.09, n=4):
    """A cloth over the line: folds that deepen towards the hem, which dips between them, and a little wind."""
    pts = []
    for r in range(3):
        for k in range(n + 1):
            q = line(t0 + (t1 - t0) * k / n)
            fold = (0.075 if k % 2 else -0.045) * r / 2
            pts.append((q[0] + blow * r * (0.7 + 0.5 * math.sin(k * 1.1 + t0 * 9)) + fold, q[1] + 0.015 - drop * r / 2 - (0.05 * r / 2 if k % 2 else 0), q[2] + 0.018 * r * (n / 2 - k)))
    y.sheet(pts, [(r * (n + 1) + k, r * (n + 1) + k + 1, (r + 1) * (n + 1) + k + 1, (r + 1) * (n + 1) + k) for r in range(2) for k in range(n)], color)


hang(0.07, 0.42, 1.12, (0xcf, 0xc0, 0x9e))
hang(0.68, 0.9, 0.8, (0xa0, 0x5e, 0x3a), 0.07, 3)
# the shirt: a body and two sleeves
p0, p1 = line(0.49), line(0.62)
z0, z1, top, x = p0[2], p1[2], (p0[1] + p1[1]) / 2, p0[0]
y.sheet([(x, top, z0), (x, top, z1), (x + 0.1, top - 0.68, z1 - 0.03), (x + 0.1, top - 0.68, z0 + 0.03), (x + 0.05, top - 0.36, z0 + 0.15), (x + 0.04, top - 0.24, z0 + 0.19), (x + 0.05, top - 0.36, z1 - 0.15), (x + 0.04, top - 0.24, z1 - 0.19)],
        [(0, 1, 2, 3), (0, 4, 5), (1, 7, 6)], (0x90, 0x99, 0x70))
# tub, washboard and stool under it
T = (-2.05, 0, -2.1)
y.lathe(T, [(0, 0.36), (0.36, 0.43)], OAK, 9, (0x8d, 0x9a, 0x92))
y.box((T[0] - 0.08, 0.44, T[2] + 0.12), (0.34, 0.6, 0.04), PALE, (-0.35, 0.5, 0), skip=("bottom",))
y.lathe((-1.62, 0, -2.75), [(0, 0.12), (0.3, 0.16), (0.35, 0.17)], DARK, 6, PALE)
y.detail = True
y.lathe((T[0], 0.22, T[2]), [(0, 0.405), (0.05, 0.415)], (0x9a, 0x62, 0x34), 9)
for x, z in ((-1.15, -1.9), (-0.5, -2.16)): y.lathe((x, 0.186, z), [(0, 0.1615), (0.045, 0.1666)], IRON, 7)
y.box((-1.62, 0.39, -2.75), (0.27, 0.08, 0.2), BONE, (0, 0.4, 0), 0.012, skip=("bottom",))
y.ball((T[0] + 0.1, 0.36, T[2] - 0.12), 0.17, BONE, 0.45)
for x, z in ((-2.6, 0.32), (-2.9, 0.35), (-3.08, -2.42), (-2.72, -2.72)):                       # weeds at the foot of the poles
    for k in range(3): y.rod((x, 0, z), (x + 0.1 * math.sin(k * 2.1), 0.3 + 0.07 * k, z + 0.1 * math.cos(k * 2.1)), 0.02, MOSS if k else GOLD)

write(sys.argv[sys.argv.index("--") + 1], "hearthfen_well.py", (("WELL", w, "the well, without its textured stone drum"), ("PAIL", pail, "its bucket, on the rope"), ("HOOKS", hooks, "the straps a sign swings on"), ("YARD", y, "flags, pails, washing line and tub")))
