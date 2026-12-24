"""The toy theatre at the mouth of Cookie's courtyard: arch, curtains, wall lamps, the carpet in, and the pawed carpet out.

  blender --background --python web/scripts/assets/build-cookiearch.py -- --arch proscenium-arch-frame.glb --tabs house-tabs-on-track-open.glb \\
    --lamp house-lighting-bracket.glb --out cookiearch.glb [--render a.png]

The arch, the curtains and the lamp are from "Theatre Stage and Backstage" (3dassets.dev, CC0 1.0), in the Drive library. They
are resized to the castle's passage, and repainted on the vertices: worn velvet, tarnished gilt, wet oak. Cookie's face over the
arch and both carpets are modelled here. "glow" is drawn unlit by the game, which darkens it until the curtains part.
The front is +z in the game. A curtain hangs from its outer edge at x = 0 and is one metre wide, for the game to draw along.
"""
import math
import sys
import bpy, bmesh
from mathutils import Matrix, Vector, noise

argv = sys.argv[sys.argv.index("--") + 1:]
arg = lambda k: argv[argv.index("--" + k) + 1] if "--" + k in argv else None
lin = lambda c: c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4
rgb = lambda h: Vector([lin((h >> s & 255) / 255) for s in (16, 8, 0)])
WINE, FOLD, GILT, DULL, OAK, CREAM, INK, BEAK, LAMP, RUG, DARK = 0xa8323a, 0x4a1420, 0xd9a852, 0x7d5426, 0x5a4030, 0xf0e2c4, 0x1d1a22, 0xe0913a, 0xffb45a, 0x5c2430, 0x2e1119
WIDE, TALL, DEEP = 2.42 / 5.06, 5.8 / 6.44, .8

bpy.ops.wm.read_factory_settings(use_empty=True)
mixed = lambda a, b, k: a.lerp(b, max(0, min(1, k)))


def pieces(path):
    """Each mesh of a model, in the world's space, with the name of its material."""
    old = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    bpy.context.view_layer.update()
    for o in [o for o in bpy.data.objects if o not in old and o.type == "MESH"]:
        bm = bmesh.new()
        bm.from_mesh(o.data)
        bm.transform(o.matrix_world)
        for l in list(bm.loops.layers.uv): bm.loops.layers.uv.remove(l)
        yield o.name, o.data.materials[0].name.split(".")[0], bm


def thin(bm, degrees):
    """Fewer triangles for the same shape: what is as good as flat becomes one face."""
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    bmesh.ops.dissolve_limit(bm, angle_limit=math.radians(degrees), verts=bm.verts, edges=bm.edges)
    return bm


def paint(bm, shade, slot=0, faces=None):
    col = bm.loops.layers.float_color.get("Color") or bm.loops.layers.float_color.new("Color")
    bm.normal_update()
    for f in faces or bm.faces:
        f.material_index = slot
        for l in f.loops: l[col] = (*[max(0, min(1, v)) for v in shade(l.vert.co, f.normal)], 1)
    return bm


def join(name, bms):
    out = bmesh.new()
    out.loops.layers.float_color.new("Color")
    for b in bms:
        me = bpy.data.meshes.new("part")
        b.to_mesh(me)
        out.from_mesh(me)
    bmesh.ops.triangulate(out, faces=out.faces)
    me = bpy.data.meshes.new(name)
    out.to_mesh(me)
    me.color_attributes.active_color = me.color_attributes["Color"]
    return me


wear = lambda p, k=6: noise.noise(p * k) * .5 + .5
velvet = lambda p, n: mixed(rgb(FOLD), rgb(WINE), .35 + .5 * wear(p, 3) + .25 * n.z)
gilt = lambda p, n: mixed(rgb(DULL), rgb(GILT), .35 + .6 * wear(p, 5) + .3 * n.z)
oak = lambda p, n: mixed(rgb(OAK) * .55, rgb(OAK), wear(p * Vector((1, 1, .25)), 9))
flat = lambda h: lambda p, n: rgb(h) * (1 + .2 * noise.noise(p * 11))
SHADES = {"velvet": velvet, "gilt": gilt, "boards": oak, "cream": flat(LAMP), "glow": flat(LAMP)}

arch = []
for _, mat, bm in pieces(arg("arch")):
    thin(bm, 6).transform(Matrix.Diagonal((WIDE, DEEP, TALL, 1)))
    arch.append(paint(bm, SHADES[mat]))
for side in (-1, 1):
    for _, mat, bm in pieces(arg("lamp")):
        thin(bm, 9).transform(Matrix.Translation((side * 2.06, -.4, 2.55)) @ Matrix.Scale(1.7, 4))
        arch.append(paint(bm, SHADES[mat], int(mat in ("glow", "cream"))))


