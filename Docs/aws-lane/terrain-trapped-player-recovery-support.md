# Trapped-Player Recovery Support (Retry)

Support document for the primary terrain-engine lane.
Covers self-rescue, co-op rescue, anti-softlock guarantees, and save safety
for players stuck in excavated pits or collapsed mine tunnels.

---

## 1. Where Players Can Become Trapped

### 1.1 Lanternvein Mine Geometry

The mine corridor is procedurally shaped by `mineCenter(z)` and `mineWidth(z)`
(`web/src/game/data/mining.ts`). Width oscillates between ≈5.2 and ≈9.2 metres.
At narrow pinch-points a collapsed seam could block both directions of travel,
trapping the player between two exhausted walls.

### 1.2 Seam Excavation Pits

Each `Seam` has a fixed `(x, z)` position and a `face` flag that controls
orientation. After a seam is fully mined (`SeamState.left === 0`) the
resulting cavity may leave the player in a depression below walkable terrain,
especially for wall-facing seams (`face: true`) in tight corridors.

### 1.3 Vein Rockfalls

`VEINS` (`web/src/game/data/mining.ts`) are one-time breakable walls tracked
by the `broken()` helper against the codex. Once broken, the geometry behind
the wall is open. If the player enters and the passage is narrow, a return
path must always remain passable.

---

## 2. Self-Rescue Tools

### 2.1 Recall Cooldown (PROPOSAL)

PROPOSAL — Add a "Recall" ability usable after the player has been stationary
for a configurable duration (e.g. 8 s). Teleports the player to the relevant
zone entrance. Inside the mine this should be `MINE_ENTRANCE` (`{ x: 111, z: 60 }`).
For overworld zones, use the zone's canonical spawn point.

### 2.2 Seam Respawn Window

`SEAM_RESPAWN_SECONDS` is 150 s. A trapped player can wait for blocking seams
to respawn and re-mine them to open a path. The UI should surface the
remaining respawn timer when the player is within `SEAM_REACH` (3 m) of a
depleted seam so the wait is transparent, not mysterious.

### 2.3 Pick Availability Check (PROPOSAL)

PROPOSAL — Before allowing the player to descend past a tier boundary
(detected via `mineTierAt(z, span)`) verify they carry a pick whose tier
meets or exceeds the next band. `pickFor(tier)` already resolves the
lowest-tier qualifying pick; use it to generate a warning prompt.

---

## 3. Co-op Rescue

Mining and veins are described as single-player (`"Single-player worlds only"`
per the module doc-comment). Co-op rescue therefore requires special handling:

### 3.1 Rescue Beacon (PROPOSAL)

PROPOSAL — When a trapped-state is detected, allow the player to emit a
rescue beacon visible on a friend's map. The friend loads the same zone and
can break blocking seams from the outside, provided their pick satisfies
`seamDamage(ore, pickTier) > 0` for the obstructing ore.

### 3.2 Shared Broken-Wall State (PROPOSAL)

PROPOSAL — Extend the `broken()` predicate so that vein break-throughs
performed by a rescuer are written to the trapped player's codex as well,
preventing the wall from re-sealing after the rescuer leaves.

---

## 4. Anti-Softlock Guarantees

| Guarantee | Mechanism | Reference |
|---|---|---|
| Always-minable exit | Every corridor section must contain ≥1 seam whose `ORES[ore].tier` ≤ player's best pick tier | `seamDamage()` returns >0 |
| Respawn escape | Depleted seams reset after `SEAM_RESPAWN_SECONDS` (150 s) | `SeamState.resetAt` |
| Vein one-way gate | `veinRefusal()` blocks entry when pick tier is insufficient; player cannot enter then become locked behind the wall | `veinRefusal(v, pickTier)` |
| Mine width floor | `mineWidth(z)` never drops below ≈5.2 m, wide enough for the player to pass any single seam | `5.2 + 2 * (…)` |
| PROPOSAL — Stuck timer | If no movement input is processed for 30 s and the player is inside the mine, offer the Recall ability immediately | — |

---

## 5. Save Safety

### 5.1 Seam-State Integrity

`SeamState` stores `left` (remaining hits) and `resetAt`. A save must
persist both atomically. If the save is interrupted mid-mine, the seam
should revert to its pre-hit state on reload, never to a phantom zero-HP
wall that blocks passage but cannot be struck.

### 5.2 Broken-Vein Idempotency

The `broken(mg, id)` check is a simple array-includes. Ensure the codex
array is deduplicated on write so that repeated saves after breaking the
same vein (e.g. `"v_hunt_den"`) do not bloat the save file or cause
lookup inconsistencies.

### 5.3 PROPOSAL — Pre-Save Position Validation

PROPOSAL — Before committing a save, verify the player's position is on
walkable terrain. If not, snap to the nearest valid coordinate along the
`mineCenter(z)` line at the player's current depth before writing.

---

## 6. Acceptance Checks

1. Player can exhaust all seams in a narrow mine section and still exit
   within `SEAM_RESPAWN_SECONDS` via Recall or by waiting for respawn.
2. `veinRefusal()` prevents entry to every `VEINS` entry when pick tier
   is below `v.tier`; confirm for each of the five defined veins.
3. Saving inside the mine at every 10-unit `z` increment and reloading
   produces a walkable position — no clip-through, no void fall.
4. `pickFor(tier)` returns a non-null result for every tier present in
   `ORES` (tiers 2–7); the prompt fires before the player passes the
   corresponding `mineTierAt` boundary.
5. Co-op rescue beacon spawns only when the stuck-timer threshold is met
   and despawns once the player moves ≥ `SEAM_REACH` metres.
6. `broken()` state survives a save-load round-trip for all five vein ids
   without duplication.
7. No softlock is reproducible after three full playthroughs of the mine
   from `MINE_ENTRANCE` to the deepest ruby lode (z ≈ 86).
