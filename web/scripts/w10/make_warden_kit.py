"""Models the threshold of Bram's ground (the shrine clearing in the Giant Forest) and exports one glTF file.
Own work, licence "project".

Run:  blender --background --python web/scripts/w10/make_warden_kit.py -- web/public/models

  over_prop_warden_a.glb   door, claw, post  and what glows in each: door_sap, claw_sap, post_lit

Contract (world/warden-door.ts): metres, +Y up and +Z towards whoever is walking in, everything rooted runs on below the ground, so the
whole kit stands DEEP above its origin and the game sinks it by as much. No textures: COLOR_0 is the paint. Deterministic. Shares its brush (class Part) with the
Warband's kit next door.
"""
import bpy, math, os, random, sys
from mathutils import Matrix, Vector

here = os.path.dirname(os.path.abspath(__file__))
src = open(os.path.join(here, "make_warband_kit.py")).read()
exec(src[src.index("import bpy"):src.index("objs = []")])  # the empty scene, the palette and the brush
rnd = random.Random(2020)
BARK, BARK2, DUSK = (0.125, 0.082, 0.06), (0.175, 0.12, 0.078), (0.11, 0.09, 0.13)
MOSSY, SAP, STEEL = (0.13, 0.17, 0.055), (1.0, 0.3, 0.035), (0.17, 0.165, 0.18)


def root(p, pts, r0, r1, c, sides=6):
    """One limb through points: a tube with shared rings, so it bends without gaps; moss along its upper side."""
    pts = [Vector(q) for q in pts]
    rings = []
    for i, q in enumerate(pts):
        d = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
        s = d.cross(Vector((0.13, 0.9, 0.21))).normalized()
        t = d.cross(s)
        r = r0 + (r1 - r0) * i / (len(pts) - 1)
        rings.append([p.bm.verts.new(q + (s * math.cos(a) + t * math.sin(a)) * r * (1 + 0.16 * math.sin(a * 3 + i * 1.3)))
                      for a in (k * math.tau / sides for k in range(sides))])
    for a, b in zip(rings, rings[1:]):
        for k in range(sides):
            f = p.bm.faces.new((a[k], a[(k + 1) % sides], b[(k + 1) % sides], b[k]))
            f.normal_update()
            p.paint([f], MOSSY if abs(f.normal.z) > 0.55 and rnd.random() < 0.75 else c, worn=0.28, low=0.55)


def bez(a, b, c, d, n):
    a, b, c, d = map(Vector, (a, b, c, d))
    return [a * (1 - t) ** 3 + b * 3 * t * (1 - t) ** 2 + c * 3 * t * t * (1 - t) + d * t ** 3 for t in (i / n for i in range(n + 1))]


def axe(p, at_, yaw, tilt, s=1.0):
    """A felling axe bitten into wood at a point, its haft sticking out at whoever swung it."""
    m = at(Vector(at_)) @ rot(yaw, 4, "Z") @ rot(tilt, 4, "X")
    p.box(m @ at((0, -0.02, 0)), (0.045 * s, 0.3 * s, 0.2 * s), STEEL)
    p.rod(m @ Vector((0, -0.12 * s, 0.12 * s)), m @ Vector((0, -0.2 * s, -0.78 * s)), 0.026 * s, PALE, sides=4)


objs = []

