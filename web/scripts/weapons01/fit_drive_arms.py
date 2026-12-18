"""Fit two CC0 models from the Veyrmarch Drive library onto the held contracts, in Blender 5.3.0 (headless).

  blender -b --python fit_drive_arms.py -- sword  <longsword.glb>       <out.glb> [preview.png]
  blender -b --python fit_drive_arms.py -- shield <kite_shield_1k.gltf> <out.glb> [preview.png]

sword:  agentonair "medieval_03_longsword" (CC0, Drive library D-B2-026). The file lies diagonally in the XY plane.
        Its long axis is found from the vertices, stood up along +y with the pommel end on y = 0 (the end nearer the
        crossguard, the widest section), scaled to 1.05 m and decimated under the hero_prop cap.
shield: Poly Haven "kite_shield" (CC0, polyhaven.com/a/kite_shield). The same contract as the round shield it
        replaces for the steel kite: the face in the XY plane, the front towards +z, the point down, lowest point on
        y = 0, scaled to 0.95 m tall; body, trim and clamps joined and decimated under the hero_prop cap.
"""
import math
import sys

import bpy
from mathutils import Matrix, Vector

argv = sys.argv[sys.argv.index("--") + 1:]
mode, src, out = argv[0], argv[1], argv[2]
preview = argv[3] if len(argv) > 3 else None
CAP = 2900

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
for o in bpy.context.scene.objects:
    o.select_set(o.type == "MESH")
bpy.context.view_layer.objects.active = meshes[0]
if len(meshes) > 1:
    bpy.ops.object.join()
obj = bpy.context.view_layer.objects.active
# bake every parent transform into the mesh, then drop the empties
bpy.ops.object.parent_clear(type="CLEAR_KEEP_TRANSFORM")
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
for o in list(bpy.context.scene.objects):
    if o is not obj:
        bpy.data.objects.remove(o)


def verts():
    return [obj.matrix_world @ v.co for v in obj.data.vertices]


def tris():
    return sum(len(p.vertices) - 2 for p in obj.data.polygons)


def apply(m):
    obj.data.transform(m)
    obj.data.update()


