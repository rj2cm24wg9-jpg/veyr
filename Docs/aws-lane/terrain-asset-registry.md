# Terrain Asset Registry (repo-only)

> **Scope.** This document inventories terrain and ground texture/material assets
> referenced in the codebase. It is derived solely from the read-only source files
> listed below. **An external Drive asset-library cross-check is still owed by the
> coordinator — no Drive paths or licence status are covered here.**

---

## Source files examined

| File | Role |
|---|---|
| `web/src/game/engine/ground.ts` | Procedural ground-layer generation, splat logic, shader injection |
| `web/src/game/engine/materials.ts` | Shared material factory (`makeMaterials`) |
| `web/src/game/engine/textures.ts` | Canvas-based procedural texture generators and cache |

---

## 1. Ground detail layers (splat system)

Defined in `ground.ts`. All three layers are **procedural** — generated at runtime in
code via `DataTexture`, no file assets on disk.

| Layer (`GroundKind`) | Uniform | Generator | Resolution | Format | Notes |
|---|---|---|---|---|---|
| `"turf"` | `uGrTurf` | `groundLayer("turf")` → `layerTex("turf")` | 256 × 256 (`GROUND_SIZE`) | RGBA8 `DataTexture` | Grass tufts via `groundHeights`; fbm + stroke-based blades |
| `"soil"` | `uGrSoil` | `groundLayer("soil")` → `layerTex("soil")` | 256 × 256 | RGBA8 `DataTexture` | Dirt with pebble domes via `groundHeights` |
| `"rock"` | `uGrRock` | `groundLayer("rock")` → `layerTex("rock")` | 256 × 256 | RGBA8 `DataTexture` | Ridged strata + Worley-crack pattern via `groundHeights` |

**Channel packing (all layers):** R = shade, G = normal-x, B = normal-z, A = height.

Textures are cached in the module-level `layers` Map (keyed by `GroundKind`), created
once via `layerTex()`, marked `userData.owner = "shared"`, and never disposed with a
zone.

### Splat assignment

`splatOf(r, g, b, slope, path, water)` in `ground.ts` derives per-vertex weights
`[turf, soil, rock]` from vertex colour, slope, path and water values. The geometry
must carry a `vec3` attribute named `splat`.

### Shader injection

`groundy(mat, bump)` patches any `THREE.Material` via `onBeforeCompile`. On non-low-tier
devices (`!lowTier()`), a second wider-scale texture read per layer is added to break
tiling repetition at distance.

---

## 2. Shared world materials (`makeMaterials`)

Defined in `materials.ts`. Each entry below uses a **procedural canvas texture**
generated in `textures.ts` — no external image files.

