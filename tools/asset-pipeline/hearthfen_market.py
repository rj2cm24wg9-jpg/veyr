"""Models Hearthfen's market stall, noticeboard and produce barrow as compact vertex-coloured geometry.

  blender --background --python tools/asset-pipeline/hearthfen_market.py -- web/src/game/world/hearthfen-market-meshes.ts

Original work, made here from primitives; no outside source. Colour and soft shading are baked per corner, so the game
adds the pieces to the village's own "flat" batch: no texture, no file to load, no extra draw. What Corrin lays out is
what he sells (data/shops.ts): bandages, hides, fibre, a stone pick, a bow. "detail" parts are left out on Low.
Game space is x, up, front (+z), metres, ground on 0.
"""
import math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from hearthfen_kit import BONE, DARK, GOLD, HIDE, IRON, MOSS, OAK, PALE, STONE, Piece, basket, sack, write

def pumpkin(p, at, r):
    p.lathe(at, [(0, r * 0.55), (r * 0.62, r), (r * 1.2, r * 0.5)], (0xc9, 0x74, 0x2a), 7, (0xa8, 0x5c, 0x22))
    p.box((at[0], at[1] + r * 1.3, at[2]), (r * 0.18, r * 0.34, r * 0.18), MOSS, (0.2, 0, 0.3), skip=("bottom",))


# ---- Corrin's stall: posts, striped awning, and his stock on the counter (top at 0.9, front at z = 1.05)
s, awning, goods, shut, crates = Piece(3), Piece(13), Piece(17), Piece(19), Piece(29)                # all but the first are moved by the game, evening and morning
for x in (-1.42, 1.42):
    s.box((x, 1.3, -0.82), (0.14, 2.6, 0.14), DARK, wobble=0.008, skip=("bottom",))
    s.box((x, 1.12, 0.92), (0.14, 2.24, 0.14), DARK, wobble=0.008, skip=("bottom",))
s.box((0, 2.2, 0.92), (2.72, 0.08, 0.08), DARK)                                                # the bar the lanterns hang from
for i in range(8):
    x0, x1 = -1.68 + i * 0.42, -1.26 + i * 0.42
    sag = 0.03 * math.sin(i * 1.7)
    c = (0x74, 0x3d, 0x29) if i % 2 == 0 else (0xa8, 0x97, 0x76)                               # sun-faded madder and old linen
    rows = [(-1.08, 2.68), (0.1, 2.44 + sag), (1.24, 2.24)]
    pts = [(x, y, z) for z, y in rows for x in (x0, x1)]
    awning.sheet(pts, [(0, 2, 3, 1), (2, 4, 5, 3)], c)
    awning.sheet([(x0, 2.24, 1.24), (x1, 2.24, 1.24), (x1, 2.08, 1.27), ((x0 + x1) / 2, 1.95, 1.27), (x0, 2.08, 1.27)], [(4, 3, 2, 1, 0)], c)
# a moss runner with a gold hem over the front of the counter
s.add([(-0.62, 0.912, 0.35), (0.62, 0.912, 0.35), (0.62, 0.912, 1.1), (-0.62, 0.912, 1.1), (0.62, 0.42, 1.11), (0, 0.27, 1.11), (-0.62, 0.42, 1.11)],
      [(3, 2, 1, 0), (6, 5, 4, 2, 3)], MOSS)
s.add([(x, y, 1.115) for x, y in ((-0.62, 0.48), (-0.62, 0.42), (0, 0.27), (0.62, 0.42), (0.62, 0.48), (0, 0.33))], [(0, 1, 2, 5), (5, 2, 3, 4)], GOLD)
# one piece for each thing there is to buy, so the game can take it off the counter as it sells
stock = []


def unit(name, seed, doc):
    p = Piece(seed)
    stock.append((name, p, doc))
    return p


for i, c in enumerate((HIDE, (0x6d, 0x46, 0x2c), (0xa4, 0x72, 0x48))):                       # hides
    unit(f"HIDE_{i}", 31 + i, "a hide on Corrin's counter").box((-1.08 + 0.02 * i, 0.935 + i * 0.065, 0.62), (0.56 - i * 0.05, 0.06, 0.52), c, (0, 0.12 * i - 0.1, 0), 0.02, skip=("bottom",))
