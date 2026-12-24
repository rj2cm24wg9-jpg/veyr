"""What the Grave King leaves: his Soulbreaker Pickaxe, and the Crownbreaker Axe a smith makes of his marrow.

  blender --background --python web/scripts/king-arms/make_king_arms.py -- <stage.glb> soulbreaker|crownbreaker

"A pick with a priest's blessing on the haft. Grave iron splits under it." "Grave iron folded round the king's marrow. It
splits crowns, and what wears them." Modelled here from nothing, with the maker and the baked brushwork of
worn-trinkets/make_smacko.py. Both stand on y = 0 along +Y, flat in the x plane, the business end toward +x. The small
versions for the Low tier are built in code (src/game/play/king-arms.ts).
"""
import bmesh, math, os, sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "worn-trinkets"))
sys.dont_write_bytecode = True
import make_smacko as kit

which = sys.argv[sys.argv.index("--") + 2]
STEEL, BRIGHT, GRAVE, GDARK = (.30, .32, .34), (.62, .63, .62), (.135, .20, .165), (.070, .105, .088)
ASH, HIDE, BONE, GOLD = (.17, .095, .05), (.075, .036, .028), (.60, .50, .35), (.55, .32, .075)
LINEN, INK, WAX, AMBER, MARROW = (.62, .55, .42), (.10, .07, .06), (.36, .025, .02), (.85, .36, .05), (.27, .014, .016)


def disc(m, x, z, rows, kinds, n=10):
    """A round boss through the x plane: (y, radius) from one face to the other."""
    m.loft([[(x + math.cos(2 * math.pi * k / n) * r, y, z + math.sin(2 * math.pi * k / n) * r) for k in range(n)] for y, r in rows], lambda i, j: kinds[i])


def horn(m, rows, paint):
    """A bar of diamond section that runs along x: (x, height, half height, half thickness)."""
    m.loft([[(x, -t, z), (x, 0, z - h), (x, t, z), (x, 0, z + h)] for x, z, h, t in rows], paint)


def soulbreaker():
    bm, kinds = bmesh.new(), []
    m = kit.Maker(bm, kinds)
    m.round([(0, .010, GOLD), (.008, .022), (.036, .024), (.044, .019, ASH), (.12, .0225), (.24, .019), (.44, .0185), (.68, .021)], ASH, 9, 1.18)
    m.round([(.150, .0205), (.156, .0245), (.166, .0245), (.172, .0205)], GOLD, 9, 1.18)
    # the blessing: linen wound round the haft and inked, sealed with wax, its ends left hanging
    for k in range(5):
        z, lean = .395 + k * .030, .010
        m.loft([[(math.cos(a) * r, math.sin(a) * r * 1.18, zz + math.cos(a) * lean) for a in (2 * math.pi * j / 9 for j in range(9))] for zz, r in ((z, .0205), (z + .004, .0245), (z + .023, .0245), (z + .027, .0205))],
               lambda i, j, k=k: INK if i == 1 and (j + 2 * k) % 4 == 0 else LINEN)
    for s in (-1, 1):
        rows = [(.010, .470, .013), (.022, .425, .015), (.030, .375, .015), (.034, .325, .015), (.045, .285, .016)]
        rows = rows if s < 0 else [(x * -.8, z + .025, w) for x, z, w in rows]
        m.loft([[(x - w, s * (.029 + .004 * (i % 2)), z), (x + w, s * (.031 + .004 * (i % 2)), z + .004), (x + w, s * (.034 + .004 * (i % 2)), z + .004), (x - w, s * (.032 + .004 * (i % 2)), z)] for i, (x, z, w) in enumerate(rows)],
               lambda i, j: INK if i == 2 and j in (0, 2) else LINEN)
        disc(m, 0, .472, [(s * .022, .010), (s * .030, .019), (s * .035, .017), (s * .036, .009)], [WAX, WAX, WAX])
    # the eye of the head: grave iron, split and hooped with gold, an amber light set in each cheek
    m.loft([[(-w, -t, z), (w, -t, z), (w, t, z), (-w, t, z)] for z, w, t in ((.655, .026, .026), (.675, .040, .033), (.800, .040, .033), (.822, .024, .024))], lambda i, j: GRAVE if i == 1 else GDARK)
    for s in (-1, 1):
        disc(m, 0, .738, [(s * .030, .031), (s * .040, .031), (s * .043, .024), (s * .040, .021)], [GOLD, GOLD, GOLD])
        disc(m, 0, .738, [(s * .034, .021), (s * .042, .018), (s * .047, .009)], [AMBER, AMBER], 8)
    # the head: one long beak and one chisel, bright where they bite
    side = lambda n: lambda i, j: BRIGHT if i >= n else STEEL if j in (0, 3) else (.20, .215, .235)
    horn(m, [(.030, .740, .036, .026), (.105, .748, .031, .021), (.185, .736, .025, .016), (.255, .704, .018, .011), (.310, .658, .011, .007), (.345, .612, .002, .002)], side(3))
    horn(m, [(-.030, .740, .036, .026), (-.095, .748, .030, .020), (-.150, .742, .030, .013), (-.200, .728, .038, .007), (-.226, .718, .046, .0012)], side(3))
    for x, z in ((.062, .744), (-.060, .744)):
        m.loft([[(x + d, -t, z), (x + d, 0, z - h), (x + d, t, z), (x + d, 0, z + h)] for d, h, t in ((-.008, .037, .027), (.008, .037, .027))], lambda i, j: GOLD)
    kit.finish(bm, kinds)


