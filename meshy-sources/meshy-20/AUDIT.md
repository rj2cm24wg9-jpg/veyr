# Meshy-1500 audit — MESHY-20 selection, 11 Dec 2026 (prep only, no code changed)

Source: `meshy-20-pool.md` (143 gate-passing assets, extracted 11 Dec 2026 from `meshy-1500-manifest.json`), pasted into chat as text because the file upload failed. Gate: `Docs/art/ASSET_GATE.md` (limits as recorded in the MESHY-19 audit (b)). Companion prompt: `hidden_files/meshy-20-prompt.md`. This audit extends the MESHY-19 audit and does not redo MESHY-18 or MESHY-19.

**Status: SELECTION ONLY. Nothing here may ship.** MESHY-19's implementation finished at 12:25 and excluded all 8 of its files (quarantine pack, `ship: false` for every file), because the downloading Meshy account b20ckc holds no assets and public title search found no match. The same gap almost certainly affects MESHY-18. Charlie has not yet decided between two options: (1) hold every Meshy file until per-file proof exists, or (2) proceed on the library-plus-Terms basis and record CC-BY-4.0 with attribution. Every MESHY-20 pick below is therefore **UNVERIFIED, no licence recorded**.

**Scope of verification in this session.** This session had no access to the manifest JSON, the GLBs or the repo. "Verified" below means checked against the pool fields as pasted (tris, raw size, image count, skins, animations) and against the MESHY-19 audit's numbers. Nothing was measured from a GLB. The implementation session must re-read every field from the manifest and the file itself.

---

## Headline

- Pool: 143 gate-passing assets, excluding MESHY-18's 8 and MESHY-19's 8. Cross-check: the pool's per-category counts equal the MESHY-19 audit's after-MESHY-18 counts minus MESHY-19's picks (12: 5→4, 13: 1→0, 16: 3→2, 05: 29→28, 01: 21→20, 07: 18→17, 18: 10→9, 24: 4→3; the other categories are unchanged). 151 − 8 = 143 ✓. The pool covers only the categories that have a tri gate (01–07, 12–14, 16–18, 22, 24). Categories 20, 23, 25, 26 and 00-unsorted (49 assets in MESHY-19's (b) count) are not in it.
- Licence: all 143 read `licence unverified — check before shipping`, source `meshy-free-library`. No URL, model ID or author is recorded for any of them.
- **MESHY-20 batch: 8 files, 16,926 tris, 30.2 MB raw.** That is 25% of MESHY-19's 67,126 tris and about 1.45× MESHY-18's 11,658. It sits inside the 15,000–25,000 target and close to its low end, on purpose.
- 5 of the 8 come from the MESHY-19 audit's (g) alternates list: Stonebound Hammer, Low Poly Scythe, mature pumpkin crop, Crystal Studded Boulder and Rustic Wishing Well. The other 3 (badger, hero, boss) do not, because every (g) alternate in those slots is 9,600–30,814 tris. Any one of them alone would use 40–120% of this batch's budget. (g) listed no hero.
- **Tree slot: cannot be filled within the bloat rule.** The pool holds only two trees (16): the apple tree (3,073 tris / 28.6 MB) and Verdant Tree (9,315 / 33.5 MB). Both are over 20 MB and neither is exceptional. The vegetation slot goes to a crop from 17 (mature pumpkin) instead. If Charlie wants a tree in MESHY-20 regardless, the apple tree is the only candidate (see (g)).
- After MESHY-20: **135** gate-passing assets remain in the pool's categories.

## (a) Already in-game / duplicates

