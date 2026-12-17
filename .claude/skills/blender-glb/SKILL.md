---
name: blender-glb
description: Use when creating, converting, decimating, re-pivoting or exporting a 3D model for Veyrmarch with headless Blender, or when a GLB has to pass the asset gate before it ships.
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

## Shipping an asset: the pipeline, not a one-off script

Anything that lands in `web/public/models/` goes through `tools/asset-pipeline/` so that it is optimised
(Meshopt, KTX2), validated and recorded:

```sh
cd tools/asset-pipeline && npm ci
node pipeline.mjs specs/<name>.json          # about 13 minutes; run it in the background
cd ../../web && npm run check:assets          # must end with 0 failures
```

The gate (`Docs/art/ASSET_GATE.md`) fails a model for any of these, so get them right in Blender:

- **Name:** `region_family_name_variant`, lower case, for example `over_rock_boulder_namaqualand`.
- **Triangles:** kit piece 1,500; hero prop 3,000; rock 5,000; tree 10,000; npc or creature 12,000;
  hero character 16,000; boss 35,000.
- **Far models** (all trees) need `_lod1`, `_lod2` and `_impostor` files beside the base model.
- **Pivot:** lowest point within 0.05 m of y=0. **Scale:** metres. **Textures:** KTX2, 2048 px at most.
- **Licence:** a row in `Docs/art/ASSET_REGISTER.csv`. New sources are CC0 only (Poly Haven, ambientCG);
  no paid packs, no generation credits.
- Never add a line to `ASSET_GATE_EXCEPTIONS.json` to get a pass.

## Before you say it works

1. The script's JSON line shows the triangle count you expect.
2. `npm run check:assets` passes with the file in place.
3. You have seen it in the game (`playwright-gameplay-test`), at the right size, lit, standing on the ground.
