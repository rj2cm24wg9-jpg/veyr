<!-- PROPOSAL -->
# Mining Onboarding — First-Excavation Tutorial Beats

Support doc for the terrain-first programme.
Grounded in `web/src/game/data/mining.ts`; no game-code edits.

---

## Context

Mining is single-player only (see module header comment in `mining.ts`).
A new player's first encounter with mining happens in the **"over"** zone,
where the lowest-tier seams (`stone` tier 2, `copper` tier 2) are placed
(ref: `SEAMS` — `seamField("over", "stone", …)` and `seamField("over", "copper", …)`).

---

## Tutorial Beat Sequence

### Beat 1 — Discover a Seam

- Guide the player toward the quarry area near the `MINE_ENTRANCE`
  (`{ x: 111, z: 60 }` in `mining.ts`).
- The nearest overworld stone seams sit around x ≈ −23…78, z ≈ 22…47
  (first `seamField("over", "stone", …)` entries).
- **Goal:** Player walks within `SEAM_REACH` (3 m) of a seam and the
  seam highlight becomes visible.

### Beat 2 — Equip the Right Tool

- Stone ore requires **tier ≥ 2** (`ORES.stone.tier`).
- `seamDamage(ore, pickTier)` returns 0 when `pickTier < ORES[ore].tier`,
  so swinging a bare hand or a tier-1 tool does nothing.
- `pickFor(tier)` resolves the lowest-tier, non-soulbound pick the player
  can craft or buy for a given ore tier.
- **Prompt:** "You need at least a Stone Pick (tier 2) to break this."
  Mirror the phrasing style of `veinRefusal` messages.

### Beat 3 — Strike the Seam

- Each seam requires `ORES[ore].hits` strikes to deplete
  (stone = 3 hits, copper = 4 hits).
- Damage per strike is `seamDamage(ore, pickTier)`:
  `Math.min(2, 1 + pickTier - ORES[ore].tier)`.
  A tier-2 pick vs tier-2 ore deals 1 damage/hit → 3 swings for stone.
- **Feedback each hit:** show remaining hits decreasing; play rock-chip
  particle (terrain lane responsibility).

### Beat 4 — Collect the Yield

- On depletion, `seamDrops(ore, pickTier)` returns loot:
  - Stone → `[["mat_stone", 3]]` (yield 3, no bonus stone).
  - Copper → `[["mat_copper", 3], ["mat_stone", 1]]` (yield 3 + 1 stone).
- **Prompt:** "You mined 3 × Stone." Show item pop-up.

### Beat 5 — Respawn / Seal Rules

- Depleted seams reset after `SEAM_RESPAWN_SECONDS` (150 s / 2.5 min).
  State tracked per-seam as `SeamState { left, resetAt }`.
- **Vein walls** (type `Vein`) are one-time breaks; once opened they are
  recorded in the codex via `broken(mg, id)` and never respawn.
- First vein the player can reach: `v_over_quarry` (tier 2, zone "over"),
  which needs "a Stone Pick" and drops
  `[["mat_copper", 5], ["mat_coal", 3], ["coin_crown", 30]]`.
- **Prompt on respawn:** "The seam has reformed. You can mine it again."
- **Prompt on vein break:** Display `Vein.text` string from data.

---

## Ore Colour Reference (for terrain VFX)

| Ore    | Colour hex | Tier |
|--------|-----------|------|
| stone  | 0xc6bdb1  | 2    |
| copper | 0x56c79a  | 2    |
| tin    | 0xc9cfd4  | 2    |
| coal   | 0x818498  | 3    |

(Full table in `ORES` constant.)

---

## Acceptance Checks

1. **Seam visibility** — Approaching within `SEAM_REACH` (3) of any
   `"over"` stone seam highlights the deposit on terrain.
2. **Tool gate** — Swinging with no pick or a pick below the ore's
   `ORES[ore].tier` produces zero damage and shows a refusal prompt.
3. **Hit count** — Stone seam depletes in exactly `ceil(hits / damage)`
   swings (3 hits ÷ 1 dmg = 3 swings with a tier-2 pick).
4. **Drop correctness** — Loot matches `seamDrops` output for the
   ore + pick tier combination.
5. **Respawn timer** — Seam reappears after 150 s (`SEAM_RESPAWN_SECONDS`);
   `SeamState.left` resets to `ORES[ore].hits`.
6. **Vein permanence** — Breaking `v_over_quarry` records the id in the
   codex (`broken(mg, "v_over_quarry")` returns true); wall stays open
   across reload.
7. **Vein refusal** — Attempting a vein with an under-tier pick shows the
   `veinRefusal` message text, not a silent failure.
8. **No multiplayer leak** — Tutorial beats and broken-wall state are
   local/single-player only (per module doc comment).

---

## Key Symbols (all in `web/src/game/data/mining.ts`)

`ORES`, `Ore`, `Seam`, `SEAMS`, `SEAM_RESPAWN_SECONDS`, `SEAM_REACH`,
`seamDamage`, `seamDrops`, `pickFor`, `SeamState`, `Vein`, `VEINS`,
`broken`, `veinRefusal`, `MINE_ENTRANCE`, `zoneBand`, `Band`.
