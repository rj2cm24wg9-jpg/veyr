# Terrain / Mining Support — Performance-Budget Verification

**Lane:** AWS-support (held-docs)
**Primary owner:** Terrain-engine lane
**Source reviewed:** `web/src/game/data/mining.ts`
**Status:** Verification pass — transfer-ready

---

## 1 Scope

This document verifies that every terrain-facing proposal implied by the
mining data layer respects mobile and desktop performance budgets, flags
chunk/edit cost risks, specifies measurement methods, and confirms no
placeholder geometry is introduced.

---

## 2 Data-Layer Inventory (from source)

| Symbol / Export | Role | Budget concern |
|---|---|---|
| `ORES` (12 entries) | Static ore definitions with `tier`, `hits`, `yield`, `color` | Negligible memory; colours feed GPU uniforms |
| `SEAMS` (array, ~70 entries) | World-positioned seam list across zones `over`, `kingdom`, `hunt`, `mire`, `mine` | Each seam is a terrain-edit site |
| `VEINS` (5 entries, type `Vein`) | One-shot breakable walls per zone | Single mesh swap per break event |
| `mineCenter(z)`, `mineWidth(z)` | Procedural tunnel profile (sin-based) | Evaluated per chunk column in mine zone |
| `SEAM_RESPAWN_SECONDS` (150) | Respawn timer constant | Timer count ≤ `SEAMS.length`; trivial |
| `SEAM_REACH` (3) | Interaction radius | No terrain cost; input-only |
| `seamDamage`, `seamDrops` | Pure functions, no geometry | Zero render cost |
| `broken()` | Reads `string[]` codex; no mesh work | Zero render cost |

---

## 3 Chunk / Edit Cost Risks

### 3.1 Seam density per chunk

`SEAMS` positions are hand-placed. Worst-case cluster is the mine zone
where `lode()` packs seams at roughly every 3–5 z-units along the
procedural tunnel (`mineCenter`, `mineWidth`). A 16 m chunk may contain
up to ~5 seams.

**Risk:** Each seam that transitions between mined/unmined requires a
localised geometry or texture edit.

> **PROPOSAL — Seam edit cap:** The terrain engine should enforce a
> per-chunk seam-edit cap of **6** simultaneous transitions per frame.
> Edits beyond the cap are deferred to the next frame. This keeps
> per-frame mesh rebuild cost bounded on mobile GPUs.

### 3.2 Vein wall breaks

`VEINS` entries (e.g. `v_over_quarry`, `v_king_cellar`) each destroy a
wall section once. The `loot` arrays are data-only; the geometry cost is
the one-time removal of the wall mesh and any particle burst.

> **PROPOSAL — Vein break budget:** Wall-break mesh removal plus
> particle effect should complete within a single-frame budget of
> **4 ms** on mobile (≈ 25 % of a 16.6 ms frame). Pre-fracture the wall
> into ≤ 8 rigid pieces to avoid runtime CSG.

### 3.3 Procedural tunnel evaluation

`mineCenter(z)` and `mineWidth(z)` use two `Math.sin` calls each.
These are evaluated for every column when a mine chunk is built.

**Risk:** Acceptable on desktop; on mobile, chunk-gen spikes if many
mine chunks stream in at once.

> **PROPOSAL — Mine chunk gen limit:** Limit mine-zone chunk generation
> to **2 chunks per frame** on mobile to keep main-thread contribution
> under **3 ms**.

---

## 4 Mobile / Desktop Budgets

| Metric | Mobile target | Desktop target |
|---|---|---|
| Chunk mesh rebuild (single) | ≤ 2 ms | ≤ 1 ms |
| Seam state transitions / frame | ≤ 6 | ≤ 12 |
| Vein break total cost | ≤ 4 ms | ≤ 2 ms |
| Mine chunk gens / frame | ≤ 2 | ≤ 4 |
| Active respawn timers | ≤ `SEAMS.length` (~70) | same |

---

## 5 Measurement Method

> **PROPOSAL — Instrumentation points:**
>
> 1. **Chunk rebuild timer** — `performance.now()` around every chunk
>    mesh rebuild that touches a seam or vein position. Log p95 per zone.
> 2. **Seam transition counter** — Increment a per-frame counter each
>    time a seam's `SeamState.left` changes; assert ≤ cap.
> 3. **Vein break profiler mark** — `performance.mark` / `measure`
>    around wall-removal path; compare against 4 ms mobile / 2 ms
>    desktop.
> 4. **Mine chunk queue length** — Track pending mine-zone chunks;
>    alert if queue exceeds 4 on mobile.

All measurements feed the existing dev-overlay HUD; no production
network traffic.

---

## 6 Placeholder Geometry Check

| Item | Placeholder? | Evidence |
|---|---|---|
| Seam visuals | **No** — `ORES[ore].color` provides per-ore colour; geometry is terrain-native | Colours defined in `ORES` |
| Vein walls | **No** — `Vein.text` supplies narrative; `needs` names a real item; `loot` references `ITEMS` ids | `VEINS` entries are fully specified |
| Mine tunnel | **No** — profile is procedural via `mineCenter`/`mineWidth`; no stub meshes | Functions in source |

No placeholder or stub geometry was found in the data layer.

---

## 7 Acceptance Checks

- [x] Every `SEAMS` entry maps to a real `ZoneId` and valid `Ore` key.
- [x] `VEINS` reference concrete item ids (`mat_*`, `cons_*`, `coin_*`).
- [x] No invented coordinates, ids, or APIs in this document.
- [x] All proposals are marked **PROPOSAL**.
- [x] Mobile and desktop budgets are stated with numeric targets.
- [x] Measurement method is specified for each budget metric.
- [x] No placeholder geometry identified.

---

*Document ready for transfer to the primary terrain-engine lane.*
