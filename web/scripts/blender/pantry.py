# The pantry shelf for the homestead and the jar of potted meat that stands on it, modelled here: nothing in the Drive library
# fitted (its one shelf is a wall plank, and there is no preserve jar). Flat Painted Dusk colours, no textures. The game puts
# the jars at the places systems/pantry.ts names, so SHELVES here and PANTRY_SHELVES there must agree.
#   blender -b --factory-startup -P scripts/blender/pantry.py -- <out.glb>
import math
import random
import sys
import bpy
import bmesh
from mathutils import Matrix, Vector

out = sys.argv[sys.argv.index("--") + 1]
SHELVES = (0.66, 1.05, 1.44)  # tops of the three jar shelves
W, D, H = 1.4, 0.44, 1.84
random.seed(7)
bpy.ops.wm.read_factory_settings(use_empty=True)
COLOUR = {
    "timber": (0.16, 0.066, 0.028), "oak": (0.43, 0.215, 0.078), "pale": (0.56, 0.31, 0.12), "iron": (0.05, 0.058, 0.062),
    "clay": (0.34, 0.135, 0.062), "ember": (1.0, 0.34, 0.05), "copper": (0.42, 0.16, 0.06), "bone": (0.62, 0.53, 0.37),
    "herb": (0.66, 0.31, 0.03), "leaf": (0.1, 0.15, 0.05), "glaze": (0.42, 0.2, 0.075), "wax": (0.72, 0.6, 0.4), "twine": (0.27, 0.15, 0.06),
}
mats = {}
for n, c in COLOUR.items():
    m = bpy.data.materials.new(n)
    m.use_nodes = True
    m.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (*c, 1)
    mats[n] = m


class Part:
    """Gathers shapes, each in one colour, into one object. Blender space: +Z up, the front faces -Y (the game's +Z)."""

    def __init__(self, name):
        self.name, self.bm, self.names = name, bmesh.new(), []

    def add(self, make, colour, m=Matrix.Identity(4), bevel=0.0):
        t = bmesh.new()
        make(t)
        if bevel:
            bmesh.ops.bevel(t, geom=t.edges[:], offset=bevel, segments=1, affect="EDGES")
        t.transform(m)
        if colour not in self.names:
            self.names.append(colour)
        for f in t.faces:
            f.material_index = self.names.index(colour)
        me = bpy.data.meshes.new("t")
        t.to_mesh(me)
        t.free()
        self.bm.from_mesh(me)
        bpy.data.meshes.remove(me)

    def box(self, x, y, z, w, d, h, colour, bevel=0.0, turn=0.0, axis="Z"):
        """Centred on x, y; z is its foot."""
        m = Matrix.Translation((x, y, z + h / 2)) @ Matrix.Rotation(turn, 4, axis) @ Matrix.Diagonal((w, d, h, 1))
        t = lambda b: (bmesh.ops.create_cube(b, size=1), b.transform(m))
        self.add(t, colour, bevel=bevel)

    def lathe(self, x, y, z, rings, sides, colour, lean=0.0):
        """rings: (radius, height) from the foot up; closed top and bottom."""
        def make(b):
            loops = [[b.verts.new((r * math.cos(a), r * math.sin(a), h)) for a in (2 * math.pi * k / sides for k in range(sides))] for r, h in rings]
            for lo, hi in zip(loops, loops[1:]):
                for k in range(sides):
                    b.faces.new((lo[k], lo[(k + 1) % sides], hi[(k + 1) % sides], hi[k]))
            b.faces.new(loops[0][::-1])
            b.faces.new(loops[-1])
        self.add(make, colour, Matrix.Translation((x, y, z)) @ Matrix.Rotation(lean, 4, "Y"))

    def done(self):
        me = bpy.data.meshes.new(self.name)
        bmesh.ops.recalc_face_normals(self.bm, faces=self.bm.faces)
        self.bm.to_mesh(me)
        for n in self.names:
            me.materials.append(mats[n])
        o = bpy.data.objects.new(self.name, me)
        bpy.context.collection.objects.link(o)


s = Part("shelf")
back = D / 2 - 0.02
for x in (-1, 1):  # uprights, with a turned foot and a capped head
    for y in (-D / 2 + 0.04, back - 0.02):
        s.box(x * (W / 2 - 0.045), y, 0, 0.09, 0.08, H - (0 if y > 0 else 0.1), "timber")
    for z in (0.26, 0.9):
        s.box(x * (W / 2 - 0.045), 0, z, 0.045, D - 0.1, 0.07, "timber")
    s.box(x * (W / 2 - 0.045), -0.02, H - 0.13, 0.12, D + 0.06, 0.05, "oak")
