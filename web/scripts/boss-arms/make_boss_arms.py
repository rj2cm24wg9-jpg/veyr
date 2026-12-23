"""Two boss rewards that were drawn as plain shapes: Stevie's Flipper and Finlay's Longsword.

  blender --background --python web/scripts/boss-arms/make_boss_arms.py -- <stage.glb> flipper|longsword

"A grill flipper the size of a shovel, still warm." "A captain's longsword, black from the hilt down. It parries before
you think." Modelled here from nothing, with the maker and the baked brushwork of worn-trinkets/make_smacko.py. Both
stand on y = 0 along +Y, flat in the x plane as weapons.ts builds weapons. The small versions for the Low tier are built
in code (src/game/play/boss-arms.ts).
"""
import bmesh, math, os, sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "worn-trinkets"))
sys.dont_write_bytecode = True
import make_smacko as kit

which = sys.argv[sys.argv.index("--") + 2]
IRON, BRIGHT, SOOT, EMBER = (.13, .135, .15), (.50, .51, .52), (.028, .024, .024), (.80, .20, .025)
ASH, BRASS, CLOTH, RED = (.20, .10, .045), (.58, .33, .08), (.62, .54, .42), (.38, .035, .025)
BLACK, FLAT, HIDE, GOLD = (.030, .031, .038), (.075, .078, .092), (.045, .022, .028), (.50, .29, .075)


def ring(m, at, r, t, kind, n=12, k=6):
    """A ring standing in the x plane: radius r, thickness t."""
    V = [[m.bm.verts.new((at[0] + math.cos(a) * (r + t * math.cos(b)), t * math.sin(b), at[2] + math.sin(a) * (r + t * math.cos(b))))
          for b in (2 * math.pi * j / k for j in range(k))] for a in (2 * math.pi * i / n for i in range(n))]
    for i in range(n):
        for j in range(k):
            m.face([V[i][j], V[(i + 1) % n][j], V[(i + 1) % n][(j + 1) % k], V[i][(j + 1) % k]], kind)


def flipper():
    bm, kinds = bmesh.new(), []
    m = kit.Maker(bm, kinds)
    ring(m, (0, 0, .030), .022, .006, IRON)
    # the handle: two scales of ash, swelling where the hand sits, three brass pins
    m.round([(.050, .013, IRON), (.064, .020, ASH), (.10, .0235), (.17, .021), (.25, .0235), (.315, .020), (.335, .018)], ASH, 10, 1.15)
    for z in (.095, .19, .285):
        m.loft([[(math.cos(a) * r, y, z + math.sin(a) * r) for a in (2 * math.pi * k / 6 for k in range(6))] for y, r in ((-.030, .004), (-.027, .0075), (.027, .0075), (.030, .004))], lambda i, j: BRASS)
    m.round([(.332, .021), (.340, .0245), (.366, .0245), (.374, .018)], IRON, 10)
    # his apron, tied round the neck: a red and cream band with a knot and two tails
    m.round([(.374, .020), (.382, .027), (.404, .028), (.414, .020)], RED, 10)
    m.round([(.387, .0283), (.399, .0288)], CLOTH, 10)
    m.loft([[(.020 + math.cos(a) * r, -.024 + y, .394 + math.sin(a) * r) for a in (2 * math.pi * k / 6 for k in range(6))] for y, r in ((-.014, .008), (-.004, .016), (.010, .016))], lambda i, j: RED)
    for dx, end, w in ((.030, .255, .021), (.062, .285, .018)):
        rows = [(.020, .392, .010), (.020 + dx * .5, .350, w), (.020 + dx * .8, .305, w), (.020 + dx, end, w * 1.15)]
        m.loft([[(x - s, -.034 - .006 * (i % 2), z), (x + s, -.036, z + .006), (x + s, -.030, z + .006), (x - s, -.028 - .006 * (i % 2), z)] for i, (x, z, s) in enumerate(rows)],
               lambda i, j: CLOTH if i == 1 else RED)
    # the shank: a flat bar that widens into the plate
    m.loft([[(-w, -t, z), (w, -t, z), (w, t, z), (-w, t, z)] for z, w, t in ((.36, .013, .010), (.47, .012, .009), (.58, .018, .007), (.655, .050, .006), (.69, .086, .005))], lambda i, j: IRON)
    # the plate: a shoulder, four bars with three slots between, and a ground toe that is still warm
    half = lambda z: .108 + (z - .68) * .11
    T = .0055
    def plate(z0, z1, a0, b0, a1, b1, paint):
        m.loft([[(a, -T, z), (b, -T, z), (b, T, z), (a, T, z)] for z, a, b in ((z0, a0, b0), (z1, a1, b1))], paint)
    side = lambda i, j: BRIGHT if j in (1, 3) else SOOT
    m.loft([[(-w, -T, z), (w, -T, z), (w, T, z), (-w, T, z)] for z, w in ((.655, .060), (.680, .100), (.735, half(.735)))], side)
    for k in range(4):
        cut = lambda z: [-half(z) + 2 * half(z) * u for u in ((k + (.17 if k else 0)) / 4, (k + 1 - (.17 if k < 3 else 0)) / 4)]
        plate(.735, .945, *cut(.735), *cut(.945), (lambda i, j, k=k: BRIGHT if (j == 3 and k == 0) or (j == 1 and k == 3) else IRON if j in (1, 3) else SOOT))
    m.loft([[(-w, -t, z), (w, -t, z), (w, t, z), (-w, t, z)] for z, w, t in ((.945, half(.945), T), (1.000, half(1.0), T), (1.022, half(1.02), T), (1.045, half(1.03) - .010, .0012))],
           lambda i, j: (BRIGHT if j in (1, 3) else SOOT) if i == 0 else (IRON if i == 1 else EMBER))
    # it lies a little below the handle, as a flipper does
    for v in bm.verts:
        z = v.co.z
        v.co.y = .055 * min(1, max(0, (z - .42) / .22)) - .11 * max(0, z - .66) - v.co.y
    kit.finish(bm, kinds)


