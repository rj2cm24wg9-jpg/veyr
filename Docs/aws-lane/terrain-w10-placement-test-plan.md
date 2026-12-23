# W10 — Placement & Terraforming Test Plan

## 1. Current Placement / Building Mechanics (evidence from `homestead.ts`)

### 1.1 Grid & Snapping
- The build grid has a 2 m cell step (`PLOT.step = 2`). `snapPiece` divides world x by `PLOT.step` and `(z - GRID_Z)` by `PLOT.step` (`GRID_Z = -1`).
- Edge pieces (`footprint === "edge"`) round one axis with `Math.round` depending on `turn % 2`; all others use `Math.floor`. This places edges on cell boundaries and floors/props at cell centres.
- After snapping, `piece.x` / `piece.z` are written from `piecePoint`, making the piece world-anchored.

### 1.2 Bounds & Limits
- `WORLD_BOUNDS` constrains placement: `minX: -112, maxX: 236, minZ: -72, maxZ: 212`. The `inside()` guard rejects anything outside.
- A hard cap of `BUILD_LIMIT = 240` pieces per homestead is enforced in `placementIssue`.

### 1.3 Occupancy & Key
- `pieceKey` encodes footprint slot (`"e"` / `"n"` for edges, else the footprint string) plus `i:j`. Duplicate keys are rejected.

### 1.4 Support / Overhang
- `roof` footprint pieces require at least one wall (`wall: true`) along an edge, checked by `supports()`. Walls match when they share the correct `i`/`j` relationship depending on `turn`.
- Removing a wall that is the sole support of a roof is blocked by `removalIssue`.

### 1.5 Terrain Validation
- `terrainSamples` takes 5 points (centre + 4 rotated corners at ±1 m) and rounds to 2 dp.
- `validateTerrainSamples` enforces: exactly 5 finite numbers, each in `[TERRAIN_HEIGHT_MIN, TERRAIN_HEIGHT_MAX]` (−20 … 40), and max variation ≤ `MAX_GROUND_VARIATION` (0.8 m).
- Roofs skip terrain checks entirely (they sit on walls).

### 1.6 Storage & Interaction
- Pieces with `storage > 0` (chest: 16, barrel: 12, strongbox: 32) cannot be removed while their chest slot contains items (`removalIssue`).

### 1.7 Legacy Migration
- `readHomestead` detects pieces without `x`/`z`, re-snaps them via `legacyPiecePoint` → `snapPiece`, and remaps chest keys and bed references.

---

## 2. Test Cases

### 2.1 Block Placement

| # | Case | Steps | Expected | Source |
|---|------|-------|----------|--------|
| P-1 | Place floor at valid cell | `snapPiece("floor", 10, 5, 0)` → `placementIssue(empty, piece)` | `null` (no issue) | `placementIssue`, `inside` |
| P-2 | Place at occupied key | Place two floors at same `i,j` | Second returns `"That snap point is occupied."` | `placementIssue` |
| P-3 | Exceed build limit | Fill homestead to 240 pieces, place 241st | `"You have built as much as the land will hold."` | `BUILD_LIMIT` check |
| P-4 | Place outside world bounds | `snapPiece("floor", -200, 0, 0)` | `placementIssue` → `"That is beyond the edge of the world."` | `inside`, `WORLD_BOUNDS` |
| P-5 | Material cost check | `count` returns 0 for `mat_wood` | `"Not enough materials."` | `price`, `placementIssue` |

### 2.2 Terrain Raising / Lowering (PROPOSAL)

| # | Case | Steps | Expected |
|---|------|-------|----------|
| T-1 | Flat terrain passes | Samples `[3.0, 3.0, 3.0, 3.0, 3.0]` | `validateTerrainSamples` → `null` |
| T-2 | Gentle slope passes | Samples `[3.0, 3.4, 2.6, 3.2, 2.8]` (Δ 0.8) | `null` |
| T-3 | Steep slope rejected | Samples `[3.0, 4.0, 2.6, 3.2, 2.8]` (Δ 1.4) | `"Ground is too uneven here."` |
| T-4 | Non-finite sample | Samples containing `NaN` | `"Ground is too uneven here."` |
| T-5 | Wrong sample count | 4 samples | `"Terrain check missing."` |
| T-6 | Height below plausible | Sample `−25` | `"Those ground heights are not possible here."` |
| T-7 | PROPOSAL — terrain flatten on place | After placement, heightfield under footprint is levelled to centre height | Verify via `heightAt` post-place |

