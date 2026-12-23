"""Hearthfen's noticeboard: oak posts on stone feet, five weathered boards, a shingled hood and five pinned notices.

  blender --background --python web/scripts/assets/build-noticeboard.py -- --out board.glb [--render board.png]

Modelled from nothing (no source asset), painted on the vertices, one mesh and one material. Faces +z in the game.
"""
import math, random, sys
import bpy, bmesh
from mathutils import Matrix, Vector, Euler, noise

argv = sys.argv[sys.argv.index("--") + 1:]
arg = lambda k: argv[argv.index("--" + k) + 1] if "--" + k in argv else None
rnd = random.Random(7)
lin = lambda c: c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4
rgb = lambda h: Vector([lin((h >> s & 255) / 255) for s in (16, 8, 0)])
OAK, BOARD, SHINGLE, STONE, IRON = 0x5a4632, 0x7d6143, 0x665a4d, 0x77716a, 0x3c3a3a
PAPER, INK, WAX, MOSS = 0xd9c9a4, 0x4a3a2c, 0x8e2f2f, 0x5a5240

bpy.ops.wm.read_factory_settings(use_empty=True)
bm = bmesh.new()
col = bm.loops.layers.float_color.new("Color")


def paint(faces, hexes, wear=.16):
    """Flat colour, broken up by grain, darker toward the ground and under the hood."""
    base = rgb(hexes) * rnd.uniform(.88, 1.1)
    for f in faces:
        for l in f.loops:
            p = l.vert.co
            n = noise.noise(Vector((p.x * 9, p.y * 9, p.z * 2.5)))
            shade = (1 + wear * n) * (.72 + .28 * min(1, p.z / .7)) * (.8 if f.normal.z < -.5 else 1.08 if f.normal.z > .5 else 1)
            l[col] = (*[max(0, min(1, c * shade)) for c in base], 1)


def box(size, at, rot=(0, 0, 0), hexes=OAK, bevel=.012, taper=0, jitter=0):
    r = bmesh.ops.create_cube(bm, size=1)
    vs = r["verts"]
    for v in vs:
        v.co = Vector((v.co.x * size[0], v.co.y * size[1], v.co.z * size[2]))
        if taper and v.co.z > 0:
            v.co.x *= 1 - taper; v.co.y *= 1 - taper
        v.co += Vector([rnd.uniform(-jitter, jitter) for _ in range(3)])
    fs = {f for v in vs for f in v.link_faces}
    if bevel:
        out = bmesh.ops.bevel(bm, geom=list({e for f in fs for e in f.edges}), offset=bevel, segments=1, affect="EDGES")
        fs = {f for v in out["verts"] for f in v.link_faces}
    m = Matrix.Translation(at) @ Euler(rot).to_matrix().to_4x4()
    bmesh.ops.transform(bm, matrix=m, verts=list({v for f in fs for v in f.verts}))
    bm.normal_update()
    paint(fs, hexes)
    return fs


# posts, feet, rails
for s in (-1, 1):
    box((.15, .15, 2.16), (s * .92, 0, 1.08), (0, s * .012, 0), OAK, .02, .06, .006)
    box((.36, .34, .2), (s * .92, 0, .09), (0, 0, s * .3), STONE, .05, .2, .02)
    box((.09, .07, .52), (s * .74, 0, 1.96), (0, -s * .8, 0), OAK, 0)
box((1.72, .07, .1), (0, .05, .98), hexes=OAK)
box((1.72, .07, .1), (0, .05, 1.8), hexes=OAK)
# five boards of uneven length, one of them cracked short
for i in range(5):
    box((1.68 - rnd.uniform(0, .05), .035, .178), (rnd.uniform(-.015, .015), -.01, .98 + i * .188), (0, rnd.uniform(-.008, .008), 0), BOARD, .008)
# a hood of split shingles, front and back, with a ridge
for side in (-1, 1):
    for row in range(2):
        for i in range(8):
            w = 2.24 / 8
            y, z = side * (.12 + row * .17), 2.3 - row * .13
            box((w - .012, .25, .028), (-1.12 + w * (i + .5), y, z + rnd.uniform(-.008, .008)), (-side * .64, rnd.uniform(-.03, .03), 0),
                MOSS if rnd.random() < .16 else SHINGLE, 0, 0, .008)
box((2.3, .1, .07), (0, 0, 2.4), hexes=OAK)


