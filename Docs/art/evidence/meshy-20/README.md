# MESHY-20 evidence (11 Dec 2026)

Screenshots: Medium tier, 1280x720, local dev server, headless SwiftShader. `before-*` is base `fac122a`, `after-*` is this branch, same camera spot. Low shows none of the new models (see below).

| What | Before | After |
| --- | --- | --- |
| Wishing well (Hearthfen, road south of the bell) | `before-well.jpg` | `after-well.jpg` |
| Silent Exorcist beside the well | `before-exorcist.jpg` | `after-exorcist-and-well.jpg` |
| Pumpkin patches and the scythe on the west plot | `before-plot.jpg` | `after-plot-pumpkins-scythe.jpg` |
| Red demon statue, east gate road | `before-east-gate.jpg` | `after-east-gate-demon.jpg` |
| Crystal-studded boulder, south bank (behind the bush) | `before-boulder.jpg` | `after-boulder.jpg` |
| Smith's forge (held hammer too small to read at gameplay distance) | | `after-smith-close.jpg` |
| Badger: its striped head shows at the player's shoulder | | `after-badger.jpg` |

## Low-tier perf (Hearthfen square, bench view 1, `npm run bench` warm, headless: counts valid, frame time not)

| | calls | tris |
| --- | --- | --- |
| Base `fac122a` | 164 | 378,842 |
| First try (hammer modelled on Low) | 165 | 380,664 (+1 call, +1,822 tris) |
| This branch (Low shows no new model, the code-built hammer stays) | 164 | 378,842 (no change) |

Low stays over its 120 calls / 250k tris budget exactly as before; this batch does not make it worse.

## Per-file cost and size

One draw call per instance for all eight (single mesh, single material); pumpkins, boulders are GPU-instanced (one call for all of them), the exorcist is one skinned mesh.

| File | Tris | Source | Shipped | Textures before -> after |
| --- | --- | --- | --- | --- |
| shared_weapon_hammer_stonebound | 1,822 | 7.6 MB | 304 KB | 3x2048 -> 1x1024 |
| shared_tool_scythe_a | 510 | 5.2 MB | 92 KB | 3x2048 -> 1x512 |
| over_crop_pumpkin_mature | 2,074 | 3.2 MB | 257 KB | 2048 -> 1024 |
| shared_creature_badger_a | 2,572 | 2.2 MB | 164 KB | 2048 -> 1024 |
| shared_npc_exorcist_silent | 5,264 | 2.4 MB | 413 KB | 2048 -> 1024 |
| shared_boss_demon_red | 4,074 | 3.9 MB | 331 KB | 2048 -> 1024 |
| over_rock_boulder_crystal | 248 | 3.5 MB | 110 KB | 3x2048 -> 1x1024 |
| over_prop_well_wishing | 362 | 2.2 MB | 183 KB | 2048 -> 1024 |