def longsword():
    bm, kinds = bmesh.new(), []
    m = kit.Maker(bm, kinds)
    # a wheel pommel, gold rimmed, with a boss on each face
    disc = lambda r, y: [(math.cos(2 * math.pi * k / 14) * r, y, .046 + math.sin(2 * math.pi * k / 14) * r) for k in range(14)]
    m.loft([disc(r, y) for y, r in ((-.024, .012), (-.021, .024), (-.015, .027), (-.015, .037), (-.009, .044), (.009, .044), (.015, .037), (.015, .027), (.021, .024), (.024, .012))],
           lambda i, j: BLACK if i in (0, 1, 7, 8) else GOLD)
    # the grip: black hide, wound with wire, waisted
    n = 13
    m.round([(.084 + .256 * k / n, (.0165 if k % 2 else .0195) + .0025 * math.sin(math.pi * k / n)) for k in range(n + 1)], HIDE, 8, .85)
    for z in (.092, .212, .332):
        m.round([(z - .006, .019), (z - .003, .0245), (z + .003, .0245), (z + .006, .019)], GOLD, 8, .85)
    # the guard: two wings that sweep up toward the blade and end in a feathered point
    for s in (-1, 1):
        rows = [(0, .362, .021, .017), (.050, .358, .017, .015), (.105, .368, .015, .012), (.150, .390, .014, .010), (.180, .418, .009, .007), (.194, .446, .002, .002)]
        m.loft([[(s * x, -t, z), (s * x, 0, z - h), (s * x, t, z), (s * x, 0, z + h)] for x, z, h, t in rows], lambda i, j: FLAT if j in (0, 1) else BLACK)
        for x, z, l in ((.098, .357, .034), (.134, .372, .030)):
            m.loft([[(s * (x - .012), -.005, z), (s * (x + .012), -.005, z + .006), (s * (x + .012), .005, z + .006), (s * (x - .012), .005, z)],
                    [(s * (x + .014), -.001, z - l), (s * (x + .018), -.001, z - l + .003), (s * (x + .018), .001, z - l + .003), (s * (x + .014), .001, z - l)]], lambda i, j: BLACK)
    # the captain's badge on both faces: a gold lozenge
    for s in (-1, 1):
        loz = lambda r, y: [(r * .72, s * y, .364), (0, s * y, .364 + r), (-r * .72, s * y, .364), (0, s * y, .364 - r)]
        m.loft([loz(.040, .010), loz(.040, .019), loz(.026, .024), loz(.024, .020)], lambda i, j: GOLD)
    # the blade: black flats, a bright ground edge, a sunk fuller with worn gold letters
    rows = [(.372, .029, .0085), (.500, .028, .0085), (.512, .040, .0085), (.60, .0385, .0085), (.66, .038, .0083), (.68, .038, .0083), (.74, .037, .008), (.76, .037, .008), (.83, .036, .0078), (.85, .036, .0078),
            (.93, .035, .0075), (1.16, .032, .0068), (1.36, .028, .0056), (1.455, .019, .004), (1.52, .002, .001)]
    def cut(z, w, t):
        f, e = .0065 if z < .95 else .0065 * max(.05, (1.3 - z) / .35), w * .74
        half = [(-w, 0), (-e, -t), (-f, -t), (0, -t * .55), (f, -t), (e, -t)]
        return [(x, y, z) for x, y in half + [(-x, -y) for x, y in half]]
    lettered = (3, 5, 7, 9)
    def paint(i, j):
        k = j % 6
        if k in (0, 5):
            return FLAT if i < 2 else BRIGHT
        if k in (2, 3):
            return GOLD if i in lettered else kit.DARK
        return BLACK
    m.loft([cut(*r) for r in rows], paint)
    # the parrying lugs at the foot of the edge
    for s in (-1, 1):
        m.loft([[(s * .022, -.007, .478), (s * .022, .007, .478), (s * .022, .007, .520), (s * .022, -.007, .520)],
                [(s * .050, -.005, .496), (s * .050, .005, .496), (s * .050, .005, .522), (s * .050, -.005, .522)],
                [(s * .074, -.001, .536), (s * .074, .001, .536), (s * .074, .001, .540), (s * .074, -.001, .540)]], lambda i, j: FLAT)
    kit.finish(bm, kinds)


{"flipper": flipper, "longsword": longsword}[which]()
kit.export(which.upper())
