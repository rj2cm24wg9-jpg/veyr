"""Models the carter's covered wagon, half unloaded for the market, on the verge inside Hearthfen's south gate.

  blender --background --python tools/asset-pipeline/hearthfen_wagon.py -- web/src/game/world/hearthfen-wagon-meshes.ts

Original work, made here from primitives; no outside source. Colour and soft shading are baked per corner, so the game
adds it to the village's own "flat" batch: no texture, no file to load, no extra draw. "detail" parts are left out on
Low. Game space is x, up, front (+z), metres, ground on 0. The open tail is at +x, the shafts at -x, the road at +z.
"""
import math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from hearthfen_kit import DARK, IRON, MOSS, OAK, PALE, Piece, basket, sack, write

LINEN, LINEN2, MADDER, POLE = (0xa6, 0x97, 0x78), (0x94, 0x86, 0x6a), (0x74, 0x40, 0x2a), (0x70, 0x5a, 0x43)
w = Piece(31)


def wheel(x, z, r, near):
    """Facing +z; the far pair is only seen as a rim under the body."""
    n = 10
    ring = lambda q, k, d: (x + math.cos(2 * math.pi * k / n) * q, r + math.sin(2 * math.pi * k / n) * q, z + d)
    for k in range(n):
        v = [ring(q, k + e, d) for e in (0, 1) for q in (r * 0.84, r) for d in (-0.04, 0.04)]
        w.add(v, [(1, 3, 7, 5)] + ([(0, 1, 5, 4)] if near else [(4, 6, 2, 0)]), OAK, 0.1)
        w.add([v[2], v[3], v[6], v[7]], [(1, 0, 2, 3)], IRON)
    for k in range(3):
        a = math.pi * k / 3 + 0.3; c, s = math.cos(a), math.sin(a)
        q = [(x + c * e * r * 0.88 - s * t, r + s * e * r * 0.88 + c * t, z + 0.02) for e, t in ((-1, -0.035), (1, -0.035), (1, 0.035), (-1, 0.035))]
        w.add(q, [(0, 1, 2, 3)], POLE)
    if near: w.lathe((x, r, z - 0.05), [(0, 0.1), (0.15, 0.085)], DARK, 6, IRON, (math.pi / 2, 0, 0))


for x, r in ((-0.95, 0.42), (0.95, 0.5)):
    wheel(x, 0.78, r, True); wheel(x, -0.78, r, False)
    w.box((x, r, 0), (0.1, 0.1, 1.5), DARK, skip=("front", "back"))
# the bed, with flared sides and the tailboard let down on its chains
w.box((0, 0.78, 0), (2.9, 0.1, 1.24), DARK)
for z in (-1, 1):
    for k, c in enumerate((OAK, (0x7c, 0x62, 0x44))):
        w.box((0, 0.94 + k * 0.23, z * (0.64 + k * 0.05)), (2.9, 0.22, 0.05), c, (z * 0.2, 0, 0), 0.006)
    for x in (-1.3, 1.3): w.box((x, 1.04, z * 0.71), (0.08, 0.56, 0.05), DARK, (z * 0.2, 0, 0), skip=("back" if z > 0 else "front",))
w.box((-1.46, 1.06, 0), (0.06, 0.5, 1.3), OAK)
w.box((1.72, 0.76, 0), (0.54, 0.05, 1.22), OAK, (0, 0, -0.1), 0.006)
# the hood: linen over four hoops, a madder band at each end, laced shut in front
arc = lambda x, k, g=0.0: (x, 1.28 + (1.02 + g) * math.sin(math.pi * k / 6) ** 0.8, -math.cos(math.pi * k / 6) * (0.76 + g))
stops = [-1.52, -1.34, -0.02, 1.3, 1.48]
for i, (a, b) in enumerate(zip(stops, stops[1:])):
    dip = lambda x: -0.06 if x == -0.02 else 0.0
    pts = [arc(x, k, dip(x)) for x in (a, b) for k in range(7)]
    c = MADDER if i in (0, 3) else LINEN if i % 2 else LINEN2
    w.sheet(pts, [(k, k + 1, k + 8, k + 7) for k in range(1, 5)], c)
    w.sheet(pts, [(k, k + 1, k + 8, k + 7) for k in (0, 5)], tuple(q * 0.74 for q in c))                # road dirt along the hem
