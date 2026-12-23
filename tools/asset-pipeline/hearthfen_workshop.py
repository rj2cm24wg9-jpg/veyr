"""Models the open-air workshop in front of Tanic's house in Hearthfen.

  blender --background --python tools/asset-pipeline/hearthfen_workshop.py -- web/src/game/world/hearthfen-workshop-meshes.ts

Original work, made here from primitives; no outside source. Baked and packed like the market (see hearthfen_kit.py).
+x runs south along the front wall, +z out towards the bell, 0 is the ground under the middle of the wall. The door and
its step keep |x| < 1; the wall's stone foot reaches z = 0.21.
"""
import math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from hearthfen_kit import DARK, IRON, MOSS, OAK, PALE, Matrix, Piece, Vector, write

FRESH, DUST, ASH = (0xb4, 0x90, 0x62), (0x9c, 0x82, 0x5c), (0x8c, 0x72, 0x50)
WEATHERED = ((0x62, 0x50, 0x3c), (0x74, 0x64, 0x50), (0x86, 0x6a, 0x48), (0x5a, 0x4c, 0x3e))
s = Piece(21)


def wheel(at, r, tilt, turn, rim=12, whole=12, spokes=6, tone=OAK, felloe=OAK):
    """A cart wheel facing +z; `whole` of its `rim` pieces are on. A whole one leans on the wall, so it has no back."""
    m = Matrix.Translation(at) @ Matrix.Rotation(turn, 4, "Y") @ Matrix.Rotation(tilt, 4, "X")
    ring = lambda q, k, z: m @ Vector((math.cos(2 * math.pi * k / rim) * q, math.sin(2 * math.pi * k / rim) * q, z))
    for k in range(whole):
        v = [ring(q, k + e, z) for e in (0, 1) for q in (r * 0.87, r) for z in (-0.045, 0.045)]      # inner back, inner front, outer back, outer front
        s.add(v, [(1, 3, 7, 5), (0, 1, 5, 4)] + ([] if whole == rim else [(4, 6, 2, 0), (0, 2, 3, 1), (5, 7, 6, 4)]), felloe, 0.1)
        s.add([v[2], v[3], v[6], v[7]], [(1, 0, 2, 3)], IRON if whole == rim else felloe)           # the iron tyre goes on last
    for k in range(spokes):
        a = 2 * math.pi * (k + 0.5) / spokes
        s.rod(m @ Vector((math.cos(a) * 0.05, math.sin(a) * 0.05, 0)), m @ Vector((math.cos(a) * r * 0.9, math.sin(a) * r * 0.9, 0)), 0.03, tone)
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

# a wheel half built on its stand, where the lane first shows the place
s.box((-4.02, 0.42, 1.25), (0.13, 0.84, 0.13), DARK, (0, 0.3, 0), skip=("bottom",))
s.box((-4.02, 0.05, 1.25), (0.7, 0.1, 0.16), DARK, (0, 0.3, 0), skip=("bottom",))
wheel((-3.96, 0.86, 1.44), 0.56, 0, 0.3, whole=7, tone=FRESH, felloe=FRESH)
# a finished one against the wall by the south window, and a barrel of spokes
wheel((2.95, 0.58, 0.46), 0.6, -0.24, 0)
s.lathe((4.3, 0, 0.55), [(0, 0.22), (0.3, 0.27), (0.62, 0.23)], OAK, 7, (0x2c, 0x22, 0x1a))
s.lathe((4.3, 0.42, 0.55), [(0, 0.262), (0.05, 0.257)], IRON, 7)
for k, (dx, h) in enumerate(((-0.1, 1.05), (0.02, 1.2), (0.12, 0.98))):                                # staves, not yet bent
    s.box((4.3 + dx, h / 2 + 0.2, 0.55 + 0.05 * (k - 1)), (0.1, h - 0.4, 0.03), (ASH, FRESH, WEATHERED[2])[k], (0.1 * (k - 1), 0.3 * k, -0.9 * dx), skip=("bottom",))

