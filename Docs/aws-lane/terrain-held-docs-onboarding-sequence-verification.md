# Held-Docs Onboarding-Sequence Verification

Support lane document — transfer-ready for the primary (terrain) lane.
Source of truth: `web/src/game/data/mining.test.ts` (read-only).

---

## 1  Purpose

Verify that the existing terrain/mining support proposals order a new
player's first excavation, tool use and material collection into a
teachable sequence with no dead ends. Flag ordering gaps and list
acceptance checks.

---

## 2  Derived Onboarding Sequence

The test file implies the following player-facing progression:

| Step | Activity | Key evidence (symbol / assertion) |
|------|----------|-----------------------------------|
| S1 | Player finds an outdoor ore wall (`VEINS`) | `ZONES[v.zone].indoor === false`; walls placed clear of `FINDS` and `GRAVES` (distance > 8) |
| S2 | Player has no pick — receives refusal message | `veinRefusal(v, 0)` matches `/no pick at all/` |
| S3 | Player obtains a **Stone Pick** (tier 2) | `pickFor(2) === "Stone Pick"`; non-soulbound picks preferred (`named.soulbound === !plain`) |
| S4 | Player breaks a tier-appropriate wall | `veinRefusal(v, v.tier) === null`; wall drops `v.loot` (real `ITEMS`) |
| S5 | Player mines **stone** seams (tier 2) | `seamDamage("stone", d.tier) === 1`; drops `[d.item, d.yield]` only |
| S6 | Player mines **iron** + **coal** seams | `seamDrops("iron", 4)` / `seamDrops("coal", 4)` each yield ore + `mat_stone` |
| S7 | Player upgrades to **Iron Pick** (tier 4) | `pickFor(4) === "Iron Pick"` |
| S8 | Player smelts steel at the blacksmith | `tryCraft(bag, "recipe_steel", "blacksmith", …)` succeeds; `crafted.made === "mat_steel"` |
| S9 | Player enters the mine; shallow galleries need only tier ≤ 3 | `mineTierAt(12, 3) <= 3`; `mineTierAt(2, 3) === null` (outside mine) |
| S10 | Player pushes deeper; tier demand rises | `mineTierAt(60, …) >= 4`; late zones > early zones |
| S11 | Player reaches **graveiron** at depth | `mineTierAt(83, …) === ORES.graveiron.tier`; graveiron seams deeper than iron seams |

---

## 3  Ordering-Gap Analysis

### 3.1  No gap — pick acquisition before first break (S2 → S3 → S4)
`veinRefusal` blocks action when `pickTier < v.tier`, so the player
cannot skip tool acquisition. ✔

### 3.2  No gap — weaker pick explicitly rejected (S3 → S4)
`veinRefusal(v, v.tier - 1)` matches `/or better/`, giving the player
a directed hint. ✔

### 3.3  **PROPOSAL — Missing guidance from wall refusal to pick crafting**
The refusal text tells the player they need a stronger pick, but no
test asserts that the message names a recipe or station. The player
could stall here.
> **PROPOSAL P1:** Primary lane to confirm that `veinRefusal` (or a
> companion UI path) surfaces the pick name returned by `pickFor(tier)`
> so the player knows *what* to craft next.

### 3.4  **PROPOSAL — Forge vs blacksmith station confusion at S8**
`tryCraft(bag, "recipe_steel", "forge", …).reason === "station"` shows
the forge is explicitly wrong. A new player who finds the forge first
hits a silent dead end.
> **PROPOSAL P2:** Primary lane to verify that the forge's rejection
> includes a redirect to the blacksmith station, or that held-docs
> tooltip names the correct station before the player attempts crafting.

### 3.5  No gap — mine depth gating (S9 → S10 → S11)
`mineTierAt` returns `null` outside the mine and scales with depth;
`zoneBand` confirms the mine spans the full tier range (`lo` to `hi`).
Seam ordering is asserted sorted by tier. ✔

### 3.6  **PROPOSAL — Outdoor-zone ore ceiling not surfaced to player**
Non-mine zones cap at `b.hi < mine.hi || b.hi <= 6`. A player who
never enters the mine may not realise higher ores exist.
> **PROPOSAL P3:** Primary lane to consider a held-doc or NPC hint
> when the player exhausts the highest outdoor seam tier, directing
> them toward the mine entrance.

### 3.7  No gap — soulbound pick fallback (S7, high tiers)
For each tier the test prefers a non-soulbound pick; soulbound is used
only when no craftable alternative exists. ✔

---

## 4  Old-Save Safety

`broken(undefined, v.id) === false` confirms that saves predating the
mining system treat all walls as intact — no false-positive progress.
No ordering issue for returning players. ✔

---

## 5  Acceptance Checks

| # | Check | Pass criteria |
|---|-------|---------------|
| A1 | Every `VEINS` entry sits in an outdoor zone with clearance from other finds | Existing test "every ore wall sits in an outdoor land…" passes |
| A2 | Refusal messages fire for no-pick and weak-pick cases | `veinRefusal` assertions in "a wall refuses a weaker pick…" pass |
| A3 | Each ore's pick is obtainable and effective | "every ore names a pick to go and make…" test passes |
| A4 | Stone → iron → coal → steel craft chain completes | "ore from one iron and one coal seam can be smelted…" test passes |
| A5 | Mine depth tier rises monotonically with z | "the mine asks more of a pick the deeper it goes…" test passes |
| A6 | Zone bands are consistent and mine spans full range | "each land's band spans its ores…" test passes |
| A7 | Seams unique, rare deposits deeper | "ore seams are unique…" test passes |
| A8 | **PROPOSAL P1** addressed or explicitly deferred | Primary lane sign-off required |
| A9 | **PROPOSAL P2** addressed or explicitly deferred | Primary lane sign-off required |
| A10 | **PROPOSAL P3** addressed or explicitly deferred | Primary lane sign-off required |

---

## 6  Summary for Primary Lane

The data-level sequence is sound: tool gating, tier scaling and
depth progression create a learnable path with no mechanical dead
ends. Three **PROPOSAL** items (P1–P3) flag places where the
*player-facing* messaging may leave gaps that the data layer alone
cannot close. All proposals are marked for primary-lane acceptance.

---

*Document generated by support lane — terrain-held-docs scope.*
*Grounded in `web/src/game/data/mining.test.ts`; no coordinates,
ids or APIs invented.*
