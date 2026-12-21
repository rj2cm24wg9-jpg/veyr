# Held-Docs Text-Size Verification

> **Lane:** AWS / Supporting  
> **Owner:** Primary (terrain) lane  
> **Source truth:** `web/src/game/data/mining.ts`  
> **Purpose:** Ensure scalable text and HUD elements never clip tool, material, or quest information at large accessibility sizes. Flag gaps and propose fixes.

---

## 1  Scope

This document covers every player-visible string that originates from the mining data layer and is rendered in a HUD or held-docs overlay. It does **not** propose game-code edits; all items marked **PROPOSAL** are for the primary lane to accept or reject.

---

## 2  Text Strings Derived from Mining Data

### 2.1  Ore / Material Names

Each key in `ORES` (`web/src/game/data/mining.ts`) maps to an `item` id that resolves to a display name via `ITEMS` (`web/src/game/data/items.ts`). Ores to verify at maximum text scale:

| Ore key | Item id | Yield |
|---|---|---|
| `stone` | `mat_stone` | 3 |
| `copper` | `mat_copper` | 3 |
| `coal` | `mat_coal` | 3 |
| `iron` | `mat_iron` | 3 |
| `blackiron` | `mat_black_iron` | 2 |
| `graveiron` | `mat_grave_iron` | 2 |
| `tin` | `mat_tin` | 3 |
| `amethyst` | `gem_amethyst` | 1 |
| `silver` | `mat_silver` | 2 |
| `gold` | `mat_gold` | 2 |
| `sapphire` | `gem_sapphire` | 1 |
| `ruby` | `gem_ruby` | 1 |

**Flag:** `mat_black_iron` and `mat_grave_iron` are the longest material ids. Their resolved display names must be checked for clipping at 200 % text scale in the loot popup and inventory tooltip.

### 2.2  Tool Requirement Strings (`veinRefusal`)

`veinRefusal()` builds two sentence templates:

- *"The rock is packed tight with ore. It wants {needs}, and you carry no pick at all."*
- *"Your pick skates off it. This wall wants {needs} or better."*

The `needs` field on each `Vein` entry can be long:

| Vein id | `needs` value |
|---|---|
| `v_over_quarry` | `"a Stone Pick"` |
| `v_king_cellar` | `"a Copper Pick"` |
| `v_hunt_den` | `"an Iron Pick"` |
| `v_mire_vault` | `"the Fangbreaker Pickaxe"` |
| `v_waste_ossuary` | `"the Soulbreaker Pickaxe"` |

**Flag:** `"the Fangbreaker Pickaxe"` and `"the Soulbreaker Pickaxe"` are the longest `needs` values. When interpolated into the refusal sentence at 200 % scale the full string exceeds 80 characters. Verify no single-line HUD toast clips.

### 2.3  Vein Discovery Text

Each `Vein` carries a `text` field shown on first break. Longest entry:

- `v_waste_ossuary.text` — 93 characters.
- `v_mire_vault.text` — 80 characters.

**Flag:** These must word-wrap correctly in the held-docs overlay at 150 % and 200 % scale without truncation.

### 2.4  Loot Arrays

`seamDrops()` returns up to two item–quantity pairs. `Vein.loot` arrays contain up to three pairs (e.g. `v_waste_ossuary` yields `mat_grave_iron`, `cons_last_rites`, `coin_crown`). Verify the loot list container can display three rows at maximum text size without overflow.

---

## 3  Verification Matrix

| Check id | Element | Scale | Pass criteria |
|---|---|---|---|
| TS-01 | Ore tooltip (longest: `mat_grave_iron`) | 200 % | No clipping, full name visible |
| TS-02 | Vein refusal toast (longest `needs`) | 200 % | Text wraps; no truncation |
| TS-03 | Vein discovery overlay (`text`) | 150 %, 200 % | Word-wrap; scroll if needed |
| TS-04 | Loot popup (3-row vein loot) | 200 % | All rows visible, no overflow |
| TS-05 | `pickFor()` result in HUD hint | 200 % | Pick name not clipped |
| TS-06 | `zoneBand()` ore list in zone panel | 200 % | All ore names listed without clip |
| TS-07 | Seam hit counter during mining | 200 % | Digits (max `7` from `graveiron`) visible |

---

## 4  Proposals

> All items below are **PROPOSAL** — for primary-lane review only.

1. **PROPOSAL — Max-width guard on refusal toasts.** The HUD toast rendering the `veinRefusal()` string should use a max-width of 90 % viewport with word-wrap, not a fixed-pixel width, so interpolated `needs` values like `"the Soulbreaker Pickaxe"` do not clip at large scales.

2. **PROPOSAL — Scrollable vein discovery overlay.** The held-docs panel that shows `Vein.text` should allow vertical scroll when content exceeds the container at ≥ 150 % text scale, rather than truncating.

3. **PROPOSAL — Dynamic loot-list height.** The loot popup should size its container to the number of rows (up to 3 per `VEINS` loot arrays) multiplied by the current line-height, preventing overflow when `cons_last_rites` or `cons_greater_draught` names are rendered at 200 %.

4. **PROPOSAL — Ellipsis fallback with expand.** Where a fixed-height constraint is unavoidable, apply text-overflow ellipsis with a tap-to-expand affordance so no information is permanently hidden.

---

## 5  Acceptance Checks

- [ ] Every cell in the Verification Matrix (§ 3) passes at stated scale on a 1280 × 720 minimum viewport.
- [ ] No ore name, tool requirement, or discovery text is truncated or overlaps adjacent UI.
- [ ] Loot popups for all five `VEINS` entries display every item row without scrollbar or clipping at 200 %.
- [ ] `pickFor()` hint text remains fully readable when the resolved pick name is at its longest.
- [ ] Proposals accepted by primary lane are implemented and re-verified.

---

*Document generated for primary-lane transfer. No game code was modified.*
