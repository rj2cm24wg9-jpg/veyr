# Terrain Chunk Streaming & LOD Budget

> **⚠️ PROPOSAL — NOT IMPLEMENTED**
> This document is a design spec only. **Devin owns implementation.**
> Do not treat any section below as shipped functionality.

---

## 1. Overview

Define chunk geometry, streaming radii, memory budgets, LOD transitions, and seam
handling for the terrain system across desktop and mobile targets.

---

## 2. Chunk Sizing

| Property | Value | Notes |
|------------------------|------------|--------------------------------------|
| World chunk extent | 64 × 64 m | Power-of-two for quadtree alignment |
| Heightmap resolution | 129 × 129 | 2^n + 1 for seamless stitching |
| Bytes per vertex | 20 B | pos(12) + normal(4) + uv(4) packed |
| Base mesh triangles | 32 768 | Two tris per quad, LOD 0 |
| LOD levels | 4 | Each level halves edge resolution |

### LOD Triangle Counts

| LOD | Edge Verts | Triangles | Approx Mesh Size |
|-----|------------|-----------|-------------------|
| 0 | 129 | 32 768 | 640 KB |
| 1 | 65 | 8 192 | 160 KB |
| 2 | 33 | 2 048 | 40 KB |
| 3 | 17 | 512 | 10 KB |

---

## 3. Load Radii

Radii are measured in chunk units from the camera chunk.

| Ring | Desktop Radius | Mobile Radius | LOD Assigned |
|-------------|----------------|---------------|--------------|
| Inner | 2 | 1 | 0 |
| Mid | 5 | 3 | 1 |
| Outer | 10 | 6 | 2 |
| Far | 18 | 10 | 3 |
| Unload | > 20 | > 12 | evicted |

- Streaming priority = `1 / distance²` weighted by camera look direction.
- Chunks behind the camera beyond 90° are deprioritized by 0.25×.

---

## 4. Memory Budgets

| Platform | Terrain VRAM Cap | Terrain RAM Cap | Max Resident Chunks |
|----------|------------------|-----------------|---------------------|
| Desktop | 512 MB | 768 MB | ~1 200 |
| Mobile | 128 MB | 192 MB | ~400 |

### Budget Enforcement

1. Before loading a new chunk, check headroom against cap.
2. If over budget, evict lowest-priority chunk (farthest, lowest LOD).
3. Hard limit: reject load if eviction cannot free enough memory.
4. Log a warning counter when eviction rate exceeds 30 chunks/s.

---

## 5. Streaming Pipeline

| Stage | Thread | Description |
|----------------|------------|------------------------------------------|
| Request | Main | Camera movement triggers chunk requests |
| Fetch | IO pool | Read heightmap tile from disk/network |
| Decode | Worker | Decompress + build vertex/index buffers |
| Upload | Render | GPU buffer upload, 1-2 chunks per frame |
| Activate | Main | Insert into scene graph, enable collider |

- Max concurrent fetches: 8 (desktop), 4 (mobile).
- Upload budget per frame: 2 MB (desktop), 0.5 MB (mobile).

---

## 6. Seam Handling

Adjacent chunks at different LODs create T-junction cracks.

### Strategy: Edge Stitching

- Higher-LOD chunk snaps its border vertices to match the lower-LOD neighbor.
- Stitching is computed during the Decode stage (CPU-side).
- Each chunk edge stores a `neighbor_lod` flag (N/S/E/W).
- When a neighbor's LOD changes, only the shared edge strip is rebuilt.

### Constraints

- [ ] No vertex gaps > 0.001 m at seam boundaries.
- [ ] Normals are averaged across seam edges to prevent lighting pops.
- [ ] Skirt geometry (4 m drop) as fallback for transient cracks during async load.

---

## 7. LOD Transition

| Method | Cost | Visual Quality |
|------------------|-----------|----------------|
| Hard swap | Cheapest | Pop artifacts |
| Alpha dither | Low | Acceptable |
| Geomorph blend | Medium | Smooth |

**Chosen: Geomorph blend** — morph factor interpolated over 0.3 s based on
distance to LOD boundary. Vertex shader lerps between current and target
LOD positions using a uniform `morph_factor [0..1]`.

---

## 8. Measurement Plan

| Metric | Target | Tool / Method |
|-------------------------------|--------------------------|-------------------------------|
| Chunk load latency (p95) | < 50 ms desktop, < 80 ms mobile | Frame profiler timestamp logs |
| Steady-state terrain VRAM | Within caps (§4) | GPU memory query per frame |
| Triangle count in frustum | < 2 M desktop, < 500 K mobile | Render stats overlay |
| Seam crack pixels | 0 | Automated screenshot diff |
| LOD pop severity | < 1 px displacement | Side-by-side replay capture |
| Eviction rate | < 30 chunks/s sustained | Counter in streaming manager |
| Frame time contribution | < 3 ms terrain total | Scoped GPU + CPU timers |

### Validation Checklist

- [ ] Fly-through stress test at max speed — no visible cracks.
- [ ] Stand still for 60 s — memory stable, no leaks.
- [ ] Spin camera 360° — all rings populate within 2 s.
- [ ] Alt-tab / suspend-resume — streaming recovers without corruption.
- [ ] Mobile thermal test (15 min loop) — no throttle-induced stalls.

---

## 9. Open Questions

- [ ] Evaluate virtual texturing for splat maps to reduce per-chunk texture cost.
- [ ] Determine if LOD 3 can be replaced with an impostor card at extreme range.
- [ ] Confirm 64 m chunk size works for gameplay collision granularity.

---

*Last updated: 2026-12-20*
