# Quest, narrative and progression map

Written 29 November 2026 from `eb6ca56`. **V5 (same day):** §5.1 is re-simulated with a reproducible script (`Docs/design/sim/`). It corrects V4's gate shortfall, withdraws EC-07 and sets the CP-08 values. §10 sets the quest data and migration contract. Source data: `web/src/game/data/quests.ts` (mirrored in `vm_quests`), `items.ts`, `shops.ts`, `explore.ts`, `mining.ts`, `naming.ts`, `progression.ts`, `server/seed.sql` (loot, spawns, nodes, flag rules, shrines, stations), and the NPC files. Design intent is in `GAMEPLAY_EXPERIENCE_AND_CAMPAIGN_DESIGN.md`. Items marked **[Proposal]** need owner approval (campaign design §9).

## 1. World flags and unlock graph (as shipped)

| Flag | Set by | Opens / changes | Rule (`vm_world_flag_rules`) |
| --- | --- | --- | --- |
| `slab` | Pushing the weight in the castle hall | Castle inner door | none |
| `nursery` | After the rocking horse (`dh`) | Nursery | needs foe `dh` |
| `cookie` | Cookie's death (`vm_boss_hit`) | `seal_cookie`, castle back gate | boss |
| `gate` | Opening the Green Gate | Kingsroad east (`over_kingdom`) | needs `cookie` |
| `kennel_plates`, `kennel_gate` | Kennels puzzle; the Kennelmaster (`knm`) | Kennel run; Boe's den | `kennel_gate` needs foe `knm` |
| `boe` | Boe's death | Kennel back exit; Kingdom lines change | boss |
| `causeway` | `q_causeway` (server) | `kingdom_mire` | quest only |
| `keep_winch`, `armoury`, `crypt` | Keep gatehouse, armoury (`kk1`), crypt | Keep interior route | `armoury` needs foe `kk1`; `crypt` needs `armoury` |
| `finlay` | Finlay's death | `keep_waste` (Chapter II road; **shut online**) | boss |
| `citadel_gate` | The Grave Confessor (`wgc`) | `waste_citadel` | needs foe `wgc` |
| `grave_king` | Grave King's death | Citadel back exit | boss |

Character flags: `talked`, `voss`, `ember`, `ended`, plus one per boss killed. Member flags: shrines `sh_*`, caches.

```
q_bell ─▶ q_cookie ─[cookie]─▶ q_gate ─[gate]─▶ q_collar ─[boe]─┐
                                  └──────▶ q_oath ──────────────┴─▶ q_causeway ─[causeway]─▶ q_keep ─[finlay]─▶ q_wasteland ─[citadel_gate, grave_king]─▶ (ending)
```

## 2. Main quests

For each: why the player cares (C), what they do (D), where (W), what makes it interesting (I), on completion (X), reward (R), how it advances the campaign (A). "Now" is the shipped version; "Target" is the redesign.

### `q_bell` — *The Bell* (giver: Tanic)

| | Now | Target |
| --- | --- | --- |
| C | Told to | The cold open: the player lost to the dead and woke in a stranger's village. Tanic seems to know something |
| D | Talk; have any weapon; talk | Talk; gather; craft the knife; **save the sheep pen from a wolf** (Sera); talk |
| W | Hearthfen | Hearthfen and the forest edge |
| I | — | The first fight is a rescue, not a test |
| X | Quest done | Tanic patches the player up (healing taught) |
| R | 80 XP, 10 crowns | Same + 2 bandages |
| A | Unlocks `q_cookie` | Tanic points at the castle |

### `q_cookie` — *The Nursery on the Hill* (Tanic)

| | Now | Target |
| --- | --- | --- |
| C | Told to | The toys are waking at night (Toy Aggro); the children's rhyme names Cookie |
| D | Reach castle; `slab`; `nursery`; boss Cookie | Same, with the music-box stalls (Toy Aggro) on the approach |
| I | The castle puzzles exist | Toys as a regional threat; the boss's personality |
| X | Gate key | The forest goes quiet; children's new rhyme; **[Proposal P4]** Tanic's first reveal at the gate |
| R | 250 XP, 40 crowns; Cookie's Blade, Pick, Core | Same |
| A | `q_gate` | Same |

