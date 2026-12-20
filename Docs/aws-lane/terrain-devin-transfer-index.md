# Terrain & Devin Transfer Index — Owner-Area Grouping

> **PROPOSAL — DRAFT FOR APPROVAL**
>
> This document is a supporting spec for Veyrmarch. It groups all held AWS
> documentation by Devin-owner area, assigns priority order within each area,
> and recommends what each owner should pick up first. Nothing here is
> approved for implementation until sign-off from the project lead.
>
> **Constraints observed:**
> - All existing item IDs, material IDs, boss IDs, and save formats are
>   preserved exactly as they appear in current data files.
> - The strict 15-boss progression order is maintained; Stevie is boss 15
>   (final, hardest) wherever boss references appear.
> - No URLs, no invented prices, no game code.

---

## 1. Owner Areas Overview

| # | Owner Area        | Shorthand | Primary Devin Owner | Doc Count |
|---|-------------------|-----------|---------------------|-----------|
| 1 | Terrain Engine    | TE        | Devin-Terrain       | 6         |
| 2 | Caves & Dungeons  | CD        | Devin-Caves         | 5         |
| 3 | Mining Economy    | ME        | Devin-Economy       | 4         |
| 4 | Building System   | BS        | Devin-Building      | 5         |
| 5 | Storyline & Bosses| SB        | Devin-Narrative     | 5         |

---

## 2. Terrain Engine (TE) — Priority Order

| Priority | Doc Title                              | Status   | Notes                                      |
|----------|----------------------------------------|----------|--------------------------------------------|
| TE-1     | Voxel chunk streaming spec             | Pending  | **Take first.** Foundation for all terrain. |
| TE-2     | Destructible surface layer schema      | Pending  | Depends on TE-1 chunk format.              |
| TE-3     | Terrain material ID registry           | Pending  | Must preserve existing material IDs.        |
| TE-4     | LOD transition rules                   | Pending  | Needed before open-world zones ship.       |
| TE-5     | Terrain save/load contract             | Pending  | Must preserve existing save format.         |
| TE-6     | Collision mesh rebuild pipeline        | Pending  | Can parallel with TE-4.                    |

### TE Checklist

- [ ] TE-1 reviewed and owner assigned
- [ ] TE-2 material IDs cross-checked against current registry
- [ ] TE-3 registry frozen (no new IDs without approval)
- [ ] TE-4 LOD distances agreed with art lead
- [ ] TE-5 backward-compat test plan written
- [ ] TE-6 performance budget signed off

---

## 3. Caves & Dungeons (CD) — Priority Order

| Priority | Doc Title                              | Status   | Notes                                      |
|----------|----------------------------------------|----------|--------------------------------------------|
| CD-1     | Cave generation parameter spec         | Pending  | **Take first.** Feeds into mining & bosses.|
| CD-2     | Dungeon room template format           | Pending  | Must reference existing item IDs for loot. |
| CD-3     | Underground biome mapping              | Pending  | Ties material IDs from TE-3.              |
| CD-4     | Cave lighting & atmosphere rules       | Pending  | Cosmetic; lower urgency.                  |
| CD-5     | Dungeon save-state schema              | Pending  | Must preserve existing save format.         |

### CD Checklist

- [ ] CD-1 parameter ranges validated against playtest data
- [ ] CD-2 loot tables reference only existing item IDs
- [ ] CD-3 biome-material mapping consistent with TE-3
- [ ] CD-4 deferred until CD-1 through CD-3 approved
- [ ] CD-5 migration path documented for legacy saves

---

## 4. Mining Economy (ME) — Priority Order

| Priority | Doc Title                              | Status   | Notes                                      |
|----------|----------------------------------------|----------|--------------------------------------------|
| ME-1     | Ore node placement rules               | Pending  | **Take first.** Depends on CD-1 caves.    |
| ME-2     | Harvest yield & tool tier table        | Pending  | Must use existing item IDs for tools/ore.  |
| ME-3     | Economy sink/source balance sheet      | Pending  | No invented prices; ratios only.           |
| ME-4     | Ore-to-craft pipeline data contract    | Pending  | Bridges mining to building system.         |

### ME Checklist

- [ ] ME-1 placement density reviewed per biome
- [ ] ME-2 item IDs verified against current item registry
- [ ] ME-3 ratio curves reviewed by design lead (no absolute prices)
- [ ] ME-4 output schema agreed with Devin-Building (BS owner)

---

## 5. Building System (BS) — Priority Order

