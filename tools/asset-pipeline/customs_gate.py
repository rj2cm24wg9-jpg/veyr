"""Models the bricked-up gate of the customs yard on the Kingsroad.

  blender --background --python tools/asset-pipeline/customs_gate.py -- web/src/game/world/customs-gate-mesh.ts

Original work, made here from primitives; no outside source. Baked and packed like Hearthfen's props (see hearthfen_kit.py).
Front (+z) to the road, the wall's face on z 0. One brick is left out at HOLE: world/customs-yard.ts has it, and drops it.
"""
import math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from hearthfen_kit import DARK, GOLD, IRON, MOSS, OAK, RUST, Piece, write

ASHLAR = ((0x9a, 0x92, 0x82), (0x86, 0x7f, 0x72), (0xa6, 0x9c, 0x88), (0x7a, 0x74, 0x6a))
BRICK = ((0x7c, 0x4b, 0x38), (0x6c, 0x40, 0x32), (0x88, 0x55, 0x3e), (0x5e, 0x3a, 0x30))
MORTAR, SOOT = (0x5c, 0x52, 0x46), (0x14, 0x11, 0x10)
HALF, SPRING, RISE = 1.5, 2.0, 0.78                                                               # the opening: half its width, and its flat arch
BW, BH, ROW, COL = 0.5, 0.2, 5, 1                                                                 # a brick, and which one is loose

p = Piece(88)
R = (HALF * HALF + RISE * RISE) / (2 * RISE)
arch = lambda x: SPRING + RISE - R + math.sqrt(R * R - x * x)

for s in (-1, 1):                                                                                 # the piers: seven courses, long stone and short by turns
    for row in range(7):
        w = 1.12 if row % 2 else 0.98
        p.box((s * (HALF + w / 2), 0.1 + row * 0.5, 0.02), (w, 0.48, 0.56), ASHLAR[(row * 3 + s + 1) % 4], (0, 0, 0), 0.016, 0.99, skip=("bottom", "back"))
    p.box((s * (HALF + 0.56), 0.08, 0.1), (1.4, 0.5, 0.7), ASHLAR[3], (0, 0, 0), 0.02, 0.94, skip=("bottom", "back"))
