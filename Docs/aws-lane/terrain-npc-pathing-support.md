# NPC & Creature Pathing over Player-Modified Terrain

Support document for the primary (terrain) lane.
Grounded in `web/src/game/world/mining.ts`.

---

## 1. Context: How Mining Modifies the Walkable Surface

`seamNodes()` in `web/src/game/world/mining.ts` places instanced rock
geometry on the terrain using the `ground(x, z)` height callback. Each
`SeamNode` stores world-space `x, y, z` derived from `ZONES[zone].ox + s.x`,
`s.z`, and the `ground()` return value (lines ~50-51). When a seam is
depleted (`showDamage(0)`), the instance transform collapses to a flat
rubble state (`scale.y` drops to `0.32`, position `y` shifts to
`y + 0.08`). Collision circles registered via `col?.circle(x, z, radius,
() => shown > 0)` become passable once `shown <= 0`.

This means every successful excavation **changes both visual geometry and
collision state**, which directly affects any NPC navigation mesh or grid
built on top of the terrain.

---

## 2. Nav Invalidation on Excavation

### Current collision surface

`Colliders.circle()` is called per seam with a radius of `1.35` (face
rocks) or `1.0` (loose rocks). The predicate `() => shown > 0` already
gates collision dynamically.

### PROPOSAL — Dirty-rect nav invalidation

When `showDamage()` transitions a seam from intact to depleted (or vice
versa on respawn), emit a lightweight invalidation event scoped to the
seam's `(x, z)` and the collision radius used in `col?.circle()`. The
pathing system marks only the affected nav cell(s) dirty rather than
rebuilding the full zone graph.

### PROPOSAL — Zone-scoped nav partitions

Since `seamNodes()` already filters seams by `ZoneId` (`SEAMS.filter(s =>
s.zone === zone)`), nav data should be partitioned per zone so that an
excavation in one zone never forces a re-query in another.

---

## 3. Stuck Detection & Recovery

### Stuck risk areas

- Seams that respawn while an NPC stands inside the collision circle.
- Narrow corridors between adjacent face-rock instances (radius `1.35`
  each; two neighbours can leave < 1 unit gap).
- Mine-zone seams use a fixed rotation offset (`0.18 * i`) producing
  tighter packing than open-world zones (`i * 2.399`).

### PROPOSAL — Per-tick stuck detection

Each NPC records its position every N frames. If displacement over the
window is below a threshold **and** the NPC's target is reachable on the
nav graph, trigger recovery. Recovery priority:

1. Back-step along the last valid path segment.
2. Warp to the nearest nav node outside all `col.circle` radii.
3. If inside a seam collision circle whose predicate now returns true
   (rock respawned), teleport to the closest clear point.

---

## 4. Protected Routes

### PROPOSAL — Seam-aware keep-out margins

For each `SeamNode`, define a keep-out annulus = collision radius + a
configurable NPC clearance margin. Path queries prefer edges that avoid
these annuli so NPCs do not path through rocks that may respawn.

### PROPOSAL — Tier-gated route weighting

`SeamNode.tier` (sourced from `ORES[s.ore].tier` via `data.tier`) can
weight nearby nav edges higher for low-level NPCs, discouraging them from
wandering into high-tier mining areas.

---

## 5. Performance Budget

| Metric | Budget | Rationale |
|---|---|---|
| Nav invalidation per excavation | ≤ 0.3 ms | One seam affects ≤ 2 nav cells |
| Path query (single NPC, same zone) | ≤ 0.5 ms | A* over zone-local graph |
| Stuck-detection overhead (all NPCs) | ≤ 0.2 ms / frame | Simple ring-buffer check |
| Peak nav memory per zone | ≤ 64 KB | Grid at 1-unit resolution |

### PROPOSAL — Instance-count awareness

`seamNodes()` creates one `InstancedMesh` per face flag per zone. The NPC
pathing layer should cache the instance count (`seams.length`) at init and
avoid per-frame iteration over seam arrays; instead listen only for
invalidation events described in §2.

---

## 6. Acceptance Checks

| # | Check | Pass criteria |
|---|---|---|
| 1 | Excavate any seam; nearby NPC re-routes within 1 s | Path avoids old collision circle |
| 2 | Seam respawns under idle NPC | NPC displaced to valid nav point, no visual pop |
| 3 | Two adjacent face-rocks (r = 1.35) depleted | NPC paths through gap without stuck flag |
| 4 | 20 seams depleted in < 5 s (stress) | Total nav rebuild time ≤ 6 ms cumulative |
| 5 | NPC crosses zone boundary during excavation | No nav query touches non-local zone partition |
| 6 | Mine-zone tight packing (`rotation = 0.18 * i`) | No stuck events during 5-min soak test |
| 7 | Frame budget met with 30 NPCs active | Pathing overhead ≤ 1 ms / frame total |

---

## 7. Open Questions for Primary Lane

1. Will `ground(x, z)` ever change elevation after excavation (terrain
   deformation), or only the instanced seam geometry collapses?
2. Should `Colliders.circle` expose an on-change callback, or should the
   pathing layer poll the predicate?
3. Is seam respawn timing deterministic enough to pre-schedule nav
   restoration, or must it be event-driven?

---

*All items marked PROPOSAL require primary-lane review before implementation.*