| Key | Texture source call | Cache key / size | Roughness | Extra modifiers | Asset type |
|---|---|---|---|---|---|
| `plaster` | `plasterTex()` | `"plaster"` 512 × 384 | 0.92 | `painted` | Procedural |
| `stone` | `stoneTex("bone")` | `"stone_bone"` 512 × 512 | 0.9 | `painted` | Procedural |
| `stoneGrey` | `stoneTex("grey")` | `"stone_grey"` 512 × 512 | 0.9 | `painted` | Procedural |
| `stoneDark` | `stoneTex("dark")` | `"stone_dark"` 512 × 512 | 0.94 | `painted` | Procedural |
| `thatch` | `thatchTex()` | `"thatch"` 256 × 256 | 0.97 | `painted` | Procedural |
| `shingle` | `shingleTex()` | `"shingle"` 256 × 256 | 0.88 | `painted` | Procedural |
| `planks` | `planksTex("warm")` | `"planks_warm"` 256 × 256 | 0.78 | `painted` | Procedural |
| `planksDark` | `planksTex("dark")` | `"planks_dark"` 256 × 256 | 0.82 | `painted` | Procedural |
| `paint` | `nurseryPaintTex()` | `"nurserypaint"` 256 × 256 | 0.86 | `painted` | Procedural |
| `wallpaper` | `wallpaperTex()` | `"wallpaper"` 256 × 256 | 0.9 | `painted` | Procedural |
| `flagstone` | `flagstoneTex()` | `"flagstone"` 512 × 512 | 0.92 | `painted` | Procedural |
| `flat` | *(none)* | — | 1.0 | `painted` | Procedural (vertex colour only) |
| `metal` | *(none)* | — | 0.24 | metalness 0.85 | Procedural (vertex colour only) |
| `window` | *(none)* | — | 0.28 | emissive `0xffb050` | Procedural (solid colour) |
| `ember` | *(none)* | — | — | `MeshBasicMaterial` | Procedural (solid colour) |
| `bark` | `barkTex(false)` | `"bark"` 128 × 256 | 0.96 | `painted` | Procedural |
| `fern` | `fernTex()` | `"fern"` 128 × 256, no-repeat | 0.98 | `painted`, `windy`, alphaTest 0.4, DoubleSide | Procedural |
| `grass` | *(none)* | — | 0.95 | `windy` | Procedural (vertex colour only) |
| `wheat` | `wheatTex()` | `"wheat"` 128 × 256, no-repeat | 0.98 | `painted`, `windy`, alphaTest 0.4, DoubleSide | Procedural |
| `foliage` | `foliageTex()` | `"foliage"` 512 × 512, no-repeat | 0.94 | `painted`, `windyBaked`, alphaTest 0.45, DoubleSide | Procedural |
| `clutter` | *(none)* | — | 0.82 | `painted` | Procedural (vertex colour only) |

`painted`, `windy`, and `windyBaked` are shader-modifier helpers imported from
`web/src/game/engine/kit`.

### Texture caching

All canvas textures are cached in a module-level `Map<string, THREE.CanvasTexture>`
inside `textures.ts` (symbol: `cache`), keyed by the strings shown in the table above.
The `make()` helper returns the cached instance on subsequent calls. All repeating
textures default to `THREE.RepeatWrapping` with anisotropy 4; those marked "no-repeat"
use `THREE.ClampToEdgeWrapping`.

### Additional utility textures in `textures.ts`

These are not terrain materials but are present in the same file and may appear on
terrain-adjacent geometry:

| Factory | Cache key | Size | Repeat | Notes |
|---|---|---|---|---|
| `detailTex()` | `"detail"` | 512 × 512 | yes | Near-white grain multiplied over terrain vertex colour |
| `waterNormalTex()` | `"waternormal"` | 256 × 256 | yes | Normal map for water surface (non-sRGB) |
| `blockTex(letter, color)` | `"block_"+letter+color` | 128 × 128 | yes | Toy block faces |
| `leafTex(kind)` | `"leaf_"+kind` | 256 × 256 | no | Single leaf cluster; `foliageTex` is the atlas used by materials |
| `glowTex()` | `"glow"` | 64 × 64 | no | Radial glow sprite |
| `shaftTex()` | `"shaft"` | 64 × 256 | no | Vertical fade for light shafts |
| `bannerTex()` | `"banner"` | 128 × 256 | no | Heraldic banner |
| `signTex(mark)` | `"sign_"+mark` | 128 × 64 | no | Signpost icons (`"anvil"`, `"bench"`, `"hive"`, `"bed"`, `"east"`, `"north"`, `"trade"`) |
| `dotTex()` | `"dot"` | 32 × 32 | no | Soft particle sprite (non-sRGB) |

---

## 3. Summary

- **All terrain and ground textures in the repo are procedural.** Zero external image
  files are loaded for terrain surfaces. Every texture is painted onto a `<canvas>` at
  runtime by `textures.ts` or built as a `DataTexture` by `ground.ts`.
- **File-based assets: none identified** in the examined source files.
- **Coordinator action required:** verify against the external Drive asset library
  whether any file-based terrain textures are planned or staged outside the repo.
  This document is repo-only.
