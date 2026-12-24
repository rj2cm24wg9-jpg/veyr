"""What a player forges at home: the Hearthforged Blade, the Riveted War Axe and the Ember-Tip Spear.

  blender --background --python web/scripts/home-arms/make_home_arms.py -- <stage.glb> blade|axe|spear

Homely work, and it shows: hammered copper over a coal-black heart, plates held by rivets one can count, a pair of smith's
tongs that never let go of the ember. Modelled here from nothing, with the maker and the baked brushwork of
worn-trinkets/make_smacko.py. All stand on y = 0 along +Y, flat in the x plane, the axe's edge toward +x. The small versions
for the Low tier are built in code (src/game/play/home-arms.ts).
"""
import bmesh, math, os, sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "worn-trinkets"))
sys.dont_write_bytecode = True
import make_smacko as kit

kit.CHIPS = .67, .72  # newly made, not dug up

which = sys.argv[sys.argv.index("--") + 2]
COPPER, BRIGHT, SCALE = (.44, .17, .068), (.80, .42, .20), (.060, .042, .038)
IRON, IDARK, EDGE, STUD = (.195, .20, .215), (.085, .086, .095), (.56, .57, .58), (.52, .30, .085)
OAK, CHAR, HIDE, CORD = (.215, .115, .052), (.045, .034, .030), (.115, .050, .030), (.46, .34, .19)
EMBER, HOT, WHITE = (.62, .10, .012), (1.0, .30, .035), (1.0, .66, .22)


def stud(m, x, z, t, r, kind=STUD, both=True, h=.006):
    """A rivet's round head standing on a face at depth t."""
    for s in ((-1, 1) if both else (1,)):
        m.loft([[(x + math.cos(math.pi * k / 3) * q, s * y, z + math.sin(math.pi * k / 3) * q) for k in range(6)] for y, q in ((t - .003, r), (t + h * .5, r * .92), (t + h, r * .45))], lambda i, j: kind)


def flat(x0, x1, z, t, edge=0):
    """A flat bar's section across the x plane, its corners drawn in by `edge`."""
    return [(x0, -t + edge, z), (x0 + edge, -t, z), (x1 - edge, -t, z), (x1, -t + edge, z), (x1, t - edge, z), (x1 - edge, t, z), (x0 + edge, t, z), (x0, t - edge, z)]


def blade():
    bm, kinds = bmesh.new(), []
    m = kit.Maker(bm, kinds)
    # a broad short-sword: a black heart of hearth scale between two hammered copper cheeks, waisted, then a leaf point
    prof = [(.205, .034), (.27, .031), (.36, .030), (.46, .033), (.56, .038), (.66, .043), (.76, .045), (.85, .042), (.93, .033), (1.00, .018), (1.045, .002)]
    rows = []
    for i, (z, w) in enumerate(prof):
        t = .0115 * (1 - .55 * i / len(prof)) if i < len(prof) - 1 else .001
        dent = .0022 * (1 if i % 2 else -1) if i < len(prof) - 2 else 0
        w += dent
        rows.append([(-w, 0, z), (-w * .74, -t * .62, z), (-w * .26, -t, z), (w * .26, -t, z), (w * .74, -t * .62, z), (w, 0, z), (w * .74, t * .62, z), (w * .26, t, z), (-w * .26, t, z), (-w * .74, t * .62, z)])
    m.loft(rows, lambda i, j: BRIGHT if j in (0, 4, 5, 9) else (SCALE if i < 8 else COPPER) if j in (2, 7) else COPPER)
    # a little hearth flame punched into the foot of the blade, both sides
    for s in (-1, 1):
        for dx, z0, h, w in ((0, .285, .075, .0085), (-.0085, .283, .045, .006), (.0085, .283, .050, .006)):
            m.loft([[(dx - ww, s * .0112, z), (dx, s * .0148, z), (dx + ww, s * .0112, z), (dx, s * .008, z)] for z, ww in ((z0, .002), (z0 + h * .32, w), (z0 + h, .0006))], lambda i, j: HOT)
    # the guard: one bar of iron, bent down at the ends, its rivets showing
    for s in (-1, 1):
        rows = [(0, .196, .017, .019), (.045, .194, .015, .016), (.085, .186, .013, .013), (.112, .170, .015, .015), (.122, .160, .006, .006)]
        m.loft([[(s * x, -t, z), (s * x, 0, z - h), (s * x, t, z), (s * x, 0, z + h)] for x, z, h, t in rows], lambda i, j: IRON if j in (2, 3) else IDARK)
        stud(m, s * .062, .191, .010, .0085, COPPER)
    m.loft([flat(-.040, .040, z, t, .005) for z, t in ((.176, .016), (.182, .021), (.208, .021), (.214, .015))], lambda i, j: COPPER if i == 1 else IDARK)
    # oak scales on a tang, pinned three times, and a copper cap
    m.round([(.034, .019), (.060, .0215), (.100, .0190), (.140, .0215), (.178, .0190)], OAK, 8, .78)
    for z in (.066, .104, .142):
        stud(m, 0, z, .0140, .0062, COPPER)
    m.round([(0, .010), (.006, .021), (.026, .025), (.038, .020)], COPPER, 8, .86)
    m.round([(-.0, .004, SCALE), (.004, .010)], SCALE, 6)
    kit.finish(bm, kinds)


