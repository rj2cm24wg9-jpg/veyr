# Structural Integrity Support for Excavated Terrain

> **Lane:** AWS / Infrastructure — transfer-ready for the primary (terrain) lane.
> **Source of truth:** `web/src/game/data/mining.ts` (read-only reference).

---

## 1  Context

The Lanternvein Mine is a procedurally shaped tunnel whose centre-line and width are
continuous functions of depth (`mineCenter(z)`, `mineWidth(z)` —
`web/src/game/data/mining.ts`). Seams placed by `lode()` sit at
`mineCenter(z) ± (mineWidth(z) − 1.65)`, i.e. near the walls. When a player
exhausts a `Seam` (tracked via `SeamState.left`) the cavity left behind widens
the effective span. Overworld and kingdom seams (`seamField` calls for zones
`"over"`, `"kingdom"`, `"hunt"`, `"mire"`) create pockets in open rock.
One-off `Vein` walls (`VEINS` array) remove large plugs of material on break.

Structural integrity must govern whether the remaining rock above an excavation
can stand or must be propped up.

---

## 2  Unsupported-Span Model

| Symbol / constant (mining.ts) | Relevance |
|---|---|
| `mineWidth(z)` | Base safe span before any seam removal. |
| `SEAM_REACH` (3 m) | Interaction radius — proxy for cavity radius per seam. |
| `ORES[ore].hits` | Total hits to exhaust; partial excavation = partial cavity. |
| `ORES[ore].tier` | Higher-tier ore is in harder rock — higher natural cohesion. |

**PROPOSAL — Span rule:**
Define *effective span* at depth `z` as `mineWidth(z)` plus the sum of cavity
radii of all exhausted seams within a ±`SEAM_REACH` window. A span exceeding
a tier-derived threshold (e.g. `4 + ore.tier` metres) is *unsupported* and
eligible for collapse warning.

For overworld zones, each `Seam` position `(x, z)` defines an isolated pocket;
span is simply `2 × SEAM_REACH` when fully mined.

---

## 3  Support Pillars & Beams

**PROPOSAL — Craftable supports:**
Introduce two placeable structure types (items TBD by primary lane):

| Structure | Material hint | Effect |
|---|---|---|
| **Pit Prop** | `mat_stone` / `mat_iron` | Raises safe-span threshold by +2 m per prop within range. |
| **Cross-Beam** | `mat_iron` / `mat_steel` | Bridges up to 4 m of unsupported ceiling; snaps wall-to-wall. |

Placement should be validated against `mineCenter(z)` and `mineWidth(z)` so
props sit on the floor and beams anchor in solid walls.

---

## 4  Collapse Warnings — Fairness Contract

The `VEINS` array grants one-time loot behind breakable walls; `broken()` records
the break permanently in the player's codex (`mg: string[]`). Collapse must
**never** destroy or block access to unbroken `Vein` loot or to placed builds.

**PROPOSAL — Warning sequence (never-unfair):**

1. **Visual crack stage** — particles + sound when span first exceeds threshold.
2. **Rumble stage** — camera shake, dust; lasts ≥ `SEAM_RESPAWN_SECONDS / 2`
   (75 s) giving ample reaction time.
3. **Rubble stage** — loose rocks fall in the unsupported zone. Damage is
   avoidable (dodge window ≥ 1 s). Rubble never spawns within 2 m of any
   `Vein` position or any player-placed structure.
4. **Recovery** — rubble is mineable (tier 2, like `"stone"` ore) so the path
   is never permanently sealed.

Builds (chests, crafting stations) in the collapse zone are pushed to the
nearest safe tile, never deleted.

---

## 5  Interaction with Seam Respawn

`SEAM_RESPAWN_SECONDS` (150 s) resets `SeamState.left`. When a seam respawns,
its cavity is considered filled — effective span shrinks and any active warning
at that depth should de-escalate. Support structures remain and stack with the
restored rock.

---

## 6  Performance Budget

| Metric | Target |
|---|---|
| Span recalculation | ≤ 0.3 ms per frame, evaluated only for seams within `SEAM_REACH` of camera depth. |
| Active collapse zones tracked | ≤ 8 simultaneous (mine has ~30 seams total via `lode()` calls). |
| Particle emitters (crack/rubble) | ≤ 3 concurrent; hybrid billboard + mesh. |
| Memory for `SeamState` map | One entry per `Seam.id` — currently ≤ 60 entries. |

Span checks should early-out by zone (`s.zone === "mine"`) and depth window to
avoid iterating the full `SEAMS` array each frame.

---

## 7  Acceptance Checks

| # | Check | Grounded in |
|---|---|---|
| A1 | Exhausting all seams at a single depth triggers warning within 5 s. | `SeamState.left === 0` for co-located seams. |
| A2 | Placing one Pit Prop suppresses warning for spans ≤ threshold + 2 m. | §3 prop rule. |
| A3 | Collapse rubble never overlaps any `Vein` position (`VEINS[].x, .z`). | §4 fairness rule. |
| A4 | Rubble is clearable with any pick of tier ≥ 2 (`seamDamage("stone", 2) > 0`). | `ORES.stone.tier === 2`. |
| A5 | After `SEAM_RESPAWN_SECONDS`, restored seam cancels active warning at that depth. | §5 respawn interaction. |
| A6 | Breaking a `Vein` wall (`broken(mg, v.id)`) does not itself trigger collapse (one-off, not span-widening). | `VEINS` are discrete finds, not span contributors. |
| A7 | Frame budget met: span recalc ≤ 0.3 ms measured on min-spec hardware. | §6 budget. |
| A8 | Player-placed builds survive collapse (pushed, not destroyed). | §4 fairness contract. |

---

## 8  Open Questions for Primary Lane

1. Should support structures use existing `ITEMS` entries or need new item definitions?
2. Is `mineWidth(z)` the authoritative ceiling geometry, or does the terrain mesh diverge?
3. Desired visual style for rubble — reuse `ORES.stone.color` (`0xc6bdb1`)?

---

*All §-marked proposals are PROPOSAL and require primary-lane approval before implementation.*
