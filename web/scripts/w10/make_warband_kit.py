"""Models the Warband's approach to the goblin stilt camp and exports one glTF file. Own work, licence "project".

Run:  blender --background --python web/scripts/w10/make_warband_kit.py -- web/public/models

  over_prop_warband_a.glb   mark, stakes, gate, standard, stand, bones  and the cloth of the first, third and fourth

Contract (world/warband-approach.ts): metres, +Y up and +Z towards whoever is walking in, origins at ground level (poles run
on below it, the game sinks nothing). No textures: COLOR_0 is the paint. Meshes ending in _cloth sway. Deterministic.
"""
import bpy, bmesh, math, os, random, sys
from mathutils import Matrix, Vector

out_dir = sys.argv[sys.argv.index("--") + 1] if "--" in sys.argv else "."
bpy.ops.wm.read_factory_settings(use_empty=True)
rnd = random.Random(1010)

# Painted Dusk: bone, soot, copper, moss, and one red ochre that only the Warband uses
OAK, PALE, SOOT, IRON = (0.115, 0.07, 0.043), (0.42, 0.27, 0.13), (0.035, 0.03, 0.036), (0.075, 0.07, 0.085)
BONE, OCHRE, ROPE, COPPER, HIDE = (0.56, 0.47, 0.34), (0.34, 0.045, 0.022), (0.24, 0.17, 0.09), (0.42, 0.18, 0.07), (0.15, 0.085, 0.05)
MOSS = (0.1, 0.13, 0.05)
PAINT = bpy.data.materials.new("paint")
I = Matrix.Identity(4)
at, rot = Matrix.Translation, Matrix.Rotation


class Part:
    def __init__(self):
        self.bm = bmesh.new()
        self.col = self.bm.loops.layers.float_color.new("Color")

    def paint(self, faces, c, worn=0.2, low=0.6):
        for f in faces:
            k = 1 + rnd.uniform(-worn, worn)
            for l in f.loops:
                h = low + (1 - low) * min(1.0, max(0.0, l.vert.co.z / 1.6))  # mud and soot climb from the ground
                l[self.col] = (c[0] * k * h, c[1] * k * h, c[2] * k * h, 1.0)

    def grab(self, verts, c, **kw):
        self.paint({f for v in verts for f in v.link_faces}, c, **kw)

    def box(self, m, size, c):
        self.grab(bmesh.ops.create_cube(self.bm, size=1, matrix=m @ Matrix.Diagonal((*size, 1)))["verts"], c)

    def rod(self, a, b, r, c, r2=None, sides=6, caps=None):
        a, b = Vector(a), Vector(b)
        caps = sides > 5 if caps is None else caps  # the ends of anything thinner are never seen
        d = b - a
        t = at((a + b) / 2) @ d.to_track_quat("Z", "Y").to_matrix().to_4x4()
        self.grab(bmesh.ops.create_cone(self.bm, cap_ends=caps, segments=sides, radius1=r, radius2=r if r2 is None else r2, depth=d.length, matrix=t)["verts"], c)

    def pole(self, pts, r, c, sides=6, tip=None):
        """A crooked pole through points, tapering; `tip` colours a sharpened end."""
        n = len(pts) - 1
        for i in range(n):
            self.rod(pts[i], pts[i + 1], r * (1 - 0.35 * i / n), c, r * (1 - 0.35 * (i + 1) / n), sides, caps=i in (0, n - 1))
        if tip:
            a, b = Vector(pts[-2]), Vector(pts[-1])
            self.rod(b, b + (b - a).normalized() * r * 5, r * 0.66, tip, 0.004, sides)

    def lash(self, p, r, c=ROPE):
        x, y, z = p
        for i in range(3):
            self.rod((x, y, z - 0.06 + i * 0.055), (x + 0.01, y, z - 0.01 + i * 0.055), r, c, sides=6)

    def skull(self, m, s=1.0, horns=False):
        """A horned beast's skull looking down +(-Y): cranium, muzzle, jaw line, two sockets."""
        def ball(c, size, co, sub=1):
            t = m @ at(Vector(c) * s) @ Matrix.Diagonal((size[0] * s, size[1] * s, size[2] * s, 1))
            self.grab(bmesh.ops.create_icosphere(self.bm, subdivisions=sub, radius=1, matrix=t)["verts"], co, worn=0.1, low=0.9)
        ball((0, 0, 0), (0.17, 0.18, 0.16), BONE, 2 if s != 1 else 1)
        ball((0, -0.2, -0.09), (0.09, 0.17, 0.08), BONE)
        for u in (-1, 1):
            ball((u * 0.085, -0.135, 0.015), (0.05, 0.045, 0.05), SOOT)
            if horns:
                p = [m @ (Vector(q) * s) for q in ((u * 0.13, 0.02, 0.07), (u * 0.34, 0.04, 0.12), (u * 0.45, -0.03, 0.32), (u * 0.4, -0.1, 0.5))]
                for i in range(3):
                    self.rod(p[i], p[i + 1], (0.06, 0.045, 0.028)[i] * s, BONE, (0.045, 0.028, 0.005)[i] * s, 4, caps=False)

    def rag(self, top, w, h, c, cols=2, rows=4, yaw=0.0, belly=0.12, torn=0.35):
        """A hanging strip, both sides, with a torn hem."""
        x0, y0, z0 = top
        g = []
        for j in range(rows + 1):
            row = []
            for i in range(cols + 1):
                u, v = i / cols - 0.5, j / rows
                drop = h * v * (1 - (rnd.uniform(0, torn) if j == rows else 0))
                p = Vector((u * w * (1 - 0.18 * v), -belly * math.sin(v * 2.6) + 0.05 * math.sin(i * 2.1 + j), -drop))
                p.rotate(Matrix.Rotation(yaw, 3, "Z"))
                row.append(self.bm.verts.new(p + Vector((x0, y0, z0))))
            g.append(row)
        for j in range(rows):
            for i in range(cols):
                q = [g[j][i], g[j + 1][i], g[j + 1][i + 1], g[j][i + 1]]
                f = self.bm.faces.new(q)
                shade = 1.0 - 0.45 * (j / rows) + (0.12 if i % 2 else 0)
                self.paint([f], tuple(v * shade for v in c), worn=0.12, low=1.0)

    def done(self, name, normals=True):
        me = bpy.data.meshes.new(name)
        if normals:
            bmesh.ops.recalc_face_normals(self.bm, faces=self.bm.faces)
        self.bm.to_mesh(me)
        self.bm.free()
        ob = bpy.data.objects.new(name, me)
        me.materials.append(PAINT)
        bpy.context.scene.collection.objects.link(ob)
        return ob


