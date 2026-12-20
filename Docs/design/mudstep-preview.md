# Mudstep — solo elite preview

Fresh `origin/main`: `fd3d55642787dcfcf01a72c11d3dd0fedf89f864` (matches the requested base). Cinderhush is delivered on its own branch at `2f9faa1`; Patternkeeper remains proposal-only.

The [active tracker view](https://app.notion.com/p/43c9e6f3587b8108ab97ff474037ce64?v=43c9e6f3587b81a180cb000cfe9d96cd) returned 53 rows and no next page. In dependency order: Q01 has delivered baseline work; Q03 and P02 are on main; Q05, W01, W02, W10 and P01 have existing lane branches. P04/E01/S01/E02 already have branches. W04 waits on W01/W02; W05 and W12 already have lane work; B01 waits on W10/W03/E04. W11 is in Astra Review on `29b3c14`; neither E03 `cc2848b` nor E04 `e78334e` is on main. Later blank rows wait on unfinished dependencies or Charlie’s decisions. No eligible unowned row; no tracker edits.

`?mudstep=1` opts the existing `md5` Drowned One at Dark Mire-local (-20, -40) into a solo-only preview, outside the Black Keep approach. It has 175 HP instead of 120. At 4–7.5 units, it marks a fixed patch 2.4 units past the player with a mint-green circle and **Stand on the mark** for 1.9 seconds. Step into the 1.45-unit-radius mark before the tell ends to stop the move and expose Mudstep for 2.2 seconds. If the mark is vacant, it surges there and recovers for 0.85 seconds. It cannot surge into blocked terrain or outside its leash. The relocation itself does not hit the player. Ordinary attacks, loot and XP stay as they are; no seed, new spawn, save or migration.

Remote comparison: Cinderhush seals Ember; Rakewind `2dbb19e` uses thrust, hook and windmill gaps; Chalkwake `e7986d4` prototypes a thrust/recovery loop at East Quarry; Brassrail Gnawer `bb4f909` uses nip and rail dash; west Blackwood Boar `a80d3ec` changes its low-health charge tell; NE tower necromancer `e090285` uses the parryable Pall Curtain. Mudstep neither chases nor hits along a route; occupying the endpoint stops the move. See the [Cinderhush audit](https://github.com/rj2cm24wg9-jpg/veyr/blob/2f9faa1/Docs/design/cinderhush-preview.md) for earlier branch comparisons.

Drive was searched first. No new GLB is selected: Mudstep uses the existing procedural Drowned One rig and poses. The search returned the Polyfork Drowned Behemoth and Bog Fiend and the Vinish Bog Monster; none is used or relied on for licensing.

## Verification

Desktop and emulated touch Playwright checked flag-off (both spawns 120 HP) and flag-on (`md5` 175 HP, `md6` 120 HP). Both enabled runs used scripted positioning and verified an occupied mark stops the relocation and extends recovery, a vacant mark relocates without damage, and normal attacks award defeat XP. All four runs reported `browser errors: []`.

| HEADLESS Low | Flag off (draws / triangles) | Flag on (draws / triangles) |
| --- | ---: | ---: |
| Desktop | 105 / 167,086 | 105 / 167,163 |
| Touch portrait | 66 / 155,899 | 67 / 161,808 |

Visually inspected [desktop](/home/ubuntu/evidence/mudstep/mudstep-desktop-warning.png) and [touch](/home/ubuntu/evidence/mudstep/mudstep-touch-warning.png) warnings. Both show Mudstep and the mint landing circle; the touch minimap overlaps part of the instruction, which Playwright checked separately. These are render counts, not physical-phone timing. Live signed-in sync was not tested.

- Focused tests: 2 passed, 0 failed. Full suite: 6,797 passed, 0 failed, 0 skipped.
- Production build with TypeScript: 14.79 s. Game: 759.20 kB minified / 281.69 kB gzip, under 900 kB.
- Assets: 412 files, 412 registered, 0 failures. Normals: 171 GLBs, 993,932 normals, zero invalid.
- Seed regeneration left server, spawn, seed and assets unchanged.
- No new third-party asset was selected or imported; Blender inspection was not applicable to the procedural rig.

[Drive vault findings](https://docs.google.com/document/d/1eV99EaxaU1FEbPcDocrA_cZRueWbvzEeG1LbJ9NR3XQ/edit) has owner-only permissions.
