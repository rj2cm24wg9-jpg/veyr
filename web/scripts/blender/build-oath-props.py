"""Bram's oath: the props that lead from the Green Gate back to the old grove. Built from nothing, no source files.

  blender --background --python build-oath-props.py -- --out <dir>

Writes four raw GLBs (vertex colour, no textures):
  over_prop_oathhand_a.glb   a carved stone hand on a plinth; its fingers point along +Z in the game. One mesh per
                             emblem (hand_castle, hand_mine, hand_kennel): same hand, a different sign on the cuff
  over_prop_oathbelt_a.glb   a warden's belt grown into a giant's trunk; the buckle faces +Z
  over_prop_oathlamp_a.glb   a grave lamp for the grove road (meshes lamp and flame)
  over_prop_oathstone_a.glb  the waystone by the Green Gate, a belt carved round it and a hand over it, front on +Z
Then: node ../../tools/asset-pipeline/optimize.mjs <raw> web/public/models/<name>.glb
"""
import math
import random
import sys

import bpy
import bmesh
from mathutils import Matrix, Vector, noise

OUT = sys.argv[sys.argv.index("--out") + 1]
STONE, MOSS, DARK = (0.36, 0.34, 0.31), (0.20, 0.27, 0.11), (0.13, 0.12, 0.12)
BRASS, LEATHER, STRAP = (0.62, 0.42, 0.14), (0.20, 0.10, 0.05), (0.27, 0.15, 0.075)
TRUNK = 2.40  # the giant's radius where the belt sits, see treeGeo("giant", 7)


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    random.seed(12)


def material():
    m = bpy.data.materials.get("oath") or bpy.data.materials.new("oath")
    m.use_nodes = True
    bsdf = m.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Roughness"].default_value = 0.92
    vc = m.node_tree.nodes.get("vc") or m.node_tree.nodes.new("ShaderNodeVertexColor")
    vc.name, vc.layer_name = "vc", "Col"
    m.node_tree.links.new(vc.outputs["Color"], bsdf.inputs["Base Color"])
    return m


def part(bm, colour, mat=Matrix(), bevel=0.0, rough=0.0, segments=1):
    """Finish one bmesh as an object: bevel its edges, wear it, colour it."""
    if bevel:
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bevel, segments=segments, affect="EDGES", profile=0.6)
    bm.transform(mat)
    if rough:
        for v in bm.verts:
            v.co += noise.noise_vector(v.co * 3.1) * rough
    me = bpy.data.meshes.new("part")
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new("part", me)
    o["c"] = colour
    bpy.context.collection.objects.link(o)
    return o


def box(size, at, colour, rot=(0, 0, 0), taper=1.0, **kw):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts:
        k = taper if v.co.z > 0 else 1
        v.co = Vector((v.co.x * size[0] * k, v.co.y * size[1] * k, v.co.z * size[2]))
    m = Matrix.Translation(at) @ (Matrix.Rotation(rot[2], 4, "Z") @ Matrix.Rotation(rot[1], 4, "Y") @ Matrix.Rotation(rot[0], 4, "X"))
    return part(bm, colour, m, **kw)


def rod(a, b, r0, r1, colour, sides=7, **kw):
    a, b = Vector(a), Vector(b)
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=sides, radius1=r0, radius2=r1, depth=(b - a).length)
    m = Matrix.Translation((a + b) / 2) @ (b - a).to_track_quat("Z", "Y").to_matrix().to_4x4()
    return part(bm, colour, m, **kw)


def ring(radius, tube, at, colour, major=12, minor=5, rot=(0, 0, 0), squash=1.0):
    bpy.ops.mesh.primitive_torus_add(major_radius=radius, minor_radius=tube, major_segments=major, minor_segments=minor, location=at, rotation=rot)
    o = bpy.context.object
    o.scale = (1, squash, 1)
    o["c"] = colour
    return o


def finish(name, parts, moss=0.0, lift=0.0):
    """Join the parts, bake colour (each part's own, cavity shade towards the ground, moss on what faces up)."""
    for o in parts:
        me = o.data
        me.materials.clear()
        me.materials.append(material())
        at = me.color_attributes.get("Col") or me.color_attributes.new("Col", "BYTE_COLOR", "CORNER")
        base = Vector(o["c"])
        mw = o.matrix_world
        for poly in me.polygons:
            up = (mw.to_3x3() @ poly.normal).normalized().z
            for li in poly.loop_indices:
                p = mw @ me.vertices[me.loops[li].vertex_index].co
                n = noise.noise(p * 2.3) * 0.5 + 0.5
                c = base * (0.78 + 0.34 * n) * (0.62 + 0.38 * min(1, max(0, p.z / 0.7)) if lift == 0 else 1)
                g = moss * max(0, up - 0.25) * (0.4 + n)
                c = c.lerp(Vector(MOSS) * (0.7 + 0.6 * n), min(0.85, g))
                at.data[li].color = (*c, 1)
    bpy.ops.object.select_all(action="DESELECT")
    for o in parts:
        o.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    o = bpy.context.object
    o.name = o.data.name = name
    return o


