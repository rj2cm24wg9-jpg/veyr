# Boss Arena Protected Anchors for Destructible Terrain

> **⚠️ PROPOSAL — NOT IMPLEMENTED ⚠️**
> This document is a secondary-support design proposal only.
> It contains no game code and no implementation authority.
> Devin owns the terrain engine implementation; all final decisions route through Devin and main supervision.

---

## 1. Purpose

Veyrmarch's destructible-terrain system (terrain-first queue) allows players to excavate, collapse, and reshape the world.
Boss arenas, however, require structural guarantees: floors must not vanish mid-fight, pillars that gate mechanics must survive, and arena boundaries must remain intact so players cannot sequence-break.

This proposal defines **protected anchor** rules that the terrain engine can enforce to keep boss arenas playable while preserving the feel of destructible terrain everywhere else.

---

## 2. Scope

| In scope | Out of scope |
|---|---|
| Identifying which arena elements need anchors | Terrain engine internals / chunk format |
| Anchor radius rules and data shape | Networking or replication details |
| Reset behaviour after a boss encounter ends | Non-boss PvE or PvP terrain rules |
| Test checklist for QA and automated tests | Actual implementation code |
| Open questions for Devin / main supervision | Art pipeline or asset authoring workflow |

---

## 3. Protected Arena Elements

The following element categories **must** be flagged non-excavatable while a boss encounter is active.

| # | Element Category | Reason | Example |
|---|---|---|---|
| 1 | **Arena floor plane** | Prevents players falling into void / skipping phases | Stone slab layer beneath Hollow Knight–style arenas |
| 2 | **Boundary walls** | Stops escape or out-of-bounds cheese | Perimeter cliff faces, gate pillars |
| 3 | **Mechanic pillars / cover** | Required for phase-specific dodge patterns | Breakable-by-boss-only columns |
| 4 | **Ceiling / overhead structure** | Prevents vertical skip or camera issues | Vaulted cathedral ceiling in crypt boss |
| 5 | **Trigger geometry** | Terrain that houses phase-transition triggers | Pressure plates embedded in terrain |

---

## 4. Anchor Radius Rules

Each protected element is defined by an **anchor point** (world-space position) plus a **radius** and **shape**.

| Property | Type | Default | Notes |
|---|---|---|---|
| `anchor_id` | string | — | Unique per arena, e.g. `crypt_boss_floor_01` |
| `position` | vec3 | — | World-space centre of the protected volume |
| `radius` | float (metres) | `3.0` | Minimum protected radius around anchor |
| `shape` | enum | `SPHERE` | `SPHERE`, `CYLINDER`, `AABB` |
| `priority` | int | `100` | Higher priority overrides normal excavation permission |
| `owner_encounter` | string | — | Encounter ID that activates this anchor |

**Rules:**

1. When `owner_encounter` is **active**, every terrain voxel/cell inside the anchor volume has its `excavatable` flag forced to `false`.
2. Overlapping anchors merge; the union of volumes is protected.
3. Player-sourced destruction requests that intersect any active anchor volume are **silently rejected** (no error flash — the tool simply does not bite).
4. Boss-sourced destruction (scripted arena changes) **bypasses** anchors when the event carries a `boss_override` token.
5. Anchor radii must be authored at minimum `1.0 m` to avoid sub-voxel edge cases.

---

## 5. Reset Behaviour

| Trigger | Terrain Action | Timing |
|---|---|---|
| Boss defeated (encounter success) | Anchors deactivate; terrain returns to normal excavation rules | Immediate on loot-drop frame |
| Full party wipe (encounter fail) | Terrain inside anchor volumes is **restored** to pre-encounter snapshot | During respawn fade-to-black (≤ 2 s) |
| Encounter timeout / disconnect | Same as party wipe | On encounter-abort event |
| Player leaves arena boundary | Personal excavation blocked in anchor zone; no global reset | Continuous check |

**Snapshot details:**

- A lightweight terrain snapshot of anchor volumes is captured when the encounter activates.
- Snapshot stores only delta from the authored (clean) state to keep memory bounded.
- On restore, the snapshot is re-applied in one batch before players regain camera control.

---

## 6. Test Checklist

### 6.1 Manual QA

- [ ] Attempt to excavate every element category (§3) while boss is active — all must be rejected.
- [ ] Confirm no visual glitch or error toast on rejected excavation.
- [ ] Trigger boss-scripted terrain destruction — verify it succeeds despite anchors.
- [ ] Wipe on boss → confirm terrain restores during fade-to-black.
- [ ] Defeat boss → confirm anchors deactivate and terrain becomes excavatable.
- [ ] Disconnect mid-fight, reconnect → confirm terrain state is consistent.
- [ ] Overlap two anchor volumes → excavate in the overlap — must be rejected.
- [ ] Verify anchor with `CYLINDER` and `AABB` shapes block correctly (not just `SPHERE`).

### 6.2 Automated / Integration

- [ ] Unit test: anchor volume containment for all three shapes.
- [ ] Unit test: `boss_override` token bypasses anchor protection.
- [ ] Unit test: snapshot capture size stays below budget (TBD with Devin).
- [ ] Integration test: encounter-start activates anchors, encounter-end deactivates.
- [ ] Integration test: restore-from-snapshot produces byte-identical terrain to pre-encounter state.
- [ ] Performance test: activating 20+ anchors simultaneously does not spike frame time above 2 ms.

---

## 7. Acceptance Criteria

1. No player-initiated excavation can modify terrain inside an active anchor volume.
2. Boss-scripted terrain events with `boss_override` still function normally.
3. Terrain is fully restored to pre-encounter state on wipe within the fade-to-black window (≤ 2 s).
4. Anchor activation/deactivation adds ≤ 1 ms to encounter start/end frame.
5. Snapshot memory per arena stays under 512 KB (target; confirm with Devin).
6. All checklist items in §6 pass on Chrome and Firefox latest stable.

---

## 8. Risks

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Snapshot memory blows budget on large arenas | Medium | High | Cap anchor radius; stream snapshot to IndexedDB if needed |
| Silent rejection confuses players | Low | Medium | Subtle VFX on pickaxe (sparks off stone) to signal indestructibility |
| Boss-override token spoofed by modded client | Low | High | Server-authoritative encounter state; token validated server-side |
| Anchor volume misaligned with art | Medium | Medium | Editor gizmo for visualising volumes; QA checklist item |
| Restore batch causes frame hitch | Medium | High | Spread restore over multiple frames behind fade; profile early |

---

## 9. Open Questions for Devin / Main Supervision

1. **Voxel vs. cell granularity** — What is the minimum terrain unit the engine exposes? Anchor radius minimums depend on this.
2. **Snapshot format** — Does the terrain engine already support delta snapshots, or does this need new infrastructure?
3. **Boss-override token** — Preferred mechanism: event-bus flag, encounter-scoped capability, or something else?
4. **Editor tooling** — Is there an existing volume-gizmo in the arena editor, or do we need to request one?
5. **Multi-boss arenas** — If two encounters share geometry, should anchors reference a shared set or remain independent?
6. **Terrain-first queue interaction** — How should queued excavation commands that arrive *just* as an encounter activates be handled? Drop silently or re-queue for post-encounter?
7. **Performance budget** — Confirm the 1 ms activation and 512 KB snapshot targets are realistic for current engine state.

---

*Document authored as secondary support. No implementation should begin from this document alone — route through Devin and main supervision for approval and scheduling.*
