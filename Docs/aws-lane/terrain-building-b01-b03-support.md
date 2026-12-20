# Terrain–Building Integration: B01–B03 Support

> **⚠ PROPOSAL — AWS-Lane Support Material**
> This document is a design proposal prepared in the AWS support lane for the
> primary Devin terrain lane in **Veyrmarch**. It does **not** represent
> implemented code, approved design, or committed scope. All items marked
> **UNKNOWN** or **TO CONFIRM** require input from the primary lane before
> work begins.

---

## 1 Purpose

Provide the primary terrain lane with a structured proposal for how building
pieces (tickets B01 through B03) can interact with the destructible-terrain
system. The goal is to let players excavate, fill, and then place foundations
and structural pieces on modified terrain while respecting protected areas,
structural-integrity rules, material costs, and multiplayer consistency.

---

## 2 Proposed Scope

### 2.1 Snap-Point System for Building Pieces
- Each building piece exposes a set of **snap points** (edges, corners, faces).
- When a piece is moved near compatible terrain geometry or another piece, the
  client resolves the nearest valid snap and previews placement.
- Snap tolerance radius: **TO CONFIRM** (suggested 0.25 m world-space).
- Rotation granularity: **TO CONFIRM** (suggested 15-degree increments).

### 2.2 Foundations on Excavated or Filled Ground
- A foundation piece queries the terrain heightmap within its footprint.
- Placement is allowed when every sample point sits within a configurable
  **vertical tolerance** of the foundation plane (suggested ±0.5 m, **TO CONFIRM**).
- Terrain that has been excavated or filled updates the heightmap; the
  foundation check reads the post-modification heightmap, not the original.
- If the terrain beneath a placed foundation is later excavated beyond
  tolerance, a **structural-support re-check** is triggered (see §2.3).

### 2.3 Structural Support Checks
- Each placed piece carries a **support score** derived from:
  - Direct ground contact (foundation pieces).
  - Connection to other supported pieces via snap links.
  - Material strength weight — **UNKNOWN**, pending material definitions.
- When terrain changes or a connected piece is destroyed, a breadth-first
  propagation re-evaluates support scores for affected pieces.
- Pieces whose score falls below a **minimum threshold** (**TO CONFIRM**) enter
  a *crumbling* state and are destroyed after a grace period (suggested 5 s).

### 2.4 Protected-Area Exclusions
- Certain world regions (spawn zones, quest-critical structures, others
  **UNKNOWN**) are flagged as **no-build**.
- The placement validator rejects any piece whose footprint overlaps a
  protected-area volume.
- Protected-area definitions are server-authoritative; the client caches them
  for preview purposes only.

### 2.5 Material Costs from Mined Resources
- Placing a building piece deducts resources from the player inventory.
- Cost table per piece type: **UNKNOWN** — to be defined by game-design lane.
- Resources are expected to originate from the mining / terrain-destruction
  loop (stone, timber, ore — exact resource IDs **UNKNOWN**).
- Server validates inventory before committing placement.

### 2.6 Persistence and Multiplayer Sync
- Placed pieces are stored server-side (database schema **UNKNOWN**).
- Placement and destruction events are broadcast to all clients in the
  relevant area-of-interest region.
- Conflict resolution: server-authoritative; optimistic client placement is
  rolled back on rejection.
- Chunk-based loading: building pieces load with their parent terrain chunk.
  Chunk size and streaming strategy: **TO CONFIRM** with terrain lane.

---

## 3 Dependencies and Ordering

| Order | Dependency | Owner | Status |
|-------|-----------|-------|--------|
| 1 | Destructible-terrain heightmap read API | Primary terrain lane | **UNKNOWN** |
| 2 | Protected-area volume definitions | World-design lane | **UNKNOWN** |
| 3 | Resource / inventory deduction API | Backend services lane | **UNKNOWN** |
| 4 | Multiplayer area-of-interest broadcast | Networking lane | **UNKNOWN** |
| 5 | Material strength and cost tables | Game-design lane | **UNKNOWN** |

B01 (snap + foundation) should be completable once dependency 1 is available.
B02 (structural support) additionally needs dependency 5.
B03 (protected areas, persistence, sync) needs dependencies 2–4.

---

## 4 Acceptance Criteria

1. A player can excavate terrain, place a foundation, and snap wall pieces to
   it without visual gaps larger than **TO CONFIRM** threshold.
2. Removing terrain beneath a foundation triggers structural collapse within
   the defined grace period.
3. Placement inside a protected area is rejected with player-facing feedback.
4. Material costs are deducted atomically; insufficient resources prevent
   placement.
5. A second player in the same region sees the placed structure within
   **TO CONFIRM** latency target (suggested ≤ 500 ms).
6. Structures persist across server restarts with no data loss.

---

## 5 Test Plan

### 5.1 Desktop
- Place 50 connected pieces on modified terrain; confirm no snap misalignment.
- Destroy terrain under a 10-piece tower; verify cascading collapse completes.
- Attempt placement in every known protected area; expect rejection each time.

### 5.2 Mobile (Browser)
- Repeat desktop cases on a mid-range reference device (**TO CONFIRM** model).
- Touch-drag placement must register snap within 0.3 s interaction latency.

### 5.3 Performance Budgets (Measurable Targets)
| Metric | Target | Measurement Method |
|--------|--------|--------------------|
| Snap-point resolution | ≤ 4 ms per frame | Client-side profiler timer |
| Structural propagation (100 pieces) | ≤ 16 ms total | Server-side timer log |
| Placement round-trip (client → server → broadcast) | ≤ 500 ms p95 | Network trace |
| Additional memory per 100 placed pieces | ≤ 2 MB client-side | Heap snapshot delta |
| Frame-rate impact with 200 pieces on screen | ≤ 5 % drop from baseline | Automated benchmark scene |

All budgets are proposals; final values **TO CONFIRM** with the primary lane.

---

## 6 Risks and Open Questions

1. **Heightmap resolution** — If terrain chunks use a coarse heightmap, small
   foundations may read inaccurate ground levels. What is the samples-per-metre
   resolution? **UNKNOWN.**
2. **Floating-point drift** — Snap accumulation over many pieces may cause
   visible seams. Mitigation: quantise positions to grid. Grid size **TO CONFIRM**.
3. **Grief potential** — Players could wall off areas. Does the design lane
   want decay timers or claim limits? **UNKNOWN.**
4. **Undo / dismantle flow** — Can players reclaim partial materials? Rules
   **UNKNOWN**.
5. **Mobile GPU budget** — Structural-collapse particle effects may exceed
   mobile fill-rate. Needs profiling on reference device.

---

## 7 Transfer Notes

- This document is authored in the AWS support lane and should be reviewed by
  the primary Devin terrain lane before any implementation begins.
- No game code has been modified; no file paths, APIs, or ticket IDs beyond
  the B01–B03 topic scope are assumed.
- All **UNKNOWN** and **TO CONFIRM** tags are intentional — they mark items
  that require authoritative input from the owning lane or design authority.
- Once reviewed, this file can be moved or renamed to match the primary lane's
  documentation conventions.
