"""Models the two openings that let the sky into the Royal Kennels: the fallen-in roof of Boe's den, and a high barred slit.

  blender --background --python tools/asset-pipeline/kennel_light.py -- web/src/game/world/kennel-light-meshes.ts

Original work, made here from primitives; no outside source. Baked and packed like Hearthfen's props (see hearthfen_kit.py).
DEN_ROOF is centred on the hole, y 0 at the dome's surface, and is seen from below. BARRED_SLIT is centred on its sill
against a wall, its front (+z) into the room.
"""
import math, os, random, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from hearthfen_kit import DARK, IRON, MOSS, Piece, write

ROCK = ((0x6a, 0x60, 0x58), (0x58, 0x50, 0x4a), (0x76, 0x6c, 0x62), (0x4a, 0x44, 0x40))
ROOT, BLOCK = (0x54, 0x40, 0x2c), ((0x8c, 0x86, 0x7c), (0x78, 0x72, 0x6a), (0x9a, 0x92, 0x86))

R = random.Random(7)
roof = Piece(23)
for k in range(15):                                                     # slabs that still hang on round the edge, no two alike
    a = k * math.tau / 15 + R.uniform(-0.1, 0.1)
    reach, deep, wide = R.uniform(0.9, 1.9), R.uniform(0.7, 1.7), R.uniform(1.1, 1.7)
    d = 3.35 - reach * 0.32
    roof.box((math.sin(a) * d, -0.15 + R.uniform(-0.3, 0.25), math.cos(a) * d), (wide, deep, reach), ROCK[k % 4], (R.uniform(-0.35, 0.2), a, R.uniform(-0.2, 0.2)), 0.12, 0.8)
for a, l in ((0.5, 3.6), (2.7, 2.7), (4.4, 3.2)):                       # snapped roof timbers
    x, z = math.sin(a), math.cos(a)
    roof.rod((x * 4.2, 0.3, z * 4.2), (x * (4.2 - l), -0.25, z * (4.2 - l) + 0.2), 0.17, DARK)
for k in range(9):                                                      # roots that found the way in
    a = k * math.tau / 9 + 0.3
    x, z, n = math.sin(a), math.cos(a), R.uniform(1.6, 3.8)
    pts = [(x * 3.1, 0.1, z * 3.1), (x * 2.5, -0.7, z * 2.5), (x * 2.55 + 0.2, -0.7 - n * 0.5, z * 2.5), (x * 2.4, -0.7 - n, z * 2.35 + 0.15)]
    for i in range(3): roof.rod(pts[i], pts[i + 1], 0.075 - i * 0.02, ROOT)
for k in range(6):
    a = k * math.tau / 6 + 0.8
    roof.ball((math.sin(a) * 2.75, -0.35, math.cos(a) * 2.75), R.uniform(0.3, 0.5), MOSS, 0.4, 0)

slit = Piece(5)
for s in (-1, 1):
    for row in range(3): slit.box((s * 0.68, 0.26 + row * 0.52, 0.12), (0.34 + 0.08 * (row % 2), 0.5, 0.34), BLOCK[(row + (s > 0)) % 3], (0, 0, 0.02 * s), 0.02, skip=("back",))
slit.box((0, 1.7, 0.13), (1.9, 0.32, 0.38), BLOCK[2], (0, 0, 0.015), 0.02, skip=("back",))
slit.box((0, -0.1, 0.16), (1.8, 0.22, 0.46), BLOCK[0], (0.12, 0, 0), 0.02, skip=("back",))
for x in (-0.3, 0, 0.3): slit.rod((x, -0.02, 0.14), (x + 0.02, 1.58, 0.14), 0.035, IRON)
slit.rod((-0.55, 0.85, 0.15), (0.55, 0.83, 0.15), 0.028, IRON)

if __name__ == "__main__":
    write(sys.argv[sys.argv.index("--") + 1], "kennel_light.py", [("DEN_ROOF", roof, "The broken roof over Boe's den"), ("BARRED_SLIT", slit, "A high barred slit in the kennel yard")])
