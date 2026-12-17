"""
The Grave King's regalia: what makes him a king and not one more skeleton.

Run:  blender --background --python web/scripts/boss01/make_graveking_regalia.py -- <out_dir> [reference.glb [preview.png]]

Built in the bind pose of the KayKit skeleton rig (web/public/models/skeleton_warrior.glb), in
metres, Blender axes (Z up, the figure faces -Y, his left is +X). Each object is one rigid
piece named `<piece>__<bone>`; the game parents it to that bone (engine/models.ts regalia()).
The head pieces are sized for the full stock skull: the game shrinks the head bone, and they
shrink with it. Pieces on the chest keep clear of where the shrunk skull ends up.

Colour is vertex colour only. Three materials carry the surface: gk_metal, gk_cloth, gk_glow.

The optional reference is the rig itself, decoded (npx @gltf-transform/cli copy in.glb out.glb),
used only to render a preview; nothing of it is exported.
"""
import bpy, bmesh, math, os, random, sys
from mathutils import Vector, Matrix

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
out_dir = argv[0] if argv else "."
reference = argv[1] if len(argv) > 1 else None
preview = argv[2] if len(argv) > 2 else None
rnd = random.Random(1187)

bpy.ops.wm.read_factory_settings(use_empty=True)

def material(name, metallic, roughness, emission=0.0, two_sided=False):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Metallic"].default_value = metallic
    b.inputs["Roughness"].default_value = roughness
    attr = m.node_tree.nodes.new("ShaderNodeVertexColor")
    attr.layer_name = "Col"
    m.node_tree.links.new(attr.outputs["Color"], b.inputs["Base Color"])
    if emission:
        m.node_tree.links.new(attr.outputs["Color"], b.inputs["Emission Color"])
        b.inputs["Emission Strength"].default_value = emission
    m.use_backface_culling = not two_sided
    return m

METAL = material("gk_metal", 0.75, 0.42)
CLOTH = material("gk_cloth", 0.0, 0.92, two_sided=True)
GLOW = material("gk_glow", 0.0, 0.5, emission=3.0)

GOLD_DARK = Vector((0.20, 0.145, 0.05))
GOLD = Vector((0.55, 0.42, 0.16))
GOLD_HI = Vector((0.86, 0.72, 0.36))
IRON_DARK = Vector((0.07, 0.075, 0.085))
IRON = Vector((0.2, 0.22, 0.24))
IRON_HI = Vector((0.42, 0.46, 0.48))
ROYAL = Vector((0.13, 0.035, 0.16))
ROYAL_DARK = Vector((0.035, 0.012, 0.05))
BONE = Vector((0.62, 0.58, 0.47))
GREEN = Vector((0.35, 1.0, 0.55))

def mix(a, b, t):
    t = max(0.0, min(1.0, t))
    return a + (b - a) * t

