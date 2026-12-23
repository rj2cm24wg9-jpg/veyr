# Boss Difficulty Scaling — Terrain Support Proposal

> **⚠️ PROPOSAL — NOT IMPLEMENTED**
> This document is a secondary-support proposal from the aws-lane workstream.
> It contains no game code. All terrain engine implementation is owned by Devin
> and the main supervision queue. Nothing here should be merged or acted upon
> without explicit approval from Devin and project leads.

---

## 1. Purpose

Veyrmarch features a sequence of dark-medieval boss encounters that must grow
progressively harder. Because the game is terrain-first, boss difficulty is not
purely a stats problem — the arena terrain itself must participate in the
challenge curve. This document proposes how the terrain engine can **support**
escalating boss difficulty through four interlocking systems:

1. Per-boss stat and modifier scaling.
2. Terrain interactions that change per boss tier.
3. Arena excavation limits tied to tier.
4. Reward and ore gating behind boss progression.

---

## 2. Scope

| In scope (support only)                        | Out of scope                         |
|-------------------------------------------------|--------------------------------------|
| Data tables for scaling values                  | Terrain engine implementation        |
| Terrain-interaction checklists per tier         | Boss AI or combat code               |
| Arena excavation budget definitions             | Rendering or shader work             |
| Ore/reward gate mapping                         | UI/UX for loot screens               |
| Acceptance criteria for Devin to validate       | Balancing passes (needs playtesting) |

---

## 3. Boss Tier Scaling Table

Each boss occupies a **tier**. Tiers are encountered sequentially; skipping is
not permitted without all prior tier gates cleared.

| Tier | Boss (placeholder) | HP Mult | DMG Mult | Speed Mult | Terrain Hazard Budget | Arena Size (tiles) |
|-----:|--------------------|--------:|---------:|-----------:|----------------------:|-------------------:|
|    1 | Warden of Ash      |   1.0×  |    1.0×  |      1.0×  |                     1 |              20×20 |
|    2 | Hollow Knight      |   1.4×  |    1.2×  |      1.05× |                     2 |              18×18 |
|    3 | Blightmother        |   1.9×  |    1.5×  |      1.10× |                     3 |              16×16 |
|    4 | Siege Tyrant       |   2.5×  |    1.8×  |      1.15× |                     4 |              14×14 |
|    5 | Veyrmarch Throne   |   3.2×  |    2.2×  |      1.20× |                     5 |              12×12 |

> Multipliers are applied to a shared base stat block defined elsewhere.

---

## 4. Terrain Interaction per Boss Tier

Each tier unlocks cumulative terrain interactions the boss can trigger.

| Tier | New Terrain Interaction              | Description                                                        |
|-----:|--------------------------------------|--------------------------------------------------------------------|
|    1 | **Ground Crack**                     | Single-tile fissure; damages player on contact.                    |
|    2 | **Sinkhole**                         | 2×2 collapse zone; player falls one layer, brief stun.            |
|    3 | **Corruption Spread**                | Tiles convert to hazard terrain over 3 turns in a radius.          |
|    4 | **Pillar Eruption**                  | Terrain column rises blocking line-of-sight and movement.          |
|    5 | **Full Arena Reshape**               | Boss may trigger a one-time re-generation of the arena floor plan. |

### Cumulative Rule

A Tier 3 boss may use Ground Crack, Sinkhole, **and** Corruption Spread.

---

## 5. Arena Excavation Limits

Players can excavate (dig/destroy) arena terrain for tactical advantage. Higher
tiers restrict this to preserve difficulty.

| Tier | Max Tiles Excavated | Excavation Cooldown (turns) | Indestructible Material % |
|-----:|--------------------:|----------------------------:|--------------------------:|
|    1 |                  12 |                           1 |                        0% |
|    2 |                  10 |                           2 |                       10% |
|    3 |                   8 |                           3 |                       25% |
|    4 |                   5 |                           4 |                       40% |
|    5 |                   3 |                           5 |                       60% |

---

## 6. Reward and Ore Gating

Ore types and crafting rewards unlock only after the corresponding boss tier is
cleared.

| Tier Cleared | Ore Unlocked       | Crafting Tier Unlocked | Notable Reward              |
|-------------:|--------------------|------------------------|-----------------------------|
|            1 | Iron Vein          | Basic                  | Repair Kit blueprint        |
|            2 | Shadow Ore         | Intermediate           | Reinforced Pickaxe          |
|            3 | Blightite          | Advanced               | Corruption Ward charm       |
|            4 | Siege Steel        | Expert                 | Siege Breaker weapon        |
|            5 | Veyr Crystal       | Master                 | Throne Regalia (endgame)    |

> Ore nodes must not spawn in terrain layers until the gate condition is met.
> The terrain engine needs a `tier_unlocked` check before ore-seeding passes.

---

## 7. Acceptance Criteria

- [ ] Terrain engine exposes a `boss_tier` context variable to hazard and excavation systems.
- [ ] Hazard budget is read from a data table, not hard-coded.
- [ ] Excavation limit enforced server-side; client displays remaining budget.
- [ ] Ore-seeding pass skips locked ore types when `tier_unlocked < required_tier`.
- [ ] Arena size generator accepts tier parameter and produces correct dimensions.
- [ ] Cumulative terrain interactions activate without duplicating effects.
- [ ] All values in Sections 3–6 are data-driven (config/JSON), not literals in code.
- [ ] No regression in base terrain queue functionality after integration.

---

## 8. Risks

| Risk                                         | Likelihood | Impact | Mitigation                                         |
|----------------------------------------------|------------|--------|-----------------------------------------------------|
| Scaling multipliers feel unfair without tuning | High       | Medium | Flag all multipliers for playtest override.         |
| Arena reshape at Tier 5 causes perf spike     | Medium     | High   | Budget regeneration to ≤ 50 tiles per frame.        |
| Ore gating frustrates exploration players     | Medium     | Medium | Allow "preview" nodes that show ore but block mining.|
| Excavation limits conflict with terrain queue  | Low        | High   | Devin to confirm queue priority rules.              |

---

## 9. Open Questions for Devin / Main Supervision

1. **Queue priority**: Should boss-tier terrain mutations jump ahead of player-initiated terrain ops in the queue, or interleave?
2. **Arena regeneration budget**: Is a per-frame tile cap acceptable, or does Devin prefer a coroutine/async approach for Tier 5 reshape?
3. **Hazard layering**: When two hazards overlap the same tile (e.g., Ground Crack + Corruption Spread), which takes visual and mechanical precedence?
4. **Ore seed timing**: Should ore gating be evaluated once at arena generation, or dynamically if a boss is defeated mid-session?
5. **Config format**: Does the terrain engine already consume JSON configs, or is another format preferred for the data tables above?
6. **Indestructible material**: Should indestructible tiles be visually distinct at generation time, or revealed only when the player attempts excavation?

---

*Document prepared by aws-lane workstream as secondary support. No implementation
should proceed without sign-off from Devin and main project supervision.*
