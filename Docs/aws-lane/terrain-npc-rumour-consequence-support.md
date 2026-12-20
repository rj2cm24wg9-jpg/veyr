# NPC Rumour & Consequence Support for Excavation

> **Lane:** AWS-lane (support document)
> **Audience:** Primary terrain-engine lane
> **Source of truth:** `web/src/game/data/mining.ts`

---

## 1  Purpose

Describe how settlement NPCs should react to the player's excavation activity,
how rumours can guide players toward veins / caves / buried sites already defined
in the data, and what consequences follow from digging near protected places.
No fetch quests. No invented NPC ids, coordinates, or APIs.

---

## 2  Data Anchors (read-only references)

| Symbol / constant | Path | Relevance |
|---|---|---|
| `VEINS` array | `mining.ts` | Five `Vein` entries with `zone`, `tier`, `needs`, `text` |
| `SEAMS` array | `mining.ts` | All ore seam placements per zone, each with `zone`, `ore`, `x`, `z` |
| `zoneBand()` | `mining.ts` | Returns `Band` (`lo`, `hi`, `ores`) for a zone's seam tiers |
| `ORES` map | `mining.ts` | Tier and colour per ore type |
| `broken()` helper | `mining.ts` | Whether a vein wall has already been opened |
| `veinRefusal()` | `mining.ts` | Returns flavour text when pick tier is too low |
| `pickFor()` | `mining.ts` | Lowest-tier craftable/buyable pick for a given ore tier |
| `SEAM_REACH` | `mining.ts` | Interaction distance (3 m) |
| `mineTierAt()` | `mining.ts` | Ore tier active at a given mine depth |

---

## 3  Rumour Lines — Pointing to Veins & Buried Sites

Each `Vein` in `VEINS` already carries a `text` field shown on opening.
NPCs in the matching `zone` should surface a **pre-break rumour** when
`broken(codex.miningGates, v.id)` is false.

### 3.1  Rumour selection rule

* Query `VEINS` for entries whose `zone` matches the NPC's settlement zone.
* Filter to those not yet `broken()`.
* Pick the lowest-`tier` unbroken vein first (natural progression).

### 3.2  Rumour tone by tier band

Use `zoneBand(zone)` to decide phrasing weight:

| `Band.hi` | Tone | Example direction |
|---|---|---|
| ≤ 3 | Casual | "Quarrymen say there's copper behind a rockfall nearby." |
| 4–5 | Serious | "Ironworkers whisper about a sealed den to the south." |
| ≥ 6 | Grave | "No one goes near the old vault. The ore holds it shut." |

### 3.3  Pick hint (no fetch quest)

When the player's best pick tier is below `Vein.tier`, the rumour should
embed the `needs` string from the vein record (e.g. `"a Stone Pick"`,
`"the Fangbreaker Pickaxe"`). This is an **acceptance check**, not a quest:
the NPC simply remarks on what tool the wall demands.

> **PROPOSAL:** Add an optional `rumourHint` field to the NPC dialogue
> payload that carries `Vein.needs` so the dialogue template can
> interpolate it without hard-coding pick names.

---

## 4  Settlement Reactions to Digging

### 4.1  Seam exhaustion awareness

When all `SEAMS` in a zone have `SeamState.left === 0` (awaiting respawn
per `SEAM_RESPAWN_SECONDS`), nearby NPCs may comment:

* *"The veins are spent for now. Give the mountain a rest."*

This requires reading the per-seam `SeamState` the terrain engine already
tracks. No new state is proposed.

### 4.2  Vein-break acknowledgement

After `broken()` flips true for a `Vein.id`, NPCs in that zone shift to an
**acknowledgement** line derived from the vein's own `text` field.

> **PROPOSAL:** The dialogue system should accept a `brokenVeins: string[]`
> context (sourced from the codex's `miningGates` array) so it can branch
> without duplicating the `broken()` check.

---

## 5  Consequences of Digging Near Protected Places

### 5.1  Identifying protected places

The five `VEINS` entries each describe a culturally significant site
(ossuary, strongroom, cellar, den, quarry dig). Breaking them is
**permitted** but should carry narrative consequence.

### 5.2  Consequence tiers

| Vein id pattern | Zone | Consequence |
|---|---|---|
| `v_over_quarry` | `over` | Neutral — old prospector site, no objection |
| `v_king_cellar` | `kingdom` | NPCs note the garrison's secret is out |
| `v_hunt_den` | `hunt` | NPCs warn the ember shards attract beasts |
| `v_mire_vault` | `mire` | NPCs grow uneasy — Drear's vault was sealed for a reason |
| `v_waste_ossuary` | `waste` | NPCs refuse to discuss it; dialogue options narrow |

### 5.3  Acceptance check (not a gate)

Consequences are **reactive**, never blocking. The `veinRefusal()` function
already prevents under-tiered picks from breaking walls; no additional
gate is needed. NPC tone changes are cosmetic only.

> **PROPOSAL:** Provide a `veinConsequenceLevel(v: Vein): 0 | 1 | 2 | 3`
> helper that maps vein tier to a severity bucket the dialogue system can
> branch on, keeping the mapping in `mining.ts` beside the existing data.

---

## 6  Mine Depth Rumours

`mineTierAt(z)` returns the ore tier active at a given depth. NPCs near
`MINE_ENTRANCE` can use this to warn about deeper tiers:

* Tier ≤ 3 → *"Shallow digging. Copper and coal."*
* Tier 4–5 → *"Iron country. Bring a good pick."*
* Tier ≥ 6 → *"Black iron and worse. Mind the dark."*

> **PROPOSAL:** Expose a `mineDepthBracket(z: number): string` that
> returns `"shallow" | "mid" | "deep"` so NPC scripts can branch without
> re-implementing the tier thresholds.

---

## 7  Constraints

* **No fetch quests.** Rumours inform; they never create objectives.
* **No invented NPC ids.** All NPC references are by zone membership.
* **No invented coordinates.** All spatial data comes from `SEAMS`, `VEINS`,
  `MINE_ENTRANCE`, `mineCenter()`, `mineWidth()`.
* **No new APIs.** Proposals above are helper-level additions only.

---

## 8  Summary for Primary Lane

1. Wire NPC dialogue branches to `broken()`, `veinRefusal()`, `zoneBand()`,
   and `mineTierAt()` — all already exported from `mining.ts`.
2. Use `Vein.needs` and `Vein.text` as interpolation sources.
3. Consider the three **PROPOSAL** items (rumourHint field,
   brokenVeins context, veinConsequenceLevel helper, mineDepthBracket
   helper) if the dialogue system needs cleaner seams.
