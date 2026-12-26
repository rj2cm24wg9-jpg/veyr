"""The cave models made ready for the game in Blender 5.3 (no window needed):

    node unpack.mjs <unpacked> web/public/models/shared_{mob_spider_a,mob_bat_a,prop_chest_woodland,...}.glb
    blender --background --python-exit-code 1 --python caves.py -- <unpacked> <out>

Metres, standing on y = 0, fronts looking along -Z of the glTF file (+Y here in Blender). Same sources in, same files out.
"""
import json
import math
import os
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

SRC, OUT = sys.argv[sys.argv.index("--") + 1:][:2]
ROUND = Matrix.Rotation(math.pi, 4, "Z")  # the sources look the wrong way for Godot
PIXELS = 512


def start(name):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.render.fps = 30  # every clip is a whole number of frames at 30, so none changes length
    bpy.ops.import_scene.gltf(filepath=os.path.join(SRC, name + ".glb"))
    # the importer makes a ball to draw bones with: it is no part of the model
    for o in list(bpy.data.objects):
        if o.type == "MESH" and o.name.startswith("Icosphere"):
            bpy.data.objects.remove(o)
    return sorted((o for o in bpy.data.objects if o.type == "MESH"), key=lambda o: o.name)


def bounds(points):
    return Vector(map(min, zip(*points))), Vector(map(max, zip(*points)))


def bake(o, m):
    """Moves the mesh itself, and leaves the object with no transform."""
    o.data = o.data.copy()
    o.data.transform(m @ o.matrix_world)
    o.parent = None
    o.matrix_world = Matrix()


# ---- pictures ------------------------------------------------------------------------------------------------------

def to_linear(c):
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def to_srgb(c):
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * np.power(c, 1 / 2.4) - 0.055)


def picture(image, factor=1.0):
    """The source picture as a 512 x 512 array, averaged down, with the material's colour factor baked in."""
    w, h = image.size
    p = np.empty(w * h * 4, dtype=np.float32)
    image.pixels.foreach_get(p)
    k = w // PIXELS
    p = p.reshape(PIXELS, k, PIXELS, k, 4).mean(axis=(1, 3))
    p[..., :3] = to_srgb(to_linear(p[..., :3]) * factor)
    p[..., 3] = 1.0
    return p


def patch(p, meshes, colour):
    """Paints a small square where no triangle looks, and returns the UV of its middle."""
    used = np.zeros((PIXELS, PIXELS), dtype=bool)
    for o in meshes:
        uv = o.data.uv_layers.active.data
        o.data.calc_loop_triangles()
        for t in o.data.loop_triangles:
            c = np.array([uv[i].uv for i in t.loops]) * PIXELS
            lo = np.clip(np.floor(c.min(0)).astype(int) - 2, 0, PIXELS)
            hi = np.clip(np.ceil(c.max(0)).astype(int) + 2, 0, PIXELS)
            used[lo[1]:hi[1], lo[0]:hi[0]] = True  # the whole box of each triangle: on the safe side
    for size in (24, 16, 12, 8):
        for y in range(0, PIXELS - size, 4):
            for x in range(0, PIXELS - size, 4):
                if not used[y:y + size, x:x + size].any():
                    p[y:y + size, x:x + size, :3] = colour
                    return Vector(((x + size / 2) / PIXELS, (y + size / 2) / PIXELS))
    raise RuntimeError("no free square in the picture")


def material(name, p, roughness, one_sided):
    image = bpy.data.images.new(name, PIXELS, PIXELS, alpha=True)
    image.pixels.foreach_set(p.astype(np.float32).ravel())
    image.pack()
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    shader = m.node_tree.nodes["Principled BSDF"]
    tex = m.node_tree.nodes.new("ShaderNodeTexImage")
    tex.image = image
    m.node_tree.links.new(tex.outputs["Color"], shader.inputs["Base Color"])
    shader.inputs["Metallic"].default_value = 0.0
    shader.inputs["Roughness"].default_value = roughness
    m.use_backface_culling = one_sided
    return m


