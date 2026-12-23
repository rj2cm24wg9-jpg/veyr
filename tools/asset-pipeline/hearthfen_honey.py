"""Models Old Penn's honey lean-to, against the end wall of the house by the hives, as compact vertex-coloured geometry.

  blender --background --python tools/asset-pipeline/hearthfen_honey.py -- web/src/game/world/hearthfen-honey-meshes.ts

Original work, made here from primitives; no outside source. Colour and soft shading are baked per corner, so the game
adds it to the village's own "flat" batch: no texture, no file to load, no extra draw. "detail" parts are left out on
Low. Game space is x, up, front (+z), metres, ground on 0; the wall is at z = 0.
"""
import math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from hearthfen_kit import DARK, IRON, MOSS, OAK, PALE, Piece, write

STRAW, POLE = (0x8e, 0x7a, 0x50), (0x70, 0x5a, 0x43)
HONEY, WAX, CLOTH = (0xc4, 0x82, 0x26), (0xd8, 0xc0, 0x84), (0xb4, 0xa4, 0x84)
s = Piece(37)
# the lean-to: two poles, a beam, and straw thatch falling from the wall in two courses
for x in (-2.1, 2.1): s.box((x, 0.98, 1.32), (0.13, 1.96, 0.13), POLE, wobble=0.012, skip=("bottom",))
s.box((0, 1.98, 1.32), (4.5, 0.11, 0.11), POLE)
s.box((0, 2.6, 0.06), (4.6, 0.16, 0.14), DARK, skip=("back",))                                       # the plate it hangs from, across the chimney breast
for k, c in enumerate(((0x62, 0x55, 0x3b), (0x70, 0x61, 0x41), (0x7d, 0x6b, 0x46))):                  # lowest course first, each lying over the next
    y, z = 2.06 + k * 0.17, 1.24 - k * 0.42
    s.box((0, y, z), (4.7 - k * 0.04, 0.12, 0.62), c, (0.37, 0, 0), skip=("back", "bottom") if k else ("back",))
    n, f = 11, lambda u, v: (u, y - 0.045 - 0.15 * v, z + 0.295 + 0.07 * v)                           # its cut ends, ragged
    pts = [f(-2.33 + 4.66 * q / n, 0) for q in range(n + 1)] + [f(-2.33 + 4.66 * (q + 0.5) / n, 0.7 + 0.5 * ((q * 7 + k * 3) % 5) / 4) for q in range(n)]
    s.add(pts, [(n + 1 + q, q + 1, q) for q in range(n)], tuple(q * 0.86 for q in c), 0.14)
for x in (-1.5, 0, 1.5): s.rod((x, 2.5, 0.4), (x + 0.06, 2.14, 1.34), 0.022, DARK)                     # hazel spars pinning it
# candles dipped and hung on a rod to harden
s.rod((-1.95, 1.86, 1.32), (0.2, 1.86, 1.32), 0.022, DARK)
for k in range(4): s.rod((-1.72 + k * 0.5, 1.86, 1.32), (-1.72 + k * 0.5, 1.48, 1.32), 0.052, (0xe0, 0xd2, 0xac))
# the bench: jars of honey, a crock under its cloth, a frame of comb on a board
for z, c in ((0.58, OAK), (0.9, (0x7c, 0x62, 0x44))): s.box((-0.75, 0.82, z), (2.2, 0.07, 0.31), c, wobble=0.006)
for x in (-1.7, 0.2):
    for z in (0.52, 0.96): s.box((x, 0.4, z), (0.09, 0.8, 0.09), DARK, skip=("bottom", "top"))
s.box((-0.75, 0.26, 0.74), (1.9, 0.05, 0.42), OAK, skip=("bottom",))
T = 0.855
for x, z, r, h in ((-1.6, 0.92, 0.085, 0.17), (-1.38, 0.86, 0.085, 0.17), (-1.5, 0.64, 0.085, 0.17), (-1.16, 0.95, 0.07, 0.13)):
    s.lathe((x, T, z), [(0, r), (h * 0.8, r)], HONEY, 6)
    s.lathe((x, T, z), [(h * 0.74, r * 1.18), (h * 1.05, r * 0.85)], (0xd6, 0xc8, 0xa6), 6, (0xe0, 0xd4, 0xb4))
