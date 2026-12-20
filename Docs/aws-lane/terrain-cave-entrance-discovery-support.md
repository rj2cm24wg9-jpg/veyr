# Cave Entrance Discovery Support

Support document for the primary terrain lane.
Grounded in `web/src/game/data/mining.ts`. All proposals marked **PROPOSAL**.

---

## 1. Existing Entry Point — The Lanternvein Mine

The codebase defines a single explicit cave entrance:

```ts
export const MINE_ENTRANCE = { x: 111, z: 60 };          // mining.ts
```

The mine interior is shaped procedurally by two helpers that the terrain
engine already consumes:

| Symbol | Purpose |
|---|---|
| `mineCenter(z)` | Sinusoidal centre-line offset at depth `z` |
| `mineWidth(z)` | Passage half-width at depth `z` (range ≈ 5.2 – 9.2 m) |

Seams placed via the `lode()` helper sit along the walls at
`mineCenter(z) ± (mineWidth(z) - 1.65)`, so the walkable corridor is
already well-defined for collision/visibility purposes.

## 2. Natural Discovery vs Player-Dug Entry

### 2a. Natural (pre-placed) entrances

`MINE_ENTRANCE` is the only natural entrance today. The `VEINS` array
contains five `Vein` finds across zones (`over`, `kingdom`, `hunt`,
`mire`, `waste`). Each vein is a sealed rockfall the player breaks open
with a sufficiently tiered pick — these are *not* traversable cave
entrances but single-room pockets.

**PROPOSAL — Natural entrance registry.**
Add a lightweight `CaveEntrance` type (zone, position, facing, minimum
discovery condition) so the terrain lane can iterate all entrances the
same way it iterates `SEAMS` or `VEINS`. The primary lane would own the
type; this lane only needs to consume it for mesh/portal placement.

### 2b. Player-dug entry

`veinRefusal()` already gates wall-breaking behind pick tier:

```ts
export function veinRefusal(v: Vein, pickTier: number): string | null
```

**PROPOSAL — Dig-through flag on Vein.**
A boolean `passable` field on `Vein` (default `false`) would let the
terrain lane distinguish loot pockets from dig-through passages without
a second lookup table.

## 3. Signalling — How the Player Knows an Entrance Exists

### Visual signals the terrain lane can provide

| Signal | Grounding |
|---|---|
| Ore-colour tinting on rock face | `ORES[ore].color` per seam — e.g. `0x56c79a` for copper |
| Seam face orientation | `face` boolean on `Seam` already marks wall-facing nodes |
| Vein tier colouring | Tier value on each `Vein` maps to the same palette via `ORES` |

**PROPOSAL — Ambient particle / light leak.**
Where `mineWidth(z)` exceeds a threshold near `MINE_ENTRANCE.z`, emit a
faint light or dust-mote particle to draw the eye. No new data needed;
the terrain lane can sample `mineWidth` at the entrance coordinate.

### Audio signals (terrain-lane owned)

**PROPOSAL — Echo cue.**
Play a reverb/echo audio cue when the player is within `SEAM_REACH`
(currently `3` metres) of `MINE_ENTRANCE` or any future `CaveEntrance`.

## 4. Map / Journal Hints

`broken()` tracks which veins the player has opened:

```ts
export const broken = (mg: string[] | undefined, id: string) => !!mg?.includes(id);
```

`zoneBand()` returns the ore tier range for a zone, usable as a journal
summary ("Copper to Iron in the Kingdom").

**PROPOSAL — Map icons.**
Expose per-zone entrance/vein discovery state to the map layer:

* Unopened vein → pickaxe silhouette icon, tinted by `ORES[ore].color`.
* Opened vein (`broken()` true) → open-cave icon.
* `MINE_ENTRANCE` → permanent mine icon once the player enters
  `SEAM_REACH` range.

**PROPOSAL — Journal ore-band hint.**
When the player first mines in a zone, write a journal line derived from
`zoneBand(zone)` — e.g. "Ore here runs from tier {lo} to tier {hi}."
This tells the player which pick upgrades to pursue without spoiling
exact locations.

## 5. Anti-Softlock Exits

The mine is a single linear corridor (depth increases along `z`). A
player who runs out of torch or health could become stuck.

**PROPOSAL — Guaranteed retreat path.**
Because `mineWidth(z)` never drops below `5.2`, the corridor is always
wide enough to walk. The terrain lane should ensure no spawned obstacle
fully blocks the width. Validate at load: for every integer `z` in the
mine range, assert `mineWidth(z) >= 4.0` after obstacle placement.

**PROPOSAL — Emergency exit interaction.**
If the player's pick tier is below the `mineTierAt(z)` value for their
current depth, offer a "Retreat to entrance" interaction that teleports
to `MINE_ENTRANCE`. Gate it behind a short channel time, not a resource,
so it is always available.

**PROPOSAL — Vein pocket auto-exit.**
Vein pockets (`VEINS`) are not corridors. After looting, auto-return the
player to the approach side. The `broken()` flag persists, so re-entry
is free.

## 6. Acceptance Checks

| # | Check | Pass condition |
|---|---|---|
| 1 | `MINE_ENTRANCE` reachable | Player can walk to `(111, 60)` and enter the mine mesh without a pick |
| 2 | Vein gating | `veinRefusal()` returns non-null for every `Vein` when `pickTier < v.tier` |
| 3 | Vein opening | `broken(mg, v.id)` returns `true` after interaction with adequate pick |
| 4 | Seam respawn | Mined seam reappears after `SEAM_RESPAWN_SECONDS` (150 s) |
| 5 | Corridor width | `mineWidth(z) >= 4.0` for all `z` in active mine range post-obstacle |
| 6 | Retreat available | Emergency exit offered when `mineTierAt(playerZ)` exceeds equipped pick tier |
| 7 | Map icon state | Icons update when `broken()` state changes for each `Vein.id` |
| 8 | Journal hint | `zoneBand(zone)` produces non-null `Band` for every zone containing seams |

---

*End of support document. All proposals are for the primary lane to
accept, reject, or modify. No game code has been changed.*
