"""Cookie's Blade and Cookie's Pickaxe: a wind-up toy's things, "painted wood over brass".

  blender --background --python web/scripts/cookie-gifts/make_cookie_gifts.py -- blade - <stage.glb>
  blender --background --python web/scripts/cookie-gifts/make_cookie_gifts.py -- pick <pickaxe.glb> <stage.glb>

The pick starts from "Pickaxe" (KayKit RPG Tools Bits, CC0 1.0; Drive asset library D-R2-476). The blade is modelled here
to match it: the library's "Gear-Toothed Sword" (D-R2-333) was tried first, but is over the hero_prop budget and falls
apart when thinned to fit. Each leaves standing on y = 0 along +Y, flat in the x plane as weapons.ts
builds swords and picks. The small versions for the Low tier are built in code (src/game/play/cookie-gifts.ts).
"""
import bpy, bmesh, math, sys
import numpy as np

what, src, out = sys.argv[sys.argv.index("--") + 1:][:3]
RED, BRASS, IVORY, DARK = (.37, .045, .035), (.60, .33, .07), (.78, .66, .46), (.05, .035, .03)
PAINTS = [RED, BRASS, IVORY, DARK]

bpy.ops.wm.read_factory_settings(use_empty=True)
if src != "-":
    bpy.ops.import_scene.gltf(filepath=src)
    ob = next(o for o in bpy.context.scene.objects if o.type == "MESH")
    ob.data.transform(ob.matrix_world)
    ob.parent = None
    ob.matrix_basis.identity()
else:
    ob = bpy.data.objects.new("blade", bpy.data.meshes.new("blade"))
    bpy.context.scene.collection.objects.link(ob)
bpy.context.view_layer.objects.active = ob
ob.select_set(True)


def tris(o):
    return sum(len(p.vertices) - 2 for p in o.data.polygons)


def picture():
    links = (l for n in ob.data.materials[0].node_tree.nodes if n.type == "TEX_IMAGE" for l in n.outputs[0].links)
    img = next(l.from_node.image for l in links if l.to_socket.name in ("Base Color", "Color", "A", "A_Color"))
    return img.size[0], img.size[1], np.array(img.pixels[:]).reshape(img.size[1], img.size[0], 4)


def skin(img):
    m = bpy.data.materials.new("cookie_" + what)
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

    def clock(self, z, deep):
        """A clock gear with an ivory face and a keyhole, on each side."""
        ring = lambda r: [(math.cos(i * math.pi / 5) * r, math.sin(i * math.pi / 5) * r) for i in range(10)]
        gear = [(math.cos(t) * r, math.sin(t) * r) for i in range(8) for t, r in
                ((i * math.pi / 4 + d, q) for d, q in ((-.26, .044), (-.17, .06), (.17, .06), (.26, .044)))]
        for s in (-1, 1):
            self.slab(gear, s * deep * .8, s * (deep + .012), BRASS, (0, z))
            self.slab(ring(.033), s * deep, s * (deep + .017), IVORY, (0, z))
            self.slab([(-.006, -.004), (-.011, .010), (0, .019), (.011, .010), (.006, -.004), (.011, -.02), (-.011, -.02)], s * deep, s * (deep + .0195), DARK, (0, z))


def blade():
    bm = bmesh.new()
    kinds = []
    m = Maker(bm, kinds)
    # the blade: a red board between two brass edges, a broad toy's point
    ring = lambda z, w, t, x=0: [(x - w, 0, z), (x - w * .66, -t, z), (x + w * .66, -t, z), (x + w, 0, z), (x + w * .66, t, z), (x - w * .66, t, z)]
    m.loft([ring(.25, .050, .016), ring(.40, .054, .016), ring(.70, .058, .015), ring(.97, .062, .014), ring(1.03, .054, .012), ring(1.12, .006, .003)],
           lambda i, j: BRASS if j in (0, 2, 3, 5) or i > 3 else IVORY if i == 0 else RED)
    # gear teeth down its back
    for i in range(9):
        z = .35 + i * .068
        w = .053 + .009 * (z - .3)
        m.slab([(-w - .02, z - .013), (-w + .012, z - .02), (-w + .012, z + .02), (-w - .02, z + .013)], -.011, .011, BRASS)
    # guard, clock, wrapped grip, and the key that winds it
    m.loft([[(x, math.cos(j * math.pi / 3) * r, .235 + d + math.sin(j * math.pi / 3) * r) for j in range(6)] for x, r, d in
            ((-.135, .012, .012), (-.122, .022, .010), (-.10, .015, .004), (-.03, .021, 0), (.03, .021, 0), (.10, .015, .004), (.122, .022, .010), (.135, .012, .012))], lambda i, j: BRASS)
    m.round([(.195, .024), (.205, .032), (.262, .032), (.27, .026)], BRASS, 10)
    m.clock(.235, .030)
    m.round([(.072, .021), (.086, .025), (.100, .022), (.114, .025), (.128, .022), (.142, .025), (.156, .022), (.170, .025), (.182, .022), (.197, .024)], IVORY)
    m.round([(.040, .008), (.048, .016), (.064, .024), (.074, .024)], BRASS)
    lobe = [(math.cos(i * math.pi / 4) * .024, math.sin(i * math.pi / 4) * .020) for i in range(8)]
    hole = [(x * .45, z * .45) for x, z in lobe]
    for s in (-1, 1):
        m.slab(lobe, -.006, .006, BRASS, (s * .024, .024))
        for f in (-1, 1):
            m.slab(hole, 0, f * .0068, DARK, (s * .025, .024))
    finish(bm, kinds)