def disc(cx, cz, rx, rz, y, thick, shade, slot=0, n=20, turn=0.0, rim=True):
    """A flat round, facing the front, with a rim where it would be seen."""
    bm = bmesh.new()
    at = lambda k: (math.cos(k * math.tau / n + turn) * rx, math.sin(k * math.tau / n + turn) * rz)
    front = [bm.verts.new((cx + at(k)[0], y, cz + at(k)[1])) for k in range(n)]
    bm.faces.new(front)
    back = [bm.verts.new((v.co.x, y + thick, v.co.z)) for v in front] if rim else []
    for k in range(n if rim else 0): bm.faces.new((front[k], back[k], back[(k + 1) % n], front[(k + 1) % n]))
    return paint(bm, shade, slot)


# Cookie looks down from the arch: a gilt round, the black head, cream cheeks, a beak, a hat, and two button eyes that light
Y, Z = -.5, 5.1


def visage(n, holes):
    """`n`: how round. The buttons' holes are lost at the size of the small ones."""
    face = [disc(0, Z, .86, .84, Y, .14, gilt, n=n), disc(0, Z - .02, .72, .7, Y - .05, .1, flat(INK), n=n, rim=holes)]
    for s in (-1, 1):
        face += [disc(s * .27, Z - .1, .34, .42, Y - .09, .06, flat(CREAM), n=n * 3 // 4, rim=False), disc(s * .27, Z + .06, .19, .19, Y - .12, .05, flat(INK), n=n * 2 // 3, rim=holes), disc(s * .27, Z + .06, .14, .14, Y - .15, .04, flat(0xff7a3a), 1, n=n * 3 // 5)]
        if holes: face += [disc(s * .27 + dx, Z + .06 + dz, .024, .024, Y - .165, .02, flat(INK), n=6, rim=False) for dx, dz in ((-.045, .045), (.045, .045), (-.045, -.045), (.045, -.045))]
    beak = bmesh.new()
    tip = beak.verts.new((0, Y - .5, Z - .3))
    rim = [beak.verts.new((math.cos(k * math.tau / 8) * .19, Y - .1, Z - .2 + math.sin(k * math.tau / 8) * .14)) for k in range(8)]
    for k in range(8): beak.faces.new((rim[k], tip, rim[(k + 1) % 8]))
    bmesh.ops.recalc_face_normals(beak, faces=beak.faces)
    face.append(paint(beak, flat(BEAK)))
    for w, z0, z1, h in ((.62, .6, .7, INK), (.4, .7, 1.22, INK), (.415, .72, .84, WINE)):
        hat = bmesh.new()
        bmesh.ops.create_cube(hat, size=1, matrix=Matrix.Translation((.05, Y - .06, Z + (z0 + z1) / 2)) @ Matrix.Rotation(.08, 4, "Y") @ Matrix.Diagonal((w * 2, .2 + w * .2, z1 - z0, 1)))
        face.append(paint(hat, flat(h)))
    return face


face = visage(24, True)
# and again, small, on each doorpost under the lamp: on a phone held sideways the arch itself is out of the picture
small = []
for s in (-1, 1):
    for c in visage(12, False):
        c.transform(Matrix.Translation((s * 2.02, -.48, 1.62)) @ Matrix.Scale(.46, 4) @ Matrix.Translation((0, -Y, -Z)))
        small.append(c)
arch_me = join("arch", arch + face + small)

# one curtain, folds and gilt hem, drawn out from its outer edge
tab = []
for name, mat, bm in pieces(arg("tabs")):
    if not name.startswith("tab-left") or mat == "black": continue
    bm.transform(Matrix.Translation((0, .2, 0)) @ Matrix.Diagonal((1 / 2.2, 1, 4.85 / 5.2, 1)) @ Matrix.Translation((3.77, 0, 0)))
    thin(bm, 14)
    bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, 0, 1.4), plane_no=(0, 0, 1))
    # deep in the folds, and low where the dust is, the cloth goes dark
    tab.append(paint(bm, (lambda p, n: mixed(rgb(FOLD), rgb(WINE), .2 + .75 * abs(n.y) - 1.6 * (p.y - .12) + .2 * wear(p, 4)) * (.7 + .3 * min(1, p.z / 1.4))) if mat == "velvet" else gilt))
curtain_me = join("curtain", tab)


def runner(name, length, marks):
    """A carpet a metre and a half wide from y = 0 away from the front, frayed, with a cream stripe down each side."""
    bm = bmesh.new()
    xs = [-.76, -.64, -.55, 0, .55, .64, .76]
    rows = round(length * .8)
    grid = [[bm.verts.new((x * (1 + (.05 * noise.noise(Vector((x * 3, j * .7, 1))) if abs(x) > .7 else 0)), j * length / rows, .035 + .012 * noise.noise(Vector((x, j * .5, 5))))) for x in xs] for j in range(rows + 1)]
    stripe = []
    for j in range(rows):
        for i in range(6):
            f = bm.faces.new((grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]))
            if i in (1, 4): stripe.append(f)
    parts = [paint(bm, lambda p, n: mixed(rgb(DARK), rgb(RUG), .3 + .75 * wear(p, 2.3)))]
    paint(bm, lambda p, n: mixed(rgb(DULL) * .6, rgb(CREAM) * .55, .2 + .6 * wear(p, 4)), 0, stripe)
    if marks:
        # a bear went this way: pad, four toes, a claw off each, pointing on
        pm = bmesh.new()
        blot = lambda cx, cy, rx, ry, k=7: pm.faces.new([pm.verts.new((cx + math.cos(a * math.tau / k) * rx, cy + math.sin(a * math.tau / k) * ry, .06)) for a in range(k)])
        for j, y in enumerate(marks):
            x = .22 if j % 2 else -.22
            blot(x, y, .24, .17)
            for dx, dy in ((-.22, .2), (-.08, .3), (.08, .3), (.22, .2)):
                blot(x + dx, y + dy, .066, .09)
                pm.faces.new([pm.verts.new((x + dx * 1.15 + a, y + dy + b, .06)) for a, b in ((-.03, .1), (.03, .1), (0, .22))])
        parts.append(paint(pm, flat(CREAM)))
    return join(name, parts)