for k in range(6):  # back boards of uneven height and shade
    w = (W - 0.18) / 6
    s.box(-W / 2 + 0.09 + w * (k + 0.5), back, 0.16, w - 0.012, 0.025, H - 0.3 + random.uniform(-0.02, 0.05), ("oak", "timber", "pale")[(k * 2 + k // 3) % 3])
for z in SHELVES:
    for y, c in ((-0.105, "pale"), (0.085, "oak")):
        s.box(0, y, z - 0.045, W - 0.1, 0.185, 0.045, c)
    s.box(0, -D / 2 + 0.015, z - 0.075, W - 0.16, 0.025, 0.05, "timber")
    s.box(0, -D / 2 + 0.02, z + 0.035, W - 0.16, 0.014, 0.016, "copper")  # the rail that keeps the jars on
s.box(0, 0, 0.12, W - 0.1, D - 0.06, 0.05, "oak")  # the low shelf the crock sits on
s.box(0, back - 0.01, H - 0.12, W - 0.02, 0.06, 0.16, "timber", 0.015)  # head board, with a carved bell-gold boss
s.lathe(0, 0, 0, [(0.06, 0), (0.035, 0.03)], 10, "copper")
last = [v for v in s.bm.verts][-20:]
for v in last:
    v.co = Matrix.Translation((0, back - 0.04, H - 0.04)) @ Matrix.Rotation(math.pi / 2, 4, "X") @ v.co
# the brazier and the crock over it
s.lathe(-0.36, -0.01, 0.17, [(0.1, 0), (0.17, 0.05), (0.18, 0.1)], 10, "iron")
s.lathe(-0.36, -0.01, 0.25, [(0.15, 0), (0.1, 0.045)], 8, "ember")
s.lathe(-0.36, -0.01, 0.29, [(0.1, 0), (0.165, 0.07), (0.17, 0.15), (0.13, 0.2), (0.15, 0.225)], 12, "clay")
s.lathe(-0.36, -0.01, 0.505, [(0.125, 0), (0.12, 0.012)], 10, "copper")
s.lathe(-0.27, -0.02, 0.5, [(0.012, 0), (0.012, 0.1)], 5, "pale", 0.35)
# a basket and a sack beside it
s.lathe(0.12, 0, 0.17, [(0.13, 0), (0.17, 0.13), (0.18, 0.15)], 10, "twine")
for k in range(5):
    a = k * 2.4
    s.lathe(0.12 + 0.08 * math.cos(a), 0.08 * math.sin(a), 0.29, [(0.02, 0), (0.052, 0.03), (0.025, 0.065)], 6, "herb" if k % 2 else "clay")
s.lathe(0.44, 0.01, 0.17, [(0.1, 0), (0.14, 0.07), (0.12, 0.19), (0.05, 0.25), (0.08, 0.29)], 9, "bone")
s.lathe(0.44, 0.01, 0.405, [(0.06, 0), (0.06, 0.025)], 8, "twine")
for k in range(4):  # marigolds hung to dry from the head board
    x = -0.5 + k * 0.333
    s.lathe(x, back - 0.1, H - 0.28, [(0.012, 0), (0.008, 0.14)], 5, "leaf")
    s.lathe(x, back - 0.1, H - 0.335, [(0.02, 0), (0.048, 0.025), (0.03, 0.06)], 7, "herb")
s.done()

j = Part("jar")
j.lathe(0, 0, 0, [(0.062, 0), (0.09, 0.025), (0.096, 0.09), (0.082, 0.14), (0.062, 0.155)], 10, "glaze")
j.lathe(0, 0, 0.062, [(0.0975, 0), (0.0975, 0.03)], 10, "bone")  # a band of slip round the belly
j.lathe(0, 0, 0.145, [(0.088, 0), (0.076, 0.022), (0.07, 0.044), (0.03, 0.054)], 10, "wax")  # a waxed cloth cap
j.lathe(0, 0, 0.16, [(0.081, 0), (0.081, 0.012)], 10, "twine")
j.bm.transform(Matrix.Scale(1.22, 4))  # to be counted from a few paces off
j.done()
bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", export_texcoords=False, export_animations=False)
print("TRIS", {o.name: sum(len(p.vertices) - 2 for p in o.data.polygons) for o in bpy.data.objects})