def axe():
    bm, kinds = bmesh.new(), []
    m = kit.Maker(bm, kinds)
    m.round([(0, .016), (.010, .026), (.034, .027), (.052, .021), (.20, .0195), (.42, .0190), (.62, .0205), (.80, .0215)], OAK, 9, 1.22)
    # the grip: cord wound on, lashed at either end
    n = 11
    m.round([(.115 + .175 * k / n, .0205 if k % 2 else .0240) for k in range(n + 1)], HIDE, 9, 1.18)
    for z in (.108, .290):
        m.round([(z, .0215), (z + .003, .0258), (z + .011, .0258), (z + .014, .0215)], CORD, 9, 1.18)
    # two iron straps run down from the head, riveted through the haft
    for s in (-1, 1):
        m.loft([[(-.0135, s * .0225, z), (.0135, s * .0225, z), (.0135, s * .0300, z), (-.0135, s * .0300, z)] for z in (.400, .415, .600)], lambda i, j: IDARK)
    for z in (.432, .495, .558):
        stud(m, 0, z, .0300, .0088)
    # the eye, a block with a hammer poll behind
    m.loft([flat(-.036, .036, z, t, .008) for z, t in ((.596, .030), (.606, .036), (.748, .036), (.758, .029))], lambda i, j: IRON if i == 1 else IDARK)
    m.loft([[(x, -t, .677 - h), (x, t, .677 - h), (x, t, .677 + h), (x, -t, .677 + h)] for x, h, t in ((-.030, .040, .024), (-.074, .034, .021), (-.080, .042, .027), (-.112, .042, .027), (-.118, .036, .022))], lambda i, j: IDARK if i in (0, 3) else IRON)
    # the blade: a black plate, and a second bright one let over its edge and riveted to it
    F = (0, .2, .4, .6, .8, 1)
    def leaf(x, lo, hi, t, bulge):
        up = [(x + bulge * (1 - (2 * f - 1) ** 2), lo + (hi - lo) * f) for f in F]
        return [(a, -t, z) for a, z in up] + [(a, t, z) for a, z in up[::-1]]
    m.loft([leaf(*r) for r in ((.020, .612, .742, .027, 0), (.070, .606, .748, .016, .004), (.128, .574, .782, .0120, .014), (.170, .546, .806, .0105, .024))], lambda i, j: IDARK)
    m.loft([leaf(*r) for r in ((.142, .556, .796, .0150, .018), (.152, .548, .804, .0175, .020), (.196, .512, .832, .0145, .032), (.226, .486, .850, .0085, .042), (.248, .470, .860, .0008, .050))],
           lambda i, j: EDGE if i == 3 else IRON)
    for z, x in ((.580, .184), (.640, .196), (.704, .198), (.768, .188)):
        stud(m, x, z, .0150, .0092)
    for z in (.642, .712):
        stud(m, .096, z, .0140, .0080)
    # a spike of the haft stands out of the top, wedged with copper
    m.round([(.752, .020), (.790, .021), (.800, .012)], OAK, 8, 1.2)
    m.loft([flat(-.004, .004, z, t, .001) for z, t in ((.780, .024), (.806, .024))], lambda i, j: COPPER)
    kit.finish(bm, kinds)


def spear():
    bm, kinds = bmesh.new(), []
    m = kit.Maker(bm, kinds)
    # the shaft: ash pole, fire-hardened black toward the top
    m.round([(0, .003, IDARK), (.060, .016), (.075, .021, IRON), (.110, .021), (.118, .0180, OAK), (.60, .0190), (1.02, .0190, CHAR), (1.42, .0175)], OAK, 8, 1)
    n = 9
    for z0 in (.270,):
        m.round([(z0 + .17 * k / n, .0195 if k % 2 else .0230) for k in range(n + 1)], HIDE, 8, 1)
        for z in (z0 - .006, z0 + .164):
            m.round([(z, .0200), (z + .003, .0245), (z + .010, .0245), (z + .013, .0200)], CORD, 8, 1)
    # the socket
    m.round([(1.330, .0185), (1.336, .0245), (1.352, .0245), (1.360, .0205), (1.420, .0220), (1.436, .0280), (1.460, .0280), (1.470, .018)], IRON, 8, 1)
    stud(m, 0, 1.390, .0195, .0075)
    # a smith's tongs, their jaws shut on the ember for good
    for s in (-1, 1):
        arm = [(.006, 1.448, .0100, .013), (.026, 1.490, .0100, .012), (.047, 1.545, .0095, .011), (.052, 1.600, .0085, .010), (.043, 1.650, .0070, .009), (.036, 1.690, .0055, .007), (.040, 1.708, .002, .003)]
        m.loft([[(s * (x - w), -t, z), (s * (x + w), -t, z), (s * (x + w), t, z), (s * (x - w), t, z)] for x, z, w, t in arm], lambda i, j: IRON if i < 4 else IDARK)
        stud(m, s * .047, 1.552, .0095, .0068)
    # the head: iron at the root, then red, then hot, and near white where it bites
    rows = [(1.440, .016, .012), (1.500, .024, .013), (1.560, .035, .013), (1.610, .040, .012), (1.680, .035, .0105), (1.760, .025, .0085), (1.850, .013, .006), (1.930, .001, .001)]
    glow = [SCALE, SCALE, EMBER, EMBER, HOT, HOT, WHITE]
    m.loft([[(-w, 0, z), (0, -t, z), (w, 0, z), (0, t, z)] for z, w, t in rows], lambda i, j: glow[i])
    # cracks of heat run back down the ridge into the black
    for s in (-1, 1):
        m.loft([[(-w, s * d, z), (0, s * (d + .0025), z), (w, s * d, z), (0, s * (d - .004), z)] for z, w, d in ((1.465, .0008, .0128), (1.520, .0040, .0128), (1.575, .0055, .0128))], lambda i, j: HOT)
    kit.finish(bm, kinds)


{"blade": blade, "axe": axe, "spear": spear}[which]()
kit.export("HOME" + which.upper())
