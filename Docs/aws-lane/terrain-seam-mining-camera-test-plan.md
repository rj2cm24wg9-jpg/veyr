# Seam Mining Camera Test Plan

## Purpose

Verify that the third-person camera meets facing, framing, and collision
requirements when the player interacts with mining seams, and that behaviour
is consistent with first-person mode. Grounded in
`web/src/game/world/mining.ts` (`seamNodes`, `SeamNode`, related data).

---

## 1 Terminology (from source)

| Symbol / path | Meaning |
|---|---|
| `seamNodes()` | Factory in `mining.ts` that builds instanced meshes and returns `SeamNode[]` |
| `SeamNode.{x, y, z}` | World-space position computed from `ZONES[zone].ox + s.x`, `ground(x, z)`, `s.z` |
| `face` flag (`s.face`) | `true` → tall deposit (scale ×2.1 height); `false` → loose rock (scale ×1.4 height) |
| `showDamage(left)` | Updates instance transform & `aCrack` attribute; collapses seam when `left ≤ 0` |
| `col?.circle(x, z, …)` | Collision radius: 1.35 for face deposits, 1.0 for loose rocks |
| `ZONES`, `ZoneId` | Zone definitions imported from `data/zones` |
| `ORES`, `SEAMS` | Ore metadata and seam placement imported from `data/mining` |

---

## 2 Third-Person Camera Facing Requirements

### 2.1 Orbit target lock
- **TC-CAM-01** When the player begins a mining action on a `SeamNode`, the
  camera orbit target must shift to the midpoint between the player and the
  seam's `(x, y, z)`.
- **TC-CAM-02** For `face === true` deposits the vertical offset of the orbit
  target should account for the taller geometry (scale factor 2.1 vs 1.4) so
  the full rock face remains in frame.

### 2.2 Minimum angle constraint
- **TC-CAM-03** The camera must not look through the seam mesh. The azimuth
  should be clamped so the view direction never crosses the collision circle
  (radius 1.35 for face, 1.0 for rock) from behind the deposit.

### 2.3 Distance bounds
- **TC-CAM-04** Camera distance must stay within a min/max range that keeps
  both the player model and the seam instance visible, including the crack
  shader progression driven by `aCrack`.

---

## 3 First-Person / Third-Person Parity

- **TC-PAR-01** Mining interaction range must be identical in both modes;
  `col?.circle` radii (1.35 / 1.0) are the single source of truth.
- **TC-PAR-02** `showDamage(left)` visual feedback (transform collapse and
  `aCrack` value) must be visible from both viewpoints without clipping.
- **TC-PAR-03** The `vCrack` shader thresholds (0.45, 0.65) that reveal
  successive fissure layers must read correctly at both camera distances.

---

## 4 Edge Cases

### 4.1 Walls and tight geometry
- **TC-EDGE-01** When a seam is placed against a zone boundary (rotation
  `0.18 * i` in `zone === "mine"` vs `i * 2.399` elsewhere), the camera must
  not clip through adjacent terrain or walls. Collision sweep required.
- **TC-EDGE-02** Collapsed seams (`left ≤ 0`, scale.y → 0.32, scale.x × 0.54)
  must not leave the camera locked at an invalid low angle.

### 4.2 Slopes
- **TC-EDGE-03** Seam `y` is derived from `ground(x, z)`. On steep slopes the
  camera pitch must adjust so the seam and crack detail remain visible.
- **TC-EDGE-04** Verify that the `receiveShadow` on the `InstancedMesh` does
  not cause shadow acne artefacts from extreme camera angles on slopes.

### 4.3 Co-op (PROPOSAL)
- **TC-EDGE-05** *PROPOSAL* — When multiple players mine the same `SeamNode`,
  each client's camera must independently satisfy TC-CAM-01 – TC-CAM-04
  without fighting over a shared orbit target.
- **TC-EDGE-06** *PROPOSAL* — `showDamage` is called per-client; verify that
  `instanceMatrix.needsUpdate` and `damage.needsUpdate` flags do not cause
  frame stalls when two players trigger updates on the same tick.

---

## 5 Acceptance Checks

| ID | Criterion | Pass condition |
|---|---|---|
| AC-01 | Orbit target includes seam | Seam centre `(x, y, z)` within camera frustum throughout swing animation |
| AC-02 | No mesh clipping | Camera sphere-cast (radius ≥ collision circle) finds no intersection with seam or terrain |
| AC-03 | Crack shader visible | All three fissure layers (`crackA`, `crackB`, `crackC`) distinguishable at default third-person distance |
| AC-04 | Collapse transition | After `showDamage(0)` the camera smoothly re-targets the rubble transform without a jump cut |
| AC-05 | Mode switch mid-mine | Toggling first/third person during mining preserves `aCrack` value and does not reset `shown` |
| AC-06 | Zone portability | Tests pass for every `ZoneId` returned by `SEAMS.filter` (both `face` variants) |
| AC-07 | Co-op stall-free (*PROPOSAL*) | Frame time stays below 16 ms when two players hit `showDamage` on the same seam simultaneously |

---

## 6 Notes for Primary Lane

- This plan intentionally does **not** propose camera code changes; all items
  describe observable behaviour the primary lane's camera system should satisfy.
- Collision radii (1.35 / 1.0) and scale factors referenced above are read
  directly from `seamNodes()` in `web/src/game/world/mining.ts`.
- Items marked **PROPOSAL** require primary-lane approval before being added to
  the automated test suite.