- Not re-run in this session, because the GLBs and hashes were not available here. The MESHY-19 audit found 0 SHA-256 overlap between Meshy-1500 and both `web/public/models/` (33 files) and `VEYRMARCH_ASSET_HANDOVER/` (262 .glb, 330 SELECTED entries). The pool was built without MESHY-18's and MESHY-19's 8 files each.
- By filename, none of the 8 MESHY-20 picks is a MESHY-18 or MESHY-19 file. Watch for role overlap: the Stonebound Hammer is visually related to MESHY-18's Stonebound Pickaxe (possibly the same set or author), and MESHY-19's builder-hammer slot never shipped. Those two hammer slots are not duplicates.
- **The implementation session must re-run the SHA-256 check** of the 8 against `web/public/models/`, the handover folder and MESHY-18/19's source files before doing anything else.

## (b) Tri-count gate pass, by mapped class

Limits used (unchanged from MESHY-19): hero_prop ≤3,000; kit_piece ≤1,500; rock ≤5,000; tree ≤10,000; creature/npc ≤12,000; hero_character ≤16,000; boss ≤35,000. The pool header maps 01 → hero 16k, 02–06 → creature/NPC 12k, 07 → boss 35k, 12/13/14/17/22/24 → hero_prop 3k, 16 → tree 10k and 18 → rock 5k.

Pool counts before → after MESHY-20:

| Cat | Before | Picks | After |
|---|---|---|---|
| 01 | 20 | 1 | 19 |
| 02 | 8 | 0 | 8 |
| 03 | 6 | 0 | 6 |
| 04 | 3 | 0 | 3 |
| 05 | 28 | 1 | 27 |
| 06 | 28 | 0 | 28 |
| 07 | 17 | 1 | 16 |
| 12 | 4 | 1 | 3 |
| 13 | 0 | 0 | 0 |
| 14 | 3 | 1 | 2 |
| 16 | 2 | 0 | 2 |
| 17 | 7 | 1 | 6 |
| 18 | 9 | 1 | 8 |
| 22 | 5 | 1 | 4 |
| 24 | 3 | 0 | 3 |
| **Total** | **143** | **8** | **135** |

A tri pass is still NOT a ship pass. The licence is unverified on all of them, and every shipped file still needs its textures downscaled to ≤2048 px, KTX2 conversion and Meshopt+quantise, like the in-game GLBs (92–579 KB).

## (c) MESHY-20 batch — 8 files, 16,926 tris, 30.2 MB raw

| # | Source file | Cat / class | Tris | Size raw | Imgs | Skins / anims | Ship as |
|---|---|---|---|---|---|---|---|
| 1 | `12-melee-weapons/browser-download-20261208T204354.984142573Z-11-Meshy_AI_Stonebound_Hammer_20261107_texture.glb` | 12 / hero_prop | 1,822 | 7.6 MB | 3 | 0 / 0 | `shared_weapon_hammer_stonebound.glb` |
| 2 | `14-harvesting-tools/browser-download-20261208T051854.666365749Z-66-Meshy_AI_Low_Poly_Scythe_20261115_texture.glb` | 14 / hero_prop | 510 | 5.2 MB | 3 | 0 / 0 | `shared_tool_scythe_a.glb` |
| 3 | `17-shrubs-crops-plants/browser-download-20261208T071159.339715225Z-46-Meshy_AI_mature_pumpkin_crop_2000poly_20261113_texture.glb` | 17 / hero_prop | 2,074 | 3.2 MB | 1 | 0 / 0 | `over_crop_pumpkin_mature.glb` |
| 4 | `05-mammals-wildlife/browser-download-20261208T152852.926278520Z-17-Meshy_AI_Moonlit_Badger_20261205_texture.glb` | 05 / creature | 2,572 | 2.2 MB | 1 | 0 / 0 | `npc_badger_a.glb` |
| 5 | `01-player-characters/browser-download-20261208T020024.867568177Z-21-Meshy_AI_The_Silent_Exorcist_20261114_animate.glb` | 01 / hero | 5,264 | 2.4 MB | 1 | 1 / 2 | `npc_exorcist_silent.glb` |
| 6 | `07-bosses-elites/browser-download-20261208T032537.494964207Z-12-Meshy_AI_red_demon_boss_20261112_texture.glb` | 07 / boss | 4,074 | 3.9 MB | 1 | 0 / 0 | `boss_demon_red.glb` |
| 7 | `18-rocks-cliffs-crystals/browser-download-20261208T050019.232260662Z-50-Meshy_AI_Crystal_Studded_Boulder_20260915_texture.glb` | 18 / rock | 248 | 3.5 MB | 3 | 0 / 0 | `over_rock_boulder_crystal.glb` |
| 8 | `22-furniture-interior/browser-download-20261208T044344.634160924Z-38-Meshy_AI_Rustic_Wishing_Well_20261115_texture.glb` | 22 / hero_prop | 362 | 2.2 MB | 1 | 0 / 0 | `over_prop_well_wishing.glb` |

