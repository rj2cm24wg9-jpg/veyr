# W01 – Protected Anchors for Destructible Terrain

> Support spec for the terrain implementation lane.
> Every entry below is grounded in `web/src/game/engine/terrain.ts` or
> `web/src/game/world/overworld.ts` unless marked **PROPOSAL**.

---

## 1. Catalogue of Protected Locations

### 1a. Castle / Gatehouse / Hill

| ID | Centre | Evidence | Notes |
|----|--------|----------|-------|
| `castle_hill` | `HILL` (imported from `layout`) | `overworld.ts`: wall ring R0=15, towers, keep, toy blocks | Entire hilltop + approach ramp |
| `castle_door` | `CASTLE_DOOR` (layout) | `terrain.ts` `sample()`: height lerped to `DOOR_H`; `overworld.ts`: gatehouse props, `anchors.castleDoor` | Terrace must stay at `DOOR_H` (7) |
| `green_gate` | `GATE` (layout) | `overworld.ts`: gate towers, wall segments N/S, seal collider, `anchors.gate` | Wall extends to `BOUNDS.minZ`/`BOUNDS.maxZ` |

### 1b. Village (Hearthfen)

| ID | Centre | Evidence | Notes |
|----|--------|----------|-------|
| `village` | `VILLAGE` (layout, `.x`, `.z`, `.r`) | `terrain.ts` `sample()`: height flattened by `village` weight; `overworld.ts`: palisade, houses, well, stall, forge | Radius `VILLAGE.r` + ~4 buffer |
| `home` | `anchors.home` | `overworld.ts`: `buildVillageHouse` at (-12, -13), bedroll, chest | Player spawn house |
| `forge` | `anchors.anvil`, `anchors.forge` | `overworld.ts`: `smithy(ctx, 10.5, 7.5, …)` | Crafting station |
| `workbench` | `anchors.bench` | `overworld.ts`: `workbench(ctx, 6.6, 15.5, …)` | Crafting station |
| `well` | `anchors.well` | `overworld.ts`: `well(ctx, -3.6, -6)` | |
| `stall` | `anchors.stall` | `overworld.ts`: `stall(ctx, 6.4, -4.5, …)` | Trade station |
| `bell` | `BELL` (layout) | `overworld.ts`: `bellFrame(ctx, BELL.x-6.5, BELL.z, …)` | |

### 1c. Quest / Landmark Locations

| ID | Centre | Evidence | Notes |
|----|--------|----------|-------|
| `shrine` | `CLEARINGS[2]` | `overworld.ts`: shrine ruin columns, standing-stone ring, `anchors.shrine` | Clearing radius from layout |
| `goblin_camp` | `CLEARINGS[1]` | `overworld.ts`: stilt huts, campfire, `anchors.camp` | |
| `glade_camp` | (-11, 53) | `overworld.ts`: hunter campfire, spit, `anchors.gladeCamp` | |
| `hollow` | `giants[0]` + offset | `overworld.ts`: cache chest, `anchors.hollow` | Giant-tree base |
| `voss_checkpoint` | `VOSS` (layout) | `overworld.ts`: stake line, tent, brazier, banners, `anchors.voss` | |

### 1d. Essential Roads / Paths

| ID | Polyline | Evidence | Notes |
|----|----------|----------|-------|
| `path_main` | `PATH_MAIN` (layout) | `terrain.ts` `pathDist()`, `sample()`: height smoothed along path | Min clear width ~3.4 (smoothstep 1.2–3.4) |
| `path_east` | `PATH_EAST` (layout) | Same as above | |
| `path_camp` | `PATH_CAMP` (layout) | `terrain.ts` `pathDist()` +0.6 offset | Narrower |
| `path_shrine` | `PATH_SHRINE` (layout) | Same as `PATH_CAMP` | Narrower |

### 1e. Water Features

