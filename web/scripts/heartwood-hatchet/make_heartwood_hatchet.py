"""The Heartwood Hatchet, made from "Leaf Hand Axe" (Polyy.AI, Elven Weapons, CC0 1.0; Drive asset library D-R2-019).

  blender --background --python web/scripts/heartwood-hatchet/make_heartwood_hatchet.py -- <axe.glb> <stage.glb>

The axe lies on the diagonal and is silver, pale wood and gem. This stands it on y = 0 along +Y with its edge toward +Z
(as weapons.ts builds an axe), slims the haft, and repaints it as what the item says it is: the Warden's red heartwood,
still warm, under a smith's iron. The small version for the Low tier is built in code (heartwood-hatchet.ts).
"""
import bpy, bmesh, math, sys
import numpy as np
from mathutils import Matrix

src, out = sys.argv[sys.argv.index("--") + 1:][:2]
LENGTH, TRIS = 0.84, 1500

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
ob = next(o for o in bpy.context.scene.objects if o.type == "MESH")
bpy.context.view_layer.objects.active = ob
ob.select_set(True)
ob.data.transform(ob.matrix_world)
ob.parent = None
ob.matrix_world = Matrix()

# ---- upright: the haft runs through the middle of two slices of it
P = np.array([v.co for v in ob.data.vertices])
t = (P[:, 0] + P[:, 2]) / math.sqrt(2)
u = (t - t.min()) / np.ptp(t)
low, high = P[(u > .1) & (u < .2)].mean(0), P[(u > .42) & (u < .52)].mean(0)
d = high - low
lean = math.atan2(d[0], d[2])
c, s = math.cos(lean), math.sin(lean)
X, Y, Z = P[:, 0] - low[0], P[:, 1] - low[1], P[:, 2] - low[2]
x, z = X * c - Z * s, X * s + Z * c
k = LENGTH / np.ptp(z)
x, y, z = x * k, Y * k, (z - z.min()) * k
haft = np.interp(z / LENGTH, [0, .62, .74, 1], [.8, .8, 1, 1])
for v, q in zip(ob.data.vertices, np.stack([y * haft, -x * haft, z], 1)):   # the edge to -Y, which leaves as +Z
    v.co = q
ob.data.update()

# ---- weld the seams' split corners, then thin it (the painted map stays on its own coordinates)
bm = bmesh.new()
bm.from_mesh(ob.data)
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=.0004)
bm.to_mesh(ob.data)
bm.free()
def tris(o):
    return sum(len(p.vertices) - 2 for p in o.data.polygons)
m = ob.modifiers.new("d", "DECIMATE")
m.ratio = TRIS / tris(ob)
bpy.ops.object.modifier_apply(modifier="d")

# ---- paint: told apart by hue. Pale wood to red heartwood, vines to old moss, silver to iron, gems to a warm coal
img = next(n.image for n in ob.data.materials[0].node_tree.nodes if n.type == "TEX_IMAGE" and n.outputs[0].links and n.outputs[0].links[0].to_socket.name in ("Base Color", "Color", "A", "A_Color"))
W, H = img.size
px = np.array(img.pixels[:]).reshape(H, W, 4)
rgb = px[..., :3]
hi, lo = rgb.max(-1), rgb.min(-1)
sat, val = (hi - lo) / np.maximum(hi, 1e-4), hi
r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
ramp = lambda v, a, e: np.clip((v - a) / (e - a), 0, 1)[..., None]
green = ramp(g - r, .0, .05) * ramp(g - b, .02, .1)
wood = ramp(r - b, .06, .16) * (1 - green)
gem = ramp(b - r, .06, .14) * (1 - green) * ramp(val, .45, .6)
metal = np.clip(1 - green - wood - gem, 0, 1)
v = val[..., None]
paint = (wood * v ** 1.1 * np.array([.66, .36, .24]) + green * v ** .6 * np.array([.62, .66, .30]) +
         gem * (.35 + .65 * v) * np.array([1.0, .52, .14]) + metal * v ** .8 * np.array([.86, .84, .80]))
px[..., :3] = np.clip(paint / np.maximum(green + wood + gem + metal, 1e-4), 0, 1) ** .85   # read at dusk, in shade
px[..., 3] = 1
new = bpy.data.images.new("heartwood_hatchet", W, H)
new.pixels[:] = px.ravel()
new.pack()
fm = bpy.data.materials.new("heartwood_hatchet")
fm.use_nodes = True
fb = fm.node_tree.nodes["Principled BSDF"]
fb.inputs["Metallic"].default_value, fb.inputs["Roughness"].default_value = 0, .7
ft = fm.node_tree.nodes.new("ShaderNodeTexImage")
ft.image = new
fm.node_tree.links.new(ft.outputs[0], fb.inputs["Base Color"])
ob.data.materials.clear()
ob.data.materials.append(fm)
ob.name = ob.data.name = "heartwood_hatchet"
for p in ob.data.polygons:
    p.use_smooth = True
ob.data.set_sharp_from_angle(angle=math.radians(45))
bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", use_selection=True, export_yup=True)
co = np.array([v.co for v in ob.data.vertices])
print("HATCHET tris", tris(ob), "lean", round(math.degrees(lean), 1), "from", co.min(0).round(3), "to", co.max(0).round(3), "image", W, H)