# Blender is z-up; the exported glTF is y-up with glTF y = Blender z and glTF z = -Blender y.
if mode == "sword":
    vs = verts()
    # long axis: the pair of vertices farthest apart (5k verts, so a coarse sample is plenty)
    sample = vs[:: max(1, len(vs) // 600)]
    a, b = max(((p, q) for p in sample for q in sample), key=lambda pq: (pq[0] - pq[1]).length)
    axis = (b - a).normalized()
    # width of each 2 % slice across the axis: the crossguard is the widest slice; the pommel is the near end
    ts = [(v - a).dot(axis) for v in vs]
    L = max(ts)
    bins = [0.0] * 50
    for v, t in zip(vs, ts):
        i = min(49, int(t / L * 50))
        bins[i] = max(bins[i], ((v - a) - axis * t).length)
    guard = max(range(50), key=lambda i: bins[i])
    if guard > 25:  # the guard is nearer b: b is the hilt end
        a, b, axis = b, a, -axis
    print("SWORD axis", tuple(round(x, 3) for x in axis), "guard slice", guard if guard <= 25 else 49 - guard, "of 50")
    # rotate so axis -> +Blender z, pommel end (a) at the origin
    rot = axis.rotation_difference(Vector((0, 0, 1))).to_matrix().to_4x4()
    apply(Matrix.Translation(-a))
    apply(rot)
    # flat of the blade: turn about z so the guard's wide direction lies on Blender x (glTF x), like the other swords
    vs = verts()
    zs = [v.z for v in vs]
    zg = min(zs) + (max(zs) - min(zs)) * ((min(guard, 49 - guard) + 0.5) / 50)
    ring = [v for v in vs if abs(v.z - zg) < (max(zs) - min(zs)) / 50]
    far = max(ring, key=lambda v: Vector((v.x, v.y)).length)
    ang = math.atan2(far.y, far.x)
    apply(Matrix.Rotation(-ang, 4, "Z"))
    vs = verts()
    h = max(v.z for v in vs) - min(v.z for v in vs)
    apply(Matrix.Scale(1.05 / h, 4))
else:
    vs = verts()
    mn = Vector((min(v.x for v in vs), min(v.y for v in vs), min(v.z for v in vs)))
    mx = Vector((max(v.x for v in vs), max(v.y for v in vs), max(v.z for v in vs)))
    size = mx - mn
    print("SHIELD source size (Blender xyz)", tuple(round(x, 3) for x in size))
    # Poly Haven stands it point-down along Blender z with the face towards -y (glTF +z): check the shape agrees
    assert size.z == max(size) and size.y == min(size), "unexpected kite shield orientation"
    # The painted face is already towards -y (glTF +z), the side the round shield's boss faces, so no turn is needed.
    # Checked by eye in the preview renders; a convexity test picks the wrong side because the straps stand out behind.
    apply(Matrix.Scale(0.95 / size.z, 4))

if mode == "sword":
    # The source albedo is dark (blade mean ~0.2); with the damped metalness below it still read near-black in shadow.
    # Lift it in its stored sRGB values: a gentle gamma plus gain, clipped, so the steel reads grey and the bronze guard
    # and leather grip keep their hue.
    import numpy as np
    for mat in obj.data.materials:
        bsdf = next((n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
        link = bsdf and next(iter(bsdf.inputs["Base Color"].links), None)
        if link and link.from_node.type == "TEX_IMAGE":
            img = link.from_node.image
            px = np.array(img.pixels[:], dtype=np.float32).reshape(-1, 4)
            before = float(px[:, :3].mean())
            px[:, :3] = np.clip(np.power(px[:, :3], 0.75) * 1.25, 0.0, 1.0)
            img.pixels[:] = px.ravel()
            img.file_format = "PNG"
            img.pack()
            print("SWORD albedo mean", round(before, 3), "->", round(float(px[:, :3].mean()), 3))

# decimate under the cap
if tris() > CAP:
    mod = obj.modifiers.new("dec", "DECIMATE")
    mod.ratio = CAP / tris() * 0.97
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier=mod.name)
# lowest point on y = 0 (Blender z), centred on x and on the thickness axis
vs = verts()
mnz = min(v.z for v in vs)
cx = (min(v.x for v in vs) + max(v.x for v in vs)) / 2
cy = (min(v.y for v in vs) + max(v.y for v in vs)) / 2
apply(Matrix.Translation((-cx, -cy, -mnz)))
vs = verts()
print("OUT tris", tris(), "size", tuple(round(max(getattr(v, k) for v in vs) - min(getattr(v, k) for v in vs), 3) for k in "xyz"))
obj.name = obj.data.name = "sword" if mode == "sword" else "kite_shield"

bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", export_apply=True, export_yup=True,
                          export_image_format="AUTO", export_materials="EXPORT")


def set_metallic_factor(path, factor):
    """Scale the metalness texture of every material in a GLB by `factor` (glTF metallicFactor), in place."""
    import json
    import struct
    with open(path, "rb") as f:
        data = f.read()
    jlen = struct.unpack_from("<I", data, 12)[0]
    gltf = json.loads(data[20:20 + jlen])
    for m in gltf.get("materials", []):
        m.setdefault("pbrMetallicRoughness", {})["metallicFactor"] = factor
    js = json.dumps(gltf, separators=(",", ":")).encode()
    js += b" " * (-len(js) % 4)
    rest = data[20 + jlen:]
    with open(path, "wb") as f:
        f.write(struct.pack("<III", 0x46546C67, 2, 12 + 8 + len(js) + len(rest)))
        f.write(struct.pack("<II", len(js), 0x4E4F534A) + js + rest)


if mode == "sword":
    # The blade's metalness map is near 1 on a dark albedo, and the game's image light is weak (engine/ibl.ts), so the
    # blade rendered black. 0.55 keeps it reading as steel; the same reasoning as the warrior's prep_tex.py.
    set_metallic_factor(out, 0.55)
    print("SWORD metallicFactor 0.55")

if preview:
    scn = bpy.context.scene
    scn.render.engine = "CYCLES"
    scn.cycles.samples = 24
    scn.render.resolution_x, scn.render.resolution_y = 900, 600
    world = bpy.data.worlds.new("w")
    scn.world = world
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs[1].default_value = 0.6
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.data.energy = 3
    sun.rotation_euler = (0.8, 0.2, 0.6)
    scn.collection.objects.link(sun)
    h = max(v.z for v in verts())
    # three views: front (from -Blender y = glTF +z), side, back
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    cam.data.type = "ORTHO"
    cam.data.ortho_scale = h * 1.15
    scn.collection.objects.link(cam)
    scn.camera = cam
    shots = []
    for name, loc, rot in (("front", (0, -3, h / 2), (math.pi / 2, 0, 0)),
                           ("side", (3, 0, h / 2), (math.pi / 2, 0, math.pi / 2)),
                           ("back", (0, 3, h / 2), (math.pi / 2, 0, math.pi))):
        cam.location, cam.rotation_euler = loc, rot
        scn.render.resolution_x, scn.render.resolution_y = 400, 600
        p = preview.replace(".png", f"_{name}.png")
        scn.render.filepath = p
        bpy.ops.render.render(write_still=True)
        shots.append(p)
    print("PREVIEW", shots)