def sheet(cx, cz, w, h, tilt, seal, lines):
    """A curling parchment with a heading, ruled ink and a wax seal or an iron nail."""
    R = Matrix.Translation((cx, -.036, cz)) @ Matrix.Rotation(tilt, 4, "Y")
    NX, NZ = 3, 4
    def at(u, v, off=0):
        curl = .05 * max(0, abs(u - .5) * 2 - .55) ** 2 * (1.4 - v) + .07 * max(0, .3 - v) ** 2 * 6
        return R @ Vector(((u - .5) * w, -curl - off, (v - .5) * h))
    g = [[bm.verts.new(at(i / NX, j / NZ)) for i in range(NX + 1)] for j in range(NZ + 1)]
    fs = [bm.faces.new((g[j][i], g[j][i + 1], g[j + 1][i + 1], g[j + 1][i])) for j in range(NZ) for i in range(NX)]
    bm.normal_update(); paint(fs, PAPER, .1)
    def bar(u0, u1, v, t, hexes=INK):
        q = [bm.verts.new(at(u, vv, .004)) for u, vv in ((u0, v), (u1, v), (u1, v + t), (u0, v + t))]
        f = bm.faces.new(q); bm.normal_update(); paint([f], hexes, 0)
    bar(.2, .8, .8, .07)
    for k in range(lines):
        bar(.14, rnd.uniform(.62, .88), .68 - k * .11, .032)
    r = bmesh.ops.create_cone(bm, cap_ends=True, segments=8, radius1=.032 if seal else .014, radius2=.024 if seal else .01, depth=.014)
    p = at(.76, .14, .01) if seal else at(.5, .95, .006)
    bmesh.ops.transform(bm, matrix=Matrix.Translation(p) @ Matrix.Rotation(math.pi / 2, 4, "X"), verts=r["verts"])
    bm.normal_update(); paint({f for v in r["verts"] for f in v.link_faces}, WAX if seal else IRON, 0)


sheet(0, 1.42, .44, .6, .02, True, 5)
sheet(-.55, 1.5, .36, .46, -.06, True, 4)
sheet(.54, 1.55, .34, .42, .07, False, 4)
sheet(-.5, 1.06, .3, .28, .05, False, 2)
sheet(.52, 1.1, .36, .32, -.05, True, 3)

me = bpy.data.meshes.new("noticeboard")
bmesh.ops.triangulate(bm, faces=bm.faces)
bm.to_mesh(me)
me.color_attributes.active_color = me.color_attributes["Color"]
ob = bpy.data.objects.new("noticeboard", me)
bpy.context.scene.collection.objects.link(ob)
mat = bpy.data.materials.new("noticeboard"); mat.use_nodes = True
nt = mat.node_tree; b = nt.nodes["Principled BSDF"]; b.inputs["Roughness"].default_value = .9
vc = nt.nodes.new("ShaderNodeVertexColor"); vc.layer_name = "Color"
nt.links.new(vc.outputs[0], b.inputs["Base Color"])
me.materials.append(mat)
print("TRIANGLES", len(me.polygons), "LOWEST", round(min(v.co.z for v in me.vertices), 3))
bpy.context.view_layer.objects.active = ob; ob.select_set(True)
bpy.ops.export_scene.gltf(filepath=arg("out"), export_format="GLB", export_yup=True, export_vertex_color="ACTIVE", export_texcoords=False, use_selection=True)

if arg("render"):
    sc = bpy.context.scene
    cam = bpy.data.objects.new("c", bpy.data.cameras.new("c")); sc.collection.objects.link(cam); sc.camera = cam
    cam.location = (1.3, -4.2, 1.7); cam.rotation_euler = (Vector((0, 0, 1.25)) - cam.location).to_track_quat("-Z", "Y").to_euler()
    sun = bpy.data.objects.new("s", bpy.data.lights.new("s", "SUN")); sun.data.energy = 3.4; sun.data.color = (1, .85, .65); sun.rotation_euler = (.9, .1, .6); sc.collection.objects.link(sun)
    sc.world = bpy.data.worlds.new("w"); sc.world.use_nodes = True; sc.world.node_tree.nodes["Background"].inputs[0].default_value = (.3, .27, .4, 1)
    sc.render.engine = "CYCLES"; sc.cycles.samples = 24; sc.view_settings.view_transform = "Standard"
    sc.render.resolution_x = 760; sc.render.resolution_y = 760; sc.render.filepath = arg("render")
    bpy.ops.render.render(write_still=True)