class Piece:
    """One exported object. Faces are added with a colour function of position."""
    def __init__(self, name):
        self.name = name
        self.bm = bmesh.new()
        self.col = self.bm.loops.layers.color.new("Col")
        self.mats = []

    def slot(self, mat):
        if mat not in self.mats:
            self.mats.append(mat)
        return self.mats.index(mat)

    def face(self, pts, colour, mat=METAL):
        vs = [self.bm.verts.new(p) for p in pts]
        try:
            f = self.bm.faces.new(vs)
        except ValueError:
            return None
        f.material_index = self.slot(mat)
        for l in f.loops:
            c = colour(l.vert.co) if callable(colour) else colour
            l[self.col] = (c[0], c[1], c[2], 1.0)
        return f

    def quad_grid(self, grid, colour, mat=METAL, close=False, flip=False):
        """grid[row][col] of points -> quads."""
        for r in range(len(grid) - 1):
            n = len(grid[r])
            for c in range(n if close else n - 1):
                a, b, d, e = grid[r][c], grid[r][(c + 1) % n], grid[r + 1][(c + 1) % n], grid[r + 1][c]
                self.face([a, e, d, b] if flip else [a, b, d, e], colour, mat)

    def shell(self, grid, thick, colour, mat=METAL, close=False):
        """A plate with thickness: outer grid, an inner copy pushed along -normal, and a rim."""
        cols = len(grid[0])
        def normal(r, c):
            p = grid[r][c]
            u = grid[min(r + 1, len(grid) - 1)][c] - grid[max(r - 1, 0)][c]
            v = grid[r][(c + 1) % cols if close else min(c + 1, cols - 1)] - grid[r][(c - 1) % cols if close else max(c - 1, 0)]
            n = v.cross(u)
            return n.normalized() if n.length > 1e-9 else Vector((0, 0, 1))
        inner = [[grid[r][c] - normal(r, c) * thick for c in range(cols)] for r in range(len(grid))]
        self.quad_grid(grid, colour, mat, close)
        self.quad_grid(inner, lambda p: colour(p) * 0.45 if callable(colour) else colour * 0.45, mat, close, flip=True)
        last = len(grid) - 1
        for c in range(cols if close else cols - 1):
            d = (c + 1) % cols
            self.face([grid[0][d], grid[0][c], inner[0][c], inner[0][d]], colour, mat)
            self.face([grid[last][c], grid[last][d], inner[last][d], inner[last][c]], colour, mat)
        if not close:
            for r in range(last):
                self.face([grid[r][0], grid[r + 1][0], inner[r + 1][0], inner[r][0]], colour, mat)
                self.face([grid[r + 1][cols - 1], grid[r][cols - 1], inner[r][cols - 1], inner[r + 1][cols - 1]], colour, mat)

    def spike(self, base, axis, width, depth, length, colour, mat=METAL, broken=0.0, side=None):
        """A four-sided blade from `base` along `axis`; `broken` snaps the top off raggedly."""
        axis = axis.normalized()
        side = (side or axis.cross(Vector((0, 0, 1)))).normalized() if abs(axis.z) < 0.98 or side else Vector((1, 0, 0))
        fwd = axis.cross(side).normalized()
        b = [base + side * width, base + fwd * depth, base - side * width, base - fwd * depth]
        if broken:
            top = base + axis * length * (1 - broken)
            t = [top + (p - base) * 0.55 + axis * rnd.uniform(-0.04, 0.07) * length for p in b]
            for i in range(4):
                self.face([b[i], b[(i + 1) % 4], t[(i + 1) % 4], t[i]], colour, mat)
            self.face([t[0], t[1], t[2], t[3]], colour, mat)
        else:
            tip = base + axis * length
            for i in range(4):
                self.face([b[i], b[(i + 1) % 4], tip], colour, mat)

    def rod(self, a, b, r, colour, mat=METAL, sides=5, taper=1.0):
        axis = (b - a).normalized()
        u = axis.orthogonal().normalized()
        v = axis.cross(u)
        ring = lambda p, rr: [p + (u * math.cos(i / sides * math.tau) + v * math.sin(i / sides * math.tau)) * rr for i in range(sides)]
        ra, rb = ring(a, r), ring(b, r * taper)
        for i in range(sides):
            j = (i + 1) % sides
            self.face([ra[i], ra[j], rb[j], rb[i]], colour, mat)
        self.face(list(reversed(ra)), colour, mat)
        self.face(rb, colour, mat)

    def gem(self, centre, r, colour=GREEN):
        up, dn = centre + Vector((0, 0, r * 1.5)), centre - Vector((0, 0, r * 1.5))
        ring = [centre + Vector((math.cos(i / 4 * math.tau + 0.785) * r, math.sin(i / 4 * math.tau + 0.785) * r, 0)) for i in range(4)]
        for i in range(4):
            self.face([ring[i], ring[(i + 1) % 4], up], colour, GLOW)
            self.face([ring[(i + 1) % 4], ring[i], dn], colour, GLOW)

    def build(self):
        bmesh.ops.recalc_face_normals(self.bm, faces=self.bm.faces) if self.name.split("__")[0] in RECALC else None
        me = bpy.data.meshes.new(self.name)
        self.bm.to_mesh(me)
        self.bm.free()
        for m in self.mats:
            me.materials.append(m)
        o = bpy.data.objects.new(self.name, me)
        bpy.context.scene.collection.objects.link(o)
        return o