| Priority | Doc Title                              | Status   | Notes                                      |
|----------|----------------------------------------|----------|--------------------------------------------|
| BS-1     | Structural integrity calculation spec  | Pending  | **Take first.** Core physics contract.     |
| BS-2     | Placeable block ID registry            | Pending  | Must preserve existing item/material IDs.  |
| BS-3     | Destruction propagation rules          | Pending  | Ties to TE-2 destructible surfaces.        |
| BS-4     | Player structure save format           | Pending  | Must preserve existing save format.         |
| BS-5     | Siege & boss damage interaction table  | Pending  | References 15-boss order (see §6).        |

### BS Checklist

- [ ] BS-1 load-bearing limits agreed with physics lead
- [ ] BS-2 block IDs cross-checked against TE-3 and ME-2
- [ ] BS-3 chain-destruction cap set to avoid cascade crashes
- [ ] BS-4 backward-compat with current structure saves confirmed
- [ ] BS-5 damage values keyed to boss tier (see §6 table)

---

## 6. Storyline & Bosses (SB) — Priority Order

The strict 15-boss order must be maintained. Stevie is boss 15 (final, hardest).

| Boss # | Boss ID (preserve) | Tier       | Relevant Area Docs |
|--------|--------------------|------------|--------------------|
| 1      | BOSS_01            | Tutorial   | CD-1               |
| 2      | BOSS_02            | Early      | CD-1, ME-1         |
| 3      | BOSS_03            | Early      | CD-2               |
| 4      | BOSS_04            | Early-Mid  | ME-2               |
| 5      | BOSS_05            | Mid        | CD-3, BS-1         |
| 6      | BOSS_06            | Mid        | BS-3               |
| 7      | BOSS_07            | Mid        | TE-2, CD-2         |
| 8      | BOSS_08            | Mid-Late   | ME-3               |
| 9      | BOSS_09            | Mid-Late   | BS-5               |
| 10     | BOSS_10            | Late       | CD-3, ME-4         |
| 11     | BOSS_11            | Late       | TE-4, BS-3         |
| 12     | BOSS_12            | Late       | ME-4, BS-5         |
| 13     | BOSS_13            | End-game   | TE-6, CD-5         |
| 14     | BOSS_14            | End-game   | BS-5, CD-5         |
| 15     | BOSS_15_STEVIE     | Final      | All areas           |

| Priority | Doc Title                              | Status   | Notes                                      |
|----------|----------------------------------------|----------|--------------------------------------------|
| SB-1     | Boss progression & unlock gates        | Pending  | **Take first.** Defines the 15-boss order. |
| SB-2     | Boss arena terrain requirements        | Pending  | References TE-1, CD-1 for arena gen.      |
| SB-3     | Narrative beat outline per boss        | Pending  | Story pacing; no gameplay data.            |
| SB-4     | Boss loot & material drop table        | Pending  | Must use existing item/boss IDs.           |
| SB-5     | Stevie final encounter design brief    | Pending  | Depends on all other SB docs.             |

### SB Checklist

- [ ] SB-1 boss order matches this index exactly (15 bosses, Stevie final)
- [ ] SB-2 arena specs feasible within TE/CD constraints
- [ ] SB-3 reviewed by narrative lead
- [ ] SB-4 drop IDs verified against item registry
- [ ] SB-5 not started until SB-1 through SB-4 approved

---

## 7. Recommended First-Pick Per Owner

| Devin Owner      | Pick Up First | Rationale                                    |
|------------------|---------------|----------------------------------------------|
| Devin-Terrain    | TE-1          | All other terrain docs depend on chunk spec. |
| Devin-Caves      | CD-1          | Cave gen feeds mining, bosses, and dungeons. |
| Devin-Economy    | ME-1          | Ore placement needs caves; start here.       |
| Devin-Building   | BS-1          | Structural calc is the physics foundation.   |
| Devin-Narrative  | SB-1          | Boss order gates every storyline decision.   |

---

## 8. Cross-Area Dependencies (Quick Reference)

```
TE-1 ──► TE-2 ──► BS-3
 │                  ▲
 ▼                  │
CD-1 ──► ME-1 ──► ME-4 ──► BS-5
 │                          ▲
 ▼                          │
SB-1 ──► SB-2              SB-4
 │
 ▼
SB-5 (Stevie — requires all areas complete)
```

---

*End of transfer index. This document contains no implementation code.
All IDs, save formats, and boss ordering reference existing project data only.*