n = 11                                                                                            # the arch stones, the middle one proud
span = math.asin(HALF / R)
for i in range(n):
    a = -span + (i + 0.5) * 2 * span / n
    r = R + 0.27
    p.box((math.sin(a) * r, SPRING + RISE - R + math.cos(a) * r, 0.1 if i == n // 2 else 0.05), (2 * span * r / n - 0.02, 0.56 + (0.12 if i == n // 2 else 0), 0.62), ASHLAR[(i * 2 + i // 3) % 4], (0, 0, -a), 0.01, skip=("back",))
for row in range(2):                                                                              # the wall over it, and a coping with gaps
    for i in range(5):
        w = 5.2 / 5
        p.box((-2.6 + (i + 0.5) * w + (0.12 if row else -0.05), 3.44 + row * 0.42, -0.02), (w - 0.03, 0.4, 0.5), ASHLAR[(i + row * 2) % 4], (0, 0, 0), 0.014, skip=("bottom", "back"))
for i, dy in ((0, 0), (1, 0.02), (3, -0.02), (4, 0)):
    p.box((-2.2 + i * 1.1, 4.18 + dy, 0), (1.06, 0.2, 0.86), ASHLAR[2], (0, 0.03 * dy, 0.4 * dy), 0.02, 0.9, skip=("bottom",))
p.box((0, 2.0, -0.3), (5.1, 4.3, 0.3), ASHLAR[3], skip=("bottom",))

p.add([(-HALF - 0.1, 0, -0.06), (HALF + 0.1, 0, -0.06), (HALF + 0.1, 3, -0.06), (-HALF - 0.1, 3, -0.06)], [(0, 1, 2, 3)], MORTAR)
for row in range(14):                                                                             # the bricks: whoever laid them was in a hurry
    y = 0.02 + row * (BH + 0.018) + BH / 2
    for i in range(-4, 4):
        x = (i + (1 if row % 2 else 0.5)) * (BW + 0.018)
        if abs(x) > HALF + 0.2 or y - BH / 2 > arch(max(-HALF, min(HALF, x))): continue
        if row == 6 and i == -2: hole = (x, y); continue
        out = 0.02 * math.sin(row * 5 + i * 3)
        p.box((x, y, 0.02 + out), (BW, BH, 0.15), BRICK[(row * 5 + i * 3) % 4], (0, 0, 0.022 * math.sin(row * 4 + i * 7)), 0.007, skip=("bottom", "back"))
HX, HY = hole
p.add([(HX - 0.27, HY - 0.12, -0.05), (HX + 0.27, HY - 0.12, -0.05), (HX + 0.27, HY + 0.12, -0.05), (HX - 0.27, HY + 0.12, -0.05)], [(0, 1, 2, 3)], SOOT)
for x, w in ((-0.55, 0.36), (0.3, 0.5), (0.95, 0.42)):                                               # mortar they never cleaned up
    p.box((x, 0.02, 0.2), (w, 0.1, 0.22), MORTAR, (0, x, 0), 0.03, 0.7, skip=("bottom", "back"))


def leaf(at, rot, seed):
    """One leaf of the gate that used to hang here."""
    m = Piece(seed)
    for i in range(5):
        m.box((-0.58 + i * 0.29, 1.12 - (0.09 if i == 3 else 0), 0), (0.275, 2.2 + 0.05 * math.sin(i * 3), 0.08), OAK if i % 2 else DARK, (0, 0, 0), 0.01, skip=())
    for y in (0.45, 1.75): m.box((0, y, 0.055), (1.42, 0.1, 0.04), (0x5c, 0x3e, 0x30) if y > 1 else IRON, (0, 0, 0), 0.004, skip=("back",))
    m.rod((-0.6, 0.55, 0.06), (0.6, 1.65, 0.06), 0.05, DARK)
    c, s_ = math.cos(rot[1]), math.sin(rot[1]); t, u = math.cos(rot[0]), math.sin(rot[0])
    q = []
    for v in m.v:
        y, z = v.y * t - v.z * u, v.y * u + v.z * t
        q.append((at[0] + v.x * c + z * s_, at[1] + y, at[2] - v.x * s_ + z * c))
    for f, col in zip(m.f, m.c): p.add([q[i] for i in f], [tuple(range(len(f)))], col, 0)


leaf((2.42, 0.06, 0.5), (0, -0.16), 5)                                                               # one still stands folded back on its pins
leaf((-4.1, 0.0, 0.78), (-0.26, 0.1), 6)                                                             # the other was lifted off, and leans on the wall

# the weighing house's own balance over the arch: it does not hang level
p.rod((0, 3.95, 0.24), (0, 3.95, 0.74), 0.045, IRON)
p.rod((0, 4.02, 0.7), (0, 3.62, 0.7), 0.03, IRON)
lo, hi = (-0.82, 3.42), (0.82, 3.76)
p.rod((lo[0], lo[1], 0.7), (hi[0], hi[1], 0.7), 0.04, GOLD)
for x, y in (lo, hi):
    for d in (-0.2, 0.2): p.rod((x, y, 0.7), (x + d, y - 0.5, 0.7), 0.014, IRON)
    p.lathe((x, y - 0.56, 0.7), [(0, 0.1), (0.07, 0.25)], GOLD, 8, RUST)
for x, y, z, r in ((-2.5, 0.38, 0.3, 0.26), (-1.75, 4.24, 0.1, 0.22), (2.0, 3.98, 0.1, 0.2), (0.5, 4.06, 0.0, 0.26), (1.7, 0.1, 0.5, 0.2)): p.ball((x, y, z), r, MOSS, 0.45, 0)

if __name__ == "__main__":
    print("HOLE", [round(v, 3) for v in hole])
    write(sys.argv[sys.argv.index("--") + 1], "customs_gate.py", [("CUSTOMS_GATE", p, "The bricked-up gate")])