### `q_gate` — *The Green Gate* (Tanic)

| | Now | Target |
| --- | --- | --- |
| C | Next road | The Kingdom's towers have been on the horizon since minute one |
| D | Open the gate; reach the Kingdom; talk to Voss | Same; Voss demands an oath (`q_oath`) before he trusts the player |
| I | "KINGDOM UNLOCKED" banner | Arriving at Harrenvale's market: Law is introduced by a guard |
| R | 200 XP, 60 crowns, a draught | Same |
| A | `q_collar`, sides | Same |

### `q_collar` — *The Red Collar* (Elspeth)

| | Now | Target |
| --- | --- | --- |
| C | A quest | Elspeth's dog. Her refusal to admit he is hers (bible) |
| D | Reach Hunt; reach Kennels; kill the Kennelmaster; boss Boe; give the collar | Same, and Elspeth gives the **Hound Bell before** the Kennels |
| I | Boe's fight | The choice to sheathe at the intro |
| X | Elspeth's lines change | **[P3]** Boe sleeps and returns |
| R | 600 XP, 150 crowns, Hound Bell | Same; returning the collar upgrades the bell |
| A | Required for `q_causeway` | Same |

### `q_causeway` — *The Causeway Chain* (Voss)

| | Now | Target |
| --- | --- | --- |
| C | A quest | Voss's ledger: the causeway was sealed with his wax the week Finlay left |
| D | Reach Mire; talk to Phem; give 3 (rotcap); kill 4 drowned; talk | Reach Drear in rising water; help Phem ring the bells while the drowned climb the boardwalks (a short defence); talk |
| I | Errand + kill count | Rot, knee-deep water, the bells as a mechanic |
| R | 700 XP, 200 crowns, 3 Rot Tonic | Same |
| A | `q_keep` | Same |

### `q_keep` — *The Black Keep* (Phem)

| | Now | Target |
| --- | --- | --- |
| C | "Finlay … never came out" | The Keep's guard still follows his last order; Voss's struck-out name |
| D | Reach Keep; kill 3 black guards; climb; boss Finlay | Winch, armoury, crypt route (exists) with the **Black Knight's oath** side story in the crypt; boss |
| I | Finlay's rite | Same, plus the broken ring arena |
| X | "TO BE CONTINUED" (online: shut) | **[P1]** Finlay walks into the rain; the stair down opens (online after MP-10a..MP-10f) |
| R | 1,200 XP, 400 crowns | Same |
| A | `q_wasteland` | Same |

### `q_wasteland` — *The Grave King* (Caldus)

| | Now | Target |
| --- | --- | --- |
| C | Caldus asks | The dead are marching to a roll; **[P2]** the player's own name is on it |
| D | Reach waste; talk Caldus; kill 6 skeletons; kill 2 necromancers; `citadel_gate`; reach citadel; boss | Reach; Caldus; **lay three named dead to rest** (replaces the 6-skeleton count); silence the towers (2 necromancers); the Confessor; the Citadel; the rebuilt Grave King |
| I | Kill counts | Naming, the roll-hall, the court mechanics |
| X | "TO BE CONTINUED" with Finlay's text | `q_epilogue` |
| R | 3,000 XP, 800 crowns, 3 Last Rites | Same |
| A | Ending | Epilogue |

### `q_epilogue` — *The Salt Road* (new; Tanic)

| | Target |
| --- | --- |
| C | The village has changed because of what the player did |
| D | Return to Hearthfen; the bell; Tanic at the fire; the view from the hill |
| X | Credits; free play; Chapter One complete |
| R | The March-Warden's whistle **[P5]** (opens the Wardens' Rest); title "Who the March Forgot" |
| A | Endgame (campaign design §10) |

## 3. Side quests: keep, rewrite, or replace

