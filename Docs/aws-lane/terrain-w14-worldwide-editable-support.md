# W14 — Worldwide Editable Terrain Support

> **PROPOSAL — AWS-Lane Support Material**
>
> This document is a *proposal* produced by the AWS support lane for the
> primary Devin terrain lane in Veyrmarch. It does **not** represent
> implemented code, finalised design, or approved scope. All items marked
> **UNKNOWN** or **TO CONFIRM** require input from the primary lane owner
> before work begins.

---

## Purpose

The starter-patch destructible terrain system (W13 and earlier) operates on a
single pre-loaded chunk. W14 extends editable terrain to the full Veyrmarch
world map so that any chunk a player can reach may be deformed, excavated, or
rebuilt at runtime. This document captures the proposed technical approach,
constraints, and open questions to support that effort.

---

## Proposed Scope

### 1. Chunk Streaming and Memory Budgets

- Introduce a streaming ring around the camera: **inner ring** (fully editable,
  high-LOD) and **outer ring** (read-only, reduced-LOD).
- Inner-ring radius: **TO CONFIRM** — suggested starting point 3 × 3 chunks.
- Outer-ring radius: **TO CONFIRM** — suggested starting point 7 × 7 chunks.
- Per-chunk memory ceiling (geometry + edit delta): **TO CONFIRM** — proposed
  budget ≤ 2 MB per chunk on desktop, ≤ 1 MB on mobile.
- Total terrain memory pool: **TO CONFIRM** — proposed cap 128 MB desktop,
  64 MB mobile.
- Chunks that leave the outer ring are serialised to the save layer and
  evicted. Re-entering chunks are deserialised on demand.

### 2. Scaling Destructible Chunks Beyond the Starter Patch

- Decouple the edit-delta format from the single-chunk assumption so that
  deltas are keyed by world-space chunk coordinates.
- Lazy-allocate edit buffers: a chunk that has never been edited carries zero
  delta cost.
- Compression pass on eviction (format **UNKNOWN** — evaluate LZ4 or similar
  lightweight codec).

### 3. Seam Handling Between Edited and Procedural Terrain

- When an edited chunk neighbours a procedural (unedited) chunk, border
  vertices must be stitched to avoid T-junctions and visible cracks.
- Proposed approach: a one-voxel / one-vertex overlap border stored in each
  edited chunk's delta, regenerated from the procedural source when the
  neighbour is not loaded.
- LOD transitions at the inner/outer ring boundary need a skirt or blend
  pass — method **TO CONFIRM** with the rendering lane.

### 4. Protected Anchors at World Scale

- Certain world locations (quest sites, fast-travel stones, boss arenas) must
  be immune to player edits.
- Anchor data to be supplied as a list of axis-aligned bounding volumes in
  world space — source file and format **UNKNOWN**.
- The edit system must reject or clamp modifications that intersect a protected
  anchor volume.

### 5. Migration of Existing Saves

- Saves created under W13 contain a single-chunk delta blob. Migration must
  re-key that blob to the correct world-space chunk coordinate and wrap it in
  the new multi-chunk container.
- A version field in the save header distinguishes W13 and W14 formats.
- Rollback path: if migration fails, the original save must remain untouched
  and an error surfaced to the player.

---

## Dependencies and Ordering

| Step | Depends On | Notes |
|------|-----------|-------|
| Edit-delta format refactor | — | Can start immediately |
| Chunk streaming ring | Edit-delta format | Needs coordinate-keyed deltas |
| Seam stitching | Chunk streaming ring | Requires neighbour awareness |
| Protected anchors | Anchor data from design team (**UNKNOWN**) | Blocked until data exists |
| Save migration | Edit-delta format | Should ship in same release |
| Mobile memory tuning | Chunk streaming ring | Parallel with desktop QA |

---

## Acceptance Criteria

1. A player can edit terrain in any loaded chunk across the world map.
2. Edits persist across save/load and chunk eviction/reload cycles.
3. No visible seams between edited and procedural neighbours at rest.
4. Protected anchor volumes reject edits with player-facing feedback.
5. W13 saves load correctly after migration with all prior edits intact.
6. Memory usage stays within the agreed budgets (see Test Plan).

---

## Test Plan

### Desktop

| Metric | Target | Method |
|--------|--------|--------|
| Chunk load time (cold) | ≤ 150 ms per chunk | Automated timer in debug build |
| Chunk load time (cached/edited) | ≤ 200 ms per chunk | Automated timer in debug build |
| Frame time during streaming | ≤ 16.6 ms (60 FPS) | Profiler capture, 90th percentile |
| Peak terrain memory | ≤ 128 MB | Memory tracker snapshot |
| Save migration round-trip | Lossless delta comparison | Byte-level diff of re-exported W13 delta |

### Mobile

| Metric | Target | Method |
|--------|--------|--------|
| Chunk load time (cold) | ≤ 300 ms per chunk | Automated timer — device **TO CONFIRM** |
| Frame time during streaming | ≤ 33.3 ms (30 FPS) | Profiler capture, 90th percentile |
| Peak terrain memory | ≤ 64 MB | Memory tracker snapshot |
| Thermal throttle avoidance | No sustained 100 % CPU | 5-minute streaming stress loop |

All performance targets are **TO CONFIRM** with the primary lane and QA.

---

## Risks and Open Questions for the Primary Lane

1. **Anchor data availability** — UNKNOWN. Without the protected-volume list,
   anchor enforcement cannot be implemented or tested.
2. **Compression codec choice** — UNKNOWN. Needs profiling on target hardware.
3. **LOD seam strategy** — skirts vs. blend vs. border-lock. Rendering lane
   input required.
4. **Multiplayer edit conflict resolution** — out of scope for W14? **TO CONFIRM.**
5. **Maximum edit density** — is there a cap on how many chunks a single save
   may carry deltas for? Storage and load-time implications at scale.
6. **Undo/redo support** — not mentioned in the W14 brief. Confirm whether
   this is deferred.

---

## Transfer Notes

- This document should be reviewed by the primary terrain lane owner before
  any implementation begins.
- Once scope is agreed, individual work items can be extracted into tickets
  (tracker and project **UNKNOWN**).
- The AWS lane will update this document as open questions are resolved and
  re-circulate for sign-off.