# ---- door: two old roots have come up out of the ground, one each side of the path, and closed over it. 3.6 m to each foot.
p, g = Part(), Part()
F = 3.6
for u in (-1, 1):
    k = 1 if u < 0 else 0.86
    main = bez((u * F, 0.1, -0.5), (u * (F + 0.9), 0.1, 2.4), (u * (F - 0.2), 0, 5.75 * k), (u * -1.5, -0.16 * u, 4.95), 8)
    root(p, main, 0.62, 0.17, BARK, 7)
    root(p, bez((u * (F + 0.95), -0.25, -0.4), (u * (F + 0.2), -0.75, 1.9), (u * (F + 0.95), 0.45, 3.5), (u * 0.2, 0.2 * u, 5.0), 7), 0.3, 0.09, BARK2, 4)
    root(p, bez((u * (F + 0.2), 0.95, -0.4), (u * (F + 1.1), 0.1, 1.7), (u * (F - 0.55), -0.65, 2.9), (u * (F - 1.1), -0.1, 4.6 * k), 6), 0.24, 0.07, DUSK, 4)
    for i, (a, l) in enumerate(((0.35, 1.7), (1.35, 1.5), (-0.85, 1.25))):   # toes, away from the path
        q = Vector((u * F, 0.1, 0.62))
        e = q + Vector((u * math.cos(a) * l, -math.sin(a) * l, -0.95))
        root(p, bez(q, q + (e - q) * 0.35 + Vector((0, 0, 0.16)), q + (e - q) * 0.75 + Vector((0, 0, 0.22)), e, 3), 0.32, 0.1, BARK, 4)
    # what splits the bark: sap, in broken seams up the side that faces the path
    for i0, i1, off in ((0.7, 2.6, -0.1), (2.3, 4.4, 0.12), (4.1, 5.6, -0.06), (5.4, 6.8, 0.05)):
        run = []
        for j in range(4):
            t = i0 + (i1 - i0) * j / 3
            i = int(t)
            r = 0.62 + (0.17 - 0.62) * t / 8
            q = main[i].lerp(main[i + 1], t - i)
            inward = Vector((-u * (0.55 if t < 4 else 0.1), -0.84, -0.5 if t > 4 else 0)).normalized()
            run.append(q + inward * r * 0.97 + Vector((off * math.sin(j * 2.2) * 0.8, 0, 0)))
        for j, (r1, r2) in enumerate(((0.008, 0.05), (0.05, 0.042), (0.042, 0.006))):
            g.rod(run[j], run[j + 1], r1, SAP, r2, 3, caps=False)
    # the axes of the ones who came to clear it, taken in by the wood
    axe(p, (u * (F + 0.02), -0.6, 1.28), u * 0.3, 0.25)
    axe(p, (u * (F + 0.2), -0.52, 2.12), u * -0.45, -0.1, 0.9)
# hanging rootlets where they cross
for i, x in enumerate((-1.5, -0.85, -0.2, 0.45, 1.1, 1.8)):
    z = 5.2 - 0.18 * abs(x)
    l = (0.8, 1.35, 0.65, 1.15, 0.7, 1.0)[i]
    p.rod((x, 0, z), (x + 0.07 * math.sin(i * 3), 0.05, z - l), 0.045, BARK2, 0.008, 3, caps=False)
objs += [p.done("door"), g.done("door_sap")]

# ---- claw: a root that has come up beyond the ring and bends in over it
p, g = Part(), Part()
c = bez((0, 0.4, -0.4), (0.1, 0.75, 1.5), (-0.05, 0.1, 2.9), (0.05, -1.35, 3.3), 6)
root(p, c, 0.34, 0.035, BARK, 6)
root(p, bez((0.5, 0.45, -0.3), (0.35, 0.8, 0.9), (0.15, 0.3, 1.7), (0.5, -0.55, 2.1), 4), 0.17, 0.03, DUSK, 5)
for i in (1, 2, 3):
    r = 0.34 + (0.035 - 0.34) * i / 6
    n = Vector((0, -1, 0.1 * i)).normalized()
    g.rod(c[i].lerp(c[i + 1], 0.1) + n * r, c[i].lerp(c[i + 1], 0.85) + n * r * 0.9, 0.036, SAP, 0.006, 4, caps=False)
objs += [p.done("claw"), g.done("claw_sap")]

# ---- post: where the wardens of the wood used to watch the road from. The last safe ground: a log to sit on, a light, a stump.
p, g = Part(), Part()
root(p, [(-1.35, 0, 0.3), (-0.6, 0.04, 0.32), (0.3, 0, 0.33), (1.3, -0.03, 0.3)], 0.33, 0.27, BARK2, 8)
for x, r in ((-1.36, 0.3), (1.31, 0.25)):
    p.rod((x, 0, 0.3), (x + (0.02 if x > 0 else -0.02), 0, 0.3), r, PALE, r * 0.92, 8)
