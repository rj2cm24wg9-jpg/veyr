# Meshy-1500 audit — MESHY-21 selection, 12 Dec 2026 (docs only, no code, no GLB work)

Source: `meshy-sources/meshy-20/POOL.md` (143 gate-passing assets, extracted 11 Dec 2026 from `meshy-1500-manifest.json`) minus the 8 files MESHY-20 shipped. Gate: `Docs/art/ASSET_GATE.md`, limits as in the MESHY-19/20 audits. Companion prompt: `hidden_files/meshy-21-prompt.md`. This audit extends the MESHY-19 and MESHY-20 audits and does not redo them.

**Status: SELECTION ONLY.** No GLB was opened, nothing was generated, nothing was measured, and no game code or register row was written. "Verified" means checked against the pool fields as listed (tris, raw MB, image count, skins, animations). The implementation session must re-read every field from the manifest and the file itself.

**Scope of the exclusion.** Excluded: MESHY-18's 8 and MESHY-19's 8 (already absent from the pool), and MESHY-20's 8 (Stonebound Hammer, Low Poly Scythe, mature pumpkin crop, Moonlit Badger, The Silent Exorcist, red demon boss, Crystal Studded Boulder, Rustic Wishing Well). Pool after MESHY-20: 135. The manifest JSON itself is not in this repo, so the pool file is the only evidence of what exists.

---

## Headline

- **MESHY-21 batch: 8 files, 22,587 tris, 40.3 MB raw.** Inside the 15,000–25,000 target. About 1.3x MESHY-20's 16,926 tris.
- After MESHY-21: **127** gate-passing assets remain in the pool's categories (135 − 8). Cross-check by category below.
- **Licence basis for all 8 (Charlie, 11 Dec 14:38, option 2, "library-plus-Terms"):** record CC-BY-4.0, attribution "Model created with Meshy – CC BY 4.0 License", evidence = the policy decision plus Meshy Terms, **not per-file proof**, source URL unknown. **Never CC0.** Exclude a file only on positive conflicting licence evidence, a gate failure, or an optimisation failure. Details in (d).
- The batch contains the animated archer (the "archer batch" flagged after MESHY-20). It is the only rigged hero in the batch, and a Meshy rig: no KayKit clips, no `poseAdventurer`, no armour grafting.
- One tree is still not possible: the pool's two trees are 28.6 MB and 33.5 MB. The vegetation slot goes to the grapevine crop again.

## (a) Already in-game / duplicates

- None of the 8 is a MESHY-18, MESHY-19 or MESHY-20 file by filename.
- Not re-run here (no GLBs or hashes in this session). The implementation session must SHA-256 the 8 against `web/public/models/`, the handover folder and the source files of MESHY-18/19/20 before doing anything else.
- Role overlaps to watch: the Low Poly Anvil is smithy dressing next to MESHY-20's hammer (not a duplicate). The voulge is a polearm and does not overlap the hammer, the scythe or the MESHY-18 axe. The grapevine is a second crop beside MESHY-20's pumpkin.

## (b) Tri-count gate pass, by mapped class

Limits (unchanged): hero_prop <=3,000; kit_piece <=1,500; rock <=5,000; tree <=10,000; creature/npc <=12,000; hero_character <=16,000; boss <=35,000. Pool header mapping: 01 hero 16k; 02-06 creature/NPC 12k; 07 boss 35k; 12/13/14/17/22/24 hero_prop 3k; 16 tree 10k; 18 rock 5k.

| Cat | Before | Picks | After |
|---|---|---|---|
| 01 | 19 | 1 | 18 |
| 02 | 8 | 0 | 8 |
| 03 | 6 | 1 | 5 |
| 04 | 3 | 0 | 3 |
| 05 | 27 | 0 | 27 |
| 06 | 28 | 1 | 27 |
| 07 | 16 | 0 | 16 |
| 12 | 3 | 1 | 2 |
| 14 | 2 | 1 | 1 |
| 16 | 2 | 0 | 2 |
| 17 | 6 | 1 | 5 |
| 18 | 8 | 1 | 7 |
| 22 | 4 | 1 | 3 |
| 24 | 3 | 0 | 3 |
| **Total** | **135** | **8** | **127** ✓ |

## (c) The 8 picks