RECALC = {"crown", "collar", "pauldron_l", "pauldron_r", "breastplate", "tassets", "spears"}

def metal(dark, base, hi, z0, z1):
    """Tarnish low, wear bright high, with a little noise so plates are not one flat tone."""
    return lambda p: mix(mix(dark, base, (p.z - z0) / max(1e-6, (z1 - z0)) * 1.6), hi, ((p.z - z0) / max(1e-6, (z1 - z0)) - 0.62) * 2.4) * (0.9 + 0.2 * math.sin(p.x * 37 + p.y * 23 + p.z * 31))

# ------------------------------------------------------------------ the crown (head)
def crown():
    P = Piece("crown__head")
    z0, n = 1.86, 16
    colour = metal(GOLD_DARK, GOLD, GOLD_HI, z0, z0 + 0.75)
    rad = lambda a, z: (0.47 - (z - z0) * 0.12) * (1.0 + 0.035 * math.cos(a * 2))
    pt = lambda a, z, k=1.0: Vector((math.sin(a) * rad(a, z) * k, -math.cos(a) * rad(a, z) * 1.04 * k, z + 0.03 * math.cos(a)))
    rows = [z0, z0 + 0.05, z0 + 0.15, z0 + 0.19]
    grid = [[pt(i / n * math.tau, z, 1.035 if r in (0, 3) else 1.0) for i in range(n)] for r, z in enumerate(rows)]
    P.shell(grid, 0.035, colour, close=True)
    # eight blades; the front one is the tallest, two at the back are snapped off
    heights = [0.62, 0.3, 0.46, 0.27, 0.4, 0.27, 0.5, 0.3]
    for i, h in enumerate(heights):
        a = i / 8 * math.tau
        base = pt(a, z0 + 0.17)
        out = Vector((math.sin(a), -math.cos(a), 0))
        side = Vector((math.cos(a), math.sin(a), 0))
        P.spike(base, Vector((0, 0, 1)) + out * 0.2, 0.085 if i % 2 == 0 else 0.06, 0.03, h, colour, broken=0.45 if i in (3, 5) else 0.0, side=side)
    # a boss on the brow with the first of the grave-lights in it, and two more at the temples
    brow = pt(0, z0 + 0.1)
    P.spike(brow + Vector((0, -0.01, -0.02)), Vector((0, -1, 0.1)), 0.075, 0.09, 0.07, colour, side=Vector((1, 0, 0)), broken=0.5)
    P.gem(brow + Vector((0, -0.065, 0.0)), 0.04)
    for s in (-1, 1):
        P.gem(pt(s * 1.1, z0 + 0.1) + Vector((s * 0.03, -0.02, 0)), 0.024)
    return P.build()

