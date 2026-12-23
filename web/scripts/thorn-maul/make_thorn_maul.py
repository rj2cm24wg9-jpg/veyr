"""Bram's Thorn Maul, made from "Petrified Root Cudgel" (Polyy.AI, Fantasy Weapons 2, CC0 1.0; Drive asset library).

  blender --background --python web/scripts/thorn-maul/make_thorn_maul.py -- <cudgel.glb> <stage.glb> <thorn-maul-low.ts>

The cudgel leans and its grip is as thick as an arm. This stands it on y = 0 along +Y (the held-weapon contract in
weapons01.ts), slims and lengthens the haft, keeps the heavy root head, calms the moss, and drives thorns into the head.
It also writes the small version (no more triangles than the plain mace it replaces) as plain numbers, for the Low tier.
"""
import bpy, math, random, sys
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

src, out, low_ts = sys.argv[sys.argv.index("--") + 1:][:3]
LENGTH, HAFT = 0.95, 0.42          # metres: the whole maul, and where the head begins
TRIS, LOW_TRIS, THORNS = 1400, 132, 14
random.seed(7)

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
ob = next(o for o in bpy.context.scene.objects if o.type == "MESH")
bpy.context.view_layer.objects.active = ob
ob.select_set(True)
ob.data.transform(ob.matrix_world)
ob.parent = None
ob.matrix_world = Matrix()

# ---- stand it up: the axis runs through the pommel and the top of the grip
P = np.array([v.co for v in ob.data.vertices])
c = P.mean(0)
a = np.linalg.eigh(np.cov((P - c).T))[1][:, 2]
a *= np.sign(a[1])
for _ in range(4):
    t = (P - c) @ a
    u = (t - t.min()) / np.ptp(t)
    foot, top = P[u < .05].mean(0), P[(u > .2) & (u < .27)].mean(0)
    a, c = (top - foot) / np.linalg.norm(top - foot), foot
turn = Vector(a).rotation_difference(Vector((0, 0, 1))).to_matrix()
P = (P - c) @ np.array(turn).T
u = (P[:, 2] - P[:, 2].min()) / np.ptp(P[:, 2])
# ---- slim haft, heavy head
k = np.interp(u, [0, .30, .45, .70, 1], [.40, .40, .46, .60, .60])
P[:, 0] *= k
P[:, 1] *= k
P[:, 2] = np.interp(u, [0, .30, 1], [0, HAFT, LENGTH])
for v, p in zip(ob.data.vertices, P):
    v.co = p
ob.data.update()

# ---- colour: the moss is lime in the source; bring it down to the game's moss
img = next(n.image for n in ob.data.materials[0].node_tree.nodes if n.type == "TEX_IMAGE" and n.outputs[0].links and n.outputs[0].links[0].to_socket.name in ("Base Color", "A", "Color", "A_Color"))
W, H = img.size
px = np.array(img.pixels[:]).reshape(H, W, 4)
r, g, b = px[..., 0], px[..., 1], px[..., 2]
moss = (np.clip((g - np.maximum(r * .93, b * 1.35)) * 12, 0, 1))[..., None]
px[..., :3] = px[..., :3] * (1 - moss) + px[..., :3] * np.array([.60, .62, 1.25]) * moss
px[..., :3] = np.clip(px[..., :3] * 1.12, 0, 1)       # the bark is read at dusk, at arm's length from the camera
img.pixels[:] = px.ravel()
img.pack()
# a pale bark texel for the thorns, inside a patch of its own colour so that mipmaps keep it
want = np.array([.62, .54, .43])
smooth = sum(np.roll(px[..., :3], (dy, dx), (0, 1)) for dy in range(-4, 5, 2) for dx in range(-4, 5, 2)) / 25
y, x = np.unravel_index(np.argmin(np.abs(smooth - want).sum(-1)), (H, W))
PALE = ((x + .5) / W, (y + .5) / H)
UV = ob.data.uv_layers[0].name

m = bpy.data.materials.new("thorn_maul")
m.use_nodes = True
bsdf = m.node_tree.nodes["Principled BSDF"]
bsdf.inputs["Metallic"].default_value = 0
bsdf.inputs["Roughness"].default_value = .85
tex = m.node_tree.nodes.new("ShaderNodeTexImage")
tex.image = img
m.node_tree.links.new(tex.outputs[0], bsdf.inputs["Base Color"])
ob.data.materials.clear()
ob.data.materials.append(m)