| # | Source file (short) | Cat / class | Tris | Raw | Img | Skins / anims | Ship-as name |
|---|---|---|---|---|---|---|---|
| 1 | `01-player-characters/…-11-Meshy_AI_Create_a_low_poly_archer_character_based_20260125_animate.glb` | 01 / hero | 8,088 | 5.5 MB | 1 | 1 / 11 | `shared_char_archer_a.glb` |
| 2 | `06-birds-reptiles-fish/…-30-Meshy_AI_Midnight_Raven_20261204_texture.glb` | 06 / creature | 2,610 | 2.7 MB | 1 | 0 / 0 | `shared_creature_raven_a.glb` |
| 3 | `18-rocks-cliffs-crystals/…-22-Meshy_AI_Verdant_Cave_Entrance_20261017_texture.glb` | 18 / rock | 3,768 | 3.1 MB | 1 | 0 / 0 | `over_rock_cave_verdant.glb` |
| 4 | `17-shrubs-crops-plants/…-19-Meshy_AI_mature_grapevine_crop_2800poly_20261113_texture.glb` | 17 / hero_prop | 2,515 | 2.9 MB | 1 | 0 / 0 | `over_crop_grapevine_mature.glb` |
| 5 | `14-harvesting-tools/…-44-Meshy_AI_Low_Poly_Anvil_20260913_texture.glb` | 14 / hero_prop | 440 | 4.4 MB | 3 | 0 / 0 | `over_prop_anvil_a.glb` |
| 6 | `03-humanoid-enemies/…-13-Meshy_AI_Steppe_Scout_20260309_animate.glb` | 03 / creature | 1,998 | 7.6 MB | 1 | 1 / 6 | `shared_enemy_scout_steppe.glb` |
| 7 | `12-melee-weapons/…-18-Meshy_AI_voulge_guisarme_lowpoly_20261123_texture.glb` | 12 / hero_prop | 1,322 | 5.4 MB | 3 | 0 / 0 | `shared_weapon_voulge_a.glb` |
| 8 | `22-furniture-interior/…-7-Meshy_AI_Rustic_Timber_Gateway_20260913_texture.glb` | 22 / hero_prop | 1,846 | 8.7 MB | 3 | 0 / 0 | `over_prop_gateway_timber.glb` |

Full source names are in `POOL.md` (the timestamp prefixes `browser-download-2026120…` differ per file; use the pool file as the lookup). Totals: 8,088 + 2,610 + 3,768 + 2,515 + 440 + 1,998 + 1,322 + 1,846 = **22,587 tris**. 5.5 + 2.7 + 3.1 + 2.9 + 4.4 + 7.6 + 5.4 + 8.7 = **40.3 MB raw**.

Ship-as names follow the gate's `region_family_name_variant` rule with region in {over, castle, kingdom, hunt, kennel, mire, keep, waste, citadel, shared}. MESHY-20's prompt-given names failed the gate and were renamed, so these are already gate-shaped. Confirm against `ASSET_GATE.md` before registering.

### Per-file verification

Gate margin = tris / class limit. Bloat rule = over ~10 MB raw for under 3,000 tris, or over ~20 MB at all. KB/tri = raw MB x 1000 / tris.

**#1 Create_a_low_poly_archer (01, hero)** — 8,088 tris / 5.5 MB / 1 image / skins 1 / anims 11.
- Gate 8,088 <= 16,000 (51%). Bloat OK. ~0.68 KB/tri. Texture risk low (one image).
- Rig: Meshy rig with the richest clip set in the pool (11). It cannot use KayKit clips, `poseAdventurer` or armour grafting. Ship it on its own Meshy clips or as a static NPC. Never as the playable hero.
- Why: the cheapest fully animated character with a real clip set, and the MESHY-20 audit's named strong later candidate. It is the biggest single item (36% of the batch's tris), so every other pick is cheap.
- Check on open: names of the 11 clips (idle, walk, bow draw/loose, hit, death?), whether a bow is a separate mesh or baked in, and that the skeleton is a single skin.
- Passed over: male adventurer `_animate` (11,432 / 3.5 MB / 4 anims: more tris, fewer clips); Lumber Carrier (8,454 / 4.5 MB / 5 anims: a worker, not an archer).

**#2 Midnight Raven (06, creature)** — 2,610 tris / 2.7 MB / 1 image / unrigged.
- Gate 2,610 <= 12,000 (22%). Bloat OK. ~1.0 KB/tri. Low texture risk.
- Why: the MESHY-20 audit's "strong atmosphere pick". Static, cheap, no "Portrait" or "in Profile" in the title. A raven on a fence, gibbet or ruin reads clearly at distance.
- Check on open: full-body bird, not a bust; any baked backdrop.
- Passed over: Soaring Falcon (2,612) and Seagull Sentinel (2,550), equally clean but less fitting; Elegant Heron, Clay Rooster, Crimson Parrot (2.3–2.4k, less on-theme).

