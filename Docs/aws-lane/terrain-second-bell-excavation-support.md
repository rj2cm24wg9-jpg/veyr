# Second Bell Excavation Links — Terrain Support

> **Lane:** AWS / Terrain-support
> **Consumer:** Primary terrain-engine lane
> **Source of truth:** `web/src/game/data/mining.ts`

---

## 1. Overview

The Second Bell campaign asks the player to unearth buried bells, toll sites and
story clues through the existing mining/excavation systems. This document
describes how the terrain layer can support those links without owning the
campaign logic, grounded in the symbols already shipped in `mining.ts`.

---

## 2. Existing Primitives Referenced

| Symbol / Type | Location | Relevance |
|---|---|---|
| `Vein` (type) | `mining.ts` | `Find & { kind: "vein"; tier; loot; needs }` — the pattern for one-time breakable walls hiding loot and narrative text. |
| `VEINS` (array) | `mining.ts` | Five hand-placed veins across zones (`over`, `kingdom`, `hunt`, `mire`, `waste`), each gated by `tier` and surfacing a `text` string. |
| `broken()` | `mining.ts` | Reads the codex gate array (`mg: string[]`) to decide whether a vein id has already been opened. |
| `veinRefusal()` | `mining.ts` | Returns a narrative refusal string when the player's `pickTier` is too low, or `null` when the wall can be broken. |
| `ORES` / `Ore` | `mining.ts` | Tier-keyed ore definitions; tier range 2–7 already spans every zone band. |
| `zoneBand()` | `mining.ts` | Returns `Band` (`lo`, `hi`, `ores`) for a zone — useful for validating that a bell site's tier fits the zone's ore spread. |
| `seamDamage()` | `mining.ts` | Returns `0` when `pickTier < ORES[ore].tier`; same guard pattern needed for bell walls. |
| `SeamState` | `mining.ts` | `{ left; resetAt }` — respawning state for seams; bell sites must NOT use this (they are one-time). |
| `SEAM_REACH` | `mining.ts` | Interaction radius (`3`); bell dig sites should share this constant for consistency. |

---

## 3. Buried-Bell & Toll-Site Discovery

**PROPOSAL** — Bell excavation sites should follow the `Vein` pattern:

- Each site is a `Vein`-shaped record: a `kind`, a `tier` gate, a `loot` table
  and a `text` field carrying the campaign clue.
- The primary lane decides ids, coordinates, zones and tiers; this lane only
  asks that they are added to `VEINS` (or a parallel array of the same type)
  so `broken()` and `veinRefusal()` work unchanged.
- `zoneBand()` should be consulted when placing a bell site to ensure its
  `tier` falls within the zone's `lo`–`hi` range, keeping pick progression
  coherent.

---

## 4. Safeguards Against Destroying Required Story Clues

Because `broken()` is a one-way flag (id pushed into the codex `mg` array and
never removed), a bell wall that has been opened cannot be re-sealed.

**PROPOSAL** — Protected-anchor rules:

1. **Loot must be idempotent.** If the player's inventory is full when a bell
   wall breaks, the loot grant must be deferred or queued — never silently
   dropped. The `text` clue is already stored in the `Vein` record itself, so
   it can always be re-displayed from data.
2. **Never gate a bell behind a respawning seam.** `SeamState.resetAt` /
   `SEAM_RESPAWN_SECONDS` govern ore seams; bell sites must remain permanently
   accessible once revealed (same as existing `VEINS` entries, which have no
   `SeamState`).
3. **Codex replay.** Because `broken()` only checks membership in `mg`,
   the campaign journal can re-read the same array to show which bells have
   been found without a second source of truth.

---

## 5. Protected Anchors

**PROPOSAL** — Anchor validation at data level:

- Every bell-vein id should be prefixed consistently (e.g. following the
  existing `v_<zone>_<name>` convention visible in `VEINS`) so the codex layer
  can enumerate them without hard-coding a separate list.
- `veinRefusal()` already returns a narrative string referencing `v.needs`;
  bell entries should populate `needs` with the campaign-appropriate pick name
  returned by `pickFor(tier)` from `mining.ts`.
- The terrain layer must never auto-cull a vein whose id appears in the
  campaign bell set. **PROPOSAL**: the primary lane should add an optional
  `protected?: boolean` flag to the `Vein` type so the terrain streamer can
  skip LOD-based removal for those sites.

---

## 6. Hidden-Boss Interplay

Several existing veins already sit in zones that host bosses (`hunt`, `mire`,
`waste`). Bell excavation sites in those zones interact with boss encounters:

**PROPOSAL** — Constraints for the primary lane:

1. **Pre-fight accessibility.** A bell wall's `tier` (checked via
   `veinRefusal()`) must be satisfiable with a pick obtainable *before* the
   zone boss is defeated, unless the bell is intentionally a post-boss reward.
   `pickFor(tier)` can verify this.
2. **Boss-arena exclusion.** Bell sites should not share the exact position of
   a boss spawn; `SEAM_REACH` (`3`) defines the interaction radius, so a
   minimum separation of at least twice `SEAM_REACH` is recommended.
3. **Loot non-interference.** Bell `loot` arrays should avoid duplicating the
   boss's own unique drops to keep reward identity clear. Existing vein loot
   (e.g. `mat_steel`, `mat_ember_shard`, `cons_greater_draught`) shows the
   convention of mixing materials with consumables.

---

## 7. Acceptance Checks

| # | Check | Grounded in |
|---|---|---|
| 1 | Every bell-vein id is unique and follows `v_<zone>_<name>` pattern. | `VEINS` id convention |
| 2 | `broken(mg, id)` returns `false` before excavation, `true` after. | `broken()` |
| 3 | `veinRefusal(v, pickTier)` returns non-null when pick is too weak. | `veinRefusal()` |
| 4 | `veinRefusal(v, pickTier)` returns `null` when pick meets `tier`. | `veinRefusal()` |
| 5 | Bell site `tier` lies within `zoneBand(zone).lo`–`zoneBand(zone).hi`. | `zoneBand()` |
| 6 | `pickFor(tier)` returns a non-soulbound pick for every bell tier. | `pickFor()` |
| 7 | No bell site uses `SeamState` / `SEAM_RESPAWN_SECONDS`. | `SeamState` |
| 8 | Bell `text` is re-displayable from data after `broken()` is true. | `Vein.text` |
| 9 | Bell sites maintain `SEAM_REACH` interaction radius. | `SEAM_REACH` |
| 10 | Protected bell veins survive LOD culling (PROPOSAL flag). | `Vein` type |

---

## 8. Open Questions for Primary Lane

1. Should bell veins live inside `VEINS` or in a parallel typed array?
2. Is a `protected` flag on `Vein` acceptable, or should the terrain streamer
   use the id prefix convention to infer protection?
3. Are any bells intended for the `mine` zone? If so, `mineCenter()` /
   `mineWidth()` must be consulted for wall placement, and `mineTierAt()` for
   tier coherence.

---

*Document ready for transfer. No game-code edits included.*
