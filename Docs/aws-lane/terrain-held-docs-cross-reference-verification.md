# Held-Docs Cross-Reference Verification — Boss / Material / Terrain Support

**Lane:** AWS-Terrain (supporting)
**Source of truth:** `web/src/game/data/bosses.ts`
**Scope:** Verify that any held documentation referencing bosses, boss materials,
boss ordering, or terrain-zone associations is consistent with the canonical
`BOSSES` record and related exports in the file above. Flag contradictions;
propose fixes where possible. No ids, coordinates, or APIs are invented.

---

## 1. Canonical Boss Registry (from source)

The `BOSSES` record in `web/src/game/data/bosses.ts` defines exactly **six**
boss entries, keyed in insertion order:

| # | Key          | `name`                                | `zone`     | `flag`       |
|---|--------------|---------------------------------------|------------|--------------|
| 1 | `cookie`     | Evil Toy Penguin Caller Cookie        | `castle`   | `cookie`     |
| 2 | `boe`        | Boe, the Collared Hound               | `kennel`   | `boe`        |
| 3 | `bram`       | Bram, Warden of the Giant Forest      | `over`     | `bram`       |
| 4 | `finlay`     | Finlay, Captain of the March          | `keep`     | `finlay`     |
| 5 | `stevie`     | Stevie, Lord of Burger Land           | `burger`   | `stevie`     |
| 6 | `grave_king` | The Grave King                        | `citadel`  | `grave_king` |

Any doc that lists more, fewer, or differently ordered bosses contradicts the
source file.

---

## 2. Zone ↔ Boss Mapping Checks

Each boss declares exactly one `zone: ZoneId`. Docs that claim a boss spawns in
a different zone, or that a zone hosts multiple bosses, must be flagged.

| Verified claim                        | Status |
|---------------------------------------|--------|
| `cookie` is in zone `castle`          | ✅ Matches source |
| `boe` is in zone `kennel`             | ✅ Matches source |
| `bram` is in zone `over`              | ✅ Matches source |
| `finlay` is in zone `keep`            | ✅ Matches source |
| `stevie` is in zone `burger`          | ✅ Matches source |
| `grave_king` is in zone `citadel`     | ✅ Matches source |

**Flag:** If any held doc associates a boss key with a zone not listed above,
that is a contradiction.

---

## 3. Reward / Material References

Boss rewards are declared in the `rewards` tuple array. The complete set of
reward item ids present in the source:

- `cookie`: `wpn_cookie_blade`, `wpn_cookie_pick`, `key_cookie_core`
- `boe`: `wpn_smacko`, `mat_boe_fang`, `key_red_collar`
- `bram`: `wpn_bram_maul`, `mat_bram_heartwood`
- `finlay`: `wpn_finlay_longsword`, `arm_bk_head`, `arm_bk_chest`, `arm_bk_hands`, `arm_bk_legs`, `arm_bk_feet`
- `stevie`: `wpn_stevie_flipper`, `cons_greater_draught`
- `grave_king`: `wpn_grave_blade`, `wpn_soulbreaker_pick`, `key_crown_shard`, `mat_king_marrow`

Any held doc referencing a material or weapon drop from a boss that does not
appear in the corresponding `rewards` array is a contradiction.

---

## 4. Music Track References

Three distinct music ids are used across six bosses:

| Track id         | Used by                        |
|------------------|--------------------------------|
| `boss_cookie`    | `cookie`                       |
| `boss_boe`       | `boe`, `bram`, `stevie`        |
| `boss_finlay`    | `finlay`                       |
| `boss_grave`     | `grave_king`                   |

**Flag:** `bram` and `stevie` share `boss_boe` as their music track. If any doc
claims they have unique tracks, that contradicts the source.

---

## 5. HP Scaling (`bossHp` export)

The exported `bossHp(def, fighters)` function clamps fighters to 1–4 and
computes `hp * (1 + scale * (n - 1))`. Docs that describe a different formula
or a different fighter cap are contradictions.

---

## 6. Ordering Claims

The `BOSSES` object uses string keys in insertion order. If any held doc claims
a canonical "progression order" it should match the insertion order listed in
§1. Notably `stevie` (key 5) appears **after** `finlay` (key 4) in the source;
docs that reverse this are contradicted.

---

## 7. Flags & Contradictions Summary

| # | Potential contradiction pattern                              | Severity |
|---|--------------------------------------------------------------|----------|
| A | Doc lists a 7th boss or omits one of the six                 | High     |
| B | Doc maps a boss to the wrong zone                            | High     |
| C | Doc attributes a reward id to the wrong boss                 | Medium   |
| D | Doc claims unique music for `bram` or `stevie`               | Low      |
| E | Doc states HP formula differs from `bossHp`                  | Medium   |
| F | Doc orders `finlay` after `stevie` or otherwise reorders     | Low      |

---

## 8. PROPOSAL — Acceptance Checks

> **PROPOSAL:** The primary lane should add the following acceptance checks to
> any future doc-generation or doc-lint tooling:
>
> 1. Parse `BOSSES` keys from `web/src/game/data/bosses.ts` and assert every
>    held doc's boss list is a subset in the same order.
> 2. For each boss reference in a doc, verify `zone`, `flag`, and `rewards`
>    fields match the source record.
> 3. Warn when a doc references a `music` id not present in the source.
> 4. Validate any HP numbers against `bossHp` for fighter counts 1–4.

---

## 9. PROPOSAL — Doc Patch Guidance

> **PROPOSAL:** Where a held doc contradicts the source on zone, reward, or
> ordering, the primary lane should patch the doc to match
> `web/src/game/data/bosses.ts` as the single source of truth. The terrain
> lane will update terrain-side zone references only after the primary lane
> confirms the corrected mapping.

---

*End of verification. Transfer-ready for primary lane review.*