**#3 Verdant Cave Entrance (18, rock)** — 3,768 tris / 3.1 MB / 1 image / static.
- Gate 3,768 <= 5,000 (75%). Bloat OK. ~0.82 KB/tri. Low texture risk.
- Why: large, visible landmark that sells a "cave" without new dungeon code. Named as a strong later candidate in the MESHY-20 audit.
- Check on open: it is an exterior cave mouth (not an interior set), footprint, and where the lowest point sits. It may be a hollow shell. If it is open at the back, place it against a cliff or hill and hide the back.
- Passed over: Teal Crystal Cluster (3,999 / 6.1 MB / 3 images); Inferno Crystal (4,253 / 6.7 MB / 3); yellow crystal gem (418: pickup-sized).

**#4 mature grapevine crop (17, hero_prop)** — 2,515 tris / 2.9 MB / 1 image / static.
- Gate 2,515 <= 3,000 (84%, the tightest in the batch). Bloat OK. ~1.15 KB/tri. Low texture risk.
- Why: the second crop beside MESHY-20's pumpkin, sized for budget (the file name says 2800poly). It stands in for the tree slot (see Headline).
- Check on open: that the trellis or posts are included, so it reads as a vine row and not a bush.
- Passed over: Fresh Carrot (404 / 2.7 MB: tiny to read); Raspberry (820 / 4.4 MB / 3); Peeled Potato (102 tris, 3.9 MB / 3 images: ~38 KB/tri, avoid).

**#5 Low Poly Anvil (14, hero_prop)** — 440 tris / 4.4 MB / 3 images / static.
- Gate 440 <= 3,000 (15%). Bloat OK. ~10 KB/tri. **High texture risk**: 3 images on 440 tris, so large PBR textures. The existing optimiser keeps only baseColor and reaches roughly 100 KB.
- Why: a smithy prop for Hearthfen. It costs almost nothing in tris and draw calls.
- Passed over: Rusty Sewing Needle (104 tris: too small).

**#6 Steppe Scout (03, creature)** — 1,998 tris / 7.6 MB / 1 image / skins 1 / anims 6.
- Gate 1,998 <= 12,000 (17%). Bloat: 7.6 MB for under 3,000 tris, under the 10 MB line but the largest raw file in the batch. ~3.8 KB/tri with a single image: the size is likely one large texture (4096 px or more) or large animation data. **Moderate texture risk**; measure the image and the animation tracks.
- Rig: Meshy rig, 6 clips. No KayKit clips. Visual-only: a static or idle-looping figure on an existing slot. No new enemy, AI or combat.
- Why: the cheapest rigged humanoid enemy in the pool, a ready antagonist for the archer, and two rigged characters make a good test of the skinned path.
- Check on open: clip names; whether it carries a weapon mesh.
- Passed over: Red Eyed Zombie (532 / 6.7 MB / 4 images, unrigged, 12.6 KB/tri); Shadow Imp (2,174 / 2.4 MB / 3 images, unrigged); Anterior Skeleton Model (3,069 / 2.3 MB, unrigged, "Anterior" may mean a half or front-only model).

**#7 voulge guisarme (12, hero_prop)** — 1,322 tris / 5.4 MB / 3 images / static.
- Gate 1,322 <= 3,000 (44%). Bloat OK. ~4.1 KB/tri. Moderate texture risk.
- Why: the second weapon, a polearm. No MESHY-18/19/20 weapon overlaps it (axe, pickaxe, hammer). Works as a rack or guard prop even if no held-weapon slot exists.
- Check on open: length (a polearm is 2+ m, so the long axis and pivot at the butt or grip matter), and that it is a single mesh.
- Passed over: Ironclad Battleaxe (2,872 / 8.0 MB / 3 images: tri-heavy and overlaps the MESHY-18 axe role); sheathed sword (25.6 MB, bloat).

**#8 Rustic Timber Gateway (22, hero_prop)** — 1,846 tris / 8.7 MB / 3 images / static.
- Gate 1,846 <= 3,000 (62%). Bloat: 8.7 MB, under the 10 MB line for under 3,000 tris, so it passes, but only just. ~4.7 KB/tri. **Moderate–high texture risk**: this is the second-largest raw file and likely 4096 px textures.
- Why: a very visible landmark. A timber gateway can frame the village road or the farm plot. Named as a "very visible" alternate in the MESHY-20 audit.
- Check on open: that it is a free-standing arch with the opening clear (not a solid wall), and its width in metres.
- Passed over: Rustic Timber Bed (1,062 / 6.7 MB / 3: interior only); Rustic Fantasy Bed (266: interior); Rustic Wooden Bowl (202: too small).