# ------------------------------------------------------------------ the high collar (chest)
def collar():
    P = Piece("collar__chest")
    colour = metal(IRON_DARK, IRON, IRON_HI, 1.1, 1.8)
    trim = metal(GOLD_DARK, GOLD, GOLD_HI, 1.1, 1.8)
    n = 12
    # open at the throat: from one collarbone, round the back, to the other
    angles = [math.radians(62 + (360 - 124) * i / n) for i in range(n + 1)]
    def pt(a, t):
        back = max(0.0, -math.cos(a))            # 1 straight behind
        z = 1.13 + t * (0.2 + 0.46 * back ** 1.5)
        r = 0.36 + t * (0.1 + 0.1 * back) + 0.02 * math.sin(a * 6)
        return Vector((math.sin(a) * r * 1.08, -math.cos(a) * r * 0.9 + 0.03, z))
    grid = [[pt(a, t) for a in angles] for t in (0.0, 0.35, 0.72, 1.0)]
    P.shell(grid, 0.025, lambda p: trim(p) if p.z > 1.13 + 0.9 * (p.z - 1.13) and False else colour(p))
    # a gold lip along the top edge, and five points standing off it at the back
    for i in range(n):
        a, b = grid[3][i], grid[3][i + 1]
        up = Vector((0, 0, 0.035))
        out = ((a + b) / 2 - Vector((0, 0.03, a.z))).normalized() * 0.03
        P.face([a + out, b + out, b + out + up, a + out + up], trim)
        P.face([a - out, a - out + up, b - out + up, b - out], trim)
        P.face([a + out + up, b + out + up, b - out + up, a - out + up], trim)
    for i in (3, 5, 6, 7, 9):
        p = grid[3][i]
        out = Vector((p.x, p.y - 0.03, 0)).normalized()
        P.spike(p + Vector((0, 0, 0.02)), Vector((0, 0, 1)) + out * 0.45, 0.05, 0.022, 0.16 if i != 6 else 0.26, trim, side=Vector((-out.y, out.x, 0)))
    return P.build()

# ------------------------------------------------------------------ pauldrons (upper arms)
def pauldron(s):
    P = Piece("pauldron_%s__upperarm%s" % ("l" if s > 0 else "r", "l" if s > 0 else "r"))
    colour = metal(IRON_DARK, IRON, IRON_HI, 1.0, 1.5)
    trim = metal(GOLD_DARK, GOLD, GOLD_HI, 1.0, 1.5)
    centre = Vector((s * 0.36, 0.0, 1.13))
    # three lames, each a slice of a flattened dome, stepping down the arm
    for k, (reach, lift, size) in enumerate([(0.0, 0.1, 1.0), (0.13, 0.03, 0.86), (0.25, -0.04, 0.72)]):
        rows, cols = 4, 7
        grid = []
        for r in range(rows):
            v = r / (rows - 1)                         # 0 at the crest, 1 at the lip
            ring = []
            for c in range(cols):
                a = math.radians(-100 + 200 * c / (cols - 1))   # front (-Y) over the top to the back
                rr = 0.27 * size
                x = s * (reach + 0.02 + v * 0.17 * size)
                y = math.sin(a) * rr * (0.75 + 0.25 * v)
                z = lift + math.cos(a) * rr * (0.82 - 0.16 * v) - v * 0.02
                ring.append(centre + Vector((x, y, z)))
            grid.append(ring)
        if s < 0:
            grid = [list(reversed(r)) for r in grid]
        P.shell(grid, 0.022, colour)
        lip = grid[-1]
        for c in range(cols - 1):
            a, b = lip[c], lip[c + 1]
            out = Vector((s * 0.02, 0, -0.012))
            P.face([a, b, b + out, a + out], trim)
            P.face([b, a, a + out, b + out], trim)
    # the crest: one long horn swept up and back, and a short one beside it
    top = centre + Vector((s * 0.06, 0.0, 0.36))
    P.spike(top - Vector((0, 0, 0.06)), Vector((s * 0.55, 0.25, 1.0)), 0.06, 0.04, 0.46, trim, side=Vector((0, 1, 0)))
    P.spike(top + Vector((s * 0.1, -0.1, -0.11)), Vector((s * 0.9, -0.2, 0.75)), 0.045, 0.03, 0.24, colour, side=Vector((0, 1, 0)))
    P.gem(centre + Vector((s * 0.03, -0.265, 0.1)), 0.03)
    return P.build()

