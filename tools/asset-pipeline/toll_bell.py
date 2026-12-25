"""Models the toll-bell on the Kingsroad: the bell-house at the mouth of the bricked-up customs yard.

  blender --background --python tools/asset-pipeline/toll_bell.py -- web/src/game/world/toll-bell-meshes.ts

Original work, made here from primitives; no outside source. Baked and packed like Hearthfen's props (see hearthfen_kit.py).
Centred on its own footing, front (+z) to the road. The chamber between y 2.5 and 4.3 is open on all four sides:
world/toll-light.ts sets the coals in the pan and lets the light out of it.
"""
import math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from hearthfen_kit import DARK, GOLD, IRON, MOSS, Piece, write

ASHLAR = ((0x9a, 0x92, 0x82), (0x86, 0x7f, 0x72), (0xa6, 0x9c, 0x88), (0x7a, 0x74, 0x6a))
BRICK = ((0x7c, 0x4b, 0x38), (0x6c, 0x40, 0x32), (0x88, 0x55, 0x3e), (0x5e, 0x3a, 0x30))        # the doorway they walled up
SLATE = ((0x4c, 0x50, 0x56), (0x42, 0x46, 0x4c), (0x57, 0x5a, 0x5c))
COPPER, VERDIGRIS = (0x74, 0x48, 0x2a), (0x5c, 0x7c, 0x68)

p = Piece(41)
p.box((0, 0.2, 0), (2.7, 0.9, 2.7), ASHLAR[3], (0, 0.02, 0), 0.03, 0.95, skip=("bottom",))         # deep enough for the verge's slope
for row in range(4):                                                                             # the base: four courses, each corner its own stone
    y, s = 0.86 + row * 0.42, 1.06 - row * 0.03
    for k in range(4):
        a = k * math.pi / 2
        c, n = math.cos(a), math.sin(a)
        off = 0.22 if row % 2 else -0.22
        for u, w in ((-0.53 + off / 2, 1.06 + off), (0.53 + off / 2, 1.06 - off)):
            x, z = u * s, 0.86 * s
            p.box((x * c + z * n, y, -x * n + z * c), (w * s - 0.025, 0.4, 0.42), ASHLAR[(row * 3 + k + (u > 0)) % 4], (0, a, 0), 0.018, 0.985, skip=("bottom", "back"))
p.box((0, 1.5, 0), (1.5, 1.7, 1.5), ASHLAR[3], skip=("bottom",))
for row in range(6):                                                                             # bricks in the old pay-window, proud and badly laid
    for i, (x, w) in enumerate(((-0.29, 0.28), (0, 0.28), (0.29, 0.28)) if row % 2 else ((-0.365, 0.13), (-0.145, 0.28), (0.145, 0.28), (0.365, 0.13))):
        p.box((x, 0.98 + row * 0.145, 1.08), (w, 0.133, 0.12), BRICK[(row * 2 + i) % 4], (0, 0, 0.03 * math.sin(row * 5 + i)), 0.008, skip=("bottom", "back"))
for s in (-1, 1): p.box((s * 0.51, 1.34, 1.08), (0.16, 0.9, 0.16), ASHLAR[2], (0, 0, 0), 0.01, skip=("bottom", "back"))
p.box((0, 1.86, 1.09), (1.24, 0.15, 0.2), ASHLAR[2], (0, 0, 0.01), 0.01, skip=("back",))
p.box((0, 0.84, 1.14), (1.1, 0.12, 0.3), ASHLAR[2], (0.06, 0, 0), 0.01, skip=("back",))             # the sill the coins were counted on
p.box((0, 2.52, 0), (2.36, 0.2, 2.36), ASHLAR[2], (0, 0, 0), 0.02, skip=("bottom",))                # the chamber floor

for sx in (-1, 1):                                                                               # four posts, open between
    for sz in (-1, 1):
        p.box((sx * 0.86, 3.42, sz * 0.86), (0.36, 1.66, 0.36), ASHLAR[(sx + 2 * sz) % 4], (0, 0.03 * sx, 0), 0.015, 0.94, skip=("bottom", "top"))
        p.box((sx * 0.86, 4.2, sz * 0.86), (0.48, 0.16, 0.48), ASHLAR[2], (0, 0, 0), 0.01, skip=("top",))