s.lathe((-0.72, T, 0.66), [(0, 0.14), (0.16, 0.19), (0.3, 0.15)], (0x8a, 0x5a, 0x3c), 7)
s.lathe((-0.72, T + 0.28, 0.66), [(-0.07, 0.2), (0.02, 0.165), (0.05, 0)], CLOTH, 7)
s.box((-0.15, T + 0.02, 0.86), (0.6, 0.04, 0.34), PALE, (0, 0.1, 0), skip=("bottom",))
s.box((-0.17, T + 0.075, 0.86), (0.46, 0.07, 0.24), HONEY, (0, 0.1, 0), 0.006, skip=("bottom",))
# the press: a slatted tub on legs, a beam and screw over it, honey running to a pail
P = 1.08
for a in (0.5, 2.6, 4.7): s.box((P + math.cos(a) * 0.24, 0.2, 0.72 + math.sin(a) * 0.24), (0.08, 0.4, 0.08), DARK, skip=("bottom", "top"))
s.lathe((P, 0.38, 0.72), [(0, 0.32), (0.08, 0.35), (0.12, 0.35)], OAK, 9, (0x5a, 0x40, 0x26))
s.lathe((P, 0.46, 0.72), [(0, 0.24), (0.42, 0.25)], PALE, 9, HONEY)
s.lathe((P, 0.61, 0.72), [(0, 0.256), (0.05, 0.257)], IRON, 9)
for x in (-0.42, 0.42): s.box((P + x, 0.8, 0.72), (0.1, 1.5, 0.12), DARK, skip=("bottom",))
s.box((P, 1.5, 0.72), (1.06, 0.13, 0.15), DARK)
s.lathe((P, 0.9, 0.72), [(0, 0.17), (0.07, 0.17), (0.07, 0.045), (0.92, 0.045)], OAK, 6, PALE)
s.rod((P - 0.36, 1.72, 0.8), (P + 0.36, 1.72, 0.64), 0.028, PALE)
s.box((P - 0.02, 0.43, 1.1), (0.09, 0.05, 0.16), OAK, (0.35, 0, 0))
s.lathe((P - 0.02, 0, 1.2), [(0, 0.13), (0.24, 0.17)], (0x50, 0x40, 0x30), 7, (0x9a, 0x62, 0x1c))
# skeps: one finished on a stump, one half woven on the ground
def skep(at, rings, top=None):
    s.lathe(at, rings, (0x9c, 0x88, 0x5c), 8, top)
s.lathe((1.95, 0, 1.0), [(0, 0.22), (0.34, 0.2)], OAK, 7, PALE)
skep((1.95, 0.34, 1.0), [(0, 0.25), (0.16, 0.26), (0.32, 0.19), (0.42, 0.0)])
s.box((1.95, 0.39, 1.245), (0.11, 0.08, 0.04), DARK, skip=("back",))
skep((-2.0, 0, 0.95), [(0, 0.19), (0.13, 0.25), (0.25, 0.26)], (0x5e, 0x48, 0x2a))
s.detail = True
s.lathe((-2.1, 0, 0.42), [(0, 0.13), (0.36, 0.07), (0.72, 0.17)], (0xbc, 0x9a, 0x54), 6, STRAW)               # a sheaf to weave with
for k in range(4): s.rod((-1.56 + k * 0.5, 1.86, 1.32), (-1.56 + k * 0.5, 1.5, 1.32), 0.05, (0xd6, 0xc6, 0x9c))
for x in (-1.3, -0.6, 0.0): s.lathe((x, 0.285, 0.74), [(0, 0.13), (0.2, 0.15), (0.28, 0.1)], (0x86, 0x5a, 0x40), 6, CLOTH)
s.lathe((0.24, T, 0.6), [(0, 0.05), (0.02, 0.05), (0.02, 0.028), (0.2, 0.026)], WAX, 6, HONEY)
for x, z in ((-2.3, 1.32), (2.32, 1.28)): s.ball((x, 0.03, z), 0.17, MOSS, 0.6, 0)

write(sys.argv[sys.argv.index("--") + 1], "hearthfen_honey.py", (("HONEY", s, "Penn's lean-to: honey bench, press, candles and skeps"),))