# ------------------------------------------------------------------ breastplate (chest)
def breastplate():
    P = Piece("breastplate__chest")
    colour = metal(IRON_DARK, IRON, IRON_HI, 0.78, 1.24)
    trim = metal(GOLD_DARK, GOLD, GOLD_HI, 0.78, 1.24)
    cols, rows = 9, 5
    grid = []
    for r in range(rows):
        v = r / (rows - 1)
        z = 0.8 + v * 0.4
        half = math.radians(74 - 16 * v)
        rx, ry = 0.43 - 0.1 * v * v, 0.42 - 0.12 * v * v
        ring = []
        for c in range(cols):
            a = -half + 2 * half * c / (cols - 1)
            keel = 0.035 * (1 - abs(c - (cols - 1) / 2) / ((cols - 1) / 2)) ** 2
            ring.append(Vector((math.sin(a) * rx, -math.cos(a) * (ry + keel) + 0.02, z)))
        grid.append(ring)
    P.shell(grid, 0.02, colour)
    # the wound that killed him: a split down the plate with the grave-light showing through
    for (z0, z1, w) in [(0.9, 1.0, 0.022), (1.0, 1.09, 0.034), (1.09, 1.15, 0.016)]:
        y0, y1 = -(0.42 - 0.12 * ((z0 - 0.8) / 0.4) ** 2 + 0.035) + 0.012, -(0.42 - 0.12 * ((z1 - 0.8) / 0.4) ** 2 + 0.035) + 0.012
        jag = rnd.uniform(-0.012, 0.012)
        P.face([Vector((-w + jag, y0, z0)), Vector((w + jag, y0, z0)), Vector((w * 0.7 - jag, y1, z1)), Vector((-w * 0.7 - jag, y1, z1))], GREEN, GLOW)
    # gold edging top and bottom
    for row, dz in ((0, -0.03), (rows - 1, 0.03)):
        for c in range(cols - 1):
            a, b = grid[row][c], grid[row][c + 1]
            push = lambda p: Vector((p.x * 1.03, (p.y - 0.02) * 1.03 + 0.02, p.z + dz))
            P.face([a, b, push(b), push(a)] if dz < 0 else [b, a, push(a), push(b)], trim)
    return P.build()

# ------------------------------------------------------------------ tassets and tabard (hips)
def tassets():
    P = Piece("tassets__hips")
    colour = metal(IRON_DARK, IRON, IRON_HI, 0.28, 0.72)
    trim = metal(GOLD_DARK, GOLD, GOLD_HI, 0.28, 0.72)
    # a belt, then five plates hung from it: two at the front, one each side, one behind
    n = 14
    belt = [[Vector((math.sin(i / n * math.tau) * 0.43 * k, -math.cos(i / n * math.tau) * 0.4 * k, z)) for i in range(n)] for z, k in ((0.62, 1.0), (0.7, 1.0))]
    P.shell(belt, 0.03, trim, close=True)
    for a0, width, length in [(-0.62, 0.42, 0.3), (0.62, 0.42, 0.3), (-1.75, 0.5, 0.36), (1.75, 0.5, 0.36), (math.pi, 0.6, 0.26)]:
        grid = []
        for r in range(4):
            v = r / 3
            ring = []
            for c in range(4):
                a = a0 + (c / 3 - 0.5) * width * (1 - 0.35 * v * v)
                k = 1.03 + 0.12 * v
                ring.append(Vector((math.sin(a) * 0.43 * k, -math.cos(a) * 0.4 * k, 0.63 - v * length)))
            grid.append(ring)
        grid = grid[::-1]
        P.shell(grid, 0.018, colour)
    # the tabard between the front plates: royal cloth, torn at the hem
    cols = 5
    top = [Vector((-0.13 + 0.26 * c / (cols - 1), -0.445, 0.64)) for c in range(cols)]
    bot = [Vector((-0.16 + 0.32 * c / (cols - 1), -0.5 - 0.02 * math.sin(c * 2.1), 0.2 + (0.0 if c % 2 else 0.09) + rnd.uniform(-0.02, 0.02))) for c in range(cols)]
    mid = [(t + b) / 2 + Vector((0, -0.035, 0)) for t, b in zip(top, bot)]
    cloth = lambda p: mix(ROYAL_DARK, ROYAL, (p.z - 0.2) / 0.44) * (0.85 + 0.3 * math.sin(p.x * 40))
    P.quad_grid([bot, mid, top], cloth, CLOTH)
    # his mark on it: a crown of three points, in thread of gold
    for dx in (-0.055, 0.0, 0.055):
        h = 0.09 if dx == 0 else 0.06
        P.face([Vector((dx - 0.02, -0.487, 0.4)), Vector((dx + 0.02, -0.487, 0.4)), Vector((dx, -0.482, 0.4 + h))], GOLD_HI * 0.8, CLOTH)
    P.face([Vector((-0.08, -0.489, 0.375)), Vector((0.08, -0.489, 0.375)), Vector((0.08, -0.487, 0.4)), Vector((-0.08, -0.487, 0.4))], GOLD_HI * 0.8, CLOTH)
    return P.build()