| Id | Giver | Now | Action | Target |
| --- | --- | --- | --- | --- |
| `q_wolves` | Sera | Kill 5 wolves | **Rewrite** into `q_bell`'s sheep-pen rescue + a follow-up hunt of the **Grey Matron** (Hunt, endgame) | Teaches packs |
| `q_mara` | Mara | Give 4 | **Rewrite**: Mara's forge lesson (copper sword crafted with her) | Teaches forging |
| `q_penn` | Old Penn | Give 4 | **Fold** into the Toy Soldiers story (Penn kept the mill) | — |
| `q_oath` | Voss | Kill 5 bandits | **Keep, extend**: the oath at the market cross; Law begins | Required for the causeway |
| `q_coal` | Holt | Give 4 | **Replace** with *Maren's Name* (below) | — |
| `q_patrol` | Maree | Kill 3 deserters | **Keep, rewrite steps**: find the missing patrol (bible "missing patrol"); the deserters were the patrol | — |
| `q_hounds` | Aldo | Kill 4 hounds | **Fold** into the Kennel Widow hunt | — |
| `q_stew` | Odo | Give 3 | **Cut**; Odo's tavern becomes the place rumours are bought | — |
| `q_hides` | Brannoc | Give 3 | **Cut**; houndhide recipes stay | — |
| `q_witches` | Liss | Kill 2 witches | **Rewrite**: *the Bell under the Water* | — |
| `q_last_rites` | Caldus | Kill 5 zombies; give tallow, dust | **Keep**, rewritten so the materials are for the rites of named dead | — |

**New authored side stories (six, one per region pair, each with a place, a person and a turn).**

| Story | Region | NPCs | Hook | Turn | Reward |
| --- | --- | --- | --- | --- | --- |
| *The Toy Soldiers* | Forest | Penn, Wren, Bryn | A toy soldier under the mill; Penn says he never kept toys | Penn hid the nursery's soldiers to keep them from Cookie; one of them is still "on duty" in the castle | Penn's honey-draught recipe; a tin soldier trinket (+threat in co-op) |
| *Maren's Name* | Kingdom → Waste | Holt (the smith) | Holt asks after a sister lost on the March | Her grave is in the Wasteland (`g_waste_maren`, Maren Holt, exists): laying her to rest and returning lets Holt reforge a unique | Unlocks reforging at Holt's |
| *The Missing Patrol* | Kingdom | Sister Maree, Voss | A patrol never returned | The deserters are the patrol, abandoned by the ledger; the player chooses: bring them in (Law) or let them go (they appear later in the Mire, helping) | Choice-based |
| *The Bell under the Water* | Mire | Liss, Phem | A clean bell silences a witch patrol (bible) | Ringing it frees the drowned choir for one night; the witches' leader (the Bell Witch hunt) | Rot immunity charm |
| *The Champion's Oath* | Keep | — (stones, the crypt) | A champion's shield in the crypt | The bible's Black Knight: oath-bound to hold for a captain (Finlay) who never returned; the player can release the oath at his tomb | Champion's shield (best kite shield) |
| *The Last Drummer* | Waste | Caldus | Tam Greel, aged eleven, drummer (exists) | The drummer's ghost keeps the dead marching in time; laying him to rest halves the Wasteland's patrols | Drum trinket (co-op shout) |

## 4. NPC arcs

| NPC | Where | Arc across the campaign | Lines today | Add |
| --- | --- | --- | --- | --- |
| **Tanic** | Hearthfen | The adjutant who failed a seal; recognises the Unmarked | First quests; ember | Reveal at Cookie, reveal at epilogue (P4) |
| **Elspeth** | Harrenvale | Denial → grief → Boe home (P3) | Post-boss lines | Gives the bell before the Kennels |
| **Castellan Voss** | Harrenvale | Ledger keeper; strikes Finlay's name | `after: finlay` exists | The Missing Patrol choice changes his attitude |
| **Mother Phem** | Drear | Keeps the drowned back with bells | Exists | The bell defence |
| **Brother Caldus** | Wasteland | Buries what will stay buried | Exists | Becomes the chapel keeper after the King |
| **Holt** | Harrenvale | A smith who lost his sister | Exists | Maren's Name; reforging |
| **Sera** | Hearthfen | Hunter; the first fight | Exists | The Grey Matron hunt |
| **Liss** | Mire | Boat-shop; knows things | Exists | The Bell |
| **Penn, Wren, Bryn** | Hearthfen | The nursery's memory | Exist | Toy Soldiers |

