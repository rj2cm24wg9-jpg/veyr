# Flash-Sensitivity Verification — Terrain / Mining & Boss Support

**Lane:** AWS-lane (supporting)
**Primary owner:** Terrain-engine lane
**Source reviewed:** `web/src/game/data/mining.ts`
**Scope:** Verify that terrain-side mining visuals and boss-support proposals respect flashing-light limits, offer warnings and reduction options, and never signal by flash alone. Preserve all existing boss order and ids.

---

## 1  Audit Scope

This document covers every visual event implied by the data in `mining.ts`:

| Event category | Relevant symbols | Notes |
|---|---|---|
| Seam hit feedback | `ORES[ore].color`, `seamDamage()`, `ORES[ore].hits` | Each ore defines a single `color` hex; hit counts range 3–7. |
| Seam break / yield | `seamDrops()`, `SEAM_RESPAWN_SECONDS` | Loot spawn after final hit; seam resets after 150 s. |
| Vein wall break | `VEINS[]`, `veinRefusal()` | One-time rockfall removal per vein id (`v_over_quarry` … `v_waste_ossuary`). |
| Ore-colour palette | `ORES` colour fields (e.g. `0xa066d6` amethyst, `0xf0c94a` gold) | Rendered on seam geometry and particles. |

Boss ids referenced by vein tier gates (`v_mire_vault` tier 6, `v_waste_ossuary` tier 7) are **not modified** by any proposal below; vein `id` values and their ordering in the `VEINS` array are preserved exactly.

---

## 2  Flashing-Light Risk Points

### 2.1  Seam hit loop

`ORES[ore].hits` allows up to 7 rapid strikes. If each strike triggers a full-screen or large-area luminance change at the ore's `color`, a player swinging at maximum attack speed could exceed **3 flashes per second** — the WCAG 2.3.1 / Harding-test threshold.

### 2.2  Vein wall break

Each `Vein` entry produces a single dramatic event (rockfall clear). A burst particle effect using the ore colour against a dark mine interior could create a high-contrast transition.

### 2.3  Mine tunnel lighting

`mineCenter()` and `mineWidth()` use sinusoidal functions. If a dynamic light source tracks the player through the tunnel, the narrowing/widening could modulate reflected luminance rhythmically during movement.

---

## 3  Proposals

> All items below are **PROPOSAL** — they require primary-lane review and acceptance before any implementation.

### PROPOSAL 3.1 — Per-strike flash cap

Clamp the luminance delta of any single seam-hit particle burst so that consecutive hits at maximum input rate cannot exceed **3 flashes per second** at any screen area ≥ 25 % of the viewport. Implementation should reference the existing `seamDamage()` return (0, 1, or 2) only to scale particle count, **not** peak brightness.

### PROPOSAL 3.2 — Vein-break transition ramp

For every `Vein` in the `VEINS` array (ids `v_over_quarry`, `v_king_cellar`, `v_hunt_den`, `v_mire_vault`, `v_waste_ossuary` — order and ids unchanged), ramp the rockfall flash over ≥ 350 ms rather than a single-frame pop. This keeps the peak-to-trough luminance rate below the Harding limit.

### PROPOSAL 3.3 — "Reduce flashing" user option

Add a player-facing accessibility toggle (name TBD by primary lane). When active:

- Seam-hit particles use a desaturated, lower-contrast variant of `ORES[ore].color`.
- Vein-break uses a slow dissolve (≥ 600 ms) instead of a burst.
- Mine tunnel ambient light changes are smoothed with a ≥ 500 ms lerp.

### PROPOSAL 3.4 — No flash-only signalling

Every gameplay-critical signal currently implied by mining data must have a **non-flash** redundant cue:

| Signal | Flash cue today | Required redundant cue |
|---|---|---|
| Seam hit registered | Colour burst at `ORES[ore].color` | Audio hit SFX + on-screen hit counter decrement (`hits` remaining). |
| Seam depleted | Final burst + loot spawn | Loot pickup prompt text + SFX. |
| Vein wall breakable | — | `veinRefusal()` already returns descriptive text; no flash needed. |
| Vein wall broken | Rockfall VFX | `Vein.text` narrative string displayed; loot list shown. |
| Pick too weak | — | `veinRefusal()` text string (already non-visual). |

### PROPOSAL 3.5 — Photosensitivity warning at launch

Display a static (non-flashing) warning screen before the first mine entry or seam interaction, informing the player of potential flashing effects and directing them to the reduction option from Proposal 3.3.

---

## 4  Boss Order & Id Preservation Check

The five `Vein` entries gate progression by `tier`. Verification that no proposal alters order or ids:

| Index | `id` | `tier` | Zone | Preserved? |
|---|---|---|---|---|
| 0 | `v_over_quarry` | 2 | `over` | ✅ |
| 1 | `v_king_cellar` | 3 | `kingdom` | ✅ |
| 2 | `v_hunt_den` | 4 | `hunt` | ✅ |
| 3 | `v_mire_vault` | 6 | `mire` | ✅ |
| 4 | `v_waste_ossuary` | 7 | `waste` | ✅ |

No proposal above adds, removes, reorders, or renames any vein id. The `needs` strings and `loot` arrays are display-only references and remain untouched.

---

## 5  Acceptance Checks (for primary lane)

- [ ] Confirm per-strike luminance delta stays below 3 Hz at ≥ 25 % viewport area (Proposal 3.1).
- [ ] Confirm vein-break ramp duration ≥ 350 ms (Proposal 3.2).
- [ ] Confirm "Reduce flashing" toggle exists and affects all three contexts (Proposal 3.3).
- [ ] Confirm every mining signal has a non-flash redundant cue per the table (Proposal 3.4).
- [ ] Confirm photosensitivity warning displays before first mine/seam interaction (Proposal 3.5).
- [ ] Confirm `VEINS` array order and all five ids are unchanged after integration.
- [ ] Confirm `SEAMS` coordinates, `ORES` data, and `seamDamage()`/`seamDrops()` logic are unmodified.

---

*This document is transfer-ready for the primary terrain-engine lane. All items marked PROPOSAL require explicit acceptance before work begins. No game code has been edited.*
