# Patternkeeper — PROPOSAL only

Base: `0dc5edd55ba663520d0974d11dbf07e976c2bb55`. The [rank-4 tracker audit](https://docs.google.com/document/d/1zbJsoxvAvWQe2bHhfVT10XopGqAHDsa8h9DqC4EaSbo/edit) found no eligible unowned row. This proposal uses the approved fallback in an already-used zone.

## Encounter proposal

Patternkeeper is a working identity for `kd3`, the existing Deserter at Kingdom-local `(94, 100)`, by the Old Beacon. Waylay used `kd1`; neither that spawn nor `kd2` is part of this proposal. A future `?patternkeeper=1` would affect only this exact kind, key and zone in Single Player; the flag is not implemented.

Identity: a former road sentry who still treats the Beacon as a training yard. Retain the Deserter silhouette and muted palette; distinguish Patternkeeper by a chalk-like drill mark over the head rather than a new costume or weapon. The mark appears only while a read is pending or active.

Patternkeeper learns the player's **last landed direct melee attack class** (light or heavy). During a short reading window, repeating that class deals reduced damage; the other class lands at full strength and becomes the new remembered class. It does not counterattack, block by facing, deal damage to the player on a repeat, or require holding still. Its ordinary thrust and overhand can still occur while the read is up.

| Proposal tuning | Rule |
| --- | --- |
| Health | 140 HP (baseline 110); no speed, damage, reach or cooldown buffs. |
| Warning | On the first fully effective direct melee hit, show **“Reading light — use heavy”** or **“Reading heavy — use light”**. The read begins after a 0.6 s grace period and expires 4.0 s later. A single chevron means light; a double chevron means heavy. Keep text and shape distinct without relying on colour or sound. Use the existing floater/presentation path. |
| Counter | Switch classes for normal damage or wait out the read. A same-class hit during the read deals 60% of normal damage, rounded normally with a minimum of 1 for a positive hit; it cannot refresh the read. A successful opposite-class hit starts a fresh tell. During grace, hits deal normal damage but cannot alter a read that's still being announced. |
| Scope | Track only positive direct melee hits from the solo player, not whiffs, ranged attacks, environmental/fire ticks, splash or secondary procs. Preserve existing defense, poise, stagger and hit reactions. Clear on death, respawn and encounter reset. No save state. |
| Rewards | Reuse the ordinary Deserter kill/XP/quest path and loot: 14 crowns, 50% chance of one iron, 12% chance of one draught. No unique item or new progression gate. |

If implemented later, audit the direct melee dispatch at `Game.ts`’s `onMobHit` rather than treating every call into `Mob.takeHit` as a sword hit. Test both alternation directions, repetition without timer extension, grace and expiry, reset, non-melee sources, and exact solo gating. The branch does not implement these rules.

### Distinction audit

Remote heads were rechecked against the fresh main baseline. Patternkeeper changes how **incoming player attack classes** sequence; it does not add a new attack shape, damage area, timed enemy rotation, heal, environmental trap or shield stance.

| Checked encounters | What they do instead |
| --- | --- |
| Flintfang `8f89e38`, Siltbound `027581a`, Waylay `1c31783`, Dirge `87c3535`, Kennel Echo `6626f96`, Veinmend `06b9dea`, Stillwake `68488f0` | Pounce, centered ring, planted fan, lingering ground field, repeated lane pulse, interruptible heal, and “hold still,” respectively. |
| Tollbreaker `ab48725`, Burrlock `1d86d74`, Latchjaw `288865c` | Frontal guard/riposte, a tether broken with cover, and a slam baited onto a plate. Patternkeeper neither cares about facing nor punishes a hit with a counterattack. |
| Brackenhorn `2bd204a`, Ashglass `7a05241`, Lampsnuffer `f6fea35`, Kilnbreaker `4520d00` | Paired stomp rings, beams, a marked-side sweep, and a kiln vent. |
| Sluiceback `07a4f91`, Rindhook `d1f9fea`, Twice-Oathed `dd55b78` | Reversing current and footing, replayed player **positions** as cleaver targets, and an HP-driven attack change. Patternkeeper records only the last attack class, not player position or its own HP phase. |
| Grey Matron `1bb3ab6`, Standard Bearer `390e29d`, Kennel Widow `480f5f6`, Tower Necromancer `7f038e2` | Pounce/charge, plant/pike phase, bite/sweep, and an interruptible tower ritual. |
| Redcap `1b960cb`, Rocking Horse `0ca1366`, Throne Guard `bf280dd`, Citadel Necromancer `7c449b4`, Cart Hall Wolf `17ff7d5` | Low sweep, locked charge, variant cleave, soulfire phase, and phase-two pounce. |
| Ironclad Warlord `ba7fb38`, Mire Witch `690902d`, Grave Confessor `9c28191`, Citadel nave guard `383f843`, East Tower Necromancer `3519676`, Lanternvein Deep Wolf `2ec916e` | Iron sweep, mire pool, Verdict, Ward Pulse, cinder pyre, and cave snap. |
| Base Deserter; Armoury Captain; B2 Loosehem; B4 motifs/stingers | The main Deserter has thrust/overhand, no memory. No separate named Armoury Captain branch was visible. Loosehem points at main at this check, so no distinct rule could be inspected. The B4 work is encounter audio, not a new player-hit rule. |

## Art — PROPOSAL only

| Candidate | Provenance / ruling |
| --- | --- |
| Existing KayKit Knight for body **and** shared clips, `web/public/models/adv_knight.glb` | Searched Drive first; [exact Drive file](https://drive.google.com/file/d/1QsaEHJT6gu5mcvQTG9Sj8tuNvRVNue3K/view) and repo file both have SHA-256 `29eb6466d0410ab81a13543f18245a811973fa038e255d0f631019ec83df1b16`. [Kay Lousberg’s KayKit Adventurers publisher page](https://kaylousberg.itch.io/kaykit-adventurers) names the Knight and states **Creative Commons Zero v1.0 Universal**. |
| Existing Deserter weapons and proposed chevrons | Keep the procedural equipment; use existing text/shape rendering for the marks. No additional file or licence dependency. No Quaternius file selected. |

Blender 5.3.0 imported the exact shipped/Drive-matched GLB, without exporting or changing it: **16 mesh objects, 7,032 total triangles, one 41-bone armature rooted at `root`, six skinned mesh objects, and 18 actions**, including Idle, Hit_A, Death_A and one- and two-handed attack clips. Total triangles count all imported mesh objects, not the live enemy's per-frame cost. The unchanged repo Khronos validator reported `716720 bytes, 0 errors (0 allowlisted), 6 warnings, 1 infos -> PASS`. No asset, runtime, spawn, server, seed, migration, save, loot or item change on this branch. £0.

## Playwright location evidence — existing enemy only

The local production preview served main at the base commit above. Using the existing `web/scripts/lib/harness.mjs`, both runs loaded the post–Green Gate solo fixture, entered Single Player, then loaded Kingdom and used a test camera near `kd3`. The harness asserted kind `deserter`, world position `(3094, 100)` and 110 HP. It used fixed-step Low, clear weather and 10:00 in-game time. These are the median total draw and triangle counts over five rendered frames per view.

| Headless Chromium view | Low draws / triangles | Console and page errors | Screenshot (evidence directory) |
| --- | ---: | --- | --- |
| Desktop, 1280 × 720 | 63 / 212,089 | `[]` | `kd3-desktop.png` |
| Touch portrait, 390 × 844 | 60 / 184,253 | `[]` | `kd3-touch.png` |

Both inspected images frame the ordinary Deserter and Old Beacon clearing. The portrait orientation prompt overlays the player, not the enemy. The screenshots do not show either proposed read marker; no mechanic has been implemented. Both sampled views are within the unchanged Low budgets (120 draws and 250,000 triangles). These are render counts, not physical-phone timing; live signed-in sync was not exercised.