**Rename** the Hearthfen villagers Holt, Elspeth and Old Maree (`npcs.ts` v1–v3) to avoid collisions with the Harrenvale characters. Suggested: Harl, Edda, Old Mabry.

**Reactivity rules** (most already exist): every named NPC has at least one line after each boss flag and one Mark remark. Villagers react to deaths (Much-Buried) and to the player's equipped unique ("Is that Cookie's? Put it away, the children will see").

## 5. Character progression

### 5.1 Campaign simulation (V5, from the shipped data; reproducible)

**Method.** The model is `Docs/design/sim/` (README there). It reads `seed.sql`, `quests.ts`, `bosses.ts` and `progression.ts` at `eb6ca56` and is deterministic. The figures are `Docs/design/sim/RESULTS_2026-11-29_corrected.md`, which `node web/scripts/sim/campaign.mjs` reproduces (EC-00). They put right two faults of the results first filed: `q_wasteland`'s reward is no longer credited at the Act IV midpoint (it is paid after the Grave King), and the four foes the main path needs dead (rocking horse, Kennelmaster, keep knight `kk1`, Grave Confessor) count as one kill each on every profile. The "main path" includes `q_oath`, which `q_causeway` requires.

**Correction to V4.** V4 reported `q_wasteland` "263 XP short" on the main path with every foe killed once. That run left out `q_oath`'s 300 XP. With it, that profile clears the gate by **37 XP**. The real problem is profiles A and B (below).

**Levels at the start, middle and end of each act.** The middle is after the act's first zone and first main quest. Crowns count quests, bosses and foe loot only; caches, walls, bounties and sales are excluded.

| Profile | Act I start / mid / end | Act II | Act III | Act IV | XP at campaign end | Crowns (quests, bosses, foe loot) by act end |
| --- | --- | --- | --- | --- | ---: | --- |
| A. Main quests only, 50% of foes | L1 / L2 / L5 | L5 / L6 / L9 | L9 / L10 / L14 | L14 / L15 / L18 | 18,981 | 220 / 818 / 2,261 / 4,708 |
| B. Main quests only, 75% of foes ("typical") | L1 / L2 / L5 | L5 / L7 / L10 | L10 / L11 / L14 | L14 / L16 / L19 | 20,646 | 227 / 837 / 2,353 / 5,013 |
| C. Main quests only, every foe once | L1 / L3 / L6 | L6 / L7 / L10 | L10 / L11 / L15 | L15 / L16 / L20 | 22,429 | 234 / 864 / 2,472 / 5,346 |
| D. Normal: every foe once + 6 side quests | L1 / L3 / L6 | L6 / L7 / L11 | L11 / L12 / L15 | L15 / L17 / L20 | 23,969 | 290 / 1,159 / 2,927 / 5,800 |
| E. Completionist: all side quests + half the respawns again | L1 / L3 / L6 | L6 / L8 / L12 | L12 / L13 / L16 | L16 / L18 / L22 | 28,163 | 319 / 1,349 / 3,190 / 6,749 |

**XP available when each gated main quest is offered**, against today's **hard** gate. The figure in brackets is the margin.

| Profile | q_collar (L5 = 800) | q_causeway (L8 = 2,310) | q_keep (L11 = 4,900) | q_wasteland (L15 = 10,500) |
| --- | --- | --- | --- | --- |
| A. Main quests only | 1,676 (+876) | 3,694 (+1,384) | 4,830 (-70) | 9,135 (-1,365) |
| B. Main quests only | 1,828 (+1,028) | 3,994 (+1,684) | 5,276 (+376) | 9,776 (-724) |
| C. Main quests only | 2,015 (+1,215) | 4,331 (+2,021) | 5,807 (+907) | 10,537 (+37) |
| D. Normal | 2,245 (+1,445) | 5,371 (+3,061) | 6,847 (+1,947) | 12,077 (+1,577) |
| E. Completionist | 2,644 (+1,844) | 6,270 (+3,960) | 8,134 (+3,234) | 13,364 (+2,864) |

