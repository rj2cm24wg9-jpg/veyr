"""The things that lie about to be gathered, made ready for the game in Blender 5.3 (no window needed):

    blender --background --python-exit-code 1 --python native-godot/tools/models/gather.py -- <sources> <out> [names]

<sources> holds limb.glb, flint.glb, nettle.glb and copper.glb, the files data/models.json names under "source". Each comes out as
one mesh with one material, in metres, standing on y = 0 round its own middle, small enough for a television and a
Series S. Same sources in, same model out.
"""
import json
import math
import os
import random
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Euler, Matrix, Vector

SRC, OUT, *ONLY = sys.argv[sys.argv.index("--") + 1:]


def start(name):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=os.path.join(SRC, name + ".glb"))
    found = sorted((o for o in bpy.data.objects if o.type == "MESH"), key=lambda o: o.name)
    for o in found:
        o.data = o.data.copy()
        o.data.transform(o.matrix_world)
        o.parent = None
        o.matrix_world = Matrix()
    return found


def box(o):
    pts = [v.co for v in o.data.vertices]
    return Vector(map(min, zip(*pts))), Vector(map(max, zip(*pts)))


def stand(o):
    """Round its own middle, on the ground."""
    lo, hi = box(o)
    o.data.transform(Matrix.Translation(-Vector(((lo.x + hi.x) / 2, (lo.y + hi.y) / 2, lo.z))))


def thin(o, triangles):
    now = sum(len(p.vertices) - 2 for p in o.data.polygons)
    m = o.modifiers.new("thin", "DECIMATE")
    m.ratio = min(1.0, triangles / now)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.modifier_apply(modifier=m.name)


def copy(o, size, turn, at):
    c = o.copy()
    c.data = o.data.copy()
    c.data.transform(Matrix.Translation(at) @ Euler(turn).to_matrix().to_4x4() @ Matrix.Scale(size, 4))
    bpy.context.collection.objects.link(c)
    return c


def finish(parts, name, pixels, keep, bedded=False):
    for o in list(bpy.data.objects):
        if o not in parts:
            bpy.data.objects.remove(o)
    bpy.ops.object.select_all(action="DESELECT")
    for o in parts:
        o.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    if len(parts) > 1:
        bpy.ops.object.join()
    one = bpy.context.object
    one.name = one.data.name = name
    if not bedded:
        stand(one)
    tree = one.data.materials[0].node_tree
    shader = next(n for n in tree.nodes if n.type == "BSDF_PRINCIPLED")
    for socket in shader.inputs:
        if socket.name not in keep and socket.is_linked:
            tree.links.remove(socket.links[0])
    shader.inputs["Metallic"].default_value = 0.0
    shader.inputs["Emission Strength"].default_value = 0.0
    shader.inputs["Roughness"].default_value = 0.9
    one.data.materials[0].name = name
    for i in bpy.data.images:
        most = pixels // 2 if "nor" in i.name else pixels
        if max(i.size) > most:
            i.scale(most, most)
    file = os.path.join(OUT, name + ".glb")
    bpy.ops.export_scene.gltf(filepath=file, export_format="GLB", export_yup=True, export_image_format="WEBP",
                              export_image_quality=88, export_animations=False, export_skins=False)
    lo, hi = box(one)
    print("READY", json.dumps({"file": name, "triangles": sum(len(p.vertices) - 2 for p in one.data.polygons),
                               "size": [round(x, 2) for x in hi - lo], "bytes": os.path.getsize(file)}))


def limb():
    o = start("limb")[0]
    thin(o, 1400)
    lo, hi = box(o)
    o.data.transform(Matrix.Scale(2.1 / max(hi - lo), 4))
    finish([o], "over_prop_limb_a", 1024, ["Base Color", "Normal"])


def cold(image):
    """The rust goes out of the stone: blue-grey flint, and its pale rind paler."""
    p = np.array(image.pixels[:], dtype=np.float32).reshape(-1, 4)
    grey = p[:, :3] @ np.array([0.3, 0.59, 0.11], dtype=np.float32)
    low, high = np.percentile(grey, [3, 98])
    grey = np.clip((grey - low) / (high - low), 0, 1)
    dark, rind = np.array([0.15, 0.18, 0.25]), np.array([0.76, 0.8, 0.86])
    want = dark + (rind - dark) * (grey ** 1.1)[:, None]
    p[:, :3] = p[:, :3] * 0.05 + want * 0.95
    image.pixels = p.ravel().tolist()
    image.pack()