# ------------------------------------------------------------------ the cloak (chest)
def cloak():
    P = Piece("cloak__chest")
    cols, rows = 11, 9
    grid = []
    for r in range(rows):
        v = r / (rows - 1)                              # 0 at the shoulders
        z = 1.22 - v * 0.98
        half = 0.4 + 0.34 * v
        ring = []
        for c in range(cols):
            u = c / (cols - 1) * 2 - 1
            fold = math.sin(u * 7.5 + v * 1.3) * 0.045 * (0.3 + v)
            wrap = (abs(u) ** 2.2) * (0.3 - 0.12 * v)      # the edges come round the shoulders
            y = 0.3 + v * 0.3 - wrap + fold
            ring.append(Vector((u * half, y, z + (0.02 * math.sin(u * 5) if r else 0))))
        grid.append(ring)
    # the hem is in rags: pull every other point up, unevenly
    for c in range(cols):
        grid[-1][c].z += (0.02 if c % 2 else 0.16) + rnd.uniform(0, 0.09)
        grid[-2][c].z += rnd.uniform(0, 0.04)
    # two long tatters still reach the ground behind him
    for c, y in ((2, 0.1), (7, 0.16)):
        grid[-1][c].z = 0.02
        grid[-1][c].y += y
    def cloth(p):
        v = (1.22 - p.z) / 0.98
        base = mix(ROYAL, ROYAL_DARK, v * 1.1)
        fold = 0.78 + 0.34 * math.sin(p.x / (0.4 + 0.34 * v) * 7.5 + v * 1.3 + 1.2)
        grime = 1.0 - 0.55 * max(0.0, v - 0.7) / 0.3
        return base * fold * grime
    holes = {(5, 2), (6, 7), (4, 8), (7, 4)}
    for r in range(rows - 1):
        for c in range(cols - 1):
            if (r, c) in holes:
                continue
            P.face([grid[r][c], grid[r + 1][c], grid[r + 1][c + 1], grid[r][c + 1]], cloth, CLOTH)
    # a gold border under the collar
    for c in range(cols - 1):
        a, b = grid[0][c], grid[0][c + 1]
        P.face([a + Vector((0, 0.004, 0)), b + Vector((0, 0.004, 0)), b + Vector((0, 0.01, -0.05)), a + Vector((0, 0.01, -0.05))], GOLD * 0.8, CLOTH)
    return P.build()

