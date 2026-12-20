# Cinderhush — solo elite preview

Fresh main: `fd3d55642787dcfcf01a72c11d3dd0fedf89f864`. Siltbiter `bc82099` was rechecked on the remote, in the focused suite and in desktop/touch Playwright before this branch. Patternkeeper remains proposal-only.

The [tracker view](https://app.notion.com/p/43c9e6f3587b8108ab97ff474037ce64?v=43c9e6f3587b81a180cb000cfe9d96cd) returned 53 active rows and no next page. Q01 already has delivered baseline work; Q03 and P02 are on main. Q05, W01, W02 and W10 already have lane branches. P04/E01/S01/E02 are already branched. W11 is in Astra Review (`29b3c14`); E03 and E04 are not on main. W05/W12 and W14/W06 have existing lane work, P01 has B3 work, and the later blank rows wait on unfinished dependencies or Charlie’s decisions. No eligible unowned row; no tracker edits.

`?cinderhush=1` opts the existing `wg2` ghost at Wasteland-local (18, 4) into a solo-only preview: 185 HP instead of 130. **Seal Ember** marks a 2.3-unit circle for 1.75 seconds (aim locks early) and resolves once. If caught, you cannot start Ember for four seconds; the curse does not cancel an already-started cast, damage health or consume mana or stamina. Melee, dodge and guard remain available, but guarding does not stop the seal. Step out of the mark or roll its release. The ghost recovers for 1.6 seconds; after the seal expires, Ember becomes available again. Normal ghost attacks, loot and XP remain. No new spawn, seed, authority, save or migration.

Siltbiter drains stamina; Gravetithe `84a0feb` reflects an ash projectile on a timely parry; Stilt Camp `ec4a11a` uses a phase flurry; Cart Hall `c133eda` changes the pounce tell; the armoury side knight `dd70f27` uses Anvil Drop. Dirge's marked field lingers and damages health; Cinderhush's marked spot resolves once and only seals spell initiation. See the [Siltbiter audit](https://github.com/rj2cm24wg9-jpg/veyr/blob/bc82099/Docs/design/siltbiter-preview.md) for earlier branches.

Drive was searched first. The existing [Drive GLB](https://drive.google.com/file/d/11Xw8tFXNp1CDxEgGXjDk8PpeF2ttRHvN/view) and the [publisher’s exact SheetGhost.glb](https://gobkit-freebies.pages.dev/freebies/human011/SheetGhost.glb) match SHA-256 `84bed2ccc76fe656dd5ec882dc7a54748573d846e41bfeda119c02b9b60bcb26`. The [publisher manifest](https://gobkit-freebies.pages.dev/freebies.json) lists that exact file and names the collection licence CC0-1.0. The shipped version has matching node, skin, mesh and animation definitions. No new assets were imported into the game.

Blender 5.3.0 opened the publisher GLB: 2 meshes, 1,048 triangles, 1 skinned mesh, and one armature with 13 bones rooted at `czfm6t`. Actions: Attack, Death, Hit, Idle, Run, Special, Walk. Source and shipped GLB validation reported zero errors.

## Verification

`node scripts/cinderhush-check.mjs` was run at Low in desktop and touch portrait, both with and without the flag. Flag off: both ghosts had 130 HP. Flag on: `wg2` had 185 HP and `wg1` stayed at 130 HP. Both enabled runs verified the warning, stepping out of the mark, a seal with no resource loss, blocked Ember with melee still available, Ember restored after expiry, and defeat and XP. All four runs reported `browser errors: []`. The runner uses a solo fixture and scripted positioning, and clears nearby enemies to isolate the seal.

| HEADLESS Low | Flag off (draws / triangles) | Flag on (draws / triangles) |
| --- | ---: | ---: |
| Desktop | 111 / 238,467 | 112 / 238,603 |
| Touch portrait | 75 / 216,855 | 75 / 216,811 |

Visually inspected warnings: [desktop](/home/ubuntu/evidence/cinderhush/cinderhush-desktop-warning.png) and [touch](/home/ubuntu/evidence/cinderhush/cinderhush-touch-warning.png). Both show the ghost and the violet mark. The touch shot also shows overlapping particles from nearby fixture cleanup. Headless counts are not physical-phone timings; live signed-in sync was not tested.

- Focused tests: 2 passed, 0 failed. Full suite: 6,797 passed, 0 failed, 0 skipped.
- Production build (including TypeScript): 24.87 s. Game bundle: 758.77 kB minified / 281.56 kB gzip, under 900 kB.
- Asset gate: 412 files, 412 registered, 0 failures. Normals: 171 GLBs, 993,932 normals, none zero-length or non-finite.
- Seed regeneration left server, spawn, seed and asset files unchanged.
- Khronos validator: original 245,452 bytes, 0 errors, 1 warning; shipped 277,640 bytes, 0 errors, 3 warnings.

[Drive vault findings](https://docs.google.com/document/d/1KhqQYCoXU_5-uBGSJ3diUEIP1GjBg4eTJNI9UkbuYDI/edit) has owner-only permissions.
