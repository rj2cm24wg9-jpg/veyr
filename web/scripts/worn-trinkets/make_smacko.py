"""Smacko, Boe's sword: "a fast sword with a collar-bell guard. Boe's last game, and his best."

  blender --background --python web/scripts/worn-trinkets/make_smacko.py -- <stage.glb>

Modelled here from nothing: a broad, light blade that has been chewed, his red collar buckled round it for a guard with
the bell still on, and a knuckle of bone for a pommel. Stands on y = 0 along +Y, flat in the x plane as weapons.ts builds
swords. The small version for the Low tier is built in code (src/game/play/smacko.ts).
"""
import bpy, bmesh, math, sys
import numpy as np
from mathutils import Vector

out = sys.argv[sys.argv.index("--") + 1]
STEEL, EDGE, RED, BRASS, BONE, HIDE, DARK = (.23, .25, .28), (.52, .54, .56), (.34, .025, .02), (.60, .33, .07), (.62, .50, .33), (.11, .055, .03), (.02, .015, .012)

bpy.ops.wm.read_factory_settings(use_empty=True)
ob = bpy.data.objects.new("smacko", bpy.data.meshes.new("smacko"))
bpy.context.scene.collection.objects.link(ob)
bpy.context.view_layer.objects.active = ob
ob.select_set(True)


def skin(img):
    m = bpy.data.materials.new("smacko")
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Metallic"].default_value, b.inputs["Roughness"].default_value = 0, .55
    t = m.node_tree.nodes.new("ShaderNodeTexImage")
    t.image = img
    m.node_tree.links.new(t.outputs[0], b.inputs["Base Color"])
    ob.data.materials.clear()
    ob.data.materials.append(m)


class Maker:
    """Adds painted solids to one mesh, and remembers the paint of each face."""

    def __init__(self, bm, kinds):
        self.bm, self.kinds = bm, kinds

    def face(self, verts, kind):
        self.bm.faces.new(verts)
        self.kinds.append(kind)

    def loft(self, rings, paint):
        """Joins rings of points; `paint(ring, side)` gives each side's colour. Both ends are closed."""
        R = [[self.bm.verts.new(p) for p in r] for r in rings]
        n = len(R[0])
        for i in range(len(R) - 1):
            for j in range(n):
                self.face([R[i][j], R[i][(j + 1) % n], R[i + 1][(j + 1) % n], R[i + 1][j]], paint(i, j))
        self.face(R[0][::-1], paint(0, 0))
        self.face(R[-1], paint(len(R) - 2, 0))

    def round(self, sections, kind, sides=8, flat=1.0):
        """A turned piece up the z axis: (height, radius) or (height, radius, paint of the stretch above it)."""
        self.loft([[(math.cos(2 * math.pi * j / sides) * s[1], math.sin(2 * math.pi * j / sides) * s[1] * flat, s[0]) for j in range(sides)] for s in sections],
                  lambda i, j: sections[i][2] if len(sections[i]) > 2 else kind)

    def slab(self, points, y0, y1, kind, at=(0, 0)):
        self.loft([[(at[0] + x, y, at[1] + z) for x, z in points] for y in (y0, y1)], lambda i, j: kind)