def pick():
    P = np.array([v.co for v in ob.data.vertices])
    z = (P[:, 2] - P[:, 2].min()) * .78 / np.ptp(P[:, 2])
    k = .78 / np.ptp(P[:, 2])
    for v, q in zip(ob.data.vertices, np.stack([P[:, 0] * k * np.where(abs(P[:, 0]) > .1, .72, .82), P[:, 1] * k * .82, z], 1)):
        v.co = q
    W, H, px = picture()
    uv = ob.data.uv_layers.active.data
    col = {}
    for p in ob.data.polygons:
        u = np.mean([uv[i].uv[:] for i in p.loop_indices], 0)
        c = px[int(u[1] * H) % H, int(u[0] * W) % W, :3]
        kind = BRASS if c[2] > c[0] else IVORY if c[1] > .7 * c[0] else RED
        col[p.index] = kind
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bm.faces.ensure_lookup_table()
    mark = bm.faces.layers.int.new("kind")
    for f in bm.faces:
        f[mark] = PAINTS.index(col[f.index])
    # two ivory bands round the haft
    for z in (.36, .385, .41, .435):
        red = [f for f in bm.faces if f[mark] == 0 and .2 < f.calc_center_median().z < .6]
        bmesh.ops.bisect_plane(bm, geom=red + list({v for f in red for v in f.verts} | {e for f in red for e in f.edges}), plane_co=(0, 0, z), plane_no=(0, 0, 1))
    for f in bm.faces:
        z = f.calc_center_median().z
        if f[mark] == 0 and (.36 < z < .385 or .41 < z < .435):
            f[mark] = 2
    bm.faces.ensure_lookup_table()
    kinds = [PAINTS[f[mark]] for f in bm.faces]
    top = max((v.co for v in bm.verts if abs(v.co.x) > .15), key=lambda c: c.z).z - .035
    old = len(kinds)
    Maker(bm, kinds).clock(top, max(abs(v.co.y) for v in bm.verts if abs(v.co.x) < .05 and abs(v.co.z - top) < .05))
    finish(bm, kinds, old)


def finish(bm, kinds, old=0):
    bm.faces.ensure_lookup_table()
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[old:])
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
    # thirty years in a dead castle: chips down to the brass, and grime
    chips = new("ShaderNodeTexNoise")
    chips.inputs["Scale"].default_value, chips.inputs["Detail"].default_value = 26, 6
    l.new(at.outputs["Object"], chips.inputs["Vector"])
    where = new("ShaderNodeMapRange")
    where.inputs["From Min"].default_value, where.inputs["From Max"].default_value = .565, .60
    l.new(chips.outputs[0], where.inputs["Value"])
    chipped = new("ShaderNodeMix", data_type="RGBA")
    chipped.inputs[7].default_value = (.20, .115, .035, 1)
    l.new(where.outputs[0], chipped.inputs[0])
    l.new(paint.outputs[0], chipped.inputs[6])
    mul = new("ShaderNodeVectorMath", operation="SCALE")
    l.new(chipped.outputs[2], mul.inputs[0])
    l.new(both.outputs[0], mul.inputs["Scale"])
    em, o = new("ShaderNodeEmission"), new("ShaderNodeOutputMaterial")
    l.new(mul.outputs[0], em.inputs[0])
    l.new(em.outputs[0], o.inputs[0])
    img = bpy.data.images.new("cookie_pick", 512, 512)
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


{"blade": blade, "pick": pick}[what]()
ob.name = ob.data.name = "cookie_" + what
for p in ob.data.polygons:
    p.use_smooth = True
ob.data.set_sharp_from_angle(angle=math.radians(35))
bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", use_selection=True, export_yup=True)
co = np.array([v.co for v in ob.data.vertices])
print("COOKIE", what, "tris", tris(ob), "from", co.min(0).round(3), "to", co.max(0).round(3))
