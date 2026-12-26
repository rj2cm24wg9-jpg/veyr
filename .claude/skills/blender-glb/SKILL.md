---
name: blender-glb
description: Use when creating, converting, decimating, re-pivoting or exporting a 3D model for the Godot game of Veyrmarch with headless Blender, or when a model from the Drive library has to be made ready for it.
---

# Blender to game-ready GLB

Blender 5.3.0 runs headless only (no GUI, no GPU). Find it, or install it for £0:

```sh
BLENDER="${BLENDER:-$HOME/workspace/tools/blender/blender}"
[ -x "$BLENDER" ] || bash tools/asset-pipeline/install-blender.sh     # official build, SHA-256 checked
"$BLENDER" --background --version | head -1                            # must print: Blender 5.3.0
```

One Blender job at a time: it is memory hungry and other sessions share the machine.

## Quick jobs: `scripts/export_glb.py` (in this skill's folder)

```sh
S=.claude/skills/blender-glb/scripts/export_glb.py
"$BLENDER" --background --python $S -- --out /tmp/selftest.glb                       # toolchain self-test: a 1 m cube
"$BLENDER" --background --python $S -- --in raw/barrel.fbx --out stage/barrel.glb    # convert, feet on y=0
"$BLENDER" --background --python $S -- --in a.glb --decimate 0.5 --scale 0.01 --out b.glb
```

It prints one JSON line, for example `{"out": "...", "objects": 1, "triangles": 12}`. For an unskinned
model it puts the lowest point on y=0 and applies transforms. A skinned model is exported as posed and is
never moved or scaled: check it in the game, because decimating a rig can break skin weights.

Write your own script the same way when the job is modelling, not converting. The pattern:

```python
import bpy
bpy.ops.wm.read_factory_settings(use_empty=True)          # always start empty: no default cube, camera, light
bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=0.3, depth=1.0, location=(0, 0, 0.5))
barrel = bpy.context.object
mat = bpy.data.materials.new("oak"); mat.use_nodes = True
mat.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.35, 0.22, 0.12, 1)
barrel.data.materials.append(mat)
bpy.ops.export_scene.gltf(filepath="/tmp/barrel.glb", export_format="GLB", export_apply=True, export_yup=True)
```

## Into the Godot game

1. Look in Drive first ("VEYRMARCH — MASTER ASSET LIBRARY", the Meshy folders), then in `web/public/models`. Note maker, licence
   and page before you change anything. The web game's files are packed (Meshopt, KTX2) and Godot does not read them: start from the
   original in Drive.
2. Make it ready with a script that stays in the repository, so that it can be made again: `native-godot/tools/models/gather.py`,
   `tools/people/people.py` and `tools/places/places.py` show how. One mesh, one material where it can be, metres, feet on y = 0,
   facing +Z.
3. Export with plain pictures inside (WebP or PNG, 1,024 px, 2,048 at most) to `native-godot/art/<area>/<name>.glb`, run
   `"$GODOT" --headless --path native-godot --import`, and commit the `.import` beside it.
4. Add its record to `native-godot/data/models.json` and its row to `native-godot/ASSETS.md`. The game takes it with
   `Models.mesh("<name>")`, the makers' page under Menu, Credits shows it, and `tests/models` fails if anything is missing.

Limits, from `Docs/art/ASSET_GATE.md`; get them right in Blender:

- **Name:** `region_family_name_variant`, lower case, for example `over_rock_boulder_namaqualand`.
- **Triangles:** kit piece 1,500; hero prop 3,000; rock 5,000; tree 10,000; npc or creature 12,000;
  hero character 16,000; boss 35,000.
- **Far models:** Godot makes its own simpler copies on import. Trees need a far picture (impostor) as well.
- **Pivot:** lowest point within 0.05 m of y=0. **Scale:** metres. **Textures:** 2,048 px at most.
- **Licence:** the record in `models.json`. Meshy models are CC BY 4.0 and named in the game. New sources are CC0 only (Poly Haven,
  ambientCG); no paid packs, no generation credits.

## Before you say it works

1. The script's JSON line shows the triangle count you expect.
2. `tests/models` passes: `"$GODOT" --headless --fixed-fps 60 --path native-godot res://tests/models/model_tests.tscn`.
3. You have seen it in the game (skill `godot`), at the right size, lit, standing on the ground, beside the web game's own.