for i, (x, y) in enumerate(((-0.46, 0), (-0.29, 0), (-0.375, 0.13))):                        # rolled bandages
    unit(f"ROLL_{i}", 37 + i, "a rolled bandage").lathe((x, 0.985 + y, 0.52), [(0, 0.08), (0.34, 0.08)], (0xe4, 0xd8, 0xbc), 5, (0xb9, 0xa8, 0x88), (math.pi / 2, 0, 0))
for i in range(3):                                                                            # coils of fibre, stacked
    unit(f"COIL_{i}", 41 + i, "a coil of fibre").lathe((0.12, 0.9 + i * 0.1, 0.66), [(0, 0.2 - i * 0.025), (0.05, 0.23 - i * 0.025), (0.1, 0.19 - i * 0.025)], (0xb8, 0x9d, 0x5a), 5, (0x7c, 0x68, 0x3a))
# scales, the oldest sign for trade
goods.lathe((0.66, 0.9, 0.62), [(0, 0.11), (0.04, 0.04), (0.44, 0.02)], GOLD, 5)
goods.box((0.66, 1.34, 0.62), (0.52, 0.03, 0.03), GOLD, (0, 0.15, 0.07))
for e in (-1, 1):
    px, py, pz = 0.66 + e * 0.25, 1.14 + e * 0.018, 0.62 - e * 0.04
    goods.lathe((px, py - 0.05, pz), [(0, 0.05), (0.05, 0.11)], GOLD, 6, (0x8a, 0x66, 0x28), bottom=True)
    goods.rod((px, py, pz), (px, 1.34 + e * 0.018, pz), 0.008, DARK)
# the stone pick, propped on the counter's north end
pick = unit("PICK_0", 43, "the stone pick")
pick.rod((1.2, 0.93, 0.95), (1.02, 1.02, 0.2), 0.026, PALE)
pick.add([(0.74, 1.0, 0.26), (1.03, 1.1, 0.17), (1.03, 0.96, 0.27), (1.34, 1.0, 0.3), (1.03, 1.03, 0.3), (1.03, 1.03, 0.14)],
      [(0, 4, 1), (0, 2, 4), (0, 5, 2), (0, 1, 5), (3, 1, 4), (3, 4, 2), (3, 2, 5), (3, 5, 1)], STONE)
# the hunting bow, hung on the south end where the road first shows the stall
bowpiece = unit("BOW_0", 47, "the hunting bow")
bow = [(-1.54 - 0.0, 1.0 + 0.95 * k / 4, 0.92 - 0.24 * math.sin(math.pi * k / 4)) for k in range(5)]
for a, b in zip(bow, bow[1:]): bowpiece.rod(a, b, 0.024, (0x7a, 0x4e, 0x28))
sack(s, (1.14, 0, 1.36), 0.25, (0xcf, 0xa8, 0x55))
# two shutters: down before the counter by day, up between the posts by night. The game paints their planks, bar and latch
for x0, x1 in ((-1.4, -0.01), (0.01, 1.4)):
    q = [(x0, 0.08, 1.075), (x1, 0.08, 1.075), (x1, 0.87, 1.075), (x0, 0.87, 1.075)]
    shut.add(q, [(0, 1, 2, 3)], (0xf0, 0xec, 0xe8))
    shut.add([(x, y, 1.07) for x, y, _ in q], [(3, 2, 1, 0)], (0x90, 0x8c, 0x88))
# crates and a keg, spread beside the stall by day
for x, z, w, h, turn, c in ((1.95, 0.2, 0.5, 0.48, 0.06, OAK), (1.98, 0.95, 0.5, 0.48, -0.3, (0x7c, 0x60, 0x42)), (2.55, 0.55, 0.42, 0.36, 0.5, PALE)):
    crates.box((x, h / 2, z), (w, h, w), c, (0, turn, 0), 0.006, skip=("bottom", "top"))
    crates.add([(x + math.cos(a - turn) * w * 0.707, h, z + math.sin(a - turn) * w * 0.707) for a in (2.356, 0.785, -0.785, -2.356)], [(0, 1, 2, 3)], tuple(q * 1.12 for q in c))