Totals: 1,822 + 510 + 2,074 + 2,572 + 5,264 + 4,074 + 248 + 362 = **16,926 tris**. 7.6 + 5.2 + 3.2 + 2.2 + 2.4 + 3.9 + 3.5 + 2.2 = **30.2 MB raw**.

Ship-as names follow MESHY-19's `region_family_name_variant` pattern (`shared_` for held items, `over_` for overworld placement, `npc_` / `boss_` for characters). The implementation session must confirm them against `ASSET_GATE.md` naming before registering.

### Per-file verification

Gate margin = tris ÷ class limit. Bloat check = the brief's rule (over ~10 MB raw for under 3,000 tris, or over ~20 MB at all). KB/tri = raw MB × 1,000 ÷ tris: for low-tri meshes the raw size is mostly embedded texture, so a high KB/tri points to large textures.

**#1 Stonebound Hammer (12, hero_prop)**
- 1,822 tris / 7.6 MB / 3 images / skins 0 / anims 0.
- Gate: 1,822 ≤ 3,000 ✓ (61%).
- Bloat: under 10 MB ✓. ≈4.2 KB/tri. This is the largest raw file in the batch, and 3 images probably means a full PBR set (base colour, normal, metal-rough). **High texture risk.**
- Rig: static held prop.
- Why: a MESHY-19 (g) alternate. It is the most visible item type (held in hand). MESHY-19's hammer slot (builder hammer) was excluded, so a hammer visual is still missing. It probably matches the look of MESHY-18's Stonebound Pickaxe.
- Name check: "Stonebound Hammer" in 12-melee-weapons is consistent, but it could be a war hammer or a smithing hammer. Check on open.
- Passed over in this slot: Ironclad Battleaxe (2,872 / 8.0 MB / 3: more tris, larger, and overlaps MESHY-18's `wpn_iron_axe` role); voulge guisarme (1,322 / 5.4 MB / 3: smaller, but a polearm item probably doesn't exist, so it would end up a low-visibility world prop); sheathed sword (25.6 MB, bloat).

**#2 Low Poly Scythe (14, hero_prop)**
- 510 tris / 5.2 MB / 3 images / skins 0 / anims 0.
- Gate: 510 ≤ 3,000 ✓ (17%).
- Bloat: under 10 MB ✓. But ≈10.2 KB/tri is the second-highest ratio in the batch. **High texture risk.** The raw size is almost all texture.
- Rig: static held prop.
- Why: a (g) alternate. It is a farming tool that fits Hearthfen's homestead loop, costs very few tris and reads clearly as a silhouette.
- Name check: consistent with 14-harvesting-tools.
- Passed over: Low Poly Anvil (440 / 4.4 MB / 3: a static smithy prop, not a tool; good later candidate); Rusty Sewing Needle (104 tris: too small to read at gameplay distance).

