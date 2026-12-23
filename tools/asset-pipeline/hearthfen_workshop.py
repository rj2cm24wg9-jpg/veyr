"""Models the open-air workshop in front of Tanic's house in Hearthfen.

  blender --background --python tools/asset-pipeline/hearthfen_workshop.py -- web/src/game/world/hearthfen-workshop-meshes.ts

Original work, made here from primitives; no outside source. Baked and packed like the market (see hearthfen_kit.py).
+x runs south along the front wall, +z out towards the bell, 0 is the ground under the middle of the wall. The door and
its step keep |x| < 1; the wall's stone foot reaches z = 0.21.
"""
import math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from hearthfen_kit import DARK, IRON, MOSS, OAK, PALE, Matrix, Piece, Vector, write

FRESH, DUST, ASH = (0xc2, 0x9a, 0x66), (0xb8, 0x96, 0x68), (0xa8, 0x86, 0x5a)
s = Piece(21)


def wheel(at, r, tilt, turn, rim=9, whole=9, spokes=6, tone=OAK, felloe=OAK):
    """A cart wheel facing +z; `whole` of its `rim` pieces are on."""
    m = Matrix.Translation(at) @ Matrix.Rotation(turn, 4, "Y") @ Matrix.Rotation(tilt, 4, "X")
    ring = lambda q, k, z: m @ Vector((math.cos(2 * math.pi * k / rim) * q, math.sin(2 * math.pi * k / rim) * q, z))
    for k in range(whole):
        v = [ring(q, k + e, z) for e in (0, 1) for q in (r * 0.82, r) for z in (-0.045, 0.045)]      # inner back, inner front, outer back, outer front
        s.add(v, [(1, 3, 7, 5), (4, 6, 2, 0), (3, 2, 6, 7), (0, 1, 5, 4)] + ([] if whole == rim else [(0, 2, 3, 1), (5, 7, 6, 4)]), felloe, 0.1)
    for k in range(spokes):
        a = 2 * math.pi * (k + 0.5) / spokes
        s.rod(m @ Vector((math.cos(a) * 0.05, math.sin(a) * 0.05, 0)), m @ Vector((math.cos(a) * r * 0.86, math.sin(a) * r * 0.86, 0)), 0.03, tone)
    hub = [m @ Vector((math.cos(2 * math.pi * k / 6) * 0.1, math.sin(2 * math.pi * k / 6) * 0.1, z)) for z in (-0.1, 0.12) for k in range(6)]
    s.add(hub, [(k, (k + 1) % 6, 6 + (k + 1) % 6, 6 + k) for k in range(6)] + [tuple(range(6, 12)), tuple(range(5, -1, -1))], DARK)


# the bench under the north window, with the job on it
for x in (-3.3, -1.62):
    for z in (0.46, 0.98): s.box((x, 0.41, z), (0.1, 0.84, 0.1), DARK, skip=("bottom", "top"))
s.box((-2.46, 0.87, 0.72), (2.05, 0.09, 0.68), PALE, wobble=0.008)
s.box((-2.46, 0.26, 0.72), (1.72, 0.05, 0.5), OAK, skip=("bottom",))
s.box((-3.36, 0.8, 1.1), (0.4, 0.2, 0.07), OAK)                                                 # the vice
s.rod((-3.36, 0.8, 1.04), (-3.36, 0.8, 1.24), 0.03, IRON)
s.rod((-3.5, 0.8, 1.22), (-3.22, 0.8, 1.22), 0.018, PALE)
s.box((-2.2, 0.96, 0.82), (0.36, 0.09, 0.1), DARK, (0, 0.25, 0), skip=("bottom",))                 # a plane
s.rod((-2.12, 1.0, 0.8), (-2.08, 1.1, 0.79), 0.025, DARK)
s.rod((-2.95, 0.95, 0.9), (-2.68, 0.95, 0.66), 0.018, ASH)                                         # a mallet
s.box((-2.98, 0.97, 0.93), (0.12, 0.12, 0.2), OAK, (0, -0.73, 0), skip=("bottom",))
for k in range(3): s.rod((-2.0 + 0.09 * k, 0.945, 0.56), (-1.55 + 0.05 * k, 0.945, 0.62 - 0.09 * k), 0.024, FRESH)   # new spokes