def flint():
    o = start("flint")[0]
    cold(next(i for i in bpy.data.images if "diff" in i.name))
    lo, hi = box(o)
    o.data.transform(Matrix.Translation(-(lo + hi) / 2))
    o.data.transform(Matrix.Scale(1.0 / max(hi - lo), 4))
    thin(o, 420)
    r = random.Random(9)
    parts = []
    # one great nodule on end, split, with its flakes about it, each bedded a little in the earth
    for size, at, turn in [
        (0.84, (0.0, 0.06), (1.15, 0.2, 0.4)),
        (0.62, (0.4, -0.1), (0.75, 0.5, 2.3)),
        (0.56, (-0.4, -0.06), (0.9, -0.35, 4.1)),
        (0.4, (0.1, -0.42), (0.3, 0.25, 1.1)),
        (0.32, (-0.26, 0.44), (0.5, 0.1, 5.2)),
        (0.24, (0.5, 0.34), (0.1, -0.2, 3.3)),
    ]:
        c = copy(o, size, [t + r.uniform(-0.1, 0.1) for t in turn], Vector((at[0], at[1], 0)))
        c.data.transform(Matrix.Translation((0, 0, -box(c)[0].z - size * 0.05)))
        parts.append(c)
    finish(parts, "over_rock_flint_a", 1024, ["Base Color", "Normal"], True)


def nettle():
    kinds = {o.name.split("_plant_")[1][:-5]: o for o in start("nettle")}
    for name, triangles in {"tall_a": 520, "tall_b": 520, "medium_a": 460, "medium_b": 460}.items():
        stand(kinds[name])
        thin(kinds[name], triangles)
    r = random.Random(4)
    parts = []
    for i in range(6):
        a = math.tau * i / 6 + r.uniform(-0.3, 0.3)
        out = 0.06 if i == 0 else r.uniform(0.24, 0.36)
        kind = kinds[["tall_a", "medium_a", "tall_b", "medium_b"][i % 4]]
        size = r.uniform(4.4, 5.2)
        parts.append(copy(kind, size, (r.uniform(-0.16, 0.16), r.uniform(-0.16, 0.16), r.uniform(0, 6.2)),
                          Vector((math.cos(a) * out, math.sin(a) * out, 0))))
    finish(parts, "over_plant_nettle_a", 1024, ["Base Color", "Normal", "Alpha"])


def aged(image):
    """Gold to copper: the bright lumps go red-brown, green where they are worn, and the stone round them goes grey."""
    p = np.array(image.pixels[:], dtype=np.float32).reshape(-1, 4)
    c = p[:, :3]
    top, low = c.max(1), c.min(1)
    ore = np.clip(((top - low) / np.maximum(top, 1e-3) * top - 0.3) / 0.15, 0, 1)[:, None]
    light = (c @ np.array([0.3, 0.59, 0.11], dtype=np.float32))[:, None]
    green = np.clip((0.44 - light) / 0.1, 0, 1)
    metal = np.array([1.12, 0.64, 0.42]) * light * (1 - green) + np.array([0.5, 0.95, 0.76]) * light * green
    stone = np.array([1.1, 0.98, 0.92]) * light * 0.95
    p[:, :3] = np.clip(metal * ore + stone * (1 - ore), 0, 1)
    image.pixels = p.ravel().tolist()
    image.pack()


def copper():
    """Three rocks in a row, as the live game lays them (web/src/game/world/nodes.ts)."""
    o = start("copper")[0]
    shader = next(n for n in o.data.materials[0].node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    node = shader.inputs["Base Color"].links[0].from_node
    while node.type != "TEX_IMAGE":
        node = next(i for i in node.inputs if i.links).links[0].from_node
    aged(node.image)
    lo, hi = box(o)
    o.data.transform(Matrix.Translation(-(lo + hi) / 2))
    o.data.transform(Matrix.Scale(1.0 / max(hi - lo), 4))
    # its corners are split along every seam: thinned like that it falls to shards
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    for f in bm.faces:
        f.smooth = True
    bm.to_mesh(o.data)
    bm.free()
    if o.data.attributes.get("custom_normal"):
        o.data.attributes.remove(o.data.attributes["custom_normal"])
    thin(o, 900)
    parts = []
    for size, at, turn in [(0.95, (-0.55, 0.1), (0.2, 0.1, 0.5)), (1.1, (0.0, -0.08), (-0.1, 0.25, 2.4)), (0.85, (0.56, 0.12), (0.35, -0.2, 4.3))]:
        c = copy(o, size, turn, Vector((at[0], at[1], 0)))
        c.data.transform(Matrix.Translation((0, 0, -box(c)[0].z - size * 0.12)))
        parts.append(c)
    # what is under the grass is never seen, and a rock stands on the ground
    finish(parts, "over_rock_copper_a", 1024, ["Base Color", "Normal"])


for make in (limb, flint, nettle, copper):
    if not ONLY or make.__name__ in ONLY:
        make()