def export(file):
    low = min((o.matrix_world @ v.co).z for o in bpy.context.scene.objects for v in o.data.vertices)
    for o in bpy.context.scene.objects:
        o.location.z -= low
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.transform_apply(location=True, rotation=False, scale=False)
    bpy.ops.export_scene.gltf(filepath=f"{OUT}/{file}", export_format="GLB", export_yup=True, export_apply=True, export_vertex_color="ACTIVE", export_all_vertex_colors=False)
    print("OATH", file, {o.name: sum(len(p.vertices) - 2 for p in o.data.polygons) for o in bpy.context.scene.objects})


# Blender -Y is the game's +Z: everything "front" below faces -Y.
def emblem(kind, y):
    z = 0.62  # on the plinth's front and back, so it reads from either side of the path
    if kind == "castle":
        return [box((0.34, 0.05, 0.2), (0, y, z - 0.05), BRASS, bevel=0.008)] + [box((0.085, 0.05, 0.12), (s * 0.127, y, z + 0.1), BRASS, bevel=0.008) for s in (-1, 0, 1)]
    if kind == "mine":
        return [rod((-0.13, y, z - 0.17), (0.09, y, z + 0.13), 0.022, 0.022, BRASS, 6),
                rod((0.09, y, z + 0.13), (-0.12, y, z + 0.17), 0.038, 0.008, BRASS, 5), rod((0.09, y, z + 0.13), (0.2, y, z - 0.04), 0.038, 0.008, BRASS, 5)]
    pads = [(-0.135, 0.05), (-0.05, 0.13), (0.05, 0.13), (0.135, 0.05)]
    return [rod((px, y - 0.03, z + pz), (px, y + 0.03, z + pz), 0.043, 0.043, BRASS, 8) for px, pz in pads] + [rod((0, y - 0.03, z - 0.07), (0, y + 0.03, z - 0.07), 0.1, 0.1, BRASS, 9)]


def hand(kind):
    p = [box((1.0, 0.9, 0.2), (0, 0, 0.1), STONE, bevel=0.03, rough=0.03),
         box((0.72, 0.62, 0.75), (0, 0, 0.56), STONE, taper=0.86, bevel=0.03, rough=0.025),
         box((0.8, 0.7, 0.12), (0, 0, 0.98), STONE, bevel=0.025, rough=0.02)]
    # the turning collar, the wrist, and a hand held flat with its first finger out
    p.append(rod((0, 0, 1.03), (0, 0, 1.13), 0.27, 0.25, DARK, 12))
    p.append(rod((0, 0.17, 1.1), (0, 0.1, 1.5), 0.19, 0.15, STONE, 8, rough=0.012))
    p.append(box((0.4, 0.46, 0.2), (0, -0.08, 1.6), STONE, rot=(0.1, 0, 0), bevel=0.05, rough=0.012, segments=2))
    p += [rod((-0.13, -0.24, 1.62), (-0.13, -0.56, 1.65), 0.062, 0.056, STONE, 7), rod((-0.13, -0.55, 1.65), (-0.13, -0.86, 1.64), 0.057, 0.036, STONE, 7)]
    for i, x in enumerate((-0.02, 0.085, 0.175)):  # the other three are folded under
        n = 0.40 - i * 0.03
        p += [rod((x, -0.24, 1.61), (x, -n, 1.6), 0.058, 0.055, STONE, 6), rod((x, -n, 1.62), (x, -n + 0.03, 1.46), 0.056, 0.05, STONE, 6), rod((x, -n + 0.03, 1.47), (x, -0.2, 1.46), 0.05, 0.045, STONE, 6)]
    p += [rod((-0.19, 0.0, 1.58), (-0.31, -0.17, 1.66), 0.066, 0.055, STONE, 6), rod((-0.31, -0.17, 1.66), (-0.29, -0.34, 1.69), 0.054, 0.036, STONE, 6)]
    p += emblem(kind, -0.33) + emblem(kind, 0.33)
    return finish("hand_" + kind, p, moss=0.75)


