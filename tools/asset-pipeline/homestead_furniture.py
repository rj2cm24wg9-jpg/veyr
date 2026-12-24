"""The homestead's chest and workbench, from Avramania's "Interiors & Furniture" free pack (CC0 1.0, https://www.avramania.com/).

    blender --background --python tools/asset-pipeline/homestead_furniture.py -- <folder with the pack's glTF/*.glb> web/src/game/world/homestead-furniture-meshes.ts

The pack paints every model from one palette texture, one flat colour a face. Each face's colour is read off it here and
kept in the vertices, with sky light baked in, so both pieces draw with the homestead's own material: no texture, no draw.
"""
import os, sys
import bpy
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from hearthfen_kit import Piece, write


def add(piece, path, scale, at=(0, 0, 0)):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=path)
    for o in (o for o in bpy.context.scene.objects if o.type == "MESH"):
        image = next(n.image for n in o.data.materials[0].node_tree.nodes if n.type == "TEX_IMAGE")
        w, h, px = image.size[0], image.size[1], list(image.pixels)
        uv = o.data.uv_layers.active.data
        points = [Vector([g * s + a for g, s, a in zip((q.x, q.z, -q.y), scale, at)])   # Blender is z up, front -y; the game is y up, front +z
                  for q in (o.matrix_world @ v.co for v in o.data.vertices)]
        for f in o.data.polygons:
            u = sum((uv[i].uv for i in f.loop_indices), Vector((0, 0))) / f.loop_total
            k = 4 * (int(u.y % 1 * h) * w + int(u.x % 1 * w))
            piece.f.append([len(piece.v) + i for i in range(len(f.vertices))])
            piece.v += [points[i] for i in f.vertices]                   # its own corners: the packer wants them close together
            piece.c.append(tuple(255 * c for c in px[k:k + 3]))
            piece.low.append(True)

src, out = sys.argv[sys.argv.index("--") + 1:][:2]
glb = lambda name: os.path.join(src, f"mdvl_interiors_{name}.glb")
chest, bench = Piece(1), Piece(2)
CHEST = (1.32, 1.32, 1.25)                                              # to the 1.1 x 0.65 m the chest stops a walker at
add(chest, glb("chest_01"), CHEST)
add(chest, glb("chest_lid_01"), CHEST, (0, 0.34 * 1.32, -0.26 * 1.25))  # the lid's origin is its hinge, along the back rim
add(bench, glb("workbench_01"), (0.92, 0.92, 0.74))                     # and the bench to its 1.48 x 0.62 m
write(out, "homestead_furniture.py", (("CHEST", chest, "the homestead chest, lid shut"), ("BENCH", bench, "the homestead workbench")))