### Why these, as a set
All 8 pass their class tri gate with margin (15–84%). None breaks the bloat rule. None is from MESHY-18/19/20. It covers a rigged hero, a rigged enemy, wildlife, a crop, a smithy prop, a weapon, a rock landmark and a gate landmark. Only the archer and the scout are skinned. The three 1-image static files (#2, #3, #4) carry the lowest risk. Highest texture risk: #5 anvil, #6 scout, #8 gateway.

## (d) Licence recording — per file

**Decision (Charlie, 11 Dec 14:38, option 2).** Record every file as CC-BY-4.0, attribution "Model created with Meshy – CC BY 4.0 License", in `CREDITS.md` and `Docs/art/ASSET_REGISTER.csv`. Evidence is the policy decision plus Meshy's Terms, **not per-file proof**. Source URL is unknown. **Never record CC0**, even though Meshy's free-models FAQ describes community models as CC0 (that conflict is unresolved per file and the decision settles it as CC-BY-4.0). Exclude a file only on positive conflicting licence evidence, a gate failure, or an optimisation failure.

Register values proposed for each of the 8 (to be written by the implementation session, not here):

| Column | Value |
|---|---|
| license | `CC-BY-4.0` |
| web_delivery_ok | `confirmed` (never `yes`: the gate allows `yes` only for CC0 / project / owned) |
| rights_evidence | `Docs/art/evidence/meshy-licence-decision-2026-12-11.md` (exists on the MESHY-20 branch, PR #6; if that PR is not merged, add the same decision record again, do not edit it) |
| attribution | `Model created with Meshy – CC BY 4.0 License` |
| notes | "Evidence: policy decision + Terms, no per-file proof. Source URL unknown." |

| # | File | Licence | Source URL | Evidence | Status |
|---|---|---|---|---|---|
| 1 | archer | CC-BY-4.0 | unknown | policy decision + Terms | recorded per decision |
| 2 | Midnight Raven | CC-BY-4.0 | unknown | policy decision + Terms | recorded per decision |
| 3 | Verdant Cave Entrance | CC-BY-4.0 | unknown | policy decision + Terms | recorded per decision |
| 4 | grapevine crop | CC-BY-4.0 | unknown | policy decision + Terms | recorded per decision |
| 5 | Low Poly Anvil | CC-BY-4.0 | unknown | policy decision + Terms | recorded per decision |
| 6 | Steppe Scout | CC-BY-4.0 | unknown | policy decision + Terms | recorded per decision |
| 7 | voulge guisarme | CC-BY-4.0 | unknown | policy decision + Terms | recorded per decision |
| 8 | Rustic Timber Gateway | CC-BY-4.0 | unknown | policy decision + Terms | recorded per decision |

No file of the 8 has any positive conflicting licence evidence in the repo. Public title matching was not repeated (it proved nothing in MESHY-19). The downloading account has no assets to match against.

## (e) Texture flags — measure from the GLB, downscale to <=2048 px

The pool records no texture dimensions. Measure every image and embed KTX2 (ETC1S) of 512–1024 px, baseColor only (the gate accepts only `image/ktx2` embedded textures <=2048 px). Expect raw 40.3 MB to drop to roughly 8 x 0.1–0.5 MB.

Risk ranking: (1) #5 anvil, 10 KB/tri, 3 images; (2) #8 gateway, 8.7 MB, 3 images; (3) #6 scout, 7.6 MB, 1 image, unexplained size; (4) #7 voulge, 5.4 MB, 3 images; (5) #1 archer, 5.5 MB, 1 image; (6) #2, #3, #4, 1 image each, 2.7–3.1 MB.

## (f) Needs work first

- **Gate, per MESHY-20's findings:** unskinned models must keep float32 positions (the gate reads accessor min/max and does not undo normalised int16), lowest point at y=0, extent 0.05–100 m. Skinned models (archer, scout) skip the pivot check but still need metres and KTX2. Use `quantize` with the meshopt compression method, not position normalisation, for unskinned files.
- **Loader:** KTX2-embedded GLBs load only through `play/gobkit.ts` `loadGobkit(url)` (KTX2Loader and Meshopt decoder). `engine/models.ts` `loadModel` has no KTX2 loader. Tests import `weapons.ts`, so anything it loads from `gobkit.ts` must use a lazy `import("./gobkit")`.
- **Rigs:** archer and scout need SkeletonUtils clones per instance. No retargeting, no new animation system. Idle or frozen clip only if no existing slot plays them.
- **Low tier:** Hearthfen Low is already over budget (164 calls / 378k tris against <=120 / <=250k). "Never make Low worse": each Low placement must replace a model in the same role or be hidden on Low. Pure additions on Low are not allowed. Measure Low before and after (MESHY-20 got +1 call from a modelled hammer until it was gated off on Low).
- **Draw calls:** the pool omits the manifest's `meshes` and `materials` counts. Read both per file and report cost per instance. Merge to one mesh and one material where possible.
- **Categories are unreliable** (armour in 01, a building in 02, rocks in 06, etc.). Confirm content on open. MESHY-20 changed none of this.
- **No new items, stats, quests, AI, combat, spawns or save changes** in the implementation: visuals and wiring only.

## (g) Passed over this round — alternates (reference only; not a MESHY-22 selection)

- **01:** male adventurer `_animate` 11,432 / 3.5 MB / 4 anims; Low Poly Goblin Adventurer 542 / 5.1 MB / 4 images; lowpoly wizard 4,542 / 5.4 MB / 3.
- **02/03:** Lumber Carrier 8,454 / 4.5 MB / 5 anims; Wandering Outrider 9,394 / 7.1 MB / 3 anims; Forest Villager, Forest Apprentice, Village Maiden (~4.2k / 3.0 MB, unrigged); Shadow Imp 2,174 / 2.4 MB / 3 images; Emerald Wraith 5,120 / 3.4 MB.
- **04:** Mottled Serpent 2,642 / 2.4 MB / 1.
- **05:** Curious Squirrel 2,576 / 2.3 MB; Gentle Beaver 2,558 / 2.0 MB; Desert Hare 2,608 / 2.2 MB; Shadowtail Raccoon Dog 2,612 / 2.2 MB; Gentle Brown Goat 3,602 / 2.2 MB; Majestic Moose 7,523 / 2.8 MB.
- **06:** Soaring Falcon 2,612; Seagull Sentinel 2,550; Elegant Heron 2,428; Rainbow Trout 920; Northern Pike 2,545; Golden Tortoise 2,588; low poly bat 1,530 / 2.1 MB.
- **07:** The Undying Hammer King 7,510 / 4.5 MB / unrigged; Midnight Sentinel 2,644; the rigged Sentinels at ~30.7k tris are budget-breaking.
- **12/14:** Ironclad Battleaxe 2,872 / 8.0 MB; Rusty Sewing Needle 104.
- **16:** apple tree mature 3,073 / 28.6 MB; Verdant Tree 9,315 / 33.5 MB (both bloat).
- **17:** Fresh Carrot 404; Raspberry 820 / 4.4 MB / 3.
- **18:** Teal Crystal Cluster 3,999 / 6.1 MB; Inferno Crystal 4,253 / 6.7 MB; yellow crystal gem 418.
- **22/24:** Rustic Timber Bed 1,062 / 6.7 MB; Rustic Fantasy Bed 266; Storage Crate 5 1,500 / 5.8 MB / 3; Ancient Green Bottle 1,658 / 4.0 MB / 3.
- **Avoided for bloat despite passing tris:** apple tree 28.6 MB; Verdant Tree 33.5 MB; sheathed sword 25.6 MB; onion 27.3 MB; garlic 25.2 MB; female mountain goat 38.5 MB; stag rigging pose 39.9 MB; Weathered Wooden Crates 19.9 MB; silver baitfish 24.7 MB; low poly cave bat 15.2 MB; goblin warrior lowpoly 15.1 MB; Desert Nomad Hood 16.0 MB; Rugged Low Poly Ranger 13.2 MB; Griffinheart Vanguard 43.8 MB; Orc Warrior Remesh 25.4 MB; Arctic Pathfinder 21.6 MB; Azure Lion Standard 21.3 MB; Fire Phoenix Quad Remesh 36.1 MB.

## (h) Unusable / rejected

- Anything in 00-unsorted, 20, 23, 25 and 26 (no tri gate in the pool), the assets over 35k tris, and bloat-list files unless one is judged exceptional and approved.
- A file is dropped from implementation only on a gate failure, an optimisation failure, or positive conflicting licence evidence (see (d)).
- After MESHY-21: **127** gate-passing assets remain.