objs = []

# ---- mark: the first warning, where the path leaves the main one. A dead man's finger-post with the wrong thing on it.
p, c = Part(), Part()
p.pole([(0, 0, 0), (0.05, 0, 1.0), (0.0, 0.02, 2.3)], 0.085, OAK)
p.box(at((0.3, -0.08, 1.55)) @ rot(0.09, 4, "Y"), (1.15, 0.05, 0.2), PALE)       # the old signboard
p.box(at((0.3, -0.115, 1.55)) @ rot(0.75, 4, "Y"), (0.62, 0.02, 0.075), OCHRE)   # crossed out
p.box(at((0.3, -0.115, 1.55)) @ rot(-0.6, 4, "Y"), (0.62, 0.02, 0.075), OCHRE)
p.skull(at((0, -0.04, 2.42)), 1.05)
p.lash((0.0, 0.02, 2.16), 0.1)
for i in range(4):
    a = i * 1.7
    p.rod((math.cos(a) * 0.3, math.sin(a) * 0.26, 0.04), (math.cos(a + 1) * 0.42, math.sin(a + 1) * 0.4, 0.06), 0.028, BONE, sides=5)
c.rag((-0.02, -0.1, 2.14), 0.3, 1.0, OCHRE)
objs += [p.done("mark"), c.done("mark_cloth")]

# ---- stakes: three sharpened poles driven in to point at whoever is coming, tips burnt hard
p = Part()
for i, (x, lean, h) in enumerate(((-0.62, -0.25, 1.5), (0.0, 0.05, 1.95), (0.6, 0.3, 1.65))):
    p.pole([(x, 0.35, 0), (x + lean * 0.4, 0.0, h * 0.5), (x + lean, -0.55, h)], 0.085, OAK, 5, SOOT)