fix = lambda x, t: tuple(p + (q - p) * t + (0.012 if n else 0) for n, (p, q) in enumerate(zip(arc(x, 5, -0.012), arc(x, 4, -0.012))))
w.add([fix(0.45, 0.1), fix(0.86, 0.16), fix(0.82, 0.8), fix(0.42, 0.72)], [(0, 1, 2, 3)], MOSS)          # a patch
w.add([arc(-1.5, k) for k in range(7)], [tuple(range(7))], LINEN2)
# shafts, resting on a prop
for z in (-0.38, 0.38): w.rod((-1.4, 0.66, z), (-3.0, 0.5, z * 0.9), 0.045, POLE)
w.box((-2.75, 0.52, 0), (0.07, 0.07, 0.74), DARK)
w.box((-2.75, 0.25, 0), (0.09, 0.5, 0.09), DARK, skip=("bottom", "top"))
# what is still aboard, seen through the open tail
w.box((1.08, 1.0, 0.26), (0.5, 0.34, 0.46), PALE, (0, 0.12, 0), skip=("bottom",))
for z, y, c in ((-0.36, 0.86, MADDER), (-0.14, 0.86, MOSS), (-0.25, 1.03, (0x96, 0x72, 0x42))):                    # bolts of cloth on the tailboard
    w.lathe((1.52, y, z), [(0, 0.1), (0.46, 0.1)], c, 6, tuple(min(255, q * 1.35) for q in c), (0, 0, -math.pi / 2 - 0.1), True)
# what is already down: a hen coop with its hens, a sack, a basket of eggs
cx, cz = 0.0, 1.56
w.box((cx, 0.06, cz), (0.92, 0.08, 0.6), OAK, skip=("bottom",)); w.box((cx, 0.62, cz), (0.96, 0.05, 0.64), OAK)
for x in (0,): w.box((cx + x, 0.35, cz + 0.27), (0.055, 0.52, 0.04), PALE, skip=("top", "bottom", "back"))
for z in (-0.27, 0.27):
    for e in (-1, 1): w.box((cx + e * 0.43, 0.35, cz + z), (0.055, 0.52, 0.055), PALE, skip=("top", "bottom", "right" if e < 0 else "left"))
for x, z, c, t in ((-0.2, 0.05, (0xe4, 0xd8, 0xbc), 1), (0.2, 0.02, (0xb8, 0x6c, 0x3a), -1)):
    w.ball((cx + x, 0.27, cz + z), 0.17, c, 0.85, 0)
    w.ball((cx + x + t * 0.1, 0.44, cz + z + 0.06), 0.08, c, 1.1, 0)
    w.box((cx + x + t * 0.1, 0.53, cz + z + 0.06), (0.07, 0.05, 0.02), (0xb2, 0x3c, 0x26), skip=("bottom",))
for x, z, q in ((0.1, 0.1, 1.75), (0.5, 1.6, 1.0)): w.ball((x, 0, z), q, (0x5c, 0x58, 0x36), 0.04, 0)      # earth worn bare
sack(w, (1.0, 0, 1.4), 0.25, (0x8d, 0x5c, 0x36))
w.detail = True
for z in (-0.66, 0.66): w.rod((1.45, 1.24, z), (1.94, 0.74, z * 0.9), 0.012, IRON)
sack(w, (1.1, 0.83, -0.32), 0.24, (0xcf, 0xa8, 0x55))
basket(w, (1.55, 0, 1.12), 0.25, 0.26)
for x, y, z in ((1.5, 0.28, 1.12), (1.61, 0.28, 1.14)): w.ball((x, y, z), 0.065, (0xd8, 0xc6, 0xa6), 1.1, 0)
sack(w, (0.86, 0, 1.86), 0.2, (0xcf, 0xa8, 0x55))
for x, r, c in ((-0.32, 0.1, (0xb8, 0x73, 0x33)), (0.02, 0.13, IRON)):                              # pans hung along the side
    w.lathe((x, 1.0, 0.8), [(0, r), (0.06, r * 0.9)], c, 7, tuple(q * 0.6 for q in c), (math.pi / 2, 0, 0))
    w.rod((x, 1.0 + r, 0.82), (x, 1.24, 0.8), 0.012, c)
w.ball((cx, 0.1, cz), 0.3, (0xb0, 0x92, 0x4c), 0.25, 0)

write(sys.argv[sys.argv.index("--") + 1], "hearthfen_wagon.py", (("WAGON", w, "the carter's covered wagon and what is unloaded beside it"),))