crates.lathe((2.62, 0, -0.08), [(0, 0.17), (0.26, 0.21), (0.52, 0.17)], (0x72, 0x55, 0x3a), 5, (0x92, 0x76, 0x50))
bowpiece.detail = True
bowpiece.rod(bow[0], bow[-1], 0.006, BONE)
s.near, awning.near, goods.near = [awning, goods, shut], [s], [s, awning]
for _, p, _ in stock: p.near = [s, awning]
s.near += [p for _, p, _ in stock]
s.detail = True
s.box((0, 1.5, -0.82), (2.75, 0.05, 0.3), OAK)                                                 # a shelf of jars behind him
for i, c in enumerate(((0xc8, 0x86, 0x2a), (0x7c, 0x3d, 0x2c), (0xc8, 0x86, 0x2a), (0x5c, 0x6a, 0x4a), (0xb8, 0x6e, 0x24))):
    s.lathe((-1.05 + i * 0.52, 1.525, -0.8), [(0, 0.09), (0.19, 0.095), (0.24, 0.06)], c, 6, BONE)
for x, c in ((-1.0, MOSS), (-0.62, (0x9c, 0x80, 0x3c)), (1.02, MOSS)):                          # drying herbs
    s.lathe((x, 1.72, 0.86), [(0, 0.10), (0.2, 0.055), (0.46, 0.0)], c, 5, bottom=True)

# ---- the noticeboard: planks between two posts under a little shingled roof (papers are drawn by the game)
b = Piece(7)
for x in (-1.2, 1.2):
    b.box((x, 1.22, 0), (0.17, 2.44, 0.17), DARK, wobble=0.01, skip=("bottom",))
    for k in range(3):
        a = k * 2.1 + x
        b.box((x + math.cos(a) * 0.17, 0.07, math.sin(a) * 0.17), (0.26, 0.2, 0.22), STONE, (0, a, 0), 0.03, 0.7, skip=("bottom",))
for k in range(4):
    b.box((0, 0.98 + k * 0.315, 0), (2.26, 0.305, 0.07), (OAK, (0x76, 0x5c, 0x40), (0x66, 0x4e, 0x36), (0x7a, 0x60, 0x43))[k], (0, 0, 0.006 * (-1) ** k), 0.006, skip=())
b.box((0, 0.79, 0.03), (2.4, 0.09, 0.16), DARK, skip=("back",))
b.box((0, 2.22, 0.02), (2.62, 0.13, 0.14), DARK)
for side in (-1, 1):
    for row, (z, y) in enumerate(((0.36, 2.35), (0.15, 2.5))):
        for x, w in (((-0.74, 1.46), (0.74, 1.46)) if row == 0 else ((0, 2.9),)):
            b.box((x, y, side * z), (w, 0.045, 0.32), (0x5a, 0x4c, 0x42) if (row + (x > 0)) % 2 else (0x67, 0x58, 0x4a), (side * 0.62, 0, 0), 0.012, skip=("back" if side > 0 else "front",))
b.box((0, 2.61, 0), (3.0, 0.07, 0.12), DARK)
b.box((-1.38, 2.2, 0.16), (0.05, 0.05, 0.5), IRON)                                              # the lantern's arm
for x in (-0.42, 0.42): b.rod((x, 2.6, 0), (x, 2.9, 0.72), 0.024, IRON)                          # the arms its sign swings from
b.detail = True
for x, z, r in ((0.95, 0.34, 0.12), (1.12, 0.42, 0.09), (-0.9, 0.32, 0.1)): b.ball((x, r * 0.5, z), r, MOSS, 0.8)
for x, z in ((0.9, 0.5), (1.02, 0.56), (1.18, 0.55), (-0.85, 0.45)): b.ball((x, 0.17, z), 0.045, GOLD, 1, 0)