**Level at the start of each boss fight.** Boss tuning uses these figures (gameplay design §13.6). V4's L5/L10/L14/L20 were act-end levels.

| Profile | Cookie | Boe | Finlay | Grave King |
| --- | --- | --- | --- | --- |
| A. Main quests only | L2 (249 XP) | L7 (2,194 XP) | L11 (5,400 XP) | L15 (11,781 XP) |
| B. Main quests only | L3 (316 XP) | L8 (2,494 XP) | L12 (6,076 XP) | L16 (13,446 XP) |
| C. Main quests only | L3 (383 XP) | L8 (2,831 XP) | L12 (6,837 XP) | L17 (15,229 XP) |
| D. Normal | L4 (613 XP) | L9 (3,871 XP) | L13 (8,377 XP) | L18 (16,769 XP) |
| E. Completionist | L4 (771 XP) | L10 (4,770 XP) | L14 (9,664 XP) | L19 (20,963 XP) |

**Findings.**

1. **Grinding is forced today** on two main-path profiles.
   - A player who kills half the foes is **1,365 XP short** of `q_wasteland`. That is about 19 skeletons, waiting through 150 s respawns.
   - The same player is **70 XP short** of `q_keep`.
   - The typical profile (B) is **724 XP short** of `q_wasteland`.
2. **EC-07 (V4: Wasteland foe XP −20%, `q_wasteland` 3,000 → 3,200) changes no gate.** All Wasteland XP arrives after the gate is checked. It lowers end-of-campaign XP by 164–765 and moves only the completionist from L22 to L21. **V5 withdraws EC-07**; the ID is retired.
3. **Act pacing is even without it.** Each act adds 4–6 levels on every profile. The completionist ends at L22, so levels 23–25 remain for the endgame (EG-05).

**V5 decision (CP-08).**

- Main-quest level fields become **recommendations**. The server stops refusing main quests; side quests keep their hard gates.
- The recommended levels change: `q_keep` 11 → **10** (3,900 XP) and `q_wasteland` 15 → **14** (8,840 XP), so profile A sees no warning.
- With these values the simulator shows **every profile at or above every recommendation** (A: `q_keep` 4,830 ≥ 3,900; `q_wasteland` 9,135 ≥ 8,840).
- No XP value changes, so act-end levels are exactly the table above.

**Existing saves.**

- No earned XP is touched.
- A character refused `q_keep` or `q_wasteland` today can start it at once after CP-08.
- Characters past either quest are unaffected.
- Quest progress keys (`s`, `b`, `done`) are unchanged.
- This is checked against the E2E-02 fixtures by E2E-04 (Test B).

**Reconciled targets** (these replace §5 "Levels" where they differ):

| Target | Value | How |
| --- | --- | --- |
| No main-quest level lock | Recommendations only | CP-08 (server `vm_quest` start check skips `main` quests) |
| Act-end level, typical main path (profile B) | I 5 · II 10 · III 14 · IV 19 | Unchanged data |
| Act-end level, completionist (profile E) | I 6 · II 12 · III 16 · IV 22 | Unchanged data |
| Levels 23–25 | Endgame content only | EG-05 |
| Co-op | Party members get XP for normal foes only via MP-12. Today only the last hitter gets it, so a 4-player party levels slower than this table. The MP-12 split must keep each member within one level of the solo profile at every act end | MP-12, E2E Test C/D |
| Crowns | Unspent at the epilogue ≤ 3,000 (all content) | Sinks in §7.2; verified by EC-00 |

Re-run the simulator after every change to quests, foes, loot or prices. EC-00 prints the table in CI, and the PR shows the before and after.

