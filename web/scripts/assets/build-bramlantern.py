"""The lanterns down Cookie's hill to Bram's stones, and the paw board where the road turns off.

  blender --background --python web/scripts/assets/build-bramlantern.py -- --src pp_post-lantern_kay-lousberg.glb --out bramlantern.glb [--render l.png]

The lantern is Kay Lousberg's "Post Lantern" (KayKit Halloween Bits, CC0 1.0), from the Drive library, the sister of the one
on the Hearthfen noticeboard. Its texture is read once and dropped: post and frame are repainted on the vertices as wet oak and
iron, the panes sit on a second material ("glow", which the game draws unlit and darkens until Cookie is down), and so does the paint on the board. The stones at
its foot and the board are modelled here. The arm reaches along +z in the game; the board, its own object, points along +x.
"""
import math
import sys
import bpy, bmesh
from mathutils import Matrix, Vector, noise

argv = sys.argv[sys.argv.index("--") + 1:]
arg = lambda k: argv[argv.index("--" + k) + 1] if "--" + k in argv else None
lin = lambda c: c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4
rgb = lambda h: Vector([lin((h >> s & 255) / 255) for s in (16, 8, 0)])
OAK, PALE, MOSS, IRON, WORN, STONE, PAINT = 0x6b5038, 0x9a7a55, 0x5f6b3a, 0x46403b, 0x7d6a55, 0x8a8172, 0xffefc6
SCALE = .86

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=arg("src"))
bpy.context.view_layer.update()
img = bpy.data.images[0]
W, H = img.size
px = list(img.pixels)
texel = lambda uv: Vector([lin(c) for c in px[(int(uv.y % 1 * H) % H * W + int(uv.x % 1 * W) % W) * 4:][:3]])


def paint(bm, col, faces, hexes, moss=0.0):
    for f in faces:
        for l in f.loops:
            p = l.vert.co
            c = rgb(hexes) * (1 + .22 * noise.noise(p * 7))
            if moss: c = c.lerp(rgb(MOSS), max(0, min(1, (moss - p.z) * 1.6 + noise.noise(p * 5) * .5)) * .75)
            l[col] = (*[max(0, min(1, v)) for v in c], 1)


def faces_of(made): return {f for v in made["verts"] for f in v.link_faces}