p.rod((-0.95, 0.06, 0.62), (0.95, 0.02, 0.74), 0.05, HIDE, sides=5)
objs.append(p.done("stakes"))

# ---- gate: two crooked posts, 3.35 m either side of the path, a line of bones strung over it, a fire basket on each
p, c = Part(), Part()
W = 3.35
for u in (-1, 1):
    top = (u * (W - 0.35), 0, 4.7)
    p.pole([(u * W, 0, 0), (u * (W + 0.12), 0.04, 1.6), (u * (W - 0.05), 0, 3.2), top], 0.17, OAK, 6, SOOT)
    p.pole([(u * (W + 1.0), 0.5, 0), (u * (W + 0.1), 0.06, 2.3)], 0.09, OAK, 5)
    p.lash((u * (W + 0.07), 0.02, 2.25), 0.19)
    p.lash((u * (W - 0.08), 0, 3.4), 0.17)
    p.skull(at((u * (W - 0.06), -0.2, 3.35)) @ rot(u * 0.25, 4, "Z"), 1.75, True)
    # fire basket on an arm towards the walker
    b = Vector((u * W, -0.75, 1.75))
    p.rod((u * W, 0, 1.45), b, 0.045, IRON, sides=5)
    p.rod(b, b + Vector((0, 0, 0.3)), 0.16, IRON, 0.3, 8)
    p.rod(b + Vector((0, 0, 0.29)), b + Vector((0, 0, 0.34)), 0.26, COPPER, 0.2, 8)
    c.rag((u * (W + 0.02), -0.2, 2.95), 0.62, 2.0, OCHRE, 3, 5)
# the strung line, and what hangs from it
line = [Vector((x * (W - 0.33), 0, 4.45 - 0.75 * (1 - x * x))) for x in (-1, -0.66, -0.33, 0, 0.33, 0.66, 1)]
for a, b in zip(line, line[1:]):
    p.rod(a, b, 0.028, ROPE, sides=4)
for i, q in enumerate(line[1:-1]):
    if i % 2:
        c.rag(q, 0.24, 0.75, OCHRE if i == 1 else HIDE, 1, 3)
    else:
        p.rod(q, q - Vector((0, 0, 0.3)), 0.012, ROPE, sides=3)
        for k in range(3):
            z = q.z - 0.32 - 0.13 * k
            p.rod((q.x - 0.17 + 0.03 * k, 0, z), (q.x + 0.17 - 0.03 * k, 0, z + 0.03), 0.028, BONE, sides=5)
objs += [p.done("gate"), c.done("gate_cloth")]

# ---- standard: the Warlord's, nine metres, so it shows over the huts from the path
p, c = Part(), Part()
p.pole([(0, 0, 0), (0.1, 0, 3), (-0.05, 0, 6), (0.05, 0, 8.6)], 0.24, OAK, 8, SOOT)
for a in range(3):
    t = a * math.tau / 3 + 0.5
    p.pole([(math.cos(t) * 1.6, math.sin(t) * 1.6, 0), (0.05, 0, 2.5)], 0.11, OAK, 5)
p.lash((0.07, 0, 2.4), 0.27)
p.pole([(-1.9, -0.12, 7.0), (0, -0.2, 7.25), (1.9, -0.12, 7.0)], 0.1, OAK, 6, SOOT)
p.skull(at((0, -0.4, 7.7)), 3.6, True)
p.rod((-1.0, -0.2, 4.9), (1.0, -0.2, 4.9), 0.06, OAK, sides=5)
for u in (-1, 1):  # beaten shields, taken from people
    p.rod((u * 0.75, -0.3, 4.62), (u * 0.75, -0.4, 4.6), 0.42, COPPER if u > 0 else IRON, 0.36, 9)
    p.rod((u * 0.75, -0.4, 4.6), (u * 0.75, -0.5, 4.59), 0.13, IRON, 0.05, 6)
    b = Vector((u * 1.35, -0.12, 6.35))
    p.rod((u * 1.35, -0.12, 7.0), b, 0.02, IRON, sides=4)
    p.rod(b - Vector((0, 0, 0.26)), b, 0.13, IRON, 0.27, 7)