**Levels.** Keep the cap (25) and the curve (`LEVEL_XP`). Change the **level gates** on main quests from hard requirements to **recommendations** (V5: `q_keep` recommended 10, `q_wasteland` 14; §5.1): the quest is offered with a warning. This removes the grind bottleneck (audit §4) without touching any saved level. Targets: the reconciled table in §5.1.

**Level value.** Each level keeps +9 HP / +3 stamina / +3% power, and adds one **Discipline point** (D1).

**Marks → Disciplines (D1, recommended option c).**

- Marks stay automatic and evidence-earned.
- Talent nodes become **Disciplines**, grouped by Mark: Might under Beast-Blooded / Manhunter / Warden's Bane, Guard under Still Hand / Much-Buried, Way under Ghoststep / Wayfarer, Ember under Maker's Hands.
- A node opens when its Mark reaches rank I (or II for the tier-2 nodes).
- Points come from levels.
- Weapon-family Marks (R-02) add one move per family.

**Migration.** Spent talent points stay spent and owned nodes stay owned even if their Mark is lower; only *new* purchases need the evidence.

## 6. Equipment

### 6.1 Tiers and progression (target)

| Tier | Metal | Where | Weapons (families) | Armour | Gate |
| --- | --- | --- | --- | --- | --- |
| 1 | Flint, wood | Forest | Stone knife | Leather | — |
| 3 | Copper | Forest creek | Copper sword | — | Stone pick |
| 4 | Iron | Forest (after Cookie), Kingdom | Sword, axe, mace, spear (+ iron dagger new) | Iron | **Cookie's Pickaxe** (Iron Pick no longer sold) |
| 5 | Steel (iron + coal) | Harrenvale | Sword, dagger, greatsword (+ steel axe, mace, spear new) | Steel, Houndhide (set) | Coal (Kingdom) |
| 6 | Black iron | Mire, Keep | Sword (+ black-iron dagger, spear new) | (Black Knight set, unique) | **Fangbreaker** (Boe's Fang) |
| 7 | Grave iron | Wasteland | Sword, axe (+ grave-iron mace, spear, dagger new) | Grave iron | Fangbreaker for nodes; **Soulbreaker** for the ossuary and the Ossuary Deep's veins |

### 6.2 Sets

| Set | Bonus today | Target bonus (changes play) |
| --- | --- | --- |
| Houndhide (Pack Runner) | Stamina returns 25% faster | Keep; **plus** sprinting does not alert foes (stealth approach) |
| Black Knight's Oath | +15% damage, blocking costs half | Keep; **plus** a perfect parry restores 15 stamina. Makes it the parry set |
| Grave Iron (new 3-piece) | — | Damage taken while at full stamina −15% (a tank set) |
| Gilded variants | — | Cosmetic, endgame |

### 6.3 Modifiers

Keep Keen, Heavy, Balanced, Sturdy, of the Fleet. Add a crown cost to enchanting (§7) so modifiers become a sink.

## 7. Economy

### 7.1 Crown flows

See §5.1 (V5): the crowns from quests, bosses and foe loot by act end. Coin in caches and walls by act, from V4's count: 95 / 415 / 330 / 630. EC-00 adds caches, walls and bounties to the CI simulator.

### 7.2 Sinks to add

| Sink | Where | Cost |
| --- | --- | --- |
| Reforging uniques | Holt (after Maren's Name) | 200 / 400 / 800 / 1,600 crowns per tier + metal |
| Enchanting modifiers | Harrenvale enchanter | + 60–300 crowns by tier |
| Law fines | Harrenvale | 20–80 |
| Caldus's chapel shop | Wasteland (after the King) | Last Rites, grave-iron fittings, cosmetics |
| Rumours | Odo's tavern | 10–40 per rumour, leading to places and hunts |
| Cosmetic dyes and trophy plaques | Mara | 50–500 |

Selling stays at 30% of value.

**Targets** (validated by the E2E economy metrics, not asserted):

- the player can afford about 70% of what they want in each act;
- crowns never exceed about 3,000 unspent before the epilogue.

## 8. Resource progression map

| Material | Where (nodes / drops) | Used for | Act | Target change |
| --- | --- | --- | --- | --- |
| Wood, flint, fibre, stone | Forest nodes | Knife, bench gear, bandages, shields | I | — |
| Bone | Wolves, deer, dead | Leather boots, dagger | I–IV | Add: Ember fan reagent |
| Leather | Wolves, deer, goblins, shop | Leather armour; fittings in most recipes | I–IV | — |
| Copper | Forest creek (pick 2) | Copper sword, copper pick | I | — |
| Iron | Forest after Cookie; Kingdom quarries | Iron gear, steel | II | Requires Cookie's Pickaxe |
| Coal | Kingdom outcrops, Wenna's market | Steel, ember shards | II | — |
| Steel | Crafted; Holt, Liss | Steel gear, houndhide coat, modifiers | II–III | — |
| Wheat, meat, marigold | Kingdom, Hunt | Food, draughts | II | Food gives short buffs (cooking, R-06 (deferred)) |
| Hound hide | Black wolves, kennel hounds | Houndhide set | II | — |
| Boe's Fang | Boe | Fangbreaker | II | — |
| Rotcap, widowsveil | Mire | Rot Tonic (cures rot), greater draughts | III | Rot gives rotcap a purpose |
| Black iron | Mire, Keep nodes; Keep foes | Black-iron weapons; grave-iron recipes | III–IV | — |
| Ember shard | Crafted; witches, ghosts | Ember sword, modifiers | II–IV | Ember fan (charged spell) |
| Grave iron | Wasteland nodes; undead knights | Grave-iron gear; reforging tier 7 | IV | — |
| Grave dust, tallow | Undead | Last Rites | IV | Rites for named dead (story) |
| Ruined banner | Standard Bearer | Nothing | IV | **Give a job**: Gilded cosmetic set, or cut |

## 9. Save compatibility and migration

| Change | Stored where | Migration | Test |
| --- | --- | --- | --- |
| Quest rewrites (new steps) | `vm_characters.quests` `{s, b, done}` | A quest in progress keeps its step index **if** the step kind is unchanged; otherwise it is mapped to the nearest equivalent step by a per-quest table; completed quests stay done and are never re-offered | Fixture characters at every step of every main quest |
| Cut side quests | Same | Completed: kept as done. In progress: auto-completed with their old reward on next load | Fixture |
| New `q_epilogue` | Same | Offered to anyone with `grave_king` | Fixture with the Grave King dead |
| Iron Pick removed from stock | Shop data | Owned picks stay | — |
| Talents → Disciplines | Codex `tal` / server codex | Owned nodes kept | `talents.test.ts` extended |
| Reforging | `vm_items.tier` (new, nullable) | Null = original stats | RPC test |
| Level gates soft | Quest data | No stored change | — |
| NPC renames | Client data | No stored change | — |
| Grave King rebuild | Boss module; `vm_bosses` unchanged | Worlds where he is dead stay dead | Fixture |

## 10. Quest data contract and migration (V4)

| Rule | Detail |
| --- | --- |
| One source | Quests live in `web/src/game/data/quests.ts`; `gen-seed.mjs` writes `vm_quests`; CI fails if the seed is stale (MP-10b drift check) |
| Step kinds | Existing: `cflag`, `have`, `reach`, `flag`, `boss`, `kill`, `give`, `talk`, `level`. New (CP-03): `name` (lay a named dead to rest), `defend` (survive N waves at a place), `ring` (ring a bell object). Each new kind gets a server checker in `vm_quest_met` and a client checker in `systems/quests.ts`, with tests in both |
| IDs | Never reused. Rewritten quests keep their id; cut quests keep their id as `retired: true` (never offered, still recognised in saves) |
| Step mapping | Each rewritten quest has `migrate: { [oldStepIndex]: newStepIndex }`; the server applies it on read when `quests[id].v` is older than the quest's `version` |
| Party credit | `kill`, `boss`, `flag`, `reach`, `name`, `defend` credit eligible participants (MP-15); `talk`, `give`, `have` are personal |
| Tests | For every main quest: a fixture at every step (E2E-02) loads, migrates and completes on PGlite and in the realm SQL |