def tris(o):
    return sum(len(p.vertices) - 2 for p in o.data.polygons)

def decimate(o, n):
    d = o.modifiers.new("d", "DECIMATE")
    d.ratio = n / tris(o)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.modifier_apply(modifier="d")

# ---- where the thorns go: the head's own surface, spread round it on a golden angle
tree = BVHTree.FromObject(ob, bpy.context.evaluated_depsgraph_get())
spots = []
for i in range(THORNS):
    ang, z = i * 2.39996, HAFT + .13 + (LENGTH - HAFT - .18) * (i + .5) / THORNS
    d = Vector((math.cos(ang), math.sin(ang), 0))
    hit = tree.ray_cast(d * .5 + Vector((0, 0, z)), -d)
    if hit[0]:
        lift = .25 + .5 * (z - HAFT) / (LENGTH - HAFT)
        spots.append((hit[0] - d * .012, (d + Vector((random.uniform(-.25, .25), random.uniform(-.25, .25), lift))).normalized(), random.uniform(.055, .085)))

def thorns(sides):
    vs, fs = [], []
    for at, way, ln in spots:
        q = way.to_track_quat("Z", "Y")
        n = len(vs)
        for s in range(sides):
            t = 2 * math.pi * s / sides
            vs.append(at + q @ Vector((.015 * math.cos(t), .015 * math.sin(t), 0)))
        vs.append(at + way * ln + Vector((0, 0, .012)))
        fs += [(n + s, n + (s + 1) % sides, n + sides) for s in range(sides)]
    me = bpy.data.meshes.new("thorns")
    me.from_pydata(vs, [], fs)
    me.update()
    uv = me.uv_layers.new(name=UV)
    for l in uv.data:
        l.uv = PALE
    me.materials.append(m)
    o = bpy.data.objects.new("thorns", me)
    bpy.context.scene.collection.objects.link(o)
    return o

def join(a_, b_):
    bpy.ops.object.select_all(action="DESELECT")
    a_.select_set(True)
    b_.select_set(True)
    bpy.context.view_layer.objects.active = a_
    bpy.ops.object.join()
    return a_

# ---- the small one: one closed skin over the roots, coloured from the painted texture
full = ob.copy()
full.data = ob.data.copy()
bpy.context.scene.collection.objects.link(full)
low = ob
r_ = low.modifiers.new("r", "REMESH")
r_.mode, r_.voxel_size = "VOXEL", .012
bpy.context.view_layer.objects.active = low
bpy.ops.object.modifier_apply(modifier="r")
decimate(low, LOW_TRIS)
uvl = full.data.uv_layers[0].data
full.data.calc_loop_triangles()
ftree = BVHTree.FromPolygons([v.co.copy() for v in full.data.vertices], [tuple(t.vertices) for t in full.data.loop_triangles])
def paint(p):
    """The texture's colour at the nearest point of the full model, averaged over a few texels."""
    from mathutils.geometry import barycentric_transform
    at, _, i, _ = ftree.find_nearest(p)
    t = full.data.loop_triangles[i]
    A = [full.data.vertices[v].co for v in t.vertices]
    B = [Vector((*uvl[l].uv, 0)) for l in t.loops]
    q = barycentric_transform(at, *A, *B)
    xi, yi = int(q.x * W), int(q.y * H)
    return np.mean([px[(yi + dy) % H, (xi + dx) % W, :3] for dy in range(-6, 7, 3) for dx in range(-6, 7, 3)], 0)
rows = []
def add(face, cols):
    for p, col in zip(face, cols):
        col = np.clip(np.array(col), 0, 1) ** .75 * (np.array([.62, .56, .60]) if p.z < HAFT * .95 else 1)   # leather, not bare wood
        rows.append([round(p.x * 1000), round(p.z * 1000), round(-p.y * 1000), *(round(255 * float(x)) for x in col)])
for p in low.data.polygons:
    vs = [low.data.vertices[i].co for i in p.vertices]
    for i in range(1, len(vs) - 1):
        f = [vs[0], vs[i], vs[i + 1]]
        add(f, [paint(sum(f, Vector()) / 3) * .4 + paint(v) * .6 for v in f])
