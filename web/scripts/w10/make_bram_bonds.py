"""Models the roots that hold Bram until he wakes, and lie open in flower round him once he is beaten. Own work, licence "project".

Run:  blender --background --python web/scripts/w10/make_bram_bonds.py -- web/public/models [preview.png]

  over_prop_bram_bonds_a.glb   one mesh, "bonds": as built, five roots wound about a man of 2.1 m with their flowers shut to nothing

Contract (play/bosses/bram-bonds.ts): metres, +Y up, he stands on the origin, UP above the lowest of the roots. COLOR_0 is the paint; the first
texture coordinate says what glows (1 sap, 0.5 flower, 0 bark). Two shapes to go to: 0 "open", torn off him and flung out along the ground,
and 1 "bloom", the flowers out, to be used on top of "open". Deterministic. Shares its brush with the rest of the kit (make_warden_kit.py).
"""
import bpy, bmesh, math, os, random, sys
from mathutils import Vector

here = os.path.dirname(os.path.abspath(__file__))
args = sys.argv[sys.argv.index("--") + 1:]
out_dir = os.path.abspath(args[0])
bpy.ops.wm.read_factory_settings(use_empty=True)
rnd = random.Random(1914)
BARK, BARK2, DUSK, MOSS = (0.125, 0.082, 0.06), (0.175, 0.12, 0.078), (0.11, 0.09, 0.13), (0.13, 0.17, 0.055)
SAP, PETAL, HEART = (1.0, 0.3, 0.035), (0.78, 0.7, 0.52), (0.95, 0.5, 0.09)

pos, opened, bloomed, faces, paint = [], [], [], [], []


def vert(p, o, b=None):
    pos.append(tuple(p)); opened.append(tuple(o)); bloomed.append(tuple(b if b is not None else p))
    return len(pos) - 1


def polar(r, a, z):
    return Vector((r * math.cos(a), r * math.sin(a), z))


def smooth(k):
    k = max(0.0, min(1.0, k))
    return k * k * (3 - 2 * k)


