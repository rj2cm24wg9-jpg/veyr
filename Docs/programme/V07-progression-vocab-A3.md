# V07 progression vocabulary reconciliation

Baseline: `cb866a3fe6b39af73717a909012827a72ee5b993`. Sources, in precedence order: the [Notion command centre](https://app.notion.com/p/43b9e6f3587b8110877afa6634dd9f60), [19 Dec approved decisions](https://app.notion.com/p/43b9e6f3587b81cd8dc9d69e1328f62d) and [spec 03](https://app.notion.com/p/43b9e6f3587b8117b905ddc54d00733b), then the [Master Expanded roadmap](https://app.notion.com/p/4309e6f3587b81349cced9dc24f277d7) and repo design history. E07 is a proposed implementation ticket, not approval of an XP model or Crowns pricing. V07 follows V06; this audit and its standalone data need neither gameplay implementation nor DB approval.

## Inventory

| Term or system | State and player-facing evidence | Authority and saved data |
| --- | --- | --- |
| **Character level / XP** | **PROG-01 live**, per the roadmap's 17 Dec deployment record. HUD and character panel show Level and XP (`web/src/App.tsx:686–687,910`). Cap 100; levels 1–25 use the old steps, and levels 26–100 use a fitted stepped curve ending at 1,261,330 XP. Levels give HP, stamina, power and Ember breath (`web/src/game/data/progression.ts:6–57`). | `vm_characters.xp`; `vm_config.level_xp`, `vm_level_of`, `vm_add_xp` (`web/server/schema.sql:218,364–399`). Kills and quest rewards, including bosses, feed general XP (`schema.sql:1738,2010,2475,2794,2890`). |
| **Talents / Talent points / Skills** | **PROG-01 live**. Backpack **Skills** opens Journal **Talents** (`App.tsx:878–879,936,1280–1282,1344–1365`). Might, Guard, Ember and Wayfarer have three nodes each, three ranks apiece. Levels 2–25 grant a point each (24 maximum; 36 possible ranks; `web/src/game/data/talents.ts:9–47`). | Realm `vm_characters.talents`, `vm_talent`, `vm_talents_clean`, and seeded limits (`schema.sql:170–179,401–449`); older realms use per-character Codex `tal` (`web/src/game/Game.ts:8856–8890`). |
| **Marks / Mark ranks / boons** | Journal **Marks** (`App.tsx:1263–1265`). Automatic ranks I–III and passive boons. Beast-Blooded, Gravewise, Manhunter, Nursery-Wise, Still Hand, Ghoststep, Much-Buried, Warden's Bane, Maker's Hands, Wayfarer, Ember-Touched, Trail-Counted and Deadeye (`web/src/game/data/marks.ts:57–71`). | `vm_characters.marks`, `prog_synced`, `mark_note_at`; evidence also comes from realm kills, boss grants, deaths and crafts. `vm_marks_json`, `vm_mark_count`, `vm_mark_rank`, `vm_mark_note` and `vm_progress_sync` derive ranks and keep legacy evidence (`schema.sql:451–615`). Codex tracks local counters and highest announced ranks (`web/src/game/data/codex.ts:47–79`). |
| **Titles / epithets** | Character card in Journal derives a title from the strongest Mark, ties by Mark order, or **the Unmarked** (`web/src/game/data/renown.ts:87–110`; `App.tsx:1375`). | Derived from evidence every time; no separately stored or purchased title. The same module also handles Bestiary study, rumours, charms and trophies; these do not imply a shipped level-100 Renown track. |
| **Five Disciplines / Techniques / Focus (DISC-01)** | **Implemented in code**, despite the older roadmap summary. Journal shows Melee, Guard, Ember, Wayfarer and a closed Archer shelf. Eight Techniques unlock by level plus a Mark rank, not a purchase. Focus can be changed out of combat, with slots at 1/20/26/40/50/60 (`App.tsx:1277–1279,1308–1342`; `web/src/game/data/disciplines.ts:18–38,81–145`; `Game.ts:8718–8728`). The roadmap's 50 Crown-funded abilities, ranks, refunds and unspent-point exchange are **planned**, not this implementation. | Codex `fo` (equipped Focus) and `tk` (unlock announcements) under `veyrmarch.codex.<character>`; unlocks are derived from existing level/Mark evidence. Solo snapshots mirror the Codex via `vm_solo_meta` (`codex.ts:72–83,166`; `web/src/net/solo.ts:319–348`). No realm ability-purchase ledger. |
| **Crowns / reset / respec** | Crowns are live currency for ordinary transactions and rewards (`App.tsx:916,1130–1156`). Reset for in-game currency is approved direction; no implemented Talent/Skill respec was found. | `coin_crown` items, exposed as balance by `vm_char_json`; ordinary purchases and sales are in `schema.sql:2735–2763`. No separate progression balance. |
| **Activity advancement / recipe unlocks / adjacent rewards** | Approved direction: improve by combat, mining, crafting, farming and exploration. No independent skill XP was found. Recipe **“Unlocks at level”** means character level (`App.tsx:1094`; `schema.sql:1584–1595`), while crafts, gathers, casts, arrows and exploration can count as Mark evidence. Deeds, Bestiary, Places and Bounties remain adjacent records/rewards (`App.tsx:1266–1285`; `codex.ts:47–101`; `renown.ts:4–6`). | Recipe gates use `vm_recipes.level`; `vm_characters.crafts` and `craft_counts` are counts, not XP. Quest progress uses `vm_characters.quests`. Equipment IDs, unlocks and world gates are outside this slice. |
| **Six specialised trees** | **Approved V07 target**, not a live progression ledger: Combat, Magic, Mining, Crafting, Building and Survival. | No six-tree save fields or RPCs found. This branch adds only a vocabulary reference and proposal. |

### Migration and design evidence

- `web/server/migrations/PROG-01_levels_talents_marks.sql`: documented as applied and live (PR #111; roadmap Dec 17). With older realm SQL the client retains the Codex fallback. Solo uses the repository schema in PGlite.
- `web/server/migrations/MARKS-02_realm_marks.sql`: **held** for Charlie; current schema and solo include the newer realm evidence path for Ember-Touched, Trail-Counted and Deadeye, while older hosted SQL keeps device counts for those Marks (`CHANGELOG.md:5–9`). The guarded one-time handover takes the higher count, not a duplicate award.
- `GP-craft_level.sql` and `GP-maker_hands.sql`: checked-in owner-run migrations for character-level recipe gates and craft evidence respectively; hosted application was not independently checked (`DEVELOPMENT_LOG.md:469–470,587`). No `PROG-02` migration or implementation was found; it is not approved here.
- The repo's D1/R-01 evidence-gated node conversion is **open** (`Docs/programme/DECISIONS.md:7`; `TRANSFORMATION_BACKLOG.md:3607–3625`; `Docs/design/QUEST_NARRATIVE_AND_PROGRESSION_MAP.md:240–250`). The eleven ranked disciplines in `Docs/design/MASTER_GAME_DESIGN_BIBLE.md:600–602` are older design. `ARCHITECTURE.md` is an architecture pointer; the C# `sim/` sources contain no matching player progression system. The separate `Docs/design/sim/` models web XP, level and Crowns; it does not run the game.

## Merged vocabulary proposal

Use the six approved trees as the **only** progression grouping. Talent ranks, Technique unlocks and Marks evidence are different things that go in or feed those trees; do not add a second set of trees, a second reward track, or a separate Crown ability catalogue. The proposal in `web/src/game/data/progressionVocabulary.ts` is not imported by gameplay.

| Old term | Merged term and meaning | Status |
| --- | --- | --- |
| Level / XP | **Character level**, classless, cap 100. | **Approved** cap and classless progression; extending or replacing the current curve is not approved. |
| Four Talent trees; five Discipline shelves | **Skill trees**: Combat, Magic, Mining, Crafting, Building, Survival. Might/Melee, Guard and Archer → Combat; Ember → Magic; Wayfarer → Survival. No existing shelf is forced into Mining, Crafting or Building just to fill it. Closed Archer is not a new unlock. | Six trees **approved**; legacy assignments and shelf retirement **proposed**. |
| Talent node / Talent point | **Ranked skill node** under the target tree. Keep each node and invested rank. One tree vocabulary, not a parallel Talent track. | **Proposed**; how future spending and unspent points work is open. |
| Technique / Focus | **Technique** under its target tree, with **Focus** still meaning the out-of-combat loadout of enabled Techniques. | **Proposed** placement; neither re-buy existing Techniques nor turn Focus into XP. |
| Mark / Mark rank / boon | **Mark** remains deed evidence, not spendable XP. Keep current passive effects and use the existing evidence for gates. Maker's Hands → Crafting; Ember-Touched → Magic; Ghoststep, Wayfarer and Trail-Counted → Survival; other existing Marks → Combat. | **Proposed** tree links; no changes to existing thresholds, rank or effect. |
| Character title / Renown | **Title** stays a cosmetic epithet derived from the same Mark; it follows that Mark's tree for grouping only. **The Unmarked** is the default, not linked to a tree. Keep the proposed endgame name separate from the current card title. | **Proposed** vocabulary; D-03 is open. |
| Use-based progression | **Activity advancement** toward the six-tree system. | Direction **approved**; what is awarded, where it accrues and how it interacts with XP/points are **open**. |
| Respec / Crowns | **Skill reset** is one cross-tree service, not a seventh tree or a source of power. Reuse Crowns rather than create a currency if approved. | Reset for in-game currency **approved**; Crowns, price, refund and cooldown **proposed/open**. |

## Existing progress and saves

This branch **rewrites no data**. It changes no schemas, save fields, IDs, balances, UI or runtime behavior. If the proposal is approved later:

- Keep raw character XP and current level under the shipped curve unless Charlie separately approves a curve transition and how to avoid level loss.
- Carry spent Talent ranks one-for-one under existing node IDs, with no re-buy and no retroactive gate applied to existing picks. Preserve the existing unspent entitlement until an approved conversion rule exists; do not apply the older roadmap's proposed Crown exchange by default.
- Retain Mark counts, cutoffs, ranks, announcements and boons. Group their evidence, don't turn it into duplicate currency or XP. Derived title text and tie order stay the same, including the default.
- Keep Technique IDs, their existing eligibility and Focus selections/slot limits; keep the past unlock announcement record. Putting a Technique under a new heading does not grant it or take it out of Focus.
- Leave equipment, crafting unlocks, Crown balances and quest/world progression intact. Verify old hosted and solo backups, and both legacy Codex and realm-backed records, before any runtime conversion is proposed for release.

## Decisions needed from Charlie

1. **Tree assignment / D1–R-01:** approve the proposed Talent and Technique placements and the Mark-to-tree links, or specify replacements. Decide which gates apply to *new* buys and confirm existing ranks and Focus are grandfathered.
2. **Activity skill XP, character XP and points:** decide whether uses grant general XP, tree XP or another existing award; how activity types credit the six trees; what advances nodes; and how to preserve unspent Talent points without paying twice.
3. **Respec currency, price and refunds:** approve Crowns or name the currency; set pricing, scope, refunds (including what resets), cooldown and any compensation for unspent points. The old 50% refund, seven-day cooldown and 200 Crowns per unspent point were proposals, not defaults.
4. **Disciplines name:** retire it as a top-level progression term, or retain it for UI-only shelves within the six trees. Either way there must be no parallel progression.
5. **D-R1, hours to level 100:** reconcile the approximate 427-hour progression estimate with the 175-hour economy estimate before setting rates and prices.
6. **D-R2, economy totals:** recompute intended Crown sinks for the approved six-tree grouping and the final ability count; the old five-Discipline budget and older roughly eleven-Discipline assumption are not valid inputs unchanged.
7. **D-03, Renown:** confirm or rename the proposed horizontal level-100 endgame label so it is distinguishable from the existing `renown.ts` Bestiary/character-card concepts.
8. **MARKS-02:** explicitly approve or hold hosted application of the existing migration and define the evidence handover verification; no application in V07.
9. **XP curve for levels 26–100:** keep the shipped fit or supply and approve Master Expanded §2.2's exact table; if changing, specify how to preserve existing levels/XP and validate progression pacing.

## Assets

None needed or created. Authenticated Devin Drive access listed the [Master Asset Library](https://drive.google.com/drive/folders/1qHk95WAQQpxIRU10U34tHECygbMZhzpe) and [Meshy stuff](https://drive.google.com/drive/folders/1urlWF-UcIq6prLWEuNBs_ObmN4eL73vB) and downloaded the [master catalogue](https://drive.google.com/file/d/1Cvgry6wcC7ROW-NGa-PTvqMcepx46cVj/view). No Drive asset was used; the audit is a text deliverable.
