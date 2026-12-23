"""A wolf's hide on an oak arm off the noticeboard's post: Sera's answer to "Wolves at Dusk".

  blender --background --python web/scripts/assets/build-wolfhide.py -- --out hide.glb [--render hide.png]

Modelled from nothing (no source asset), painted on the vertices, one mesh and one material. Shares the board's origin
sideways, so it is placed where the board is and lifted by HANG; the near post stands at x = -0.92.
"""
import math, random, sys
import bpy, bmesh
from mathutils import Matrix, Vector, Euler, noise

argv = sys.argv[sys.argv.index("--") + 1:]
arg = lambda k: argv[argv.index("--" + k) + 1] if "--" + k in argv else None
rnd = random.Random(11)
lin = lambda c: c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4
rgb = lambda h: Vector([lin((h >> s & 255) / 255) for s in (16, 8, 0)])
OAK, ROPE, SADDLE, FLANK, CREAM, DARK = 0x5a4632, 0x9a8258, 0x57534f, 0x8b8379, 0xb9ac96, 0x3a3634

bpy.ops.wm.read_factory_settings(use_empty=True)
bm = bmesh.new()
col = bm.loops.layers.float_color.new("Color")
lerp = lambda a, b, t: a + (b - a) * max(0, min(1, t))


def paint(faces, c, wear=.14):
    for f in faces:
        for l in f.loops:
            p = l.vert.co
            s = 1 + wear * noise.noise(Vector((p.x * 14, p.y * 9, p.z * 6)))
            l[col] = (*[max(0, min(1, v * s)) for v in (c(p) if callable(c) else c)], 1)


def bar(a, b, r, hexes, seg=6):
    a, b = Vector(a), Vector(b)
    m = Matrix.Translation((a + b) / 2) @ (b - a).to_track_quat("Z", "Y").to_matrix().to_4x4()
    v = bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r, radius2=r * .88, depth=(b - a).length, matrix=m)["verts"]
    paint({f for x in v for f in x.link_faces}, rgb(hexes))


CX, TOP = -1.4, 1.86          # the hide hangs clear of the board, under the arm
bar((-.9, 0, 1.94), (-1.9, 0, 1.97), .038, OAK, 7)
bar((-.95, 0, 1.5), (-1.32, 0, 1.92), .026, OAK, 5)
for x in (-1.6, -1.2):
    bar((x, -.03, 1.99), (x, -.03, 1.76), .012, ROPE, 4)

# the body, neck down: (height below TOP, half width), pinched at the waist, ragged at the edge
ROWS = [(0, .13), (.07, .19), (.16, .27), (.28, .25), (.42, .22), (.56, .205), (.7, .23), (.82, .25), (.9, .15), (.96, .05)]
N = 8


def fur(p):
    u = abs(p.x - CX) / .27
    c = rgb(SADDLE).lerp(rgb(FLANK), max(0, min(1, (u - .15) / .45)))
    return c.lerp(rgb(CREAM), max(0, min(1, (u - .7) / .3)))


def sheet(pts, c):
    """A grid of points, given a back and an edge so it has the thickness of a hide."""
    front = [[bm.verts.new(p) for p in r] for r in pts]
    back = [[bm.verts.new(p + Vector((0, .028, 0))) for p in r] for r in pts]
    fs, h, w = [], len(pts), len(pts[0])
    for j in range(h - 1):
        for i in range(w - 1):
            fs.append(bm.faces.new((front[j + 1][i], front[j + 1][i + 1], front[j][i + 1], front[j][i])))
            fs.append(bm.faces.new((back[j][i], back[j][i + 1], back[j + 1][i + 1], back[j + 1][i])))
    rim = [(0, i) for i in range(w)] + [(j, w - 1) for j in range(1, h)] + [(h - 1, i) for i in range(w - 2, -1, -1)] + [(j, 0) for j in range(h - 2, 0, -1)]
    for k, (j, i) in enumerate(rim):
        j2, i2 = rim[(k + 1) % len(rim)]
        fs.append(bm.faces.new((front[j][i], front[j2][i2], back[j2][i2], back[j][i])))
    bm.normal_update(); paint(fs, c)


body = []
for k, (d, w) in enumerate(ROWS):
    row = []
    for i in range(N + 1):
        u = i / N * 2 - 1
        edge = abs(u) > .99
        x = CX + u * w * (1 + (rnd.uniform(-.09, .11) if edge else 0))
        y = -.05 - .05 * (1 - u * u) + .012 * math.sin(u * 7 + d * 5)      # it bellies out along the spine
        row.append(Vector((x, y, TOP - d - (rnd.uniform(0, .02) if edge else 0))))
    body.append(row)
sheet(body, fur)
# legs, spread and curling: fore pair tied to the ropes' height, hind pair hanging
for s in (-1, 1):
    for (x0, d0, dx, dd, w0) in ((.2, .14, .24, .2, .075), (.2, .8, .16, .34, .085)):
        pts = []
        for k in range(4):
            t = k / 3
            c = Vector((CX + s * (x0 + dx * t), -.06 - .03 * math.sin(t * 3), TOP - d0 - dd * t * (.6 + .4 * t)))
            side = Vector((dd, 0, s * dx)).normalized() * w0 * (1 - .45 * t)
            pts.append([c - side * s, c + side * s] if s > 0 else [c + side * s, c - side * s])
        pts = [[min(r, key=lambda p: p.x), max(r, key=lambda p: p.x)] for r in pts]
        sheet(pts, lambda p: rgb(FLANK).lerp(rgb(CREAM), .55))