# (where it comes up, which way round it winds, how far, how high its end is, how thick)
ROOTS = [(0.3, 1, 3.9, 1.42, 0.16), (1.65, -1, 3.7, 1.1, 0.15), (2.8, 1, 3.6, 0.8, 0.16), (4.05, -1, 3.9, 1.5, 0.16), (5.3, 1, 3.5, 1.24, 0.14)]
N, SIDES = 11, 5
for i, (a0, way, wind, top, thick) in enumerate(ROOTS):
    def bound(s):
        # up out of the ground beside him, in against him, and round
        r = 1.45 - 0.55 * smooth(s * 2.2) + 0.05 * math.sin(s * 9 + i)
        return polar(r, a0 + way * wind * smooth(s * 1.08) * s, -0.35 + (top + 0.35) * math.sin(min(1, s * 1.25) * math.pi / 2) + 0.05 * math.sin(s * 12 + i * 2))

    def flung(s):
        # out along the ground, lifted a little at the crown and curling at the tip
        r = 1.35 + 1.55 * s
        return polar(r, a0 + way * (0.16 * math.sin(s * 5 + i) + 0.55 * s * s), -0.32 + 0.52 * math.sin(math.pi * min(1, 0.18 + s * 0.8)) - 0.12 * s)

    def frames(f):
        c = [f(k / N) for k in range(N + 1)]
        out = []
        for k in range(N + 1):
            d = (c[min(k + 1, N)] - c[max(k - 1, 0)]).normalized()
            up = Vector((0, 0, 1)) if abs(d.z) < 0.9 else Vector((c[k].x, c[k].y, 0)).normalized()
            side = d.cross(up).normalized()
            out.append((c[k], side, side.cross(d).normalized()))
        return out
    A, B = frames(bound), frames(flung)
    # as bound, the seam looks outward; flung open, upward
    rings, crest = [], []
    for k in range(N + 1):
        t = thick * (1 - 0.8 * (k / N) ** 1.4)
        ring = []
        for j in range(SIDES):
            w = j * math.tau / SIDES
            wob = t * (1 + 0.16 * math.sin(w * 3 + k * 1.3))
            pq = []
            for (c, sd, up), turn in ((A[k], math.atan2(Vector((A[k][0].x, A[k][0].y, 0)).normalized().dot(A[k][1]), Vector((A[k][0].x, A[k][0].y, 0)).normalized().dot(A[k][2]))), (B[k], 0)):
                pq.append(c + (sd * math.sin(w + turn) + up * math.cos(w + turn)) * wob)
            ring.append(vert(pq[0], pq[1], pq[0]))
        rings.append(ring)
        crest.append((Vector(pos[ring[0]]), Vector(opened[ring[0]]), t))
    base = (BARK, BARK2, DUSK, BARK, BARK2)[i]
    for k in range(N):
        for j in range(SIDES):
            q = (rings[k][j], rings[k][(j + 1) % SIDES], rings[k + 1][(j + 1) % SIDES], rings[k + 1][j])
            faces.append(q)
            c = MOSS if j in (0, SIDES - 1) and rnd.random() < 0.5 else base
            w = (0.8 + 0.4 * rnd.random()) * (0.75 + 0.35 * k / N)
            paint.append((tuple(x * w for x in c), 0.0))
    # sap along the crest, in broken seams
    for k0, k1 in ((1, 4), (4, 7), (7, 10)):
        run = []
        for k in range(k0, k1 + 1):
            p0, o0, t = crest[k]
            wide = 0.2 * t + 0.014 if k0 < k < k1 else 0.004
            ac, asd = A[k][0], A[k][1]
            n = (p0 - ac).normalized()
            along = (crest[min(k + 1, N)][0] - crest[max(k - 1, 0)][0]).normalized()
            s1 = n.cross(along).normalized()
            n2 = (o0 - B[k][0]).normalized()
            along2 = (crest[min(k + 1, N)][1] - crest[max(k - 1, 0)][1]).normalized()
            s2 = n2.cross(along2).normalized()
            run.append([vert(p0 + n * 0.014 + s1 * u * wide, o0 + n2 * 0.014 + s2 * u * wide) for u in (-1, 1)])
        for m, n3 in zip(run, run[1:]):
            faces.append((m[0], m[1], n3[1], n3[0])); paint.append((SAP, 1.0))
    # flowers, shut to a point on the bark
    for k, off in ((1, 0.12), (2, -0.14), (3, 0.1), (4, -0.1), (6, 0.12), (8, -0.05), (10, 0.06)):
        p0, o0, _ = crest[k]
        sd = B[k][1]
        size = (0.2 + 0.1 * rnd.random()) * (1.15 if k < 5 else 0.85)
        lean = (sd * off * 2.2 + Vector((0, 0, 1))).normalized()
        e1 = lean.cross(Vector((1, 0.3, 0))).normalized()
        e2 = lean.cross(e1)
        at = o0 + sd * off
        spin = rnd.random() * 6
        # (what "bloom" adds is measured from the shut flower as built, and lands on it as flung)
        def v(o): return vert(p0, at, p0 + (o - at))
        heart = v(at + lean * 0.05)
        for j in range(5):
            w = spin + j * math.tau / 5
            out = lambda u, l, up: at + (e1 * math.cos(w + u) + e2 * math.sin(w + u)) * size * l + lean * size * up
            l, r, tip = v(out(-0.42, 0.62, 0.42)), v(out(0.42, 0.62, 0.42)), v(out(0, 1.1, 0.5))
            faces.append((heart, l, tip)); paint.append((tuple(x * 0.8 for x in PETAL), 0.5))
            faces.append((heart, tip, r)); paint.append((PETAL, 0.5))
        c = [v(at + (e1 * math.cos(j * 2.1) + e2 * math.sin(j * 2.1)) * size * 0.24 + lean * size * 0.3) for j in range(3)] + [v(at + lean * size * 0.62)]
        for j in range(3):
            faces.append((c[j], c[(j + 1) % 3], c[3])); paint.append((HEART, 0.5))

UP = 0.46  # stood on its lowest point, as every model is; the game sinks it by as much (bram-bonds.ts)
for to in (pos, opened, bloomed):
    to[:] = [(x, y, z + UP) for x, y, z in to]

me = bpy.data.meshes.new("bonds")
me.from_pydata(pos, [], faces)
col = me.color_attributes.new("Color", "FLOAT_COLOR", "CORNER")
uv = me.uv_layers.new(name="UVMap")
for poly, (c, glow) in zip(me.polygons, paint):
    for li in poly.loop_indices:
        col.data[li].color = (*c, 1)
        uv.data[li].uv = (glow, 0.0)
mat = bpy.data.materials.new("paint")
mat.use_nodes = True
mat.use_backface_culling = False
me.materials.append(mat)
ob = bpy.data.objects.new("bonds", me)
bpy.context.scene.collection.objects.link(ob)
bpy.context.view_layer.objects.active = ob
ob.select_set(True)
ob.shape_key_add(name="Basis")
for name, to in (("open", opened), ("bloom", bloomed)):
    key = ob.shape_key_add(name=name, from_mix=False)
    for n, p in enumerate(to):
        key.data[n].co = p
me.calc_loop_triangles()
path = os.path.join(out_dir, "over_prop_bram_bonds_a.glb")
bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True, export_apply=False, export_yup=True, export_morph=True, export_morph_normal=True, export_animations=False,
                          export_vertex_color="NAME", export_vertex_color_name="Color", export_all_vertex_colors=False, export_materials="EXPORT", export_normals=True, export_texcoords=True)
print("EXPORTED", len(me.loop_triangles), "tris", os.path.getsize(path), "bytes")
