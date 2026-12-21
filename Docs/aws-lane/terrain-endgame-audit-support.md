# Terrain Programme — Endgame & Final Audit Support Spec

> **⚠️ PROPOSAL — NOT IMPLEMENTED**
> This document is a support proposal only. It contains no game code and no
> implementation authority. Devin owns the terrain engine implementation;
> this spec exists as secondary audit support for the main supervision lane.

---

## 1. Purpose

Veyrmarch is a dark-medieval browser action RPG built terrain-first. As the
terrain programme approaches completion, every subsystem must pass a final
audit before the queue can be closed. This document defines the completion
audit checklist, acceptance criteria, performance budgets, and open risks
across the five auditable domains:

1. Excavation (voxel/heightmap removal & deformation)
2. Caves (procedural underground generation)
3. Building (player-placed & world-authored structures on terrain)
4. Multiplayer Sync (authoritative terrain state replication)
5. Performance Budgets (frame-time, memory, network bandwidth)

---

## 2. Scope & Boundaries

| In scope | Out of scope |
|---|---|
| Audit checklists for terrain subsystems | Gameplay, combat, UI, loot |
| Acceptance criteria per domain | Shader authoring or art asset review |
| Performance budget targets | Non-terrain networking (chat, inventory) |
| Risk register & open questions | Any direct engine code changes |

This document **does not** grant authority to merge code or override Devin's
implementation decisions. All items flagged here require Devin or main
supervision sign-off before they are considered resolved.

---

## 3. Completion Audit Checklist

### 3.1 Excavation

| # | Item | Pass criteria | Audited? |
|---|---|---|---|
| E-1 | Heightmap deformation produces no NaN/Inf values | Zero NaN samples after 1000 random digs | ☐ |
| E-2 | Excavation respects world-boundary clamp | No vertex displaced outside chunk AABB | ☐ |
| E-3 | Undo/refill restores original heightmap ±0.01 | Diff norm < 0.01 per vertex | ☐ |
| E-4 | Edge-of-chunk digs stitch correctly with neighbours | No visible seam at chunk borders | ☐ |
| E-5 | Collision mesh updates within 1 frame of visual mesh | Physics raycast matches rendered surface | ☐ |

### 3.2 Caves

| # | Item | Pass criteria | Audited? |
|---|---|---|---|
| C-1 | Cave generation seed is deterministic | Same seed → identical geometry across runs | ☐ |
| C-2 | No orphaned cave pockets (unreachable voids) | Flood-fill from any entrance reaches all cave voxels | ☐ |
| C-3 | Cave ceilings never clip through surface terrain | Min 2 m vertical clearance below surface mesh | ☐ |
| C-4 | LOD transitions hide cave interiors at distance | Cave tris culled beyond LOD-2 threshold | ☐ |
| C-5 | Lighting probes placed at cave entrances | Probe count ≥ 1 per entrance portal | ☐ |

### 3.3 Building

| # | Item | Pass criteria | Audited? |
|---|---|---|---|
| B-1 | Structures snap to terrain normal within 5° | Placement quaternion error < 5° from surface normal | ☐ |
| B-2 | Foundation penetration ≤ 0.25 m into terrain | Lowest vertex no more than 0.25 m below surface | ☐ |
| B-3 | Destruction propagates to terrain (crater/scorch) | Terrain deformation event fires on structure destroy | ☐ |
| B-4 | Overlapping placement blocked | Intersection test rejects >10 % volume overlap | ☐ |
| B-5 | Serialisation round-trips without data loss | Save → load diff is zero bytes | ☐ |

### 3.4 Multiplayer Sync

| # | Item | Pass criteria | Audited? |
|---|---|---|---|
| M-1 | Terrain mutations are server-authoritative | Client-only mutation rejected within 1 server tick | ☐ |
| M-2 | Late-join clients receive full terrain state | Joining client converges to host state within 3 s | ☐ |
| M-3 | Conflict resolution uses last-writer-wins + version | No permanent desync after simultaneous edits | ☐ |
| M-4 | Delta compression for terrain chunks | Patch size ≤ 20 % of full chunk payload | ☐ |
| M-5 | Rollback on invalid mutation | Server reverts and notifies client within 2 ticks | ☐ |

### 3.5 Performance Budgets

| Metric | Budget | Measurement method |
|---|---|---|
| Terrain frame-time (CPU) | ≤ 4 ms @ 60 fps | Profiler marker `Terrain.Update` |
| Terrain frame-time (GPU) | ≤ 3 ms @ 60 fps | GPU timestamp queries |
| Terrain memory (resident) | ≤ 256 MB for 9-chunk neighbourhood | Process RSS delta |
| Chunk stream-in latency | ≤ 150 ms from request to renderable | Async load timer |
| Network bandwidth (terrain) | ≤ 32 KB/s per client steady-state | Packet capture average over 60 s |
| Excavation spike | ≤ 2 ms single-dig worst case | Profiler marker `Excavation.Apply` |

---

## 4. Acceptance Criteria (Programme-Level)

The terrain programme may be marked **COMPLETE** when:

1. Every row in §3.1–§3.4 is checked **Audited? ☑** by Devin or main supervision.
2. All performance budgets in §3.5 are met on the minimum-spec target browser
   (Chromium 120+, integrated GPU, 8 GB RAM).
3. No P0 or P1 bugs remain open against terrain subsystems.
4. Devin has signed off that no further structural changes are planned.
5. A final integration smoke test passes: spawn → excavate → enter cave →
   place building → second player joins and observes all mutations.

---

## 5. Risk Register

| ID | Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|---|
| R-1 | Cave generation interacts badly with excavation (double-void) | Medium | High | Add void-overlap guard; audit item C-3 covers surface case |
| R-2 | Multiplayer delta compression exceeds bandwidth budget under heavy edits | Medium | Medium | Throttle mutation rate server-side; degrade to full-chunk send |
| R-3 | Building snap fails on steep slopes (>60°) | Low | Medium | Clamp placement to max slope; surface normal pre-check |
| R-4 | Late performance regression after audit sign-off | Medium | High | CI perf gate on every merge to terrain modules |
| R-5 | Chunk stitching seams reappear after LOD changes | Low | High | Regression test with screenshot diff per LOD level |

---

## 6. Open Questions for Devin / Main Supervision

1. **Cave connectivity guarantee** — Should C-2 enforce a single connected
   component, or are isolated sealed chambers acceptable if intentionally
   authored?
2. **Excavation depth limit** — Is there a design-mandated maximum dig depth,
   or should the system allow digging until cave ceilings are breached?
3. **Building on deformed terrain** — After excavation, should building
   placement use the original or deformed heightmap for snapping?
4. **Sync authority during host migration** — If the authoritative server
   changes, who owns in-flight terrain mutations?
5. **Performance budget headroom** — Are the budgets in §3.5 hard limits or
   targets with acceptable ±10 % variance?
6. **Audit sign-off format** — Does Devin prefer per-item sign-off in this
   doc, or a separate tracking issue per subsystem?

---

*Document owner: aws-lane (secondary support). No implementation authority.*
*Last updated: 2026-12-20*