**#3 Mature pumpkin crop (17, hero_prop) — stands in for the tree slot**
- 2,074 tris / 3.2 MB / 1 image / skins 0 / anims 0.
- Gate: 2,074 ≤ 3,000 ✓ (69%).
- Bloat: ✓, ≈1.5 KB/tri. Single base-colour image. **Low texture risk.**
- Rig: static.
- Why: a (g) alternate and the best "vegetation" pick that passes the bloat rule. The prompt says "2000poly", which suggests a deliberate budget-aware generation. Pumpkins on existing farm plots are highly visible in the homestead.
- **Not a tree.** Both pool trees break the bloat rule (see Headline and (g)).
- Name check: consistent with 17.
- Passed over: mature grapevine crop (2,515 / 2.9 MB / 1: equally clean, more tris, and less likely to have an existing placement slot).

**#4 Moonlit Badger (05, creature)**
- 2,572 tris / 2.2 MB / 1 image / skins 0 / anims 0.
- Gate: 2,572 ≤ 12,000 ✓ (21%).
- Bloat: ✓, ≈0.9 KB/tri. **Low texture risk.**
- Rig: **unrigged**, so it gets static placement only. It cannot walk or play an idle without re-rigging.
- Why: (g)'s wildlife alternates (Spotted Majestic Stag 9,600, Low Poly Bear 10,188) are over half the batch budget each. The badger is native to Scotland and the setting, cheap, and one of the 20261204/05 run of single-image ~2.5k wildlife models. Of those, it is the least risky by name: no "Portrait", "in Profile" or "on Gray Background" in the title, which can signal an image-derived bust or a baked-in backdrop.
- Name check: consistent with 05. Confirm on open that it is a full-body animal.
- Passed over: Curious Squirrel (2,576 / 2.3 MB: equally good, smaller on screen); Gentle Beaver (2,558); Otter on Gray Background (2,564: the name suggests a backdrop baked into the mesh. Charlie's timestamp correction for this file is noted and does not affect the pick); Boar in Profile (3,632: more tris, and "in Profile" risks a flat relief); Low Poly Polar Bear (wrong biome).

**#5 The Silent Exorcist (01, hero)**
- 5,264 tris / 2.4 MB / 1 image / **skins 1 / anims 2**.
- Gate: 5,264 ≤ 16,000 ✓ (33%).
- Bloat: ✓, ≈0.46 KB/tri, the best ratio in the batch. **Lowest texture risk.**
- Rig: **Meshy rig, not KayKit.** It cannot use `poseAdventurer`, KayKit clips or KayKit armour grafting without re-skinning. Ship it on its own 2 Meshy clips or as a static NPC. Never ship it as a playable hero.
- Why: the cheapest *rigged and animated* character in 01, and the smallest raw file among the rigged characters. A rigged NPC that actually moves gives far more for its tris than an unrigged statue. (g) listed no hero, and MESHY-19's hero (Mossmound Guardian, 15,872) was unrigged and about 3× the tris.
- Name check: consistent with 01, a character. Check what the 2 clips are (likely idle plus one action).
- Passed over: Create_a_low_poly_archer (8,088 / 5.5 MB / rigged, 11 anims: the richest animation set in the pool, but 1.5× the tris. Strong later candidate); Low Poly Goblin Adventurer (542 / 5.1 MB / 4 images: ≈9.4 KB/tri, unrigged); lowpoly wizard (4,542 / 5.4 MB / 3, unrigged); male adventurer `_texture` (11,432 / 1.2 MB: tiny file but over twice the tris).

**#6 red demon boss (07, boss)**
- 4,074 tris / 3.9 MB / 1 image / skins 0 / anims 0.
- Gate: 4,074 ≤ 35,000 ✓ (12%).
- Bloat: ✓, ≈1.0 KB/tri. **Low–moderate texture risk.**
- Rig: **unrigged.** It can only be a static visual: a statue, a shrine, or a dormant or set-piece boss on an existing encounter slot that tolerates a static model. If no such slot exists, place it as a landmark statue and record the gap.
- Why: the only boss-named file in the pool that fits the budget. Every rigged boss in the pool (Bronze, Golden Paw and Crimson Sentinel) is 30,701–30,814 tris, more than the whole batch target on its own. The (g) boss alternates (Bronze Sentinel, Crimson Sentinel, Molten Abyss) were passed over for that reason.
- **Honest trade-off:** an unrigged boss is weak gameplay value. If Charlie would rather have a boss that moves, the cheapest rigged options are about 30.7k tris, and that would push the batch to about 43k and break the Low-tier constraint. The recommendation is to keep this static pick, or to drop the boss slot rather than take a 30k one.
- Name check: consistent with 07.
- Passed over: The Undying Hammer King (7,510 / 4.5 MB / 1: also unrigged, nearly twice the tris).

**#7 Crystal Studded Boulder (18, rock)**
- 248 tris / 3.5 MB / 3 images / skins 0 / anims 0.
- Gate: 248 ≤ 5,000 ✓ (5%).
- Bloat: under 10 MB ✓. But ≈14.1 KB/tri is **the highest ratio in the batch**: 248 tris carrying 3 images means large textures on a tiny mesh. **Highest texture risk.**
- Rig: static.
- Why: a (g) alternate and the cheapest rock in the pool. It fills the boulder role that MESHY-19's Weathered Stone Boulder left empty when it was excluded. With so few tris, one instance costs almost nothing, so the cost is all in draw calls and textures.
- Name check: consistent with 18.
- Passed over: Verdant Cave Entrance (3,768 / 3.1 MB / 1: very visible and clean, but 15× the tris. Strong later candidate); Teal Crystal Cluster (3,999 / 6.1 MB / 3); yellow crystal gem (418 / 2.1 MB / 1: cleaner, but a pickup-sized gem, not a scatter rock); cut purple amethyst gemstone (overlaps MESHY-18's Amethyst Crystal).

**#8 Rustic Wishing Well (22, hero_prop)**
- 362 tris / 2.2 MB / 1 image / skins 0 / anims 0.
- Gate: 362 ≤ 3,000 ✓ (12%), and also under kit_piece ≤1,500 if the gate classes it that way.
- Bloat: ✓, but ≈6.1 KB/tri. **Moderate texture risk.**
- Rig: static.
- Why: a (g) alternate. A village well is a landmark that is seen constantly in Hearthfen, so it gets the most visibility per tri of anything in the batch.
- Name check: it sits in 22-furniture-interior but is an exterior prop. Minor category mismatch, the content is consistent.
- Passed over: Rustic Timber Gateway (1,846 / 8.7 MB / 3: very visible, but 5× the tris and close to the bloat line); Rustic Timber Bed (1,062 / 6.7 MB / 3); Rustic Fantasy Bed (266 / 2.7 MB: interior only); Storage Crate 5 (24, 1,500 / 5.8 MB / 3: overlaps MESHY-18's Low Poly Chest role).

### Why these, as a set
All 8 pass their class tri gate with wide margins (5–69%). None breaks the bloat rule. None is from MESHY-18 or MESHY-19. 5 of 8 are MESHY-19 (g) alternates. The batch covers weapon, tool, vegetation (in place of a tree), wildlife, hero, boss, rock and landmark prop, so it is not all one kind. Within the 15k–25k target, it deliberately spends tris on the two characters (hero 5,264 + boss 4,074 = 55% of the batch) and keeps every prop under 2,100 tris. The four 1-image files (#3, #4, #5, #6, #8) carry the lowest texture risk. The three 3-image files (#1, #2, #7) carry the highest.

## (d) Licence verification — per file

**Licence recorded for all 8: NONE. Status: UNVERIFIED.** No licence is assumed, and none may be written to `ASSET_REGISTER.csv` or `CREDITS.md` from this audit.

What is known (carried forward from the MESHY-19 audit and its 12:25 update; nothing new was checked in this session):
- The manifest records no Meshy source URL, model ID, author or texture dimensions for any asset. Every licence field reads `licence unverified — check before shipping`, source `meshy-free-library`.
- **Unresolved CC0 vs CC-BY-4.0 conflict.** Meshy's free-models FAQ (https://www.meshy.ai/free-3d-models) says community models are provided under CC0 per its Terms of Service, and a sample post page ("Low-Poly Grayscale Howl", not a batch file) showed a CC0 badge. The same FAQ says free-plan generations are CC BY 4.0, while paid-plan users own generations they do not publish. Charlie's 11 Dec 11:43 decision allows CC-BY-4.0 with attribution. Which rule governs any given file depends on where it came from (a community download or a generation by the downloading account), and that is unknown for every file.
- The downloading account **b20ckc** was checked while signed in at 12:25: 0 Published / 0 Collections / 0 Liked, and My Assets shows only 6 example/template tiles and "No assets yet". No file can be matched to a source post or licence badge there.
- Public title search cannot match staged downloads. The MESHY-19 session showed this ("Mossmound Guardian", "Ironclad Orc Warlord", "Druml", "Low Poly Wolf Model" and the rest: no exact matches; Meshy titles are heavily duplicated). As instructed, it was **not repeated** for MESHY-20. Titles such as "red demon boss" and "Low Poly Scythe" are generic enough that a title match would prove nothing anyway.
- The same gap almost certainly applies to MESHY-18's 8.

| # | File (short) | Licence | Source URL | Evidence | Status |
|---|---|---|---|---|---|
| 1 | Stonebound Hammer | — | — | none | UNVERIFIED |
| 2 | Low Poly Scythe | — | — | none | UNVERIFIED |
| 3 | mature pumpkin crop | — | — | none | UNVERIFIED |
| 4 | Moonlit Badger | — | — | none | UNVERIFIED |
| 5 | The Silent Exorcist | — | — | none | UNVERIFIED |
| 6 | red demon boss | — | — | none | UNVERIFIED |
| 7 | Crystal Studded Boulder | — | — | none | UNVERIFIED |
| 8 | Rustic Wishing Well | — | — | none | UNVERIFIED |

**Blocking decision, Charlie's:** (1) hold all Meshy files until per-file proof exists, in which case MESHY-20 does not run, or (2) proceed on the library-plus-Terms basis recording CC-BY-4.0 with attribution, in which case the register must record that the basis is his policy decision plus Meshy's Terms, **not** per-file proof. Each file must be confirmed from the Meshy account that downloaded it before shipping. Until he decides, this batch is a selection only.

## (e) Texture flags — measure from the GLB, downscale to ≤2048 px

The pool records no texture dimensions. MESHY-18's verification found an 8192 px axe and a 4096 px amethyst, so every file's embedded images must be measured from the GLB and downscaled to ≤2048 px (smaller for tiny props).

Risk ranking (raw size, images, KB/tri):
1. **Highest: #7 Crystal Studded Boulder.** 3.5 MB on 248 tris, 3 images, ≈14.1 KB/tri. Likely 4096 px or more on a mesh that needs 512–1024 px.
2. **High: #2 Low Poly Scythe.** 5.2 MB on 510 tris, 3 images, ≈10.2 KB/tri.
3. **High: #1 Stonebound Hammer.** 7.6 MB, the largest raw file, 3 images, ≈4.2 KB/tri.
4. **Moderate: #8 Rustic Wishing Well.** 2.2 MB on 362 tris, 1 image, ≈6.1 KB/tri.
5. **Low–moderate: #6 red demon boss** (3.9 MB, 1 image) and **#3 pumpkin** (3.2 MB, 1 image).
6. **Lowest: #4 badger** (2.2 MB, 1 image) and **#5 Exorcist** (2.4 MB, 1 image, ≈0.46 KB/tri).

The batch's raw 30.2 MB should drop to roughly 8 × 0.1–0.6 MB after optimisation, judged against the in-game range of 92–579 KB. Any file that cannot get well under ~2 MB without visible loss is excluded.

## (f) Needs work first

- **Licence:** blocking for all 8 (see (d)).
- **Texture/KTX2/Meshopt:** all 8 (see (e)).
- **Pivot/scale:** Meshy exports are often Y-centred and not in metres. The lowest point must be at y=0, in metres, for all 8.
- **Rigs:** #5 Exorcist has a Meshy rig (skins=1, 2 clips) and gets no KayKit clips, `poseAdventurer` or armour grafting. #4 badger and #6 demon boss are unrigged (skins=0) and get static placement only. No re-rigging, no new animation system.
- **Tree slot:** not filled (see Headline). No `_lod1` / `_lod2` / `_impostor` set is needed for this batch, because no pick is `far`-placed. If the pumpkin is scattered at distance, check whether the gate requires LODs for `far` placement before using it that way.
- **Draw calls:** the pool omits the manifest's `meshes` and `materials` fields. The 3-image files probably use one PBR material, but multi-mesh exports are common. Read both fields per file and report the draw-call cost per instance.
- **Low tier:** Hearthfen Low is already over budget at 164 calls / 378k tris against ≤120 / ≤250k. Adding all 8 on Low would add about 16.9k tris (+4.5%) and at least 8 calls (+5%). "Never make Low worse" therefore means each Low-tier placement must either **replace** an existing model in the same role, or be **hidden on Low**. Pure additions on Low are not allowed.
- **Categories are unreliable.** The picks were checked by name, but the implementation session must confirm content on open. Category mismatches seen in this pool, for future selections:
  - 01 holds armour pieces: Guardian Chestplate, Desert Nomad Hood, Forest Guardian Armor.
  - 02 holds a building: Cozy Stable Haven, 9,166 tris.
  - 05 holds unclear titles: Dog's Delight (an animal or a dog bowl/food?), Woolly Serenity (sheep?), Arctic Pathfinder (rigged, 6 anims: probably a character), Azure Lion Standard (possibly a banner).
  - 06 holds a rock: White Boulder, 10,000 tris.
  - 07 holds armour (Iron Sentinel Greaves, Steel Sentinel Breastplate and Helmet), a candle holder, and a run of 1-image ~1k–3.6k "Sentinel" titles from 20261204/05 (Green, Striped, Midnight, Golden) that match the wildlife batch's shape and may be animal figures, not bosses.
  - 18 holds Emerald Duchess and Emerald Bone Guardian (probably characters) and Stacked Bricks.
  - Titles with "Portrait", "in Profile" or "on Gray Background" (hawk, perch, grouse, vulture, boar, otter) risk image-derived busts or baked-in backdrops.
- **MESHY-19 prompt formatting note:** batch-table row 8 in `meshy-19-prompt.md` has a stray `24 / hero_prop` cell that shifts its columns. The MESHY-20 prompt table does not repeat it.

## (g) Passed over this round — alternates (listed for reference only; this is not a MESHY-21 selection)

- **16 trees-vegetation:** apple tree mature lowpoly, 3,073 / 28.6 MB / 3 imgs. The only tree that is tri-friendly, but it breaks the 20 MB rule, so it was passed over for texture bloat. It is the candidate if Charlie wants a tree regardless. Verdant Tree, 9,315 / 33.5 MB / 4 imgs (bloat, as in MESHY-19).
- **12 melee-weapons:** Ironclad Battleaxe, 2,872 / 8.0 MB / 3; voulge guisarme, 1,322 / 5.4 MB / 3.
- **14 harvesting-tools:** Low Poly Anvil, 440 / 4.4 MB / 3 (smithy dressing).
- **17 shrubs-crops-plants:** mature grapevine crop, 2,515 / 2.9 MB / 1; Fresh Carrot, 404 / 2.7 MB / 1; Raspberry, 820 / 4.4 MB / 3; Peeled Potato, 102 / 3.9 MB / 3 (≈38 KB/tri, extreme ratio, avoid).
- **05 mammals-wildlife:** Curious Squirrel, 2,576 / 2.3 MB / 1; Gentle Beaver, 2,558 / 2.0 MB / 1; Spotted Majestic Stag, 9,600 / 6.8 MB and Low Poly Bear, 10,188 / 6.7 MB (both budget-heavy); Boar in Profile, 3,632 / 2.4 MB (name risk).
- **06 birds-reptiles-fish:** Midnight Raven, 2,610 / 2.7 MB / 1 (strong atmosphere pick); Soaring Falcon, 2,612 / 2.2 MB / 1; Seagull Sentinel, 2,550 / 1.7 MB / 1.
- **01 player-characters:** Create_a_low_poly_archer, 8,088 / 5.5 MB / rigged, 11 anims; male adventurer `_animate`, 11,432 / 3.5 MB / rigged, 4 anims.
- **02/03 NPCs and enemies:** Steppe Scout, 1,998 / 7.6 MB / rigged, 6 anims (the cheapest rigged enemy; ≈3.8 KB/tri); Lumber Carrier, 8,454 / 4.5 MB / rigged, 5 anims; Forest Villager / Forest Apprentice / Village Maiden, ~4.2k / 3.0 MB / 1 (unrigged); Shadow Imp, 2,174 / 2.4 MB / 3.
- **04 monsters:** Mottled Serpent, 2,642 / 2.4 MB / 1.
- **07 bosses-elites:** The Undying Hammer King, 7,510 / 4.5 MB / 1 (unrigged); Bronze Sentinel 30,701, Golden Paw Sentinel 30,734 and Crimson Sentinel 30,814 (rigged, about 4.8–5.3 MB, budget-breaking); Molten Abyss, 30,473 / 5.5 MB.
- **18 rocks-cliffs-crystals:** Verdant Cave Entrance, 3,768 / 3.1 MB / 1 (very visible); Teal Crystal Cluster, 3,999 / 6.1 MB / 3; yellow crystal gem, 418 / 2.1 MB / 1.
- **22 furniture-interior:** Rustic Timber Gateway, 1,846 / 8.7 MB / 3; Rustic Timber Bed, 1,062 / 6.7 MB / 3.
- **24 containers-props:** Storage Crate 5, 1,500 / 5.8 MB / 3; Ancient Green Bottle, 1,658 / 4.0 MB / 3.
- **Avoided for bloat despite passing tris:** apple tree 28.6 MB; Verdant Tree 33.5 MB; sheathed sword 25.6 MB; onion 27.3 MB; garlic 25.2 MB; female mountain goat 38.5 MB; stag rigging pose 39.9 MB; Weathered Wooden Crates 19.9 MB (2,463 tris, over 10 MB for under 3k); silver baitfish 24.7 MB; low poly cave bat 15.2 MB (1,090 tris); battle slime 11.2 MB (4,064 tris, borderline); goblin warrior lowpoly 15.1 MB; Desert Nomad Hood 16.0 MB; Rugged Low Poly Ranger 13.2 MB; Griffinheart Vanguard 43.8 MB; Orc Warrior Remesh 25.4 MB; Arctic Pathfinder 21.6 MB; Azure Lion Standard 21.3 MB; Fire Phoenix Quad Remesh 36.1 MB.

## (h) Unusable / rejected for now

- **All 143 pool assets, including the 8 MESHY-20 picks, for shipping:** licence unverified, and the downloading account holds no assets to verify against. Nothing ships until Charlie's licence decision gives a basis.
- The 250 assets over 35k tris and the 174 over 100k tris (unchanged from MESHY-19), anything in 00-unsorted until it is categorised, and any asset whose licence cannot be shown to be permissive for commercial web delivery.
- Bloat-list files above, unless one is judged exceptional and approved.
- After MESHY-20: **135** gate-passing assets remain in the pool's categories (143 minus this batch's 8).
