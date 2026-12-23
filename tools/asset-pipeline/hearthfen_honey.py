"""Models Old Penn's honey lean-to, against the end wall of the house by the hives, as compact vertex-coloured geometry.

  blender --background --python tools/asset-pipeline/hearthfen_honey.py -- web/src/game/world/hearthfen-honey-meshes.ts

Original work, made here from primitives; no outside source. Colour and soft shading are baked per corner, so the game
adds it to the village's own "flat" batch: no texture, no file to load, no extra draw. "detail" parts are left out on
Low. Game space is x, up, front (+z), metres, ground on 0; the wall is at z = 0.
"""
import math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from hearthfen_kit import DARK, IRON, MOSS, OAK, PALE, Piece, write

STRAW, STRAW2, POLE = (0xa8, 0x86, 0x48), (0x8e, 0x6e, 0x3a), (0x70, 0x5a, 0x43)
HONEY, WAX, CLOTH = (0xc4, 0x82, 0x26), (0xd8, 0xc0, 0x84), (0xb4, 0xa4, 0x84)
s = Piece(37)
# the lean-to: two poles, a beam, and straw thatch falling from the wall in two courses
for x in (-2.15, 2.15): s.box((x, 1.0, 1.5), (0.13, 2.0, 0.13), POLE, wobble=0.012, skip=("bottom",))
s.box((0, 2.0, 1.5), (4.6, 0.11, 0.11), POLE)
for i in range(4):
    x = -1.8 + i * 1.2
    s.box((x, 2.4, 0.5), (1.24, 0.12, 0.98), STRAW if i % 2 else STRAW2, (0.3, 0, 0), 0.025, skip=("back",))
    s.box((x, 2.09, 1.36), (1.24, 0.13, 0.98), STRAW2 if i % 2 else STRAW, (0.3, 0, 0), 0.03, skip=("back",))
# candles dipped and hung in pairs from the beam to harden
for k in range(6):
    x = -1.75 + k * 0.27
    s.rod((x, 1.94, 1.5), (x, 1.56 - 0.03 * (k % 2), 1.5), 0.034, WAX if k % 3 else (0xc8, 0xa4, 0x5c))
# the bench: jars of honey, a crock under its cloth, a frame of comb on a board
for z, c in ((0.58, OAK), (0.9, (0x7c, 0x62, 0x44))): s.box((-0.75, 0.82, z), (2.2, 0.07, 0.31), c, wobble=0.006)
for x in (-1.7, 0.2):
    for z in (0.52, 0.96): s.box((x, 0.4, z), (0.09, 0.8, 0.09), DARK, skip=("bottom", "top"))
s.box((-0.75, 0.26, 0.74), (1.9, 0.05, 0.42), OAK, skip=("bottom",))
T = 0.855
for x, z, r, h in ((-1.6, 0.92, 0.085, 0.17), (-1.38, 0.86, 0.085, 0.17), (-1.5, 0.64, 0.085, 0.17), (-1.16, 0.95, 0.07, 0.13)):
    s.lathe((x, T, z), [(0, r), (h * 0.8, r), (h, r * 0.75)], HONEY, 6, CLOTH)
s.lathe((-0.72, T, 0.66), [(0, 0.14), (0.16, 0.19), (0.3, 0.15)], (0x8a, 0x5a, 0x3c), 7)
s.lathe((-0.72, T + 0.28, 0.66), [(-0.07, 0.2), (0.02, 0.165), (0.05, 0)], CLOTH, 7)
s.box((-0.15, T + 0.02, 0.86), (0.6, 0.04, 0.34), PALE, (0, 0.1, 0), skip=("bottom",))
s.box((-0.17, T + 0.075, 0.86), (0.46, 0.07, 0.24), HONEY, (0, 0.1, 0), 0.006, skip=("bottom",))
# the press: a slatted tub on legs, a beam and screw over it, honey running to a pail
P = 1.22
for a in (0.5, 2.6, 4.7): s.box((P + math.cos(a) * 0.24, 0.2, 0.72 + math.sin(a) * 0.24), (0.08, 0.4, 0.08), DARK, skip=("bottom", "top"))
s.lathe((P, 0.38, 0.72), [(0, 0.32), (0.08, 0.35), (0.12, 0.35)], OAK, 9, (0x5a, 0x40, 0x26))
s.lathe((P, 0.46, 0.72), [(0, 0.24), (0.42, 0.25)], PALE, 9, HONEY)
s.lathe((P, 0.61, 0.72), [(0, 0.256), (0.05, 0.257)], IRON, 9)
for x in (-0.42, 0.42): s.box((P + x, 0.8, 0.72), (0.1, 1.5, 0.12), DARK, skip=("bottom",))
s.box((P, 1.5, 0.72), (1.06, 0.13, 0.15), DARK)
s.lathe((P, 0.9, 0.72), [(0, 0.17), (0.07, 0.17), (0.07, 0.045), (0.92, 0.045)], OAK, 6, PALE)
s.rod((P - 0.36, 1.72, 0.8), (P + 0.36, 1.72, 0.64), 0.028, PALE)
s.box((P - 0.02, 0.43, 1.1), (0.09, 0.05, 0.16), OAK, (0.35, 0, 0))
s.lathe((P - 0.02, 0, 1.2), [(0, 0.13), (0.24, 0.17)], (0x72, 0x58, 0x3c), 7, HONEY)
# skeps: one finished on a stump, one half woven on the ground
def skep(at, rings, top=None):
    s.lathe(at, rings, STRAW, 8, top)
s.lathe((1.95, 0, 1.0), [(0, 0.22), (0.34, 0.2)], OAK, 7, PALE)
skep((1.95, 0.34, 1.0), [(0, 0.25), (0.16, 0.26), (0.32, 0.19), (0.42, 0.0)])
s.box((1.95, 0.39, 1.245), (0.11, 0.08, 0.04), DARK, skip=("back",))
skep((-2.0, 0, 0.95), [(0, 0.19), (0.13, 0.25), (0.25, 0.26)], (0x5e, 0x48, 0x2a))
s.detail = True
s.lathe((-2.1, 0, 0.42), [(0, 0.13), (0.36, 0.07), (0.72, 0.17)], (0xbc, 0x9a, 0x54), 6, STRAW2)               # a sheaf to weave with
for k in range(5): s.rod((-1.62 + k * 0.27, 1.94, 1.5), (-1.62 + k * 0.27, 1.62, 1.5), 0.03, WAX)
for x in (-1.3, -0.6, 0.0): s.lathe((x, 0.285, 0.74), [(0, 0.13), (0.2, 0.15), (0.28, 0.1)], (0x86, 0x5a, 0x40), 6, CLOTH)
s.lathe((0.24, T, 0.6), [(0, 0.05), (0.02, 0.05), (0.02, 0.028), (0.2, 0.026)], WAX, 6, HONEY)
for x, z in ((-2.35, 1.5), (2.4, 1.45)): s.ball((x, 0.03, z), 0.17, MOSS, 0.6, 0)

write(sys.argv[sys.argv.index("--") + 1], "hearthfen_honey.py", (("HONEY", s, "Penn's lean-to: honey bench, press, candles and skeps"),))