### 2.3 Snapping

| # | Case | Steps | Expected | Source |
|---|------|-------|----------|--------|
| S-1 | Floor snaps to cell centre | `snapPiece("floor", 5.7, 3.2, 0)` | `i = floor(2.85) = 2`, `j = floor(2.1) = 2`, `x = 5`, `z = 3` | `snapPiece` |
| S-2 | Edge (turn 1) rounds x | `snapPiece("wall", 5.7, 3.2, 1)` | `i = round(2.85) = 3`, `j = floor(2.1) = 2` | `edgePiece`, `snapPiece` |
| S-3 | Edge (turn 0) rounds z | `snapPiece("wall", 5.7, 3.2, 0)` | `i = floor(2.85) = 2`, `j = round(2.1) = 2` | `snapPiece` |
| S-4 | Turn normalisation | `snapPiece("floor", 4, 4, -3)` | `turn = 1` | `(turns % 4 + 4) % 4` |

### 2.4 Support / Overhang Rules

| # | Case | Steps | Expected | Source |
|---|------|-------|----------|--------|
| O-1 | Roof with wall | Place wall then roof sharing edge | `placementIssue` → `null` | `supports` |
| O-2 | Roof without wall | Place roof alone | `"A roof needs a wall or doorway along one edge."` | `placementIssue` |
| O-3 | Remove sole supporting wall | Wall supports one roof, attempt remove | `"Remove the supported roof first."` | `removalIssue` |
| O-4 | Remove wall with second support | Two walls support same roof, remove one | `null` | `removalIssue` |

### 2.5 Protected-Anchor Interaction (Storage)

| # | Case | Steps | Expected | Source |
|---|------|-------|----------|--------|
| A-1 | Remove empty chest | Chest with no items | `removalIssue` → `null` | `removalIssue` |
| A-2 | Remove non-empty chest | Chest with items | `"Empty the chest before removing it."` | `removalIssue` |
| A-3 | Storage capacity lookup | `storageOf("strongbox")` | `32` | `storageOf` |
| A-4 | Non-storage piece | `storageOf("wall")` | `0` | `storageOf` |

### 2.6 Persistence (readHomestead)

| # | Case | Steps | Expected | Source |
|---|------|-------|----------|--------|
| D-1 | Round-trip modern save | Serialise homestead, `readHomestead` it | Identical pieces, chests, bed | `readHomestead` |
| D-2 | Legacy migration | Piece without `x`/`z` | Re-snapped via `legacyPiecePoint`; chest key remapped | `readHomestead`, `remapped` |
| D-3 | Invalid piece filtered | Piece with unknown `kind` | Dropped silently | `BUILD[p.kind]` guard |
| D-4 | Corrupt input | `readHomestead(null)` | Returns `emptyHomestead()` | null/typeof guard |
| D-5 | Bed remap | Legacy bed key matches old key | `out.bed` set to new key | `remapped` lookup |

### 2.7 Multiplayer Visibility (PROPOSAL — for primary terrain lane)

| # | Case | Expected |
|---|------|----------|
| M-1 | Player A places piece | Player B sees piece appear within one tick |
| M-2 | Player A removes piece | Player B sees piece disappear; salvage materials only in A's inventory |
| M-3 | Terrain flatten on place | Player B's heightfield updates to match flattened area |
| M-4 | Concurrent placement at same key | Exactly one succeeds; the other receives occupancy error |
| M-5 | Build-limit race | Two players each at 239 pieces place simultaneously; total never exceeds 240 |

---

## 3. Acceptance Criteria

1. **All P-, T-, S-, O-, A-, D- tests pass** in the unit-test suite (`node --test`).
2. Terrain validation rejects every out-of-range, non-finite, or too-steep sample set with the documented message.
3. Legacy saves (no `x`/`z`) migrate without moving pieces visually; chest contents and bed follow the remapped key.
4. No placement succeeds outside `WORLD_BOUNDS` or above `BUILD_LIMIT`.
5. Roof support invariant holds: no roof exists without at least one `wall: true` neighbour after any mutation.
6. Storage pieces cannot be removed while non-empty.
7. PROPOSAL — M-series multiplayer tests pass in integration environment once the primary terrain lane provides networked heightfield sync.