for a in (0, math.pi / 2):                                                                       # plates, and the beam the bell hangs from
    for s in (-1, 1):
        c, n = math.cos(a), math.sin(a)
        p.box((s * 0.86 * n, 4.38, s * 0.86 * c), (2.5, 0.22, 0.26), DARK, (0, a, 0), 0.012)
p.box((0, 4.3, 0), (0.2, 0.22, 1.8), DARK, (0, 0, 0), 0.01, skip=("top",))

H = 1.5                                                                                          # the roof: four courses of slate, stepping up to a copper cap
for k in range(4):
    a = k * math.pi / 2
    c, n = math.cos(a), math.sin(a)
    for row in range(4):
        r0, r1, y0, y1 = 1.52 * (1 - row / 4.3), 1.52 * (1 - (row + 1.12) / 4.3), 4.46 + row * H / 4, 4.46 + (row + 1.12) * H / 4
        parts = 4 - row
        for i in range(parts):
            u0, u1 = -1 + 2 * i / parts, -1 + 2 * (i + 1) / parts
            lift = 0.05 + 0.02 * math.sin(k * 7 + row * 3 + i * 5)
            q = [(u0 * r0, y0 + lift, r0), (u1 * r0, y0 + lift, r0), (u1 * r1, y1, r1), (u0 * r1, y1, r1), (u0 * r0, y0 - 0.03, r0 - 0.03), (u1 * r0, y0 - 0.03, r0 - 0.03)]
            col = MOSS if (k * 5 + row * 3 + i) % 11 == 0 else SLATE[(k + row + i) % 3]
            p.add([(x * c + z * n, y, -x * n + z * c) for x, y, z in q], [(0, 1, 2, 3), (4, 5, 1, 0)], col, 0.1)
p.add([(-1.4, 4.45, -1.4), (1.4, 4.45, -1.4), (1.4, 4.45, 1.4), (-1.4, 4.45, 1.4)], [(0, 1, 2, 3)], DARK)     # its soffit, which the coals light
p.lathe((0, 5.86, 0), [(0, 0.2), (0.12, 0.17), (0.2, 0.05), (0.62, 0.02), (0.7, 0)], VERDIGRIS, 6)

# the bell, with a green lip where the rain runs off it, and its clapper
p.lathe((0, 3.06, 0), [(0, 0.47), (0.07, 0.45), (0.2, 0.36), (0.5, 0.28), (0.72, 0.25), (0.84, 0.15), (0.88, 0)], COPPER, 10)
p.lathe((0, 3.27, 0), [(0, 0.375), (0.05, 0.36)], GOLD, 10)
p.lathe((0, 3.04, 0), [(0, 0.49), (0.05, 0.49)], VERDIGRIS, 10)
p.rod((0, 3.9, 0), (0, 4.22, 0), 0.06, IRON)
p.ball((0, 3.0, 0), 0.09, IRON, 1.2, 0)
p.lathe((0, 2.6, 0), [(0, 0.24), (0.05, 0.42), (0.16, 0.5), (0.16, 0.42)], IRON, 8)                # the coal pan under it

# the Keeper's mark over the walled window: a pair of scales that do not hang level
p.rod((0, 1.98, 1.12), (0, 2.38, 1.12), 0.024, GOLD)
p.rod((-0.36, 2.25, 1.13), (0.36, 2.35, 1.13), 0.022, GOLD)
for x, y in ((-0.36, 2.25), (0.36, 2.35)):
    for d in (-0.09, 0.09): p.rod((x, y, 1.13), (x + d, y - 0.2, 1.13), 0.009, GOLD)
    p.lathe((x, y - 0.24, 1.13), [(0, 0.05), (0.05, 0.12)], GOLD, 6, GOLD)
for x, z, r in ((-1.2, 0.9, 0.24), (1.25, -0.4, 0.28), (0.5, -1.25, 0.22)): p.ball((x, 0.62, z), r, MOSS, 0.4, 0)

if __name__ == "__main__":
    write(sys.argv[sys.argv.index("--") + 1], "toll_bell.py", [("TOLL_BELL", p, "The toll-bell's house")])