small = thorns(3)
for p in small.data.polygons:
    f = [small.data.vertices[i].co for i in p.vertices]
    add(f, [want * .72, want * .72, want * 1.2])
bpy.data.objects.remove(small)
bpy.data.objects.remove(low)
with open(low_ts, "w") as fh:
    fh.write("// Written by web/scripts/thorn-maul/make_thorn_maul.py: do not edit by hand.\n")
    fh.write("// Three corners a triangle, six numbers a corner: x y z in millimetres, then sRGB red green blue.\n")
    fh.write("export const THORN_MAUL_LOW: readonly number[] = [\n")
    for i in range(0, len(rows), 3):
        fh.write("  " + ", ".join(str(n) for row in rows[i:i + 3] for n in row) + ",\n")
    fh.write("];\n")

# ---- the full one: a closed skin too (the source's vertices are split along its seams, so thinning it tears it),
# with the painted colour and the shade between the roots baked across from the source
skin = full.copy()
skin.data = full.data.copy()
bpy.context.scene.collection.objects.link(skin)
r_ = skin.modifiers.new("r", "REMESH")
r_.mode, r_.voxel_size = "VOXEL", .005
bpy.context.view_layer.objects.active = skin
bpy.ops.object.modifier_apply(modifier="r")
decimate(skin, TRIS)
source = join(full, thorns(5))
if not skin.data.uv_layers:
    skin.data.uv_layers.new(name=UV)
full = join(skin, thorns(5))
bpy.ops.object.mode_set(mode="EDIT")
bpy.ops.mesh.select_all(action="SELECT")
bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=.006)
bpy.ops.object.mode_set(mode="OBJECT")

sc = bpy.context.scene
sc.render.engine, sc.cycles.device, sc.cycles.samples = "CYCLES", "CPU", 24
sc.world = bpy.data.worlds.new("w")
baked = {}
fm = bpy.data.materials.new("thorn_maul")
fm.use_nodes = True
fb = fm.node_tree.nodes["Principled BSDF"]
fb.inputs["Metallic"].default_value, fb.inputs["Roughness"].default_value = 0, .85
ft = fm.node_tree.nodes.new("ShaderNodeTexImage")
fm.node_tree.nodes.active = ft
full.data.materials.clear()
full.data.materials.append(fm)
for p in full.data.polygons:
    p.material_index = 0
bpy.ops.object.select_all(action="DESELECT")
source.select_set(True)
full.select_set(True)
bpy.context.view_layer.objects.active = full
for kind in ("DIFFUSE", "AO"):
    ft.image = bpy.data.images.new(kind, 512, 512)
    if kind == "AO":
        ft.image.colorspace_settings.name = "Non-Color"
    bpy.ops.object.bake(type=kind, pass_filter={"COLOR"} if kind == "DIFFUSE" else set(), use_selected_to_active=True,
                        cage_extrusion=.012, max_ray_distance=.05, margin=6)
    baked[kind] = np.array(ft.image.pixels[:]).reshape(512, 512, 4)
colour = baked["DIFFUSE"]
colour[..., :3] *= .6 + .4 * np.clip(baked["AO"][..., :1], 0, 1)
# seen from behind the hero under the trees the source's dark bark is a black lump: lift the darks, keep the lights
colour[..., :3] = np.clip(colour[..., :3], 0, 1) ** .62 * np.array([1.04, 1.0, .93])
colour[..., 3] = 1
ft.image = bpy.data.images.new("thorn_maul", 512, 512)
ft.image.pixels[:] = np.clip(colour, 0, 1).ravel()
ft.image.pack()
fm.node_tree.links.new(ft.outputs[0], fb.inputs["Base Color"])
full.name = full.data.name = "thorn_maul"
for p in full.data.polygons:
    p.use_smooth = True
full.data.set_sharp_from_angle(angle=math.radians(50))
zs = [v.co.z for v in full.data.vertices]
bpy.ops.object.select_all(action="DESELECT")
full.select_set(True)
bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", use_selection=True, export_yup=True)
print("MAUL tris", tris(full), "low", len(rows) // 3, "thorns", len(spots), "height", round(min(zs), 3), round(max(zs), 3))
