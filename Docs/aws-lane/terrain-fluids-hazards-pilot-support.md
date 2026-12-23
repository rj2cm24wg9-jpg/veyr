# Terrain Fluids & Hazards Pilot — Support Document

**Status:** PROPOSAL
**Author:** Support lane (AWS)
**Consumer:** Devin (primary implementer)
**Game:** Veyrmarch — dark-medieval browser RPG, terrain-first queue

---

## 1. Purpose

Define the pilot scope for fluid and hazard systems that activate when
players excavate terrain. Water, lava, and gas pockets should feel
dangerous and unpredictable in a way that reinforces the dark-medieval
tone. This document captures requirements, constraints, and open
questions so Devin can build against a stable target without designing
the core terrain engine.

---

## 2. Scope

### In Scope

- **Three fluid/hazard types for pilot:**
  - *Water* — fills connected open tiles; slows movement; can drown.
  - *Lava* — fills like water but damages on contact; ignites flammables.
  - *Gas pocket* — expands into open air tiles; damages over time; ignitable.
- **Pocket placement** — hidden pockets embedded in terrain data at
  map-gen time; revealed only when an adjacent tile is excavated.
- **Flooding simulation** — simple BFS fill each game tick; fluid
  level per tile (0–4 quarter-steps); flows downhill, pools on flat.
- **Collapse trigger** — excavating a load-bearing tile adjacent to
  fluid may cause a 1-tile-radius cave-in, releasing fluid faster.
- **Hazard telegraphing** — visual/audio cues one tile away from a
  hidden pocket (e.g., seeping particles, hissing audio tag) so the
  player can react.
- **Performance budget** — fluid sim must stay under 2 ms per tick on
  a mid-range browser (see §5).
- **Save implications** — fluid state must serialise; flag fields for
  Devin to integrate with existing save format.
- **Multiplayer implications** — flag authoritative-sim requirements;
  do not implement netcode, just mark integration points.

### Out of Scope

- Core terrain engine changes (Devin owns).
- Full multiplayer netcode.
- Additional hazard types beyond the three above.
- Terrain destruction art/VFX pipeline (art lane).
- Sound asset creation (audio lane).

---

## 3. Acceptance Checks

| # | Check | Pass criteria |
|---|-------|---------------|
| 1 | Water pocket excavated | BFS flood fills connected open tiles over successive ticks; water level visually rises in quarter-steps. |
| 2 | Lava pocket excavated | Same fill behaviour as water; any entity in a lava tile takes damage each tick; adjacent flammable tiles ignite. |
| 3 | Gas pocket excavated | Gas expands into air tiles (not through solid); entity in gas tile takes DOT; ignition source causes 3×3 explosion then gas is consumed. |
| 4 | Collapse | Removing a flagged load-bearing tile triggers 1-radius cave-in; rubble tiles created; fluid behind wall released. |
| 5 | Telegraphing | Player within 1 tile of hidden pocket sees particle hint and receives an audio-tag event (even if no sound asset yet). |
| 6 | Perf budget | Fluid tick ≤ 2 ms for up to 200 active fluid tiles measured via `performance.now()` in Chrome stable. |
| 7 | Save round-trip | Save, reload, fluid state identical (tile levels, pocket hidden/revealed flags, active DOTs). |
| 8 | MP flags | Code comments or stub hooks mark every point where an authoritative server would need to own state. |

---

## 4. Data Shapes (Suggested)

```text
FluidTile {
  type:    "water" | "lava" | "gas"
  level:   0–4          // quarter-step fill
  source:  bool         // infinite-source pocket
  ignited: bool         // gas only
}

HazardPocket {
  id:       uint
  type:     "water" | "lava" | "gas"
  origin:   [x, y]
  revealed: bool
  volume:   uint        // total quarter-steps to emit
}
```

Devin should adapt these to whatever ECS or component layout the
terrain engine already uses.

---

## 5. Performance Constraints

- Fluid BFS capped at **200 active fluid tiles** before throttling;
  excess tiles convert to static (no further flow).
- Tick budget: **≤ 2 ms** measured end-to-end for the fluid subsystem.
- Gas expansion re-evaluated only every **4th tick** to save cost.
- All timings logged behind a `DEBUG_FLUIDS` flag for profiling.

---

## 6. Risks

| Risk | Likelihood | Impact | Mitigation |
|------|-----------|--------|------------|
| Fluid BFS blows tick budget on large caverns | Medium | High | Hard cap at 200 active tiles; convert overflow to static. |
| Pocket placement feels unfair (instant death) | Medium | High | Telegraphing cues mandatory; pockets never placed within 2 tiles of spawn. |
| Save format migration breaks existing saves | Low | High | Fluid fields added as optional/nullable; loader defaults missing fields to empty. |
| Gas ignition chain reaction cascades perf | Low | Medium | Explosion radius fixed at 3×3; chain ignitions queued, max 3 per tick. |
| MP desync on fluid state | High | Medium | Out of scope for pilot; flag all mutable fluid state for future authority. |

---

## 7. Handoff Notes for Devin

1. **Start with water only.** Get BFS fill, quarter-step levels, and
   save round-trip working before adding lava/gas.
2. **Telegraphing hooks** can emit a generic event; art/audio lanes
   will attach assets later.
3. **Collapse** depends on a `loadBearing` flag on terrain tiles — if
   that flag doesn't exist yet, add it to map-gen and mark it as a
   support-lane addition.
4. **MP stubs** — wrap every fluid mutation in a function that can
   later be replaced with a server-authoritative call. Comment each
   with `// MP-AUTH: <reason>`.
5. **Testing** — write at least one automated test per acceptance
   check above; browser-based test runner is fine.
6. Questions or scope-change requests → route back to support lane
   before implementing.

---

*End of document.*