def strap(radius, width, thick, z, colour, segs=30, wobble=0.0, front_gap=0.0):
    bm = bmesh.new()
    loops = []
    for i in range(segs):
        a = i / segs * math.tau - math.pi / 2 + math.pi / segs
        dz = math.sin(a * 3 + 0.6) * wobble
        d = Vector((math.cos(a), math.sin(a), 0))
        loops.append([bm.verts.new(d * (radius + t) + Vector((0, 0, z + dz + h))) for t, h in ((0, -width / 2), (thick, -width / 2 + 0.03), (thick, width / 2 - 0.03), (0, width / 2))])
    for i in range(segs):
        a, b = loops[i], loops[(i + 1) % segs]
        for k in range(3):
            bm.faces.new((a[k], b[k], b[k + 1], a[k + 1]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return part(bm, colour)


def belt():
    r, z = TRUNK, 1.0  # the pivot is the end of the hanging tongue, the game lifts it to height
    p = [strap(r - 0.03, 0.52, 0.12, z, LEATHER, wobble=0.05), strap(r + 0.05, 0.1, 0.1, z + 0.17, STRAP, wobble=0.05), strap(r + 0.05, 0.1, 0.1, z - 0.17, STRAP, wobble=0.05)]
    y = -(r + 0.2)
    for dx, dz, sx, sz in ((0, 0.4, 1.0, 0.13), (0, -0.4, 1.0, 0.13), (-0.45, 0, 0.13, 0.8), (0.45, 0, 0.13, 0.8)):
        p.append(box((sx, 0.13, sz), (dx, y, z + dz), BRASS, bevel=0.025))
    p.append(rod((0.42, y - 0.08, z), (-0.46, y - 0.08, z + 0.02), 0.045, 0.03, BRASS, 7))
    p.append(box((0.42, 0.06, 1.25), (-0.72, y + 0.12, z - 0.33), LEATHER, rot=(0.03, 0.12, 0), bevel=0.015))
    for i in range(3):
        p.append(ring(0.045, 0.014, (-0.71 - i * 0.026, y + 0.08, z - 0.22 - i * 0.22), BRASS, 8, 4, (math.pi / 2, 0, 0)))
    # the bark has closed over it in four places
    for a, s in ((0.6, 0.5), (2.5, 0.62), (3.6, 0.45), (-0.9 - math.pi / 2, 0.42)):
        d = Vector((math.cos(a), math.sin(a), 0))
        t = Vector((-d.y, d.x, 0))
        p.append(rod(d * (r + 0.03) - t * 0.18 + Vector((0, 0, z - s)), d * (r + 0.05) + t * 0.16 + Vector((0, 0, z + s)), 0.17, 0.1, (0.17, 0.13, 0.09), 7, rough=0.05))
    return finish("belt", p, lift=1)


def stone():
    p = [box((1.3, 0.9, 0.22), (0, 0, 0.1), STONE, bevel=0.04, rough=0.04), box((0.95, 0.5, 2.05), (0, 0, 1.2), STONE, taper=0.8, bevel=0.06, rough=0.05, segments=2)]
    f = -0.235
    p += [box((0.98, 0.57, 0.17), (0, 0, 1.02), DARK, bevel=0.02, rough=0.012)]  # the carved belt goes right round
    for dx, dz, sx, sz in ((0, 0.17, 0.42, 0.06), (0, -0.17, 0.42, 0.06), (-0.18, 0, 0.06, 0.34), (0.18, 0, 0.06, 0.34)):
        p.append(box((sx, 0.09, sz), (dx, f - 0.07, 1.02 + dz), BRASS, bevel=0.012))
    p.append(rod((0.17, f - 0.12, 1.02), (-0.19, f - 0.12, 1.03), 0.02, 0.014, BRASS, 6))
    # an open hand in relief above it: palm and five fingers
    p.append(box((0.3, 0.08, 0.27), (0, f + 0.03, 1.55), STONE, bevel=0.03))
    for x, l, tilt in ((-0.115, 0.2, -0.12), (-0.04, 0.26, -0.03), (0.04, 0.25, 0.04), (0.115, 0.18, 0.14)):
        p.append(rod((x, f + 0.02, 1.66), (x + math.sin(tilt) * l, f + 0.03, 1.66 + l), 0.036, 0.028, STONE, 6))
    p.append(rod((0.13, f + 0.02, 1.5), (0.26, f + 0.02, 1.62), 0.04, 0.028, STONE, 6))
    return finish("oathstone", p, moss=0.9)


def lamp():
    p = [box((0.5, 0.5, 0.16), (0, 0, 0.07), STONE, bevel=0.03, rough=0.03), box((0.24, 0.24, 0.62), (0, 0, 0.42), STONE, taper=0.8, bevel=0.03, rough=0.02),
         box((0.4, 0.4, 0.08), (0, 0, 0.76), STONE, bevel=0.02), box((0.44, 0.44, 0.16), (0, 0, 1.16), STONE, taper=0.3, bevel=0.02)]
    p += [box((0.05, 0.05, 0.3), (sx * 0.14, sy * 0.14, 0.94), DARK) for sx in (-1, 1) for sy in (-1, 1)]
    # what the villagers leave: a sprig and three small loaves of stone
    p += [rod((0.3, -0.2, 0.0), (0.3, -0.2, 0.09), 0.08, 0.05, (0.5, 0.33, 0.16), 6), rod((-0.28, -0.24, 0.02), (-0.33, -0.3, 0.3), 0.012, 0.03, MOSS, 5)]
    finish("lamp", p, moss=0.8)
    f = [rod((0, 0, 0.8), (0, 0, 0.92), 0.05, 0.05, (1, 0.8, 0.45), 6), rod((0, 0, 0.92), (0, 0, 1.06), 0.045, 0.004, (1, 0.62, 0.2), 6)]
    finish("flame", f, lift=1)


reset()
for i, k in enumerate(("castle", "mine", "kennel")):
    hand(k)
export("over_prop_oathhand_a.glb")
reset()
belt()
export("over_prop_oathbelt_a.glb")
reset()
stone()
export("over_prop_oathstone_a.glb")
reset()
lamp()
export("over_prop_oathlamp_a.glb")
