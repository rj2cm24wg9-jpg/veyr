# W11–W12 Underground Building & Prospecting Support

> **PROPOSAL — AWS-Lane Support Material**
> This document is a design proposal for the AWS support lane feeding into the
> primary Devin terrain lane in Veyrmarch. It does **not** represent implemented
> code or approved design. All items marked **UNKNOWN** or **TO CONFIRM** require
> resolution with the primary lane owner before work begins.

---

## 1. Purpose

Provide the design rationale, constraints, and acceptance criteria for two
related terrain features:

| Wave | Feature | Summary |
|------|---------|---------|
| W11 | Underground base placement | Rules governing where and how players may place structures below the surface layer. |
| W12 | Prospecting feedback | Tools and UI feedback that help players locate ore veins underground without revealing exact positions. |

Both features must balance against existing surface-mining flows so that
underground play is rewarding but not strictly dominant.

---

## 2. Proposed Scope

### 2.1 Underground Base Placement (W11)

- **Depth tiers.** Three discrete depth tiers (Shallow, Mid, Deep). Tier
  boundaries are **TO CONFIRM** with the terrain chunk system in the primary
  lane.
- **Placement rules.**
  - A valid placement cell must be fully enclosed rock on at least four of six
    faces (top may be open for shaft access; one lateral face may adjoin a
    corridor).
  - Minimum 2-cell clearance from any active vein to prevent trivial
    strip-mine-to-base loops.
- **Ventilation constraint.** Every occupied underground room must trace an
  unobstructed air path of ≤ **TO CONFIRM** cells back to the surface or to a
  ventilation shaft structure. Rooms that lose ventilation apply a stacking
  "Stale Air" debuff (reduced stamina regen, capped at **UNKNOWN** %).
- **Lighting constraint.** Underground cells default to zero visibility.
  Players must place torch or lantern objects; each has a defined radius
  (**TO CONFIRM** cells). Unlit rooms prevent building placement and impose a
  combat accuracy penalty of **UNKNOWN** %.

### 2.2 Prospecting Tools & Feedback (W12)

- **Dowsing pick.** Craftable tool; on use, returns a directional hint
  ("warmth" intensity 1–5) toward the nearest vein within a **TO CONFIRM**
  cell radius. Does **not** reveal vein type or exact distance.
- **Core sample.** Consumable item; reveals the vein type present in a 3×3
  column beneath the player but not the vein's full extent.
- **Feedback UI.** Subtle screen-edge glow (colour-coded by vein rarity)
  replaces any numeric readout. Mobile: haptic pulse pattern instead of glow
  (**TO CONFIRM** with mobile UX guidelines).
- **Noise system.** Prospecting actions emit an audible "ping" radius that may
  attract underground hostiles. Radius scales with tool tier.

### 2.3 Balance Against Surface Mining

- Surface veins yield common ores at 1× rate (baseline).
- Shallow underground veins yield common + uncommon at 1.1× rate.
- Deep veins yield uncommon + rare at 1.3× rate but require ventilation,
  lighting, and hostile-encounter upkeep costs.
- Exact multipliers are **TO CONFIRM** after playtest.

---

## 3. Dependencies & Ordering

| # | Dependency | Owner | Status |
|---|-----------|-------|--------|
| 1 | Terrain chunk depth-tier definitions | Primary lane | **UNKNOWN** |
| 2 | Hostile-spawn hooks for underground biomes | Primary lane | **UNKNOWN** |
| 3 | Inventory / crafting slot for prospecting tools | **UNKNOWN** | **UNKNOWN** |
| 4 | W11 must land before W12 (prospecting assumes underground cells exist) | — | Proposed |

---

## 4. Acceptance Criteria

1. A player can place a valid underground room that satisfies all six-face and
   clearance rules; invalid placements are rejected with a descriptive message.
2. Ventilation paths are recalculated when any shaft or corridor cell is
   destroyed; "Stale Air" applies within one game tick.
3. Dowsing pick returns a directional hint without exposing coordinates or vein
   boundaries in client-sent data.
4. Core sample reveals only the 3×3 column; surrounding cells remain fog-of-war.
5. No prospecting action sends exact vein position to the client (anti-cheat).
6. Deep-vein yield advantage does not exceed surface yield by more than the
   agreed multiplier after accounting for upkeep.

---

## 5. Test Plan

### 5.1 Functional (Desktop & Mobile)

- Place rooms at each depth tier; verify constraint checks.
- Break a ventilation shaft mid-chain; confirm debuff propagation.
- Use dowsing pick at varying distances; confirm hint accuracy without data leak.
- Use core sample on boundary of two vein types; confirm correct column report.

### 5.2 Performance Budgets (Measurable Targets)

| Metric | Target | Method |
|--------|--------|--------|
| Ventilation recalc (worst case 200-cell chain) | ≤ 16 ms | Automated benchmark; **TO CONFIRM** tooling |
| Prospecting hint server round-trip | ≤ 150 ms p95 | Load-test at **UNKNOWN** concurrent users |
| Underground chunk render (mobile, mid-tier device) | ≤ 33 ms frame budget (30 fps) | On-device profiling; device list **TO CONFIRM** |
| Client memory delta when entering underground | ≤ 20 MB | Heap snapshot before/after |

---

## 6. Risks & Open Questions for Primary Lane

1. **Depth-tier data model.** Does the current chunk format support a Z-axis
   depth index, or does it need extension? — **UNKNOWN**
2. **Lighting engine.** Is there an existing dynamic light system we can reuse,
   or must W11 introduce one? — **UNKNOWN**
3. **Anti-cheat surface.** Prospecting hints must be computed server-side. What
   is the current server authority model for terrain queries? — **TO CONFIRM**
4. **Art assets.** Underground tileset and prospecting tool icons are not yet
   scoped. — **UNKNOWN**
5. **Mobile haptics.** Not all devices support fine-grained haptic patterns;
   fallback UX needed. — **TO CONFIRM**

---

## 7. Transfer Notes

- This document is authored in the AWS support lane and must be reviewed by the
  primary Devin terrain lane owner before any implementation begins.
- All **UNKNOWN** and **TO CONFIRM** tags should be resolved and committed back
  to this file as decisions are made.
- No code changes accompany this proposal. Implementation tickets should be
  created in the primary lane's backlog after approval.
- Ticket IDs, file paths, and API surface details are intentionally omitted
  until the primary lane confirms its conventions.