# the brush: a tapering tail with a dark tip
prev = None
for d, r in ((.88, .035), (1.0, .062), (1.14, .07), (1.28, .05), (1.4, .008)):
    ring = [bm.verts.new((CX + .02 * math.sin(d * 6) + math.cos(a) * r, -.07 + math.sin(a) * r * .7, TOP - d)) for a in [k * math.tau / 6 for k in range(6)]]
    if prev:
        fs = [bm.faces.new((prev[k], prev[(k + 1) % 6], ring[(k + 1) % 6], ring[k])) for k in range(6)]
        bm.normal_update(); bmesh.ops.recalc_face_normals(bm, faces=fs)
        paint(fs, lambda p: rgb(SADDLE).lerp(rgb(DARK), (TOP - p.z - 1.05) / .25 if TOP - p.z > 1.05 else 0))
    prev = ring
# the mask, lolling forward over the arm: brow, muzzle, ears
def lump(at, size, rot, c):
    v = bmesh.ops.create_icosphere(bm, subdivisions=1, radius=1)["verts"]
    bmesh.ops.transform(bm, matrix=Matrix.Translation(at) @ Euler(rot).to_matrix().to_4x4() @ Matrix.Diagonal((*size, 1)), verts=v)
    bm.normal_update(); paint({f for x in v for f in x.link_faces}, c)


lump((CX, -.1, 1.9), (.125, .07, .12), (.2, 0, 0), rgb(SADDLE))
lump((CX, -.155, 1.8), (.062, .055, .115), (-.12, 0, 0), rgb(FLANK))
lump((CX, -.19, 1.705), (.03, .028, .024), (0, 0, 0), rgb(DARK))
for s in (-1, 1):
    v = bmesh.ops.create_cone(bm, cap_ends=True, segments=4, radius1=.05, radius2=.004, depth=.13,
                              matrix=Matrix.Translation((CX + s * .085, -.09, 2.03)) @ Euler((.15, s * .32, 0)).to_matrix().to_4x4() @ Matrix.Diagonal((1, .5, 1, 1)))["verts"]
    bm.normal_update(); paint({f for x in v for f in x.link_faces}, rgb(DARK).lerp(rgb(SADDLE), .4))
    lump((CX + s * .055, -.155, 1.885), (.02, .01, .009), (0, s * -.3, 0), rgb(DARK) * .4)

me = bpy.data.meshes.new("wolfhide")
bmesh.ops.triangulate(bm, faces=bm.faces)
HANG = .46                    # the gate wants the lowest point at 0: noticeboard.ts hangs it back up by this much
bmesh.ops.translate(bm, verts=bm.verts, vec=(0, 0, -HANG))
bm.to_mesh(me)
me.color_attributes.active_color = me.color_attributes["Color"]
ob = bpy.data.objects.new("wolfhide", me)
bpy.context.scene.collection.objects.link(ob)
mat = bpy.data.materials.new("wolfhide"); mat.use_nodes = True
nt = mat.node_tree; b = nt.nodes["Principled BSDF"]; b.inputs["Roughness"].default_value = .95
vc = nt.nodes.new("ShaderNodeVertexColor"); vc.layer_name = "Color"
nt.links.new(vc.outputs[0], b.inputs["Base Color"])
me.materials.append(mat)
print("TRIANGLES", len(me.polygons), "LOWEST", round(min(v.co.z for v in me.vertices), 3))
bpy.context.view_layer.objects.active = ob; ob.select_set(True)
bpy.ops.export_scene.gltf(filepath=arg("out"), export_format="GLB", export_yup=True, export_vertex_color="ACTIVE", export_texcoords=False, use_selection=True)

if arg("render"):
    sc = bpy.context.scene
    cam = bpy.data.objects.new("c", bpy.data.cameras.new("c")); sc.collection.objects.link(cam); sc.camera = cam
    cam.location = (-1.9, -3.4, 1.34); cam.rotation_euler = (Vector((-1.35, 0, .84)) - cam.location).to_track_quat("-Z", "Y").to_euler()
    sun = bpy.data.objects.new("s", bpy.data.lights.new("s", "SUN")); sun.data.energy = 3.4; sun.data.color = (1, .85, .65); sun.rotation_euler = (.9, .1, .6); sc.collection.objects.link(sun)
    sc.world = bpy.data.worlds.new("w"); sc.world.use_nodes = True; sc.world.node_tree.nodes["Background"].inputs[0].default_value = (.3, .27, .4, 1)
    sc.render.engine = "CYCLES"; sc.cycles.samples = 16; sc.view_settings.view_transform = "Standard"
    sc.render.resolution_x = 600; sc.render.resolution_y = 700; sc.render.filepath = arg("render")
    bpy.ops.render.render(write_still=True)