def source_picture(o):
    """The base colour picture of a mesh's material and the colour it is multiplied by (the same for r, g and b)."""
    shader = next(n for n in o.data.materials[0].node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    factor, image, todo = 1.0, None, [shader.inputs["Base Color"]]
    while todo:
        socket = todo.pop()
        if not socket.is_linked:
            continue
        node = socket.links[0].from_node
        if node.type == "TEX_IMAGE":
            image = node.image
        for i in node.inputs:
            if i.is_linked:
                todo.append(i)
            elif node.type == "MIX" and i.enabled and i.type == "RGBA":
                factor = i.default_value[0]
    return image, factor


def wear(o, m):
    o.data.materials.clear()
    o.data.materials.append(m)
    for p in o.data.polygons:
        p.material_index = 0
    for a in list(o.data.color_attributes):
        o.data.color_attributes.remove(a)  # all white in the mobs: nothing is lost


# ---- out -----------------------------------------------------------------------------------------------------------

def export(name, rigged=False, materials=True):
    file = os.path.join(OUT, name + ".glb")
    how = dict(filepath=file, export_format="GLB", export_yup=True, export_skins=rigged, export_animations=rigged,
               export_materials="EXPORT" if materials else "NONE", export_image_format="WEBP", export_image_quality=90,
               export_extras=False)
    if rigged:
        how.update(export_animation_mode="ACTIONS", export_force_sampling=True, export_anim_slide_to_zero=True)
    bpy.ops.export_scene.gltf(**how)
    tris = sum(len(p.vertices) - 2 for o in bpy.data.objects if o.type == "MESH" for p in o.data.polygons)
    print("READY", json.dumps({"file": name, "triangles": tris, "bytes": os.path.getsize(file)}))


# ---- the two beasts ------------------------------------------------------------------------------------------------

def beast(source, name, clips, origin):
    meshes = start(source)
    arm = next(o for o in bpy.data.objects if o.type == "ARMATURE")
    for a in bpy.data.actions:
        for layer in a.layers:
            for strip in layer.strips:
                for bag in strip.channelbags:
                    assert all(c.data_path.startswith("pose.bones") for c in bag.fcurves), a.name + " moves the object"
    arm.animation_data.action = None
    for track in list(arm.animation_data.nla_tracks):
        if track.name not in clips:
            arm.animation_data.nla_tracks.remove(track)
    for a in list(bpy.data.actions):
        if a.name not in clips:
            bpy.data.actions.remove(a)
    assert sorted(a.name for a in bpy.data.actions) == sorted(clips), [a.name for a in bpy.data.actions]
    for b in arm.pose.bones:
        b.matrix_basis = Matrix()

    worlds = {o: o.matrix_world.copy() for o in meshes}
    move = ROUND @ Matrix.Translation(-origin(meshes, worlds))
    arm.data.transform(move @ arm.matrix_world)
    arm.matrix_world = Matrix()
    for o in meshes:
        o.data = o.data.copy()
        o.data.transform(move @ worlds[o])
        o.parent = arm
        o.matrix_parent_inverse = Matrix()
        o.matrix_basis = Matrix()

    body = meshes[0]
    image, factor = source_picture(body)
    p = picture(image, factor)
    plain = [o for o in meshes[1:]]
    if plain:
        # the bat's wings have no picture, only a flat colour (0.8 grey): they get a square of it in the body's
        # picture, so that body and wings are one surface
        grey = float(to_srgb(np.float32(0.8)))
        spot = patch(p, [body], (grey, grey, grey))
        for o in plain:
            layer = o.data.uv_layers.new(name=body.data.uv_layers.active.name)
            for d in layer.data:
                d.uv = spot
    # the wings are modelled from both sides, so the one material must not be two-sided or they flicker
    m = material(name, p, 1.0, bool(plain))
    for o in meshes:
        wear(o, m)
    bpy.ops.object.select_all(action="DESELECT")
    for o in meshes:
        o.select_set(True)
    bpy.context.view_layer.objects.active = body
    if plain:
        bpy.ops.object.join()
    body.name = body.data.name = "body"  # not the file's name: Godot would call the root "spider2"
    export(name, rigged=True)


def on_the_floor(meshes, worlds):
    return Vector((0, 0, 0))  # the spider's feet are already at zero, round its own root


def under_the_body(meshes, worlds):
    body = [worlds[meshes[0]] @ v.co for v in meshes[0].data.vertices]
    lo, hi = bounds([c for c in body if abs(c.x) < 0.08])  # the trunk and head, not the wings
    return Vector((0, (lo.y + hi.y) / 2, lo.z))


# ---- the chest -----------------------------------------------------------------------------------------------------

SEAM = 0.382  # source metres: where the chest's own lid sits on its own walls


def islands(bm):
    """The separate pieces of a mesh. Points in one place count as joined, but are not welded: that would spoil the
    source's shading."""
    there = {}
    for v in bm.verts:
        there.setdefault(tuple(round(c, 4) for c in v.co), []).append(v)
    seen = set()
    for v in bm.verts:
        if v in seen:
            continue
        todo, part = [v], []
        seen.add(v)
        while todo:
            a = todo.pop()
            part.append(a)
            near = [e.other_vert(a) for e in a.link_edges] + there[tuple(round(c, 4) for c in a.co)]
            for b in near:
                if b not in seen:
                    seen.add(b)
                    todo.append(b)
        yield part


def half(o, keep_above):
    """One of the two meshes. The chest is built of separate closed pieces, so each goes whole to the lid or the box;
    only a vine that climbs across the seam is cut there, and its ends closed."""
    bm = bmesh.new()
    bm.from_mesh(o.data)
    gone, crossing = [], []
    for part in islands(bm):
        low, high = min(v.co.z for v in part), max(v.co.z for v in part)
        if low < SEAM - 0.03 and high > SEAM + 0.05:
            crossing += part
        elif ((low + high) / 2 > SEAM) != keep_above:
            gone += part
    if crossing:
        bmesh.ops.remove_doubles(bm, verts=crossing, dist=1e-4)  # the vine alone, so that its cut ends can be closed
        crossing = [v for v in crossing if v.is_valid]
        geom = crossing + list({e for v in crossing for e in v.link_edges}) + list({f for v in crossing for f in v.link_faces})
        cut = bmesh.ops.bisect_plane(bm, geom=geom, plane_co=(0, 0, SEAM), plane_no=(0, 0, 1),
                                     clear_inner=keep_above, clear_outer=not keep_above)
        edges = [e for e in cut["geom_cut"] if isinstance(e, bmesh.types.BMEdge) and e.is_valid and e.is_boundary]
        uv = bm.loops.layers.uv.active
        for f in bmesh.ops.holes_fill(bm, edges=edges, sides=0)["faces"]:
            for loop in f.loops:
                other = next(x for x in loop.vert.link_loops if x.face != f)
                loop[uv].uv = other[uv].uv
    bmesh.ops.delete(bm, geom=[v for v in gone if v.is_valid], context="VERTS")
    me = bpy.data.meshes.new("lid" if keep_above else "box")
    bm.to_mesh(me)
    bm.free()
    new = bpy.data.objects.new(me.name, me)
    bpy.context.scene.collection.objects.link(new)
    return new


def floor_inside(box, spot):
    """A dark floor 40 % of the way down, reaching just into the four walls."""
    tree = BVHTree.FromPolygons([v.co for v in box.data.vertices], [p.vertices for p in box.data.polygons])
    z, middle = SEAM * 0.6, Vector((0.033, 0.05, SEAM * 0.6))
    reach = {}
    for key, d in {"+x": (1, 0, 0), "-x": (-1, 0, 0), "+y": (0, 1, 0), "-y": (0, -1, 0)}.items():
        hit = tree.ray_cast(middle, Vector(d))[0]
        reach[key] = hit + Vector(d) * 0.012
    x0, x1, y0, y1 = reach["-x"].x, reach["+x"].x, reach["-y"].y, reach["+y"].y
    bm = bmesh.new()
    bm.from_mesh(box.data)
    uv = bm.loops.layers.uv.active
    face = bm.faces.new([bm.verts.new((x, y, z)) for x, y in ((x0, y0), (x1, y0), (x1, y1), (x0, y1))])
    face.smooth = False
    for loop in face.loops:
        loop[uv].uv = spot
    bm.to_mesh(box.data)
    bm.free()


def chest():
    o = start("shared_prop_chest_woodland")[0]
    bake(o, Matrix())
    image, factor = source_picture(o)
    p = picture(image, factor)
    dark = patch(p, [o], (0.045, 0.032, 0.026))
    box, lid = half(o, False), half(o, True)
    floor_inside(box, dark)
    bpy.data.objects.remove(o)
    m = material("chest", p, 0.8, False)
    # 0.9 m from leaf tip to leaf tip, about 0.7 m of chest; the middle of the chest itself is the origin
    size = 0.9 / 1.2
    move = ROUND @ Matrix.Scale(size, 4) @ Matrix.Translation((-0.033, -0.05, 0))
    hinge_back = max(v.co.y for v in lid.data.vertices if v.co.z < SEAM + 0.012 and abs(v.co.x - 0.033) < 0.36)
    hinge = move @ Vector((0.033, hinge_back, SEAM))
    for half_ in (box, lid):
        wear(half_, m)
        half_.data.transform(move)
    lid.data.transform(Matrix.Translation(-hinge))
    lid.location = hinge
    print("HINGE (glTF x y z)", [round(c, 3) for c in (hinge.x, hinge.z, -hinge.y)])
    export("chest")


# ---- the lantern ---------------------------------------------------------------------------------------------------

def lantern():
    o = start("shared_prop_lantern_rustic")[0]
    bake(o, ROUND)
    lo, hi = bounds([v.co for v in o.data.vertices])
    o.data.transform(Matrix.Scale(0.45 / (hi.z - lo.z), 4) @ Matrix.Translation((-(lo.x + hi.x) / 2, -(lo.y + hi.y) / 2, -lo.z)))
    image, factor = source_picture(o)
    wear(o, material("lantern", picture(image, factor), 1.0, False))
    o.name = o.data.name = "lamp"
    export("lantern")


# ---- the cave kit --------------------------------------------------------------------------------------------------

def cave_kit():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for name in ("shared_cave_crystals_a", "shared_cave_speleothems_a"):
        bpy.ops.import_scene.gltf(filepath=os.path.join(SRC, name + ".glb"))
    for o in sorted(bpy.data.objects, key=lambda o: o.name):
        o.data.transform(o.matrix_world)
        o.matrix_world = Matrix()
        lo, hi = bounds([v.co for v in o.data.vertices])
        o.data.transform(Matrix.Translation((-(lo.x + hi.x) / 2, -(lo.y + hi.y) / 2, -lo.z)))
        o.data.name = o.name
    export("cave_kit", materials=False)


os.makedirs(OUT, exist_ok=True)
beast("shared_mob_spider_a", "spider", ["Idle", "Walk", "Run", "Hit", "Death", "Bite", "Threat"], on_the_floor)
beast("shared_mob_bat_a", "bat", ["Hover", "Fly", "Dive", "Screech", "Hit", "Death"], under_the_body)
chest()
lantern()
cave_kit()