# ---- a farm barrow drawn up beside the road, heaped with the week's picking
c = Piece(11)
c.box((0, 0.62, 0), (1.0, 0.34, 1.5), OAK, taper=1.18, wobble=0.012)
for x in (-0.6, 0.6): c.box((x, 0.8, 0), (0.06, 0.07, 1.8), DARK, skip=("bottom",))
for z in (-0.88, 0.88): c.box((0, 0.8, z), (1.2, 0.07, 0.06), DARK, skip=("bottom",))
for x in (-0.68, 0.68):
    c.lathe((x + 0.04, 0.44, 0.1), [(0, 0.44), (0.08, 0.44)], DARK, 9, OAK, (0, 0, math.pi / 2), True)
    c.rod((x * 0.7, 0.7, -0.75), (x * 0.62, 0.92, -1.75), 0.04, PALE)
    c.box((x * 0.6, 0.28, -0.6), (0.07, 0.56, 0.07), DARK, skip=("bottom", "top"))
for x, y, z, r in ((-0.3, 0.86, 0.5, 0.2), (0.12, 0.88, 0.55, 0.19), (-0.1, 1.05, 0.42, 0.18), (0.36, 0.84, 0.28, 0.18)):
    c.ball((x, y, z), r, (0x7c, 0x92, 0x4a), 0.85)
pumpkin(c, (-0.24, 0.77, -0.02), 0.22)
pumpkin(c, (0.22, 0.77, -0.22), 0.19)
basket(c, (1.05, 0, 0.62), 0.27, 0.3)
c.detail = True
for i in range(6): c.rod((-0.42 + i * 0.09, 0.83, -0.36 - 0.02 * (i % 2)), (-0.40 + i * 0.09, 0.86, -0.66), 0.036, (0xcf, 0x6e, 0x28))
for i in range(4): c.ball((-0.36 + i * 0.13, 0.86, -0.3), 0.07, MOSS, 0.7, 0)
for k in range(7):
    a = k * 1.05
    q = 0.15 if k < 6 else 0
    c.ball((1.05 + math.cos(a) * q, 0.31 + (0.07 if k == 6 else 0), 0.62 + math.sin(a) * q), 0.085, (0xb2, 0x3c, 0x26) if k % 3 else (0xc8, 0x9a, 0x3a), 0.95, 1)
pumpkin(c, (0.98, 0, 0.02), 0.2)

# Corrin's windfall: apples rolled loose about the lane, the barrow heaped once they are back, and his full basket
RED, SUN = (0xb2, 0x3c, 0x26), (0xc8, 0x9a, 0x3a)
apples = Piece(53)
for k, (x, z) in enumerate(((0, 0), (0.24, 0.07), (-0.1, 0.22))):
    apples.ball((x, 0.095, z), 0.1, SUN if k == 2 else RED, 0.92, 1)
    apples.rod((x, 0.18, z), (x + 0.015, 0.23, z), 0.008, DARK)
heap = Piece(59)
for k in range(16):
    a, up = k * 2.4, 0 if k < 10 else 0.11 if k < 15 else 0.2
    q = 0.32 - up * 1.3
    heap.ball((math.cos(a) * q, 1.08 + up, -0.12 + math.sin(a) * q * 1.25), 0.095, SUN if k % 4 == 0 else RED, 0.92, 0)
full = Piece(61)
basket(full, (0, 0, 0), 0.17, 0.15)
for k in range(8):
    a = k * 0.9
    q = 0.095 if k < 7 else 0
    full.ball((math.cos(a) * q, 0.165 + (0.05 if k == 7 else 0), math.sin(a) * q), 0.055, SUN if k % 3 == 0 else RED, 0.92, 0)

write(sys.argv[sys.argv.index("--") + 1], "hearthfen_market.py", (("STALL", s, "Corrin's stall"), ("AWNING", awning, "its striped awning"), ("GOODS", goods, "what lies on its counter"), ("SHUTTERS", shut, "its two shutters, down"), ("CRATES", crates, "the crates and the keg beside it"), ("BOARD", b, "the noticeboard, without its papers"), ("BARROW", c, "a farm barrow and a basket of apples"), *stock, ("APPLES", apples, "three fallen apples"), ("HEAP", heap, "apples heaped on the barrow"), ("BASKET", full, "a full basket")))
