"""Models Hearthfen's supper table, under its awning by the market, and the travellers' hitching rail near the gate.

  blender --background --python tools/asset-pipeline/hearthfen_supper.py -- web/src/game/world/hearthfen-supper-meshes.ts

Original work, made here from primitives; no outside source. Colour and soft shading are baked per corner, so the game
adds both to the village's own "flat" batch: no texture, no file to load, no extra draw. "detail" parts are left out on
Low. Game space is x, up, front (+z), metres, ground on 0.
"""
import math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from hearthfen_kit import DARK, GOLD, HIDE, IRON, MOSS, OAK, PALE, RUST, Piece, basket, sack, write

LINEN, LINEN2, CRUST, POLE = (0x9a, 0x8b, 0x6e), (0x86, 0x78, 0x5e), (0xa8, 0x6c, 0x34), (0x70, 0x5a, 0x43)
CLAY, CHEESE = (0x9a, 0x5c, 0x3a), (0xd2, 0xa6, 0x4e)

# ---- the supper table: an awning that falls towards the road, a trestle between two benches, a cask on its cradle
s, cover = Piece(23), Piece(41)                                                              # the cover is folded back by the game at night
for x in (-1.9, 1.9):
    s.box((x, 1.1, 1.3), (0.12, 2.2, 0.12), POLE, wobble=0.012, skip=("bottom",))
    s.box((x, 1.36, -1.3), (0.12, 2.72, 0.12), POLE, wobble=0.012, skip=("bottom",))
s.box((0, 2.2, 1.3), (4.1, 0.09, 0.09), POLE)
for i in range(4):                                                                            # four widths of sailcloth, slack between the poles
    x0, x1 = -2.0 + i, -1.0 + i
    sag = lambda x: 0.13 * (1 - (x / 2.0) ** 2)
    pts = [(x, y - k * sag(x), z) for z, y, k in ((-1.5, 2.8, 0), (0, 2.5, 1.2), (1.42, 2.29, 0)) for x in (x0, x1)]
    cover.sheet(pts, [(0, 2, 3, 1), (2, 4, 5, 3)], LINEN if i % 2 else LINEN2)
    m = (x0 + x1) / 2
    cover.sheet([(x0, 2.29, 1.42), (x1, 2.29, 1.42), (x1, 2.15, 1.45), (m, 2.03, 1.45), (x0, 2.15, 1.45)], [(4, 3, 2, 1, 0)], MOSS if i % 2 else (0x74, 0x40, 0x2a))
for z, c in ((-0.27, OAK), (0, (0x7c, 0x62, 0x44)), (0.27, (0x68, 0x50, 0x38))):
    s.box((0.02 * z, 0.76, z), (2.7, 0.06, 0.262), c, wobble=0.006)
for x in (-0.95, 0.95):
    for z in (-1, 1): s.box((x, 0.37, z * 0.24), (0.09, 0.8, 0.09), DARK, (z * 0.2, 0, 0), skip=("bottom", "top"))
for z in (-0.78, 0.8):
    s.box((0, 0.44, z), (2.3, 0.06, 0.28), PALE if z > 0 else OAK, (0, 0.03 * z, 0), 0.008)
    for x in (-0.85, 0.85): s.box((x, 0.21, z), (0.08, 0.42, 0.22), DARK, skip=("bottom", "top"))
# supper: two loaves, a cheese with a wedge out, a jug, bowls and a ham on its board
T = 0.79
for x, z, a in ((-0.78, 0.06, 0.5), (-0.52, -0.16, -0.3)):
    s.lathe((x, T + 0.075, z), [(-0.2, 0.0), (-0.12, 0.085), (0.12, 0.085), (0.2, 0.0)], CRUST, 6, rot=(math.pi / 2, a, 0))
s.lathe((0.3, T, -0.14), [(0, 0.17), (0.12, 0.17)], CHEESE, 9, (0xe0, 0xbc, 0x6a))
s.lathe((0.72, T, 0.08), [(0, 0.08), (0.1, 0.115), (0.2, 0.06), (0.27, 0.075)], CLAY, 6, (0x3a, 0x24, 0x1a))
s.box((-0.12, T + 0.015, 0.16), (0.46, 0.03, 0.26), PALE, (0, 0.15, 0), skip=("bottom",))
s.lathe((-0.2, T + 0.1, 0.18), [(0, 0.0), (0.06, 0.09), (0.2, 0.1), (0.32, 0.035)], (0x9c, 0x4c, 0x36), 6, rot=(0, 0.15, -math.pi / 2))
for x, z in ((-1.1, -0.2), (1.12, 0.2), (0.32, 0.26)):
    s.lathe((x, T, z), [(0, 0.05), (0.07, 0.1)], (0x7a, 0x54, 0x34), 5, (0xb0, 0x74, 0x34))
