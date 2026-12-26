# Asset gate (GX-A05)

`npm run check:assets` (`web/scripts/check-assets.mjs`) runs in CI on every push and pull request. It fails when a file under `web/public` breaks one of the rules below. The rules come from `Docs/graphics/AAA_ASSET_REPLACEMENT_AND_PRODUCTION_PLAN.md` §5.3 and §7.

## Adding an asset

1. Put the file under `web/public`, named by the rule below.
2. Add a row to `Docs/art/ASSET_REGISTER.csv` with all twelve columns.
3. Run `npm run check:assets` from `web/`.

Do not add the file to `ASSET_GATE_EXCEPTIONS.json`. If the gate fails, fix the asset or the row.

Recorded speech (`web/public/audio/voice/`) is never added by hand. `tools/voice/build.mjs` writes the files and their rows, in a register of its own, `Docs/audio/VOICE_REGISTER.csv`; the gate holds them to the same rules. See `tools/voice/README.md`.

## Register columns

| Column | Meaning |
| --- | --- |
| `path` | Path under `web/public` |
| `source_url`, `licence`, `author`, `version_or_date`, `modifications`, `ai_assisted`, `notes` | As before (P0-04). `source_url` and `licence` may not be empty |
| `class` | One of the classes below. Sets the allowed formats and limits |
| `web_delivery_ok` | `yes`, `confirmed`, or anything else (`no`, `unknown`), which fails |
| `rights_evidence` | For `confirmed`: path from the repository root to the licensor's written confirmation |
| `placement` | Models only: `far` (seen from beyond 40 m) or `near` |

## Rules

| Rule | What fails |
| --- | --- |
| `register` | A file without a row, a row without a file, a duplicate row, an empty source or licence, an unknown class, a format the class does not allow, an unreadable `.glb` or image. Cannot be excepted |
| `rights` | `web_delivery_ok` is not `yes` or `confirmed`. `yes` is accepted only with licence `CC0-1.0` (and a source URL), `project` (written for this project) or `owned-commission` (commissioned with full rights). Every other licence, including Fab/Megascans, MetaHuman, Mixamo and marketplace packs, needs `confirmed` and a `rights_evidence` file that exists |
| `budget` | LOD0 triangles over the class limit; any texture edge over 2048 px, embedded or standalone |
| `lod` | A `far` model without `_lod1`, `_lod2` and `_impostor` files beside it; a `_lod1`, `_lod2` or `_impostor` file with no LOD0 `.glb` beside it; a LOD that is not lighter than the one before; a model with no `placement`; a tree that is not `far` |
| `ktx2` | A texture embedded in a `.glb` that is not `image/ktx2`; a `texture` file that is not a KTX2 file |
| `naming` | A model, impostor or texture whose name is not `region_family_name_variant` in lower case; `variant` may contain multiple underscore-separated words. Region is a zone id (`over`, `castle`, `kingdom`, `hunt`, `kennel`, `mire`, `keep`, `waste`, `citadel`) or `shared`. LOD files add `_lod0`, `_lod1`, `_lod2` or `_impostor` |
| `pivot` | Unskinned models only: lowest point more than 0.05 m from y = 0, or largest extent outside 0.05–100 m (not exported in metres) |

| Class | Formats | LOD0 triangles |
| --- | --- | --- |
| `hero_character` | `.glb` | 16,000 |
| `npc`, `creature` | `.glb` | 12,000 |
| `boss` | `.glb` | 35,000 |
| `kit_piece` | `.glb` | 1,500 |
| `hero_prop` | `.glb` | 3,000 |
| `rock` | `.glb` | 5,000 |
| `tree` | `.glb` | 10,000 |
| `worn_armour` | `.glb` | 13,000 |
| `impostor` | `.glb`, `.ktx2` | lighter than LOD2 |
| `texture` | `.ktx2` | — |
| `ui_art`, `app_icon` | web images | — |
| `audio` | `.mp3`, `.ogg`, `.opus`, `.m4a`, `.wav` | — |
| `app_file` | `.webmanifest`, `.js`, `.json`, `.txt`, `.xml` | — |

A new class or format is added in `CLASSES` in the script, in the pull request that needs it.

`worn_armour` is a full suit that a person wears (`Docs/art/CHARACTER_PIPELINE.md`). It is not in the plan's §7 table. It has a limit of its own because it is drawn instead of the body it covers, not on top of it; its textures follow the same rules as those of `hero_character`.

## What the gate does not check

- Skinned models are not checked for pivot or scale (their bounds depend on the bind pose).
- "Applied transforms" is not checked: Meshopt quantisation legitimately leaves a transform on mesh nodes.
- LODs are recognised only as separate files, not as LOD nodes inside one `.glb`.
- Pivot and scale are checked from the vertices when they are stored as plain floats. For compressed or quantised geometry the gate uses the accessor's bounding box, and skips the check when a node rotates that box off the axes (its corners are then not geometry).
- Triangles are counted once per node that draws a mesh; `EXT_mesh_gpu_instancing` instances are not counted.
- A `.glb` is checked for its declared length and for buffer views that run past its data. It is not decoded, so corrupt geometry inside a complete file passes.
- The texture rule is the largest edge. GPU memory per tier is measured by GX-B02, not here.
- The gate reads what the register says. It cannot tell whether a stated licence is true; that is the reviewer's job.

## Exceptions

`Docs/art/ASSET_GATE_EXCEPTIONS.json` lists the files that were in `web/public` before the gate existed and fail a rule. Every run prints them.

- An entry names one file, the rules it is excused from, and the SHA-256 of the file. A changed or replaced file is no longer covered.
- A `rights` entry must cite an owner decision that is still **open** in `Docs/programme/DECISIONS.md`. When the owner closes it, the entry fails and has to be resolved.
- An entry for a rule the file now passes fails as stale.
- `web/scripts/check-assets.test.mjs` freezes the set: `rights` exceptions only for the 15 files below, format exceptions only for the 14 greybox models, none for `budget` or `pivot`.

| Files | Excused from | Until |
| --- | --- | --- |
| `art/keyart.webp`, `art/keyart-sm.webp`, nine `art/zone-*.webp` | `rights`: source and rights not recorded | Owner answers D26 |
| `art/panel.webp`, `icon.svg`, `icon-180.png`, `icon-512.png` | `rights`: same unknown provenance. D26 as worded does not name these files | Owner answers D26 for them too |
| 14 KayKit and Quaternius models (CC0) | `lod`, `naming`; `ktx2` for the nine with an embedded WebP atlas | Replaced by GX-D01 to GX-D06, retired by GX-D08 |

## Tests

`npm test` runs `scripts/check-assets.test.mjs`. It runs the gate on `scripts/fixtures/asset-gate/bad` (must fail, once per broken rule), on `good` (must pass) and on the repository (must pass). `node scripts/fixtures/asset-gate/make.mjs` rewrites the fixtures.