# seasoning boards stood on end in a rack past the corner of the house, with an arm for the lantern
for x in (-5.5, -7.0): s.box((x, 1.18, 0.1), (0.14, 2.36, 0.14), DARK, wobble=0.012, skip=("bottom",))
s.rod((-7.12, 1.72, 0.2), (-5.38, 1.72, 0.2), 0.06, OAK)
s.rod((-5.5, 2.26, 0.1), (-5.5, 2.26, 0.72), 0.04, IRON)
for k, (h, w) in enumerate(((2.3, 0.27), (2.55, 0.23), (2.05, 0.29), (2.5, 0.25))):
    x = -5.79 - k * 0.31
    s.box((x, h / 2 * math.cos(0.33), 0.84 - h / 2 * math.sin(0.33)), (w, h, 0.05), WEATHERED[k], (-0.33, 0, 0.03 * (k % 3 - 1)), 0.006, skip=("bottom",))

# a log on two horses with the bow saw left in the cut, and the dust under it
for x in (-5.6, -6.6):
    s.box((x, 0.58, 2.5), (0.11, 0.1, 0.62), OAK, (0, 0.06, 0))
    for sx in (-1, 1):
        for z in (2.28, 2.72): s.rod((x + sx * 0.2, 0, z), (x + sx * 0.02, 0.58, z), 0.035, DARK)
s.lathe((-5.1, 0.78, 2.5), [(0, 0.15), (1.95, 0.17)], (0x5a, 0x46, 0x34), 7, FRESH, rot=(0, 0, math.pi / 2), bottom=True)
X = -6.27
s.add([(X, 0.84, 2.0), (X, 0.84, 3.05), (X, 0.9, 3.05), (X, 0.9, 2.0)], [(0, 1, 2, 3), (3, 2, 1, 0)], (0x8c, 0x8c, 0x8a))
for z in (2.0, 3.05): s.rod((X, 0.8, z), (X, 1.28, z), 0.025, PALE)
s.rod((X, 1.08, 2.0), (X, 1.08, 3.05), 0.022, PALE)
s.ball((X, 0, 2.6), 0.42, DUST, 0.16, 0)
s.ball((-2.7, 0, 1.45), 0.4, DUST, 0.1, 0)
s.ball((-4.1, 0, 1.75), 0.45, DUST, 0.08, 0)

s.detail = True
for k in range(3): s.rod((-2.0 + 0.09 * k, 0.945, 0.56), (-1.55 + 0.05 * k, 0.945, 0.62 - 0.09 * k), 0.024, FRESH)   # new spokes
s.rod((X, 1.25, 2.0), (X, 1.25, 3.05), 0.008, (0xb0, 0x92, 0x5c))
for k, (x, z) in enumerate(((-5.2, 2.05), (-5.02, 2.75), (-4.9, 2.3), (-2.0, 1.4))): s.box((x, 0.06, z), (0.26, 0.12, 0.14), FRESH if k % 2 else ASH, (0, k * 1.3, 0), skip=("bottom",))
for k in range(5): s.rod((-1.9 - k * 0.21, 0.92, 0.94 - 0.03 * (k % 2)), (-1.84 - k * 0.21, 0.955, 1.02), 0.02, FRESH)   # shavings on the bench's edge
for k in range(3): s.box((-2.95 + k * 0.5, 0.36, 0.72), (0.42, 0.13, 0.3), (OAK, ASH, OAK)[k], (0, 0.1 * k, 0), skip=("bottom",))   # blanks on its shelf
for x, z in ((-7.1, 0.3), (-5.35, 0.25), (4.62, 0.5)):
    for k in range(3): s.rod((x, 0, z), (x + 0.1 * math.sin(k * 2.1), 0.3 + 0.07 * k, z + 0.1 * math.cos(k * 2.1)), 0.02, MOSS)

write(sys.argv[sys.argv.index("--") + 1], "hearthfen_workshop.py", (("WORKSHOP", s, "the workshop in front of Tanic's house"),))
