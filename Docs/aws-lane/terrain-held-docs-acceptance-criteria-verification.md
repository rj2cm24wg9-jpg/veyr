# Held-Docs Acceptance-Criteria Verification

**Lane:** Terrain (supporting)
**Artefact:** `web/src/game/data/mining.test.ts` (read-only reference)
**Purpose:** Verify that terrain/mining support documentation carries testable
acceptance criteria; classify vague criteria; propose measurable replacements.

---

## 1  Method

Each test description in `mining.test.ts` was treated as a documented
acceptance criterion (the test suite is the living spec for mining behaviour).
Every criterion was checked for:

| Quality        | Definition                                                        |
|----------------|-------------------------------------------------------------------|
| **Measurable** | Asserts a numeric bound, exact value, set membership, or match    |
| **Vague**      | Uses subjective language ("some", "enough") without a hard bound  |
| **Implicit**   | Criterion is enforced by code but never stated in the description |

---

## 2  Criterion-by-Criterion Audit

### 2.1  Vein placement — *Measurable*
> "every ore wall sits in an outdoor land, clear of other finds, and pays in real items"

Checks: `ZONES[v.zone].indoor === false`, 10-unit inset from bounds, 8-unit
clearance from `FINDS`/`GRAVES`, loot entries exist in `ITEMS`.
All thresholds are explicit constants.

### 2.2  Pick coverage — *Measurable*
> "some pick in the game can break every wall, and each wall names one that does"

Asserts `able.length > 0` and `v.needs` includes at least one qualifying pick.

### 2.3  Refusal messages — *Measurable*
> "a wall refuses a weaker pick and no pick, and old saves have none broken"

Regex-matches on `veinRefusal` output; exact boolean checks on `broken()`.

### 2.4  Seam damage & drops — *Measurable*
> "ore seams require their pick tier, take several impacts and pay their configured ore and stone"

Asserts `d.hits >= 3`, `seamDamage` returns 0 / 1 / 2 for specific tier
offsets, and `seamDrops` returns exact item tuples.

### 2.5  Seam uniqueness & mine depth ordering — **Vague**
> "ore seams are unique and the mine's rare deposits are deeper and inside the galleries"

- Uniqueness (`Set.size`) is measurable.
- "rare deposits are deeper" is tested via `Math.min` / `Math.max` comparison
  of `graveiron` vs `iron` z-values — measurable in code, but the description
  word "rare" is undefined and "deeper" has no stated numeric threshold.

### 2.6  Smelting round-trip — *Measurable*
> "ore from one iron and one coal seam can be smelted at the smith"

Exact `tryCraft` result checks (`reason === "station"`, `crafted.ok`,
`crafted.made === "mat_steel"`).

### 2.7  Pick-for-ore naming — *Measurable*
> "every ore names a pick to go and make, and it is a pick that can break it"

Asserts `pickFor` returns a name, the item has `"pick"` moveset, tier ≥
ore tier, and `seamDamage > 0`. Includes exact spot-checks (`pickFor(2)`,
`pickFor(4)`, `pickFor(99)`).

### 2.8  Soulbound preference — **Vague**
> "a tier asks for the plain pick before a soulbound reward when both reach it"

"Plain" is inferred as `!soulbound`, but the description does not define
"plain" or specify which tiers must be checked. The loop `[2, 3, 4, 6]` is
hard-coded without justification in the description.

### 2.9  Zone band span — *Measurable*
> "each land's band spans its ores, and the mine is the one place that runs from the cheapest to the deepest"

Asserts `zoneBand("citadel") === null`, mine band equals overall min/max tier,
sorted order, and non-mine zones have `hi < mine.hi || hi <= 6`.

### 2.10  Mine depth-tier gradient — **Vague**
> "the mine asks more of a pick the deeper it goes, in the order the lodes are laid"

`depth(12) <= 3` and `depth(60) >= 4` use magic numbers with no documented
rationale. `late > early` is relative, not an absolute threshold.

---

## 3  Classification Summary

| # | Criterion (short)            | Status       |
|---|------------------------------|--------------|
| 2.1 | Vein placement             | Measurable   |
| 2.2 | Pick coverage              | Measurable   |
| 2.3 | Refusal messages           | Measurable   |
| 2.4 | Seam damage & drops        | Measurable   |
| 2.5 | Seam uniqueness & depth    | **Vague**    |
| 2.6 | Smelting round-trip        | Measurable   |
| 2.7 | Pick-for-ore naming        | Measurable   |
| 2.8 | Soulbound preference       | **Vague**    |
| 2.9 | Zone band span             | Measurable   |
| 2.10 | Mine depth-tier gradient  | **Vague**    |

---

## 4  PROPOSAL — Measurable Replacements for Vague Criteria

> **PROPOSAL 2.5:** Replace "rare deposits are deeper" with:
> *"Every `graveiron` seam in zone `mine` has `z` strictly greater than the
> maximum `z` of any `iron` seam in zone `mine`."*
> (Already enforced in code; description should match.)

> **PROPOSAL 2.8:** Replace "a tier asks for the plain pick before a soulbound
> reward" with:
> *"For each tier in `{2, 3, 4, 6}`, `pickFor(tier)` returns a non-soulbound
> item when at least one non-soulbound pick of that tier exists in `ITEMS`;
> otherwise it returns a soulbound item."*

> **PROPOSAL 2.10:** Replace "asks more of a pick the deeper it goes" with:
> *"`mineTierAt(z, 3)` is non-decreasing over the sorted z-values of mine
> seams, with `mineTierAt(z, 3) <= 3` for `z <= 30` and
> `mineTierAt(z, 3) >= ORES.graveiron.tier` for `z >= 83`."*

---

## 5  Acceptance Checks for This Document

- [ ] Every test in `mining.test.ts` is listed and classified.
- [ ] Vague criteria cite the specific ambiguous term(s).
- [ ] Each PROPOSAL references only symbols/paths present in the read-only file.
- [ ] No coordinates, ids, or APIs were invented beyond those in the source.
- [ ] Document is 90–120 lines and transfer-ready for the primary lane.