def finish(bm, name):
    bmesh.ops.triangulate(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    me.color_attributes.active_color = me.color_attributes["Color"]
    return me


# the lantern on its post
bm = bmesh.new()
for o in [o for o in bpy.context.scene.objects if o.type == "MESH"]:
    part = bmesh.new()
    part.from_mesh(o.data)
    part.transform(Matrix.Scale(SCALE, 4) @ o.matrix_world)
    col = part.loops.layers.float_color.new("Color")
    uvl = part.loops.layers.uv.active
    lantern = o.name.endswith("lantern_lantern")
    part.normal_update()
    for f in part.faces:
        tex = [texel(l[uvl].uv) for l in f.loops]
        m = sum(tex, Vector()) / len(tex)
        f.material_index = 1 if lantern and m.x > .3 and m.x - m.z > .2 else 0
        for l, t in zip(f.loops, tex):
            p = l.vert.co
            n = noise.noise(p * 9) * .5 + .5
            if f.material_index: c = t
            elif lantern: c = rgb(IRON).lerp(rgb(WORN), max(0, f.normal.z) * .5 + n * .3)
            else: c = rgb(OAK).lerp(rgb(PALE), max(0, f.normal.z) * .4 + n * .45).lerp(rgb(MOSS), max(0, .55 - p.z) * 1.1 * n)
            l[col] = (*[max(0, min(1, v)) for v in c], 1)
    part.loops.layers.uv.remove(uvl)
    me = bpy.data.meshes.new("part")
    part.to_mesh(me)
    bm.from_mesh(me)
col = bm.loops.layers.float_color["Color"]
for i in range(5):
    a = i * 1.26 + .3
    r = .15 + .05 * (i % 3)
    made = bmesh.ops.create_icosphere(bm, subdivisions=1, radius=r, matrix=Matrix.Translation((math.cos(a) * .25, math.sin(a) * .25, r * .3)) @ Matrix.Rotation(a * 2, 4, "Z") @ Matrix.Diagonal((1.2, .9, .7, 1)))
    for v in made["verts"]: v.co += Vector((noise.noise(v.co * 9), noise.noise(v.co * 8 + Vector((4, 0, 0))), 0)) * .04
    for v in made["verts"]: v.co.z = max(0, v.co.z)
    paint(bm, col, faces_of(made), STONE, .16)
post = finish(bm, "bramlantern")

# the board: a plank cut to a point, a bear's paw in lime wash on both sides
bm = bmesh.new()
col = bm.loops.layers.float_color.new("Color")
Y, T, Z = -.13, .035, 1.6
rim = [(-.42, -.24), (.1, -.27), (.72, -.25), (1.08, .0), (.72, .26), (.2, .25), (-.44, .27), (-.39, .02)]
front = [bm.verts.new((x, Y - T, Z + z)) for x, z in rim]
back = [bm.verts.new((x, Y + T, Z + z)) for x, z in rim]
faces = [bm.faces.new(front), bm.faces.new(back[::-1])]
for i in range(len(rim)): faces.append(bm.faces.new((front[i], back[i], back[(i + 1) % len(rim)], front[(i + 1) % len(rim)])))
bmesh.ops.recalc_face_normals(bm, faces=faces)
paint(bm, col, faces, PALE)
for f in faces[2:]: 
    for l in f.loops: l[col] = (*rgb(OAK), 1)
strap = bmesh.ops.create_cube(bm, size=1, matrix=Matrix.Translation((0, -.05, Z)) @ Matrix.Diagonal((.1, .3, .16, 1)))
paint(bm, col, faces_of(strap), IRON)
# the pad low and broad, four toes over it and a claw off each: read as a paw from the far side of the road
blots = [(.42, -.075, .15, .105)] + [(.42 + dx, .085 + dz, .047, .062) for dx, dz in ((-.17, -.035), (-.06, .03), (.06, .03), (.17, -.035))]
claws = [(.42 + dx, .185 + dz) for dx, dz in ((-.19, -.035), (-.065, .035), (.065, .035), (.19, -.035))]
for side in (-1, 1):
    y = Y + side * (T + .006)
    shapes = [[(cx + math.cos(k * math.pi / 5) * rx, cz + math.sin(k * math.pi / 5) * rz) for k in range(10)] for cx, cz, rx, rz in blots]
    shapes += [[(cx - .017, cz - .02), (cx + .017, cz - .02), (cx, cz + .035)] for cx, cz in claws]
    # and a bar down the middle of the point: this way
    shapes += [[(.74, -.1), (.93, 0), (.74, .1), (.79, 0)]]
    for s in shapes:
        f = bm.faces.new([bm.verts.new((x, y, Z + z)) for x, z in (s if side < 0 else s[::-1])])
        f.material_index = 1
        for l in f.loops: l[col] = (*[c * (1 + .12 * noise.noise(l.vert.co * 23)) for c in rgb(PAINT)], 1)
board = finish(bm, "pawboard")

for o in list(bpy.data.objects): bpy.data.objects.remove(o)
mats = []
for name in ("frame", "glow"):
    mat = bpy.data.materials.new(name); mat.use_nodes = True
    nt = mat.node_tree; b = nt.nodes["Principled BSDF"]; b.inputs["Roughness"].default_value = .85
    vc = nt.nodes.new("ShaderNodeVertexColor"); vc.layer_name = "Color"
    nt.links.new(vc.outputs[0], b.inputs["Base Color"])
    mats.append(mat)
for name, me, ms in (("post", post, mats), ("board", board, mats)):
    for m in ms: me.materials.append(m)
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    ob.select_set(True)
    print("TRIANGLES", name, len(me.polygons), "GLOW", sum(p.material_index for p in me.polygons), "SIZE", [round(v, 2) for v in ob.dimensions])
bpy.ops.export_scene.gltf(filepath=arg("out"), export_format="GLB", export_yup=True, export_vertex_color="ACTIVE", export_texcoords=False, use_selection=True)

if arg("render"):
    sc = bpy.context.scene
    bpy.data.objects["post"].rotation_euler = (0, 0, -math.pi / 2)
    bpy.ops.mesh.primitive_plane_add(size=20)
    cam = bpy.data.objects.new("c", bpy.data.cameras.new("c")); sc.collection.objects.link(cam); sc.camera = cam
    cam.location = (.6, -5.4, 1.9); cam.rotation_euler = (Vector((0, 0, 1.4)) - cam.location).to_track_quat("-Z", "Y").to_euler()
    sun = bpy.data.objects.new("s", bpy.data.lights.new("s", "SUN")); sun.data.energy = 3.4; sun.data.color = (1, .85, .65); sun.rotation_euler = (.9, .1, .6); sc.collection.objects.link(sun)
    sc.world = bpy.data.worlds.new("w"); sc.world.use_nodes = True; sc.world.node_tree.nodes["Background"].inputs[0].default_value = (.3, .27, .4, 1)
    sc.render.engine = "CYCLES"; sc.cycles.samples = 16; sc.view_settings.view_transform = "Standard"
    sc.render.resolution_x = 700; sc.render.resolution_y = 700; sc.render.filepath = arg("render")
    bpy.ops.render.render(write_still=True)