# the cider cask, lying in its cradle with a tap towards the table
for x in (2.3, 2.78): s.box((x, 0.2, -0.55), (0.1, 0.4, 0.62), DARK, skip=("bottom",))
s.lathe((2.02, 0.68, -0.55), [(0, 0.27), (0.18, 0.325), (0.52, 0.345), (0.86, 0.325), (1.04, 0.27)], OAK, 9, (0x84, 0x68, 0x46), (0, 0, -math.pi / 2), True)
s.box((1.96, 0.5, -0.55), (0.14, 0.05, 0.05), GOLD)
s.lathe((1.88, 0, -0.55), [(0, 0.13), (0.24, 0.17)], (0x72, 0x58, 0x3c), 7, (0x7a, 0x48, 0x20))
basket(s, (2.45, 0, 0.3), 0.27, 0.32)
s.near, cover.near = [cover], [s]
s.detail = True
for h in (0.2, 0.78): s.lathe((2.02 + h, 0.68, -0.55), [(0, 0.334), (0.07, 0.342)], IRON, 9, rot=(0, 0, -math.pi / 2))
for x in (-0.95, 0.95): s.box((x, 0.34, 0), (0.06, 0.07, 0.5), DARK)
sack(s, (2.32, 0, 0.98), 0.24, (0xcf, 0xa8, 0x55))
s.lathe((-0.95, T, -0.22 + 0.4), [(0, 0.045), (0.11, 0.05)], IRON, 6, (0x5a, 0x34, 0x1a))
s.lathe((1.0, T, -0.16), [(0, 0.045), (0.11, 0.05)], IRON, 6, (0x5a, 0x34, 0x1a))
s.box((0.52, T + 0.05, -0.02), (0.16, 0.09, 0.1), CHEESE, (0, 0.7, 0), skip=("bottom",))
for x, c in ((-1.4, RUST), (1.4, MOSS)):                           # onions and herbs drying off the front pole
    for k in range(3 if c != MOSS else 1):
        if c == MOSS: s.lathe((x, 1.72, 1.3), [(0, 0.1), (0.2, 0.05), (0.46, 0)], c, 5, bottom=True)
        else: s.ball((x + 0.03 * (-1) ** k, 2.06 - k * 0.13, 1.3), 0.075, c, 0.9, 0)
for k in range(4):
    a = k * 1.57; s.ball((2.45 + math.cos(a) * 0.14, 0.34, 0.3 + math.sin(a) * 0.14), 0.085, (0xb2, 0x3c, 0x26) if k % 3 else CHEESE, 0.95, 0)

# ---- the hitching rail: a saddle over it, and what the riders left beneath
h = Piece(29)
for x in (-1.25, 1.25): h.box((x, 0.5, 0), (0.13, 1.0, 0.13), POLE, (0, 0.1 * x, 0), 0.012, 0.9, skip=("bottom",))
h.box((0, 0.98, 0), (3.0, 0.11, 0.11), OAK, (0, 0, 0.012), 0.012)
for z in (-1, 1):                                                                             # a striped cloth, the skirt with its round corner, the stirrup
    side = lambda pts: h.add([(x, y, z * d) for x, y, d in pts], [tuple(range(len(pts))) if z < 0 else tuple(reversed(range(len(pts))))], side.c)
    side.c = (0xa8, 0x98, 0x78); side([(-1.06, 1.05, 0.08), (-0.14, 1.05, 0.08), (-0.12, 0.66, 0.17), (-1.08, 0.66, 0.17)])
    side.c = (0x74, 0x40, 0x2a); side([(-1.08, 0.66, 0.17), (-0.12, 0.66, 0.17), (-0.12, 0.56, 0.18), (-1.08, 0.56, 0.18)])
    side.c = HIDE; side([(-0.94, 1.1, 0.14), (-0.3, 1.1, 0.14), (-0.28, 0.84, 0.22), (-0.46, 0.68, 0.24), (-0.72, 0.68, 0.24), (-0.9, 0.86, 0.22)])
    if z > 0:
        h.rod((-0.6, 1.0, 0.24), (-0.6, 0.5, 0.29), 0.016, (0x4c, 0x32, 0x20))
        for e in (-1, 1): h.rod((-0.6, 0.51, 0.29), (-0.6 + e * 0.085, 0.36, 0.3), 0.014, IRON)
        h.box((-0.6, 0.35, 0.3), (0.2, 0.025, 0.08), IRON)
