# W02 — Destructible Chunks: Mobile & Desktop Performance Measurement Plan

> **⚠️ PROPOSAL — NOT IMPLEMENTED**
> This document is a *support proposal only*. It contains no game code and no
> implementation directives. Devin owns the terrain engine; all concrete
> decisions require Devin's (or main supervision's) sign-off before any work
> begins.

---

## 1. Purpose

Veyrmarch's dark-medieval browser action RPG relies on a chunk-based
destructible terrain system. As chunk counts grow, frame-time regressions on
lower-end devices become the primary risk. This document proposes a repeatable
measurement plan so that every W02 terrain change can be validated against
explicit performance budgets before merge.

---

## 2. Scope

| In scope | Out of scope |
|---|---|
| Chunk mesh creation / destruction timing | Gameplay logic, AI, networking |
| Draw-call and triangle counts per frame | Art asset authoring pipeline |
| GPU frame-time on target devices | Server-side terrain persistence |
| Memory high-water mark for chunk pools | Audio, UI, particle systems |

This is a **secondary support document** in the terrain-first queue.

---

## 3. Device Tiers

| Tier | Representative Device | GPU Class | Min Browser Target |
|---|---|---|---|
| **T1 — Low mobile** | Samsung Galaxy A14 / Redmi 10 | Adreno 610 / Mali-G52 | Chrome Android 120+ |
| **T2 — Mid mobile** | Pixel 7a / Galaxy S21 FE | Adreno 642 / Mali-G78 | Chrome Android 120+ |
| **T3 — High mobile** | iPhone 14 / Pixel 8 Pro | Apple GPU A15 / Adreno 740 | Safari 17+ / Chrome 120+ |
| **T4 — Low desktop** | Integrated Intel UHD 630 | — | Chrome / Firefox latest |
| **T5 — Mid desktop** | GTX 1060 / RX 580 equivalent | — | Chrome / Firefox latest |

---

## 4. Key Metrics

| # | Metric | Collection Method (proposed) |
|---|---|---|
| M1 | **Frame time (ms)** — 95th percentile over 30 s | `performance.now()` per-frame ring buffer |
| M2 | **Draw calls / frame** | Renderer stats hook |
| M3 | **Triangles / frame** | Renderer stats hook |
| M4 | **Chunk create time (ms)** — single chunk | Stopwatch around mesh-build path |
| M5 | **Chunk destroy time (ms)** — single chunk | Stopwatch around dispose path |
| M6 | **Chunk pool memory (MB)** — high-water | `performance.memory` or manual tracking |
| M7 | **Total active chunk count** | Pool / scene query |

---

## 5. Frame Budgets & Pass / Fail Thresholds

| Tier | Target FPS | Frame budget | P95 frame-time PASS | P95 frame-time FAIL | Max draw calls | Max triangles |
|---|---|---|---|---|---|---|
| T1 | 30 | 33.3 ms | ≤ 33.3 ms | > 40 ms | 150 | 120 k |
| T2 | 45 | 22.2 ms | ≤ 22.2 ms | > 28 ms | 200 | 200 k |
| T3 | 60 | 16.6 ms | ≤ 16.6 ms | > 20 ms | 250 | 300 k |
| T4 | 60 | 16.6 ms | ≤ 16.6 ms | > 20 ms | 300 | 400 k |
| T5 | 60 | 16.6 ms | ≤ 14 ms | > 16.6 ms | 500 | 800 k |

> **FAIL** on any single metric blocks merge until resolved or an exception is
> granted by main supervision.

---

## 6. Chunk Count Test Matrix

Each scenario is run for 30 seconds of steady-state after initial load.

| Scenario | Active chunks | Destruction events / sec | Notes |
|---|---|---|---|
| S1 — Idle village | 64 | 0 | Baseline, no destruction |
| S2 — Light combat | 128 | 2 | Occasional wall break |
| S3 — Heavy combat | 256 | 8 | Multi-enemy siege |
| S4 — Stress test | 512 | 16 | Worst-case, not gameplay-representative |
| S5 — Peak + GC | 256 | 8 + forced GC | Measure GC stall impact |

---

## 7. Measurement Checklist (per PR)

- [ ] Identify which scenarios (S1–S5) are affected by the change.
- [ ] Run affected scenarios on at least one device per relevant tier.
- [ ] Record M1–M7 into a results table in the PR description.
- [ ] Compare against previous baseline (linked in PR).
- [ ] Confirm all PASS thresholds met or document exception.
- [ ] Screenshot GPU profiler flame graph for any FAIL or regression > 10 %.

---

## 8. Acceptance Criteria

1. All S1–S3 scenarios PASS on tiers T1–T5.
2. S4 (stress) must PASS on T3–T5; T1–T2 may degrade gracefully (no crash, FPS ≥ 20).
3. Single-chunk create time (M4) ≤ 2 ms on T1, ≤ 1 ms on T3+.
4. Single-chunk destroy time (M5) ≤ 1.5 ms on T1, ≤ 0.8 ms on T3+.
5. Chunk pool memory (M6) never exceeds 80 MB on T1 or 200 MB on T5.
6. No single-frame GC stall > 8 ms observed during S5 on any tier.

---

## 9. Risks

| Risk | Likelihood | Impact | Proposed Mitigation |
|---|---|---|---|
| Real-device results diverge from emulator | High | Medium | Always validate on physical hardware for T1/T2 |
| Browser updates change WebGL/WebGPU perf characteristics | Medium | Medium | Pin browser versions in CI; re-baseline quarterly |
| Chunk LOD not yet implemented, inflating tri counts | High | High | Note in results; re-test after LOD lands |
| GC pauses on mobile browsers unpredictable | Medium | High | Object-pool chunks; avoid per-frame alloc |
| Thermal throttling skews long-run numbers | Medium | Medium | 60 s cool-down between runs; discard first run |

---

## 10. Open Questions for Devin / Main Supervision

1. **Chunk geometry complexity** — What is the target vertex count per chunk?
   Thresholds above assume ~500 tris/chunk; adjust if different.
2. **LOD timeline** — Will chunk LOD land in W02 or later? If later, should we
   set interim relaxed thresholds for T1?
3. **WebGPU vs WebGL path** — Should we measure both, or is one the primary
   target for W02?
4. **Instancing strategy** — Are identical chunk meshes expected to be
   instanced? This significantly affects draw-call counts.
5. **CI automation** — Is there appetite to run headless perf tests in CI now,
   or is manual device testing sufficient for W02?
6. **Destruction VFX budget** — Should particle/debris costs be included in
   these frame budgets or tracked separately?
7. **Baseline storage** — Where should baseline numbers live? Suggest a
   `perf-baselines/` directory in the repo.

---

*Document author: aws-lane (support role) — awaiting review.*
