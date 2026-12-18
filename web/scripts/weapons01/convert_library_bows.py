"""Turns four Quaternius bows (CC0, Medieval Weapons Pack 2018) into the held models of the higher bows (BOW-MODELS-01).

Source: https://opengameart.org/content/lowpoly-medieval-weapons (Quaternius, CC0 1.0), taken from the Veyrmarch asset
library in Drive (catalogue rows D-QW-005..008, already converted OBJ -> GLB there). Put the four files in one folder:
quaternius_bow_wooden.glb, quaternius_bow_wooden2.glb, quaternius_bow_golden.glb, quaternius_bow_evil.glb.

Run:  ~/workspace/tools/blender/blender --background --python web/scripts/weapons01/convert_library_bows.py -- <src dir> web/public/models

Same contract as make_bow_staff.py (weapons01.ts): standing along +Y in glTF (Blender +Z), the foot on y = 0, metres, the
grip halfway up and centred on the vertical axis, the string on the archer's side (Blender +Y, glTF -Z) and the belly away
(glTF +Z). The source bows stand along Blender Z with the string on +X, so each is turned 90 degrees about Z. Flat
material colours, no textures; the three parts of each bow are joined into one mesh (one primitive per material).
"""
import bpy, math, os, sys

args = sys.argv[sys.argv.index("--") + 1:]
src_dir, out_dir = args[0], args[1]

# name, source, height (m), colours by source material slot: (rgb, roughness, metallic, emission rgb or None)
BOWS = [
    ("shared_weapon_bow_oak", "quaternius_bow_wooden.glb", 1.70, {}),
    ("shared_weapon_bow_horn", "quaternius_bow_wooden2.glb", 1.35, {
        "Material_2": ((0.78, 0.71, 0.56), 0.55, 0.0, None),  # limbs: pale horn laid on the wood
    }),
    ("shared_weapon_bow_ironwood", "quaternius_bow_golden.glb", 1.60, {
        "Material_2": ((0.22, 0.21, 0.22), 0.45, 0.55, None),  # limbs: dark iron-banded wood
    }),
    ("shared_weapon_bow_ember", "quaternius_bow_evil.glb", 1.55, {
        "Material_0": ((1.0, 0.45, 0.12), 0.6, 0.0, (1.0, 0.38, 0.08)),  # the ember string glows
    }),
]


def convert(name, src, height, recolour):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=os.path.join(src_dir, src))
    meshes = [o for o in bpy.data.objects if o.type == "MESH"]
    for o in bpy.data.objects:
        o.select_set(o in meshes)
    bpy.context.view_layer.objects.active = meshes[0]
    bpy.ops.object.parent_clear(type="CLEAR_KEEP_TRANSFORM")
    bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active
    for o in list(bpy.data.objects):
        if o is not ob:
            bpy.data.objects.remove(o)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    me = ob.data
    # grip centre: the middle part of the bow (|z| small), measured before turning
    mid = [v.co for v in me.vertices if abs(v.co.z) < 0.3]
    gx = sum(c.x for c in mid) / len(mid)
    gy = sum(c.y for c in mid) / len(mid)
    zs = [v.co.z for v in me.vertices]
    k = height / (max(zs) - min(zs))
    zmin = min(zs)
    c, s = math.cos(math.pi / 2), math.sin(math.pi / 2)
    for v in me.vertices:
        x, y, z = v.co.x - gx, v.co.y - gy, v.co.z - zmin
        v.co = ((c * x - s * y) * k, (s * x + c * y) * k, z * k)  # +X (string) -> +Y (archer)
    me.update()

    for slot in ob.material_slots:
        m = slot.material
        m.name = name + "_" + m.name
        b = m.node_tree.nodes.get("Principled BSDF")
        key = m.name[len(name) + 1:]
        if key in recolour and b:
            rgb, rough, metal, emit = recolour[key]
            b.inputs["Base Color"].default_value = (*rgb, 1)
            b.inputs["Roughness"].default_value = rough
            b.inputs["Metallic"].default_value = metal
            if emit:
                b.inputs["Emission Color"].default_value = (*emit, 1)
                b.inputs["Emission Strength"].default_value = 2.0
    ob.name = name
    ob.select_set(True)
    bpy.ops.export_scene.gltf(filepath=os.path.join(out_dir, name + ".glb"), export_format="GLB", use_selection=True, export_apply=True)
    tris = sum(len(p.vertices) - 2 for p in me.polygons)
    zs = [v.co.z for v in me.vertices]
    print(f"BOW {name} tris={tris} height={max(zs) - min(zs):.3f} foot={min(zs):.3f}")


for b in BOWS:
    convert(*b)