p.box(at((-0.1, 0, 0.62)), (1.5, 0.36, 0.05), PALE)
# the stump, with three more axes nobody got back
s = Vector((2.35, -0.35, 0))
root(p, [s + Vector((0, 0, -0.2)), s + Vector((0, 0, 0.3)), s + Vector((0.02, 0, 0.72))], 0.62, 0.45, BARK, 8)
p.rod(s + Vector((0.02, 0, 0.7)), s + Vector((0.02, 0, 0.74)), 0.44, PALE, 0.42, 8)
for i in range(4):
    a = i * 1.55 + 0.4
    root(p, [s + Vector((math.cos(a) * 0.4, math.sin(a) * 0.4, 0.34)), s + Vector((math.cos(a) * 0.8, math.sin(a) * 0.8, 0.12)), s + Vector((math.cos(a) * 1.15, math.sin(a) * 1.15, -0.12))], 0.17, 0.05, BARK, 4)
for x, y, yaw in ((-0.12, -0.1, 0.5), (0.2, 0.08, -0.7), (0.0, 0.22, 2.5)):
    m = at(s + Vector((x, y, 0.79))) @ rot(yaw, 4, "Z") @ rot(0.55, 4, "X")
    p.box(m, (0.045, 0.2, 0.26), STEEL)
    p.rod(m @ Vector((0, 0.05, 0.08)), m @ Vector((0, 0.8, 0.12)), 0.026, PALE, sides=4)
# the warden's staff-post: his round shield, his cloak, his lantern still lit
p.pole([(-1.9, 0.35, -0.2), (-1.94, 0.33, 1.2), (-1.86, 0.35, 2.75)], 0.08, OAK, 6)
p.rod((-1.88, 0.36, 2.5), (-1.88, -0.35, 2.56), 0.035, OAK, sides=5)
p.rod((-1.9, 0.24, 1.62), (-1.9, 0.17, 1.6), 0.44, MOSSY, 0.42, 10)
p.rod((-1.9, 0.17, 1.6), (-1.9, 0.09, 1.59), 0.13, COPPER, 0.05, 6)
p.rod((-1.9, 0.18, 1.6), (-1.9, 0.165, 1.6), 0.45, COPPER, 0.44, 10)
p.rag((-1.9, 0.44, 2.4), 0.85, 1.75, (0.1, 0.13, 0.07), 3, 4, belly=-0.2)
L = Vector((-1.88, -0.3, 2.2))
p.rod(L + Vector((0, 0, 0.2)), L + Vector((0, 0, 0.36)), 0.012, IRON, sides=4)
p.rod(L + Vector((0, 0, 0.1)), L + Vector((0, 0, 0.21)), 0.16, COPPER, 0.03, 6)
p.rod(L + Vector((0, 0, -0.21)), L + Vector((0, 0, -0.17)), 0.15, COPPER, sides=6)
for i in range(4):
    a = i * math.pi / 2 + 0.78
    p.rod(L + Vector((math.cos(a) * 0.12, math.sin(a) * 0.12, -0.18)), L + Vector((math.cos(a) * 0.12, math.sin(a) * 0.12, 0.11)), 0.012, COPPER, sides=4)
g.rod(L + Vector((0, 0, -0.16)), L + Vector((0, 0, -0.04)), 0.05, (1.0, 0.55, 0.16), 0.085, 5)
g.rod(L + Vector((0, 0, -0.04)), L + Vector((0, 0, 0.1)), 0.085, (1.0, 0.55, 0.16), 0.005, 5)
objs += [p.done("post"), g.done("post_lit")]

DEEP = 0.63
for o in objs:
    o.data.transform(at((0, 0, DEEP)))

tris = {}
for o in objs:
    o.select_set(True)
    o.data.calc_loop_triangles()
    tris[o.name] = len(o.data.loop_triangles)
path = os.path.join(out_dir, "over_prop_warden_a.glb")
bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True, export_apply=True, export_yup=True,
                          export_vertex_color="NAME", export_vertex_color_name="Color", export_all_vertex_colors=False, export_materials="EXPORT", export_normals=True)
print("EXPORTED", sum(tris.values()), "tris", tris, os.path.getsize(path), "bytes")