# a wheel half built on its stand, where the lane first shows the place
s.box((-4.02, 0.42, 1.25), (0.13, 0.84, 0.13), DARK, (0, 0.3, 0), skip=("bottom",))
s.box((-4.02, 0.05, 1.25), (0.7, 0.1, 0.16), DARK, (0, 0.3, 0), skip=("bottom",))
wheel((-3.96, 0.86, 1.44), 0.56, 0, 0.3, whole=5, tone=FRESH, felloe=FRESH)
# a finished one against the wall by the south window, and a barrel of spokes
wheel((2.95, 0.58, 0.46), 0.6, -0.24, 0)
s.lathe((3.82, 0, 0.55), [(0, 0.22), (0.3, 0.27), (0.62, 0.23)], OAK, 7, (0x2c, 0x22, 0x1a))
s.lathe((3.82, 0.42, 0.55), [(0, 0.262), (0.05, 0.257)], IRON, 7)
for dx, dz, h, c in ((-0.1, 0.05, 1.12, FRESH), (0.09, 0.08, 1.0, ASH), (0.03, -0.1, 1.2, FRESH)):
    s.rod((3.82 + dx * 0.5, 0.45, 0.55 + dz * 0.5), (3.82 + dx * 1.6, h, 0.55 + dz * 1.4), 0.026, c)

# seasoning boards stood on end in a rack past the corner of the house, with an arm for the lantern
for x in (-4.75, -6.5): s.box((x, 1.18, 0.1), (0.14, 2.36, 0.14), DARK, wobble=0.012, skip=("bottom",))
s.rod((-6.62, 1.72, 0.2), (-4.63, 1.72, 0.2), 0.06, OAK)
s.rod((-4.75, 2.26, 0.1), (-4.75, 2.26, 0.72), 0.04, IRON)
for k, (h, w, c) in enumerate(((2.3, 0.26, OAK), (2.55, 0.22, ASH), (2.05, 0.28, FRESH), (2.62, 0.24, OAK), (2.2, 0.26, ASH))):
    x = -5.0 - k * 0.32
    s.box((x, h / 2 * math.cos(0.33), 0.84 - h / 2 * math.sin(0.33)), (w, h, 0.05), c, (-0.33, 0, 0.03 * (k % 3 - 1)), 0.006, skip=("bottom",))

# a log on two horses with the bow saw left in the cut, and the dust under it
for x in (-4.95, -5.95):
    s.box((x, 0.58, 2.5), (0.11, 0.1, 0.62), OAK, (0, 0.06, 0))
    for sx in (-1, 1):
        for z in (2.28, 2.72): s.rod((x + sx * 0.2, 0, z), (x + sx * 0.02, 0.58, z), 0.035, DARK)
s.lathe((-4.45, 0.78, 2.5), [(0, 0.15), (1.95, 0.17)], (0x5a, 0x46, 0x34), 7, FRESH, rot=(0, 0, math.pi / 2), bottom=True)
X = -5.62
s.add([(X, 0.84, 2.0), (X, 0.84, 3.05), (X, 0.9, 3.05), (X, 0.9, 2.0)], [(0, 1, 2, 3), (3, 2, 1, 0)], (0x8c, 0x8c, 0x8a))
for z in (2.0, 3.05): s.rod((X, 0.8, z), (X, 1.28, z), 0.025, PALE)
s.rod((X, 1.08, 2.0), (X, 1.08, 3.05), 0.022, PALE)
s.ball((X, 0, 2.6), 0.42, DUST, 0.16, 0)
s.ball((-2.7, 0, 1.45), 0.36, DUST, 0.12, 0)

s.detail = True
s.rod((X, 1.25, 2.0), (X, 1.25, 3.05), 0.008, (0xb0, 0x92, 0x5c))
for k, (x, z) in enumerate(((-4.6, 2.05), (-4.42, 2.75), (-4.3, 2.3), (-2.0, 1.4))): s.box((x, 0.06, z), (0.26, 0.12, 0.14), FRESH if k % 2 else ASH, (0, k * 1.3, 0), skip=("bottom",))
for k in range(5): s.rod((-1.9 - k * 0.21, 0.92, 0.94 - 0.03 * (k % 2)), (-1.84 - k * 0.21, 0.955, 1.02), 0.02, FRESH)   # shavings on the bench's edge
for k in range(3): s.box((-2.95 + k * 0.5, 0.36, 0.72), (0.42, 0.13, 0.3), (OAK, ASH, OAK)[k], (0, 0.1 * k, 0), skip=("bottom",))   # blanks on its shelf
for x, z in ((-6.6, 0.3), (-4.6, 0.25), (4.15, 0.45)):
    for k in range(3): s.rod((x, 0, z), (x + 0.1 * math.sin(k * 2.1), 0.3 + 0.07 * k, z + 0.1 * math.cos(k * 2.1)), 0.02, MOSS)

write(sys.argv[sys.argv.index("--") + 1], "hearthfen_workshop.py", (("WORKSHOP", s, "the workshop in front of Tanic's house"),))