# ------------------------------------------------------------------ what he was killed with (chest)
def spears():
    P = Piece("spears__chest")
    wood = lambda p: Vector((0.16, 0.1, 0.06)) * (0.8 + 0.4 * math.sin(p.z * 30))
    iron = metal(IRON_DARK, IRON, IRON_HI, 1.0, 2.4)
    # two spears and a broken sword left in his back by the war that made him
    for (a, b, pennant) in [(Vector((0.14, 0.2, 0.98)), Vector((0.52, 0.72, 2.32)), True), (Vector((-0.2, 0.22, 1.02)), Vector((-0.42, 0.86, 1.98)), False)]:
        P.rod(a, b, 0.022, wood, sides=5)
        axis = (b - a).normalized()
        if pennant:
            P.spike(b, axis, 0.045, 0.02, 0.24, iron)
            # what is left of a banner, below the head
            u = Vector((0.55, 0.5, -0.67)).normalized()
            p0, p1 = b - axis * 0.06, b - axis * 0.52
            tip = [p0 + u * 0.5 + Vector((0, 0, -0.1)), (p0 + p1) / 2 + u * 0.3, p1 + u * 0.44 + Vector((0, 0, -0.16))]
            cloth = lambda p: mix(Vector((0.3, 0.05, 0.06)), Vector((0.09, 0.015, 0.03)), (p - p0).length / 0.7)
            P.face([p0, (p0 + p1) / 2, tip[1], tip[0]], cloth, CLOTH)
            P.face([(p0 + p1) / 2, p1, tip[2], tip[1]], cloth, CLOTH)
        else:
            P.rod(b, b + axis * 0.03, 0.03, iron, sides=5, taper=0.4)   # snapped: only the socket is left
    hilt = Vector((0.02, 0.26, 1.12))
    axis = Vector((0.12, 0.8, 0.55)).normalized()
    P.spike(hilt, axis, 0.04, 0.012, 0.42, iron, broken=0.3, side=Vector((1, 0, 0)))
    P.rod(hilt + axis * 0.3 - Vector((0.11, 0, 0)), hilt + axis * 0.3 + Vector((0.11, 0, 0)), 0.018, metal(GOLD_DARK, GOLD, GOLD_HI, 1.0, 2.0), sides=4)
    return P.build()

objs = [crown(), collar(), pauldron(1), pauldron(-1), breastplate(), tassets(), cloak(), spears()]
tris = 0
for o in objs:
    o.data.calc_loop_triangles()
    tris += len(o.data.loop_triangles)
    for p in o.data.polygons:
        p.use_smooth = False

if preview and reference:
    bpy.ops.import_scene.gltf(filepath=reference)
    for o in list(bpy.data.objects):
        if o.name in ("Icosphere", "Skeleton_Warrior_Helmet", "Skeleton_Warrior_Cloak"):
            bpy.data.objects.remove(o)
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    sc.cycles.samples = 24
    sc.cycles.device = "CPU"
    sc.render.resolution_x, sc.render.resolution_y = 1500, 900
    world = bpy.data.worlds.new("w")
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs[0].default_value = (0.09, 0.1, 0.13, 1)
    world.node_tree.nodes["Background"].inputs[1].default_value = 1.4
    sc.world = world
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.data.energy = 3.5
    sun.rotation_euler = (math.radians(52), 0, math.radians(-38))
    sc.collection.objects.link(sun)
    # three views side by side: turn the figure, not the camera
    everything = [o for o in bpy.data.objects if o.type in ("MESH", "ARMATURE") and o.parent is None]
    for i, yaw in enumerate((0.45, math.pi - 0.5, 1.75)):
        pivot = bpy.data.objects.new("pivot%d" % i, None)
        sc.collection.objects.link(pivot)
        pivot.location = ((i - 1) * 2.4, 0, 0)
        pivot.rotation_euler = (0, 0, yaw)
        for o in everything:
            d = o.copy() if i < 2 else o
            if d is not o:
                sc.collection.objects.link(d)
                for ch in o.children:
                    dc = ch.copy()
                    sc.collection.objects.link(dc)
                    dc.parent = d
                    for m in dc.modifiers:
                        if m.type == "ARMATURE":
                            m.object = d
            d.parent = pivot
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    cam.data.lens = 60
    cam.location = (0, -9.6, 1.65)
    cam.rotation_euler = (math.radians(88), 0, 0)
    sc.collection.objects.link(cam)
    sc.camera = cam
    sc.render.filepath = preview
    bpy.ops.render.render(write_still=True)
else:
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    path = os.path.join(out_dir, "shared_boss_graveking_regalia.glb")
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True, export_apply=True, export_yup=True,
                              export_vertex_color="ACTIVE", export_all_vertex_colors=False, export_materials="EXPORT", export_normals=True)
    print("EXPORTED tris", tris, "bytes", os.path.getsize(path))