def crownbreaker():
    bm, kinds = bmesh.new(), []
    m = kit.Maker(bm, kinds)
    # the haft: the king's own thigh, knuckled at the foot, bound in hide and shod in grave iron
    for s in (-1, 1):
        m.loft([[(s * .017 + math.cos(k * math.pi / 4) * r, math.sin(k * math.pi / 4) * r * 1.05, z) for k in range(8)] for z, r in ((0, .008), (.008, .020), (.028, .025), (.050, .021), (.066, .012))], lambda i, j: BONE)
    m.round([(.040, .021), (.072, .0175), (.13, .0165), (.40, .017), (.47, .020), (.50, .024)], BONE, 9, 1.12)
    n = 9
    m.round([(.145 + .20 * k / n, .0185 if k % 2 else .0225) for k in range(n + 1)], HIDE, 9, 1.12)
    m.round([(.486, .021), (.496, .029), (.520, .029), (.535, .023), (.66, .023), (.90, .024), (.915, .029), (.930, .020), (.985, .002)], GDARK, 8, 1.1)
    # the blade: a bearded sweep of grave iron, folded in leaves, the marrow showing dark red where it was closed over
    F = (0, .2, .4, .6, .8, 1)
    def leaf(x, lo, hi, t, bulge):
        up = [(x + bulge * (1 - (2 * f - 1) ** 2), lo + (hi - lo) * f) for f in F]
        return [(a, -t, z) for a, z in up] + [(a, t, z) for a, z in up[::-1]]
    rows = [(.015, .690, .850, .030, 0), (.055, .690, .850, .026, .002), (.066, .692, .846, .017, .004), (.120, .668, .866, .015, .012), (.128, .664, .870, .0115, .014), (.185, .600, .905, .0095, .030), (.222, .552, .930, .0075, .046), (.246, .528, .944, .0008, .058)]
    def paint(i, j):
        k = j if j < 5 else 10 - j
        if i == 6:
            return BRIGHT
        if i in (1, 3):
            return GDARK
        return GRAVE if k != 2 or i != 4 else GDARK
    m.loft([leaf(*r) for r in rows], paint)
    # the marrow: a branching seam that runs from the eye toward the edge, standing just proud of the iron on both cheeks
    for s in (-1, 1):
        for path in ([(.060, .770, .007), (.108, .786, .009), (.150, .768, .008), (.198, .792, .006), (.246, .780, .001)],
                     [(.112, .783, .006), (.146, .816, .006), (.186, .842, .004), (.224, .868, .001)],
                     [(.150, .768, .006), (.172, .728, .006), (.206, .700, .005), (.236, .652, .001)],
                     [(.172, .728, .004), (.180, .690, .004), (.200, .652, .001)]):
            depth = lambda x: .0165 if x < .128 else .0125 - (x - .128) * .045
            m.loft([[(x, s * (depth(x) - .004), z - w), (x, s * (depth(x) + .0025), z), (x, s * (depth(x) - .004), z + w)] for x, z, w in path], lambda i, j: MARROW)
    # behind it, a hooked beak
    horn(m, [(-.015, .770, .050, .028), (-.075, .776, .034, .020), (-.130, .758, .020, .012), (-.172, .716, .002, .002)], lambda i, j: BRIGHT if i == 2 else GRAVE)
    # and round the eye a king's crown, hammered on and split: five points up, one snapped short
    N = 12
    rad = lambda a, r: (math.cos(a) * r * 1.05, math.sin(a) * r)
    V = [[m.bm.verts.new((*rad(2 * math.pi * k / N, r), z)) for r, z in ((.040, .846), (.047, .842), (.050, .884), (.043, .884))] for k in range(N)]
    for k in range(N):
        for j in range(4):
            m.face([V[k][j], V[(k + 1) % N][j], V[(k + 1) % N][(j + 1) % 4], V[k][(j + 1) % 4]], GOLD)
    for k in range(6):
        a, tall = math.pi * k / 3 + .26, .012 if k == 4 else .048
        c = rad(a, .0465)
        t = (-math.sin(a), math.cos(a))
        out = rad(a, .0035)
        base = [(c[0] + t[0] * u + out[0] * v, c[1] + t[1] * u + out[1] * v, .880) for u, v in ((-.020, -1), (.020, -1), (.020, 1), (-.020, 1))]
        top = [(c[0] * 1.10 + t[0] * u * (.6 if k == 4 else 1) + out[0] * v, c[1] * 1.10 + t[1] * u + out[1] * v, .880 + tall) for u, v in ((-.002, -.6), (.002, -.6), (.002, .6), (-.002, .6))]
        m.loft([base, top], lambda i, j: GOLD)
    for s in (-1, 1):
        disc(m, .030, .770, [(s * .024, .021), (s * .034, .019), (s * .038, .010)], [GOLD, MARROW], 8)
    kit.finish(bm, kinds)


{"soulbreaker": soulbreaker, "crownbreaker": crownbreaker}[which]()
kit.export(which.upper())