def smacko():
    bm = bmesh.new()
    kinds = []
    m = Maker(bm, kinds)
    # the blade: (height, back edge, front edge, thickness); the front is the sharp one, and swells like a paddle
    rows = [(.235, -.030, .032, .012), (.36, -.031, .036, .012), (.44, -.032, .040, .011), (.455, -.018, .040, .011), (.475, -.016, .041, .011), (.49, -.033, .042, .011),
            (.55, -.034, .046, .011), (.565, -.021, .047, .011), (.58, -.019, .048, .011), (.60, -.035, .049, .011), (.70, -.036, .056, .010), (.78, -.034, .058, .010),
            (.86, -.022, .054, .008), (.92, .004, .040, .006), (.955, .020, .026, .002)]
    def ring(z, a, b, t):
        c = a + (b - a) * .62
        return [(a, 0, z), (a + .010, -t, z), (c, -t, z), (b, 0, z), (c, t, z), (a + .010, t, z)]
    m.loft([ring(*r) for r in rows], lambda i, j: EDGE if j in (2, 3) else DARK if j in (0, 5) and i in (2, 3, 4, 6, 7, 8) else STEEL)
    # grip: hide wound round it, and a knuckle of bone
    m.round([(.052, .017), (.066, .021), (.080, .018), (.094, .0215), (.108, .018), (.122, .0215), (.136, .018), (.150, .0215), (.164, .018), (.178, .021), (.20, .019)], HIDE, 8)
    m.round([(.022, .012), (.034, .020), (.048, .020), (.058, .014)], BONE, 8)
    for s in (-1, 1):
        m.loft([[(s * .014 + math.cos(k * math.pi / 3) * r, math.sin(k * math.pi / 3) * r, z) for k in range(6)] for z, r in ((0, .006), (.006, .015), (.020, .018), (.034, .012))], lambda i, j: BONE)
    # the collar: a leather hoop round the foot of the blade, edged, studded, dipping at the front where the bell hangs
    N = 16
    def hoop(rx, ry, z0, z1, kind, th=.007):
        pts = []
        for k in range(N):
            a = 2 * math.pi * k / N
            c, s_ = math.cos(a), math.sin(a)
            dip = -.012 * c
            pts.append([(c * (rx - th), s_ * (ry - th), z0 + dip), (c * rx, s_ * ry, z0 + dip), (c * rx, s_ * ry, z1 + dip), (c * (rx - th), s_ * (ry - th), z1 + dip)])
        V = [[bm.verts.new(p) for p in r] for r in pts]
        for k in range(N):
            for j in range(4):
                m.face([V[k][j], V[(k + 1) % N][j], V[(k + 1) % N][(j + 1) % 4], V[k][(j + 1) % 4]], kind)
    hoop(.088, .050, .200, .242, RED)
    hoop(.091, .053, .194, .204, HIDE)
    hoop(.091, .053, .238, .248, HIDE)
    m.slab([(-.086, .204), (.086, .204), (.086, .238), (-.086, .238)], -.010, .010, HIDE)  # what holds the collar to the sword
    for k in range(1, N, 2):
        a = 2 * math.pi * k / N
        if abs(math.cos(a)) > .95:
            continue
        c, s_ = math.cos(a), math.sin(a)
        z = .221 - .012 * c
        t = (-s_, c)
        P = [(c * .087, s_ * .049)] * 4
        base = [(P[0][0] + t[0] * u, P[0][1] + t[1] * u, z + v) for u, v in ((-.008, 0), (0, -.008), (.008, 0), (0, .008))]
        tip = [(p[0] + c * .009, p[1] + s_ * .009, z + (p[2] - z) * .35) for p in base]
        m.loft([base, tip], lambda i, j: BRASS)
    # the bell: a round hound bell, slit across the bottom, on a loop at the front
    bx, bz, R = .108, .172, .031
    sec = [(-1, .22), (-.80, .62), (-.38, .94), (-.10, 1.0), (-.06, 1.09), (.06, 1.09), (.10, 1.0), (.45, .90), (.82, .58), (1, .24), (1.32, .20)]
    m.loft([[(bx + math.cos(k * math.pi / 5) * r * R, math.sin(k * math.pi / 5) * r * R, bz + z * R) for k in range(10)] for z, r in sec],
           lambda i, j: DARK if i in (0, 1) and j in (0, 4, 5, 9) else BRASS)
    m.loft([[(x, y, z) for x, y in ((bx - .026, -.007), (bx + .004, -.007), (bx + .004, .007), (bx - .026, .007))] for z in (.196, .222)], lambda i, j: BRASS)
    finish(bm, kinds)


def outward(bm):
    """Turns every separate piece right side out, by the sign of its volume."""
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    left = set(bm.faces)
    while left:
        piece, todo = [], [left.pop()]
        while todo:
            f = todo.pop()
            piece.append(f)
            near = {g for e in f.edges for g in e.link_faces} & left
            left -= near
            todo += near
        mid = sum((f.calc_center_median() for f in piece), Vector()) / len(piece)
        if sum((f.calc_center_median() - mid).dot(f.normal) * f.calc_area() for f in piece) < 0:
            bmesh.ops.reverse_faces(bm, faces=piece)