| ID | Polyline / Area | Evidence | Notes |
|----|-----------------|----------|-------|
| `creek` | `CREEK` (layout) | `terrain.ts` `sample()`: 1.9 depth carve; `overworld.ts`: ribbon mesh | |
| `river` | `RIVER` (layout) | `terrain.ts` `sample()`: 4.2 depth carve; `overworld.ts`: ribbon mesh, `inRiver()` | |
| `bridge_foot` | `(fbx, fbz)` | `overworld.ts`: footbridge deck, `anchors.footbridge` | Deck entry in `decks[]` |
| `bridge_kings` | `BRIDGE` / `RIVER_X` | `overworld.ts`: Kingsbridge deck, `anchors.bridge` | Deck entry in `decks[]` |

### 1f. Resource Nodes

| ID pattern | Evidence | Notes |
|------------|----------|-------|
| `flint_0..3` | `overworld.ts`: `mkNode("flint_"+i, …)` along creek | |
| `wood_0` + tree nodes | `overworld.ts`: `mkNode("wood_0", …, -9, 35, …)`, `treeNodes()` | |
| `fibre_0..5` | `overworld.ts`: explicit coordinate list | |
| `stone_0..2` | `overworld.ts`: explicit coordinate list | |
| `copper_0..3` | `overworld.ts`: along creek | |
| `iron_0..1` | `IRON` (layout) | Behind the gate |

### 1g. Homestead / Plot

| ID | Area | Evidence | Notes |
|----|------|----------|-------|
| `homestead_plot` | `PLOT` (from `systems/homestead`) | `terrain.ts` `sample()`: `pointInPlot` zeroes height near border; `overworld.ts`: trees/clutter skip plot | Rectangular, cell-based |

### 1h. Boss Arenas

No dedicated boss-arena geometry or anchor was found in the provided code. **Absent from code.**

### 1i. Spawn Anchors (beyond home)

`anchors.bed` and `anchors.chest` in `overworld.ts` mark the player's bedroll and chest outside the home door. No other explicit spawn-point anchor was found. **PROPOSAL**: treat `anchors.home` as the canonical respawn point.

---

## 2. Proposed Anchor Record Shape

**PROPOSAL** – not present in code today.

```ts
interface ProtectedAnchor {
  id: string;                       // unique key, e.g. "castle_hill"
  centre: { x: number; z: number }; // world-space
  shape: 
    | { kind: "circle"; radius: number }
    | { kind: "box"; halfW: number; halfD: number; rotation?: number }
    | { kind: "polyline"; points: [number, number][]; width: number };
  reason: "structure" | "quest" | "path" | "water" | "resource" | "homestead";
  protection: "immutable" | "surface_only" | "regen";
  // immutable   – terrain height must never change
  // surface_only – surface texture/splat may change, height may not
  // regen       – may be damaged but auto-restores over time
}
```

---

## 3. Acceptance Checks for the Terrain Lane

The destructible-terrain system can run these checks against the anchor list:

1. **Height invariance** – For every `immutable` anchor, sample `heightAt` at 1-unit grid inside the shape before and after any terrain mutation; assert delta < 0.01.
2. **Path clearance** – For every `path` anchor, assert `pathAt` along the polyline centre remains ≥ 0.5 and no collider is injected within the `width`.
3. **Water depth** – For `creek` and `river`, assert the carved depth (raw height minus water-surface ribbon y) stays within ±0.2 of baseline.
4. **Deck stability** – For each entry in `decks[]`, assert the deck `y` value is unchanged and `groundAt` returns ≥ `deck.y` inside the deck bounds.
5. **Collider preservation** – Every `col.circle` / `col.box` placed by a protected anchor must still exist and be active after mutation.
6. **Resource reachability** – For each `NodeDef` in `nodes[]`, assert `heightAt(node.x, node.z)` delta < 0.3 from baseline and no new collider blocks a 1.5-unit radius around it.
7. **Plot rectangle** – `pointInPlot` area must keep height ≤ 0.05 (the border-smoothstep flattening in `sample()`).

> Tests should snapshot baseline values from `buildTerrain()` / `buildOverworld()` at init and compare after each mutation pass.