# and on the far gate, the size of the thing that made them, one print in the same lime wash
print_bm = bmesh.new()
blots = [(0, -.32, .78, .56)] + [(dx, .46 + dz, .24, .33) for dx, dz in ((-.8, -.16), (-.28, .16), (.28, .16), (.8, -.16))]
for cx, cz, rx, rz in blots: print_bm.faces.new([print_bm.verts.new((cx + math.cos(k * math.tau / 14) * rx * (1 + .07 * noise.noise(Vector((k, cx, 2)))), 0, cz + math.sin(k * math.tau / 14) * rz)) for k in range(14)])
for cx, cz, _, rz in blots[1:]: print_bm.faces.new([print_bm.verts.new((cx * 1.08 + a, 0, cz + rz + b)) for a, b in ((-.09, .06), (.09, .06), (0, .42))])
print_bm.transform(Matrix.Translation((0, 0, .9)))
print_me = join("print", [paint(print_bm, lambda p, n: mixed(rgb(DULL), rgb(CREAM), .35 + .8 * wear(p, 4)))])

runner_me, pawed_me = runner("runner", 9, []), runner("pawed", 10.6, [1 + 1.45 * k for k in range(7)])

for o in list(bpy.data.objects): bpy.data.objects.remove(o)
for m in list(bpy.data.materials): bpy.data.materials.remove(m)  # the sources have a "glow" of their own
mats = []
for name in ("frame", "glow"):
    mat = bpy.data.materials.new(name); mat.use_nodes = True
    nt = mat.node_tree; b = nt.nodes["Principled BSDF"]; b.inputs["Roughness"].default_value = .85
    vc = nt.nodes.new("ShaderNodeVertexColor"); vc.layer_name = "Color"
    nt.links.new(vc.outputs[0], b.inputs["Base Color"])
    mats.append(mat)
for name, me in (("arch", arch_me), ("curtain", curtain_me), ("runner", runner_me), ("pawed", pawed_me), ("print", print_me)):
    for m in mats: me.materials.append(m)
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    ob.select_set(True)
    print("TRIANGLES", name, len(me.polygons), "GLOW", sum(p.material_index for p in me.polygons), "SIZE", [round(v, 2) for v in ob.dimensions], "FROM", [round(min(v.co[i] for v in me.vertices), 2) for i in range(3)])
bpy.ops.export_scene.gltf(filepath=arg("out"), export_format="GLB", export_yup=True, export_vertex_color="ACTIVE", export_texcoords=False, use_selection=True)

if arg("render"):
    sc = bpy.context.scene
    c = bpy.data.objects["curtain"]; c.location = (-1.8, 0, 0); c.scale.x = .62
    d = bpy.data.objects.new("other", curtain_me); d.location = (1.8, 0, 0); d.scale.x = -.62; sc.collection.objects.link(d)
    bpy.data.objects["runner"].location.y = -6
    bpy.data.objects["pawed"].location = (3.6, -6, 0)
    bpy.data.objects["print"].location = (4.2, 0, 3)
    cam = bpy.data.objects.new("c", bpy.data.cameras.new("c")); sc.collection.objects.link(cam); sc.camera = cam
    cam.location = (.8, -11, 2.6); cam.rotation_euler = (Vector((.8, 0, 2.7)) - cam.location).to_track_quat("-Z", "Y").to_euler()
    sun = bpy.data.objects.new("s", bpy.data.lights.new("s", "SUN")); sun.data.energy = 3.2; sun.data.color = (1, .85, .65); sun.rotation_euler = (.9, .1, .6); sc.collection.objects.link(sun)
    sc.world = bpy.data.worlds.new("w"); sc.world.use_nodes = True; sc.world.node_tree.nodes["Background"].inputs[0].default_value = (.3, .27, .4, 1)
    sc.render.engine = "CYCLES"; sc.cycles.samples = 16; sc.view_settings.view_transform = "Standard"
    sc.render.resolution_x = 1000; sc.render.resolution_y = 760; sc.render.filepath = arg("render")
    bpy.ops.render.render(write_still=True)