CHIPS = .60, .64  # where the noise turns to dirt; higher is cleaner


def finish(bm, kinds):
    outward(bm)
    layer = bm.loops.layers.color.new("paint")
    bm.faces.ensure_lookup_table()
    for f, kind in zip(bm.faces, kinds):
        for l in f.loops:
            l[layer] = (*(c ** (1 / 2.2) for c in kind), 1)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    bm.to_mesh(ob.data)
    bm.free()
    # brushwork, shade in the corners and worn edges, baked into one map
    while ob.data.uv_layers:
        ob.data.uv_layers.remove(ob.data.uv_layers[0])
    ob.data.uv_layers.new(name="UVMap")
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=.012)
    bpy.ops.object.mode_set(mode="OBJECT")
    m = bpy.data.materials.new("bake")
    m.use_nodes = True
    n, l = m.node_tree.nodes, m.node_tree.links
    n.clear()
    new = lambda t, **k: [node := n.new(t), [setattr(node, a, b) for a, b in k.items()]][0]
    paint = new("ShaderNodeVertexColor", layer_name="paint")
    noise = new("ShaderNodeTexNoise")
    place, at = new("ShaderNodeMapping"), new("ShaderNodeTexCoord")
    place.inputs["Scale"].default_value = (60, 60, 5)
    l.new(at.outputs["Object"], place.inputs["Vector"])
    l.new(place.outputs[0], noise.inputs["Vector"])
    ao = new("ShaderNodeAmbientOcclusion", samples=16)
    ao.inputs["Distance"].default_value = .06
    shade = new("ShaderNodeMath", operation="MULTIPLY_ADD")
    shade.inputs[1].default_value, shade.inputs[2].default_value = .9, .5
    l.new(noise.outputs[0], shade.inputs[0])
    both = new("ShaderNodeMath", operation="MULTIPLY")
    l.new(shade.outputs[0], both.inputs[0])
    l.new(ao.outputs["AO"], both.inputs[1])
    # years in a kennel cave: old dirt and rust
    chips = new("ShaderNodeTexNoise")
    chips.inputs["Scale"].default_value, chips.inputs["Detail"].default_value = 26, 6
    l.new(at.outputs["Object"], chips.inputs["Vector"])
    where = new("ShaderNodeMapRange")
    where.inputs["From Min"].default_value, where.inputs["From Max"].default_value = CHIPS
    l.new(chips.outputs[0], where.inputs["Value"])
    chipped = new("ShaderNodeMix", data_type="RGBA")
    chipped.inputs[7].default_value = (.055, .035, .025, 1)
    l.new(where.outputs[0], chipped.inputs[0])
    l.new(paint.outputs[0], chipped.inputs[6])
    mul = new("ShaderNodeVectorMath", operation="SCALE")
    l.new(chipped.outputs[2], mul.inputs[0])
    l.new(both.outputs[0], mul.inputs["Scale"])
    em, o = new("ShaderNodeEmission"), new("ShaderNodeOutputMaterial")
    l.new(mul.outputs[0], em.inputs[0])
    l.new(em.outputs[0], o.inputs[0])
    img = bpy.data.images.new("smacko", 512, 512)
    t = new("ShaderNodeTexImage", image=img)
    n.active = t
    ob.data.materials.clear()
    ob.data.materials.append(m)
    sc = bpy.context.scene
    sc.render.engine, sc.cycles.samples = "CYCLES", 16
    sc.render.bake.margin = 6
    bpy.ops.object.bake(type="EMIT")
    img.pack()
    ob.data.color_attributes.remove(ob.data.color_attributes["paint"])
    skin(img)


def export(name):
    ob.name = ob.data.name = name.lower()
    for p in ob.data.polygons:
        p.use_smooth = True
    ob.data.set_sharp_from_angle(angle=math.radians(35))
    bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", use_selection=True, export_yup=True)
    co = np.array([v.co for v in ob.data.vertices])
    print(name, "tris", len(ob.data.polygons), "from", co.min(0).round(3), "to", co.max(0).round(3))


if __name__ == "__main__":  # boss-arms/make_boss_arms.py borrows the maker and the paint
    smacko()
    export("SMACKO")