c.rag((0, -0.33, 7.1), 1.5, 3.3, OCHRE, 4, 6, belly=0.3)
c.rag((-1.75, -0.12, 6.95), 0.3, 1.7, HIDE, 1, 4)
c.rag((1.75, -0.12, 6.95), 0.3, 1.4, HIDE, 1, 4)
objs += [p.done("standard"), c.done("standard_cloth")]

# ---- stand: Edda's old cutting stand, the last safe ground: block, axe, split kindling, a lantern someone still fills
p = Part()
p.rod((0, 0, 0), (0, 0, 0.5), 0.36, OAK, 0.32, 9)
p.rod((0, 0, 0.5), (0, 0, 0.53), 0.31, PALE, 0.29, 9)
p.rod((0.02, 0.05, 0.6), (0.5, 0.35, 1.1), 0.028, PALE, sides=5)
p.box(at((-0.03, 0.02, 0.6)) @ rot(0.55, 4, "Z") @ rot(0.75, 4, "Y"), (0.26, 0.05, 0.17), IRON)
for j, n in enumerate((5, 4, 3)):  # the stacked cord
    for i in range(n):
        x = 1.15 + (i - (n - 1) / 2) * 0.27
        y0 = rnd.uniform(-0.05, 0.05)
        p.rod((x, y0 - 0.45, 0.13 + j * 0.22), (x, y0 + 0.45, 0.13 + j * 0.22), 0.125, OAK if (i + j) % 3 else MOSS, sides=5)
        p.box(at((x, y0 - 0.452, 0.13 + j * 0.22)) @ rot(i, 4, "Y"), (0.19, 0.01, 0.19), PALE)
for i in range(6):
    a = rnd.uniform(0, math.tau)
    q = Vector((math.cos(a) * rnd.uniform(0.5, 0.85), math.sin(a) * rnd.uniform(0.5, 0.8), 0.05))
    p.rod(q, q + Vector((math.cos(a * 3) * 0.32, math.sin(a * 3) * 0.32, 0.03)), 0.04, PALE, sides=4)
p.pole([(-0.75, 0.3, 0), (-0.78, 0.3, 1.0), (-0.72, 0.3, 2.05)], 0.06, OAK)
p.rod((-0.74, 0.32, 1.95), (-0.74, -0.2, 2.0), 0.03, OAK, sides=5)
p.rod((-0.74, -0.16, 1.97), (-0.74, -0.16, 1.86), 0.012, IRON, sides=4)
p.rod((-0.74, -0.16, 1.78), (-0.74, -0.16, 1.87), 0.13, COPPER, 0.03, 6)
p.rod((-0.74, -0.16, 1.5), (-0.74, -0.16, 1.54), 0.12, COPPER, sides=6)
for i in range(4):
    a = i * math.pi / 2 + 0.78
    p.rod((-0.74 + math.cos(a) * 0.1, -0.16 + math.sin(a) * 0.1, 1.53), (-0.74 + math.cos(a) * 0.1, -0.16 + math.sin(a) * 0.1, 1.79), 0.011, COPPER, sides=4)
objs.append(p.done("stand"))

# ---- bones: what lies about inside the line
p = Part()
p.skull(at((0, 0, 0.14)) @ rot(0.5, 4, "Z"), 1.0)
for i in range(3):  # ribs
    y = 0.35 + i * 0.13
    for u in (-1, 1):
        p.rod((0.35, y, 0.05), (0.35 + u * 0.2, y + 0.02, 0.24), 0.02, BONE, sides=4)
p.rod((0.35, 0.25, 0.05), (0.33, 0.85, 0.05), 0.028, BONE, sides=5)
p.rod((-0.45, 0.3, 0.04), (-0.1, 0.6, 0.05), 0.03, BONE, sides=5)
objs.append(p.done("bones"))

tris = {}
for o in objs:
    o.select_set(True)
    o.data.calc_loop_triangles()
    tris[o.name] = len(o.data.loop_triangles)
path = os.path.join(out_dir, "over_prop_warband_a.glb")
bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True, export_apply=True, export_yup=True,
                          export_vertex_color="NAME", export_vertex_color_name="Color", export_all_vertex_colors=False, export_materials="EXPORT", export_normals=True)
print("EXPORTED", sum(tris.values()), "tris", tris, os.path.getsize(path), "bytes")
