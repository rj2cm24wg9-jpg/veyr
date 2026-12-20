# Siltbiter — solo elite preview

Fresh main: `fd3d55642787dcfcf01a72c11d3dd0fedf89f864`.

The unfiltered [tracker view](https://app.notion.com/p/43c9e6f3587b8108ab97ff474037ce64?v=43c9e6f3587b81a180cb000cfe9d96cd) returned 53 active rows, no next page. Q01 was delivered at `58b422d`, Q03 is already on main, and Q05/W01/W02 have existing branches (`2ffadd5`, `5baa392`, `456c862`). P02's `769576d` is now on main. P04/E01/E02/S01 already have branches; W10/W04/W05/W12 have lane work at `3c118bf`, `4c149df`, `9283e18`, and `4a05398`. W11 is in Astra Review at `29b3c14`, while E03 and E04 (`cc2848b`, `e78334e`) still fail main ancestry. W14/W06 have B1 prep at `3e2d0dd`. Later blank rows need incomplete terrain, weather, progression or finale work; V08 `b480fa5` and V09 `d7a184f` are not on main, and B09 needs Charlie's settlement/trade decisions. No eligible unowned item and no tracker edits.

Mireglare `8c8d89c` joins the delivered previews. Patternkeeper `666c000` remains a proposal only.

## Encounter

`?siltbiter=1` in Single Player turns only the existing Dark Mire crocodile `mc2` (local −70, −10) into Siltbiter, with 215 HP instead of 160. The gold **Sapping bite** tell lasts 1.6 seconds. A hit within four units spends up to 35 stamina and delays regeneration for 1.2 seconds, but does not damage health, move the player or trigger a hurt reaction. Blocking does not prevent it. Roll through the strike or step out of the marked reach; use the 1.65-second recovery to regain stamina or retaliate. The ordinary bite, tail, loot and XP stay. No spawn, authority, save, seed or migration change.

Remote comparisons: Stilt Camp Skirmisher `687112b` has a low-HP unblockable flurry; Cart Hall Wolf `c133eda` changes the pounce tell at low HP; Armoury Side Knight `1de439d` has the offset Anvil Drop and Armoury Captain `cee186c` has a separate phase; Ratchetusk `51b6e75` rewards blocking both chain beats, rather than taking stamina as the sole result of a hit. Mireglare `8c8d89c` checks character facing for damage, not stamina. Siltbound's ring damages health; Siltbiter's gold circle only marks the reach of its stamina attack. The [prior comparison](https://github.com/rj2cm24wg9-jpg/veyr/blob/666c000/Docs/design/patternkeeper-proposal.md) and [Mireglare audit](https://github.com/rj2cm24wg9-jpg/veyr/blob/8c8d89c/Docs/design/mireglare-preview.md) cover the older mechanics. This preview does not add a phase, terrain trap, decoy, timed hit chain, counterattack or health-damaging signature move.

Drive was searched first. The preview uses the existing procedural crocodile rig and no third-party GLB. The [shipped Meshy caiman](../art/RIGHTS_MESHY_CREATURES.md) lacks exact CC0 provenance and is not loaded for Siltbiter. The vault's alternate crocodile files were not selected or licensed for this preview. No art import, Blender processing or spend.

## Verification

From `web/`, run `node scripts/siltbiter-check.mjs --url <preview-url> --out <evidence-dir>` and repeat with `--mobile`. Add `--baseline` to exercise the same build without the opt-in flag. The runner uses a disposable solo save and scripted positioning, then checks the stamina-only hit, a dodge, defeat and ordinary XP. Both viewports check that `mc1` remains at 160 HP.

| HEADLESS Low | Flag off (draws / triangles) | Flag on (draws / triangles) |
| --- | ---: | ---: |
| Desktop (1280 × 720) | 78 / 163,247 | 78 / 163,247 |
| Touch portrait (390 × 844) | 62 / 150,962 | 62 / 150,962 |

Both runs reported `browser errors: []`. A repeat touch run measured 61 draws / 148,002 triangles. Screenshots: `siltbiter-desktop-warning.png` and `siltbiter-touch-warning.png`. Counts are not physical-device timings; live signed-in sync was not exercised.

The full suite passed 6,797 tests (including both Siltbiter tests), the production build and bundle budget passed, the asset gate found zero failures, and seed regeneration left server and spawn data unchanged. [Owner-only Drive findings](https://docs.google.com/document/d/1qjpGWHBOdzkFdv8kENnTDWLtMWQ7cBRO2mnw-GmqUAk/edit).