ridge = [(-1.0, 1.36, 0.05), (-0.88, 1.2, 0.15), (-0.6, 1.13, 0.16), (-0.38, 1.18, 0.11), (-0.28, 1.34, 0.04)]    # cantle, seat and pommel
for (xa, ya, wa), (xb, yb, wb) in zip(ridge, ridge[1:]):
    h.add([(xa, ya, -wa), (xb, yb, -wb), (xb, yb, wb), (xa, ya, wa)], [(3, 2, 1, 0)], (0x9a, 0x68, 0x40))
    for z in (-1, 1): h.add([(xa, ya, z * wa), (xb, yb, z * wb), (xb, 1.06, z * 0.15), (xa, 1.06, z * 0.15)], [(0, 1, 2, 3) if z < 0 else (3, 2, 1, 0)], HIDE)
for (x0, y0), (x1, y1) in (((0.4, 0.6), (1.0, 0.54)),):                      # a blanket airing, sagging at the hem
    m = lambda a, b, k: a + (b - a) * k
    for k0, k1, c in ((0, 0.68, MOSS), (0.68, 0.84, (0xa8, 0x98, 0x78)), (0.84, 1, MOSS)):
        h.sheet([(x0, m(1.05, y0, k0), 0.07 + 0.07 * k0), (x1, m(1.05, y1, k0), 0.07 + 0.09 * k0), (x1, m(1.05, y1, k1), 0.07 + 0.09 * k1), (x0, m(1.05, y0, k1), 0.07 + 0.07 * k1)], [(3, 2, 1, 0)], c)
h.sheet([(0.4, 1.05, -0.07), (1.0, 1.05, -0.07), (1.0, 1.05, 0.07), (0.4, 1.05, 0.07), (1.0, 0.7, -0.12), (0.4, 0.66, -0.12)], [(3, 2, 1, 0), (4, 5, 0, 1)], MOSS)
h.box((0.66, 0.18, 0.42), (0.46, 0.4, 0.3), HIDE, (0.08, 0.25, 0), 0.02, 0.86, skip=("bottom",))     # pack, flap and the bedroll on it
h.box((0.67, 0.33, 0.55), (0.42, 0.2, 0.07), (0x6d, 0x46, 0x2c), (-0.05, 0.25, 0), 0.01, skip=("back",))
h.lathe((0.42, 0.49, 0.47), [(0, 0.095), (0.5, 0.095)], (0x8c, 0x80, 0x66), 7, (0x5c, 0x54, 0x44), (0, 0.25, -math.pi / 2), True)
h.box((1.05, 0.11, 0.36), (0.34, 0.26, 0.26), (0x86, 0x66, 0x42), (0, -0.25, 0), 0.02, 0.88, skip=("bottom",))
h.lathe((-0.05, 0, 0.36), [(0, 0.15), (0.26, 0.19)], OAK, 8, (0xb0, 0x92, 0x4c))                       # a pail of feed for the horses
h.rod((1.42, 0, 0.3), (1.3, 1.62, 0.06), 0.022, PALE)                                                 # a walking staff
h.detail = True
h.lathe((-0.05, 0.17, 0.36), [(0, 0.18), (0.04, 0.186)], IRON, 8)
h.box((0.67, 0.27, 0.6), (0.06, 0.08, 0.03), GOLD, (0, 0.25, 0))
for x in (0.55, 0.8): h.lathe((x - 0.03, 0.49, 0.47 - (x - 0.42) * 0.25), [(0, 0.102), (0.04, 0.102)], (0x4c, 0x32, 0x20), 7, rot=(0, 0.25, -math.pi / 2))
h.ball((-0.95, 0.06, 0.3), 0.2, (0xb0, 0x92, 0x4c), 0.45, 1)                                          # a scatter of hay

write(sys.argv[sys.argv.index("--") + 1], "hearthfen_supper.py", (("SUPPER", s, "the supper table, its awning and the cider cask"), ("COVER", cover, "the awning over the supper table"), ("RAIL", h, "the hitching rail and the travellers' packs")))
