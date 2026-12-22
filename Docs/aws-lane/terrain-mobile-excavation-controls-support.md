# Mobile Excavation Controls Support

Support document for the primary terrain-engine lane.
Covers touch targeting, aim assist, cancel/undo, one-handed reach, and acceptance tests for small-screen mining.

---

## 1  Current Mining Data (read-only reference)

Source: `web/src/game/data/mining.ts`

| Symbol / Constant | Value | Relevance to mobile controls |
|-|-|-|
| `SEAM_REACH` | 3 (metres) | Maximum interaction distance; touch target must ray-cast within this radius. |
| `SEAM_RESPAWN_SECONDS` | 150 | After depletion the seam is inert; UI must reflect this to prevent wasted taps. |
| `ORES[ore].hits` | 3–7 per ore type | Number of successive hits required; sustained tap/hold must be comfortable one-handed. |
| `ORES[ore].tier` | 2–7 | `seamDamage()` returns 0 when `pickTier < tier`; aim-assist should not lock onto un-breakable seams. |
| `seamDamage(ore, pickTier)` | 0, 1, or 2 | Zero means the pick is too weak; touch feedback must convey "no effect" distinctly. |
| `seamDrops(ore, pickTier)` | item + yield pairs | Loot toast positioning must not occlude the next tap target. |
| `Seam.face` | boolean | `true` = wall-face seam (horizontal hit); `false` = floor/ground seam (downward hit). Aim direction differs. |
| `mineCenter(z)`, `mineWidth(z)` | sinusoidal tunnel shape | Tunnel narrows to ~5.2 m; touch zones overlap in tight corridors. |
| `VEINS` array | 5 one-time breakable walls | Each has a `tier` and a `veinRefusal()` message; long-press inspect must surface this text. |
| `veinRefusal(v, pickTier)` | refusal string or null | Displayed on failed tap; must be readable at small-screen font sizes. |

---

## 2  Touch Targeting

### 2.1  Ray-cast from touch point

**PROPOSAL** — On `touchstart`, cast a ray from the camera through the touch coordinate.
Accept the first `Seam` or `Vein` whose collider centre is within `SEAM_REACH` of the player.

### 2.2  Directional digging

`Seam.face === true` seams sit on vertical walls (horizontal swing).
`Seam.face === false` seams sit on the ground (downward swing).

**PROPOSAL** — Derive swing direction from the dot-product of the ray and the world-up vector:
- |dot| > 0.7 → downward dig animation
- otherwise → lateral dig animation

This lets the player dig straight down by tapping near their feet without a separate mode toggle.

### 2.3  Tap-area inflation

**PROPOSAL** — Inflate each seam's screen-space hit area to a minimum of 44 × 44 CSS-px (Apple HIG / WCAG 2.5.8).
When two inflated areas overlap (common in narrow mine corridors per `mineWidth(z)`), prefer the seam closest to the ray origin.

---

## 3  Aim Assist

**PROPOSAL** — When exactly one seam is within `SEAM_REACH` and within 30° of the touch-ray, snap the crosshair to it.

Rules:
1. Skip seams where `seamDamage(ore, pickTier) === 0` — the player cannot break them.
2. Skip seams whose `SeamState.left === 0` and `Date.now() < resetAt` (depleted, respawn pending per `SEAM_RESPAWN_SECONDS`).
3. For `VEINS`, skip entries already in the player's broken set (`broken(mg, id)`).
4. If multiple candidates tie, prefer the one with the smallest screen-space distance to the touch point.

---

## 4  Cancel / Undo Affordances

### 4.1  Cancel mid-swing

Mining requires `ORES[ore].hits` successive hits. Between hits:

**PROPOSAL** — A drag-away gesture (> 48 px from initial touch) cancels the current swing sequence. Partial damage is retained in `SeamState.left`; no undo of already-landed hits.

### 4.2  Vein confirmation

`VEINS` are one-time breaks with significant loot.

**PROPOSAL** — Before the first hit on a `Vein`, show a confirmation sheet:
- Vein description (`Vein.text`)
- Required pick (`Vein.needs`)
- Loot preview (`Vein.loot` item ids resolved via `ITEMS`)
- "Break" / "Cancel" buttons, each ≥ 48 × 48 CSS-px.

### 4.3  Refusal feedback

When `veinRefusal()` returns non-null, display the string as a dismissible toast anchored above the thumb zone (see §5).

---

## 5  One-Handed Reach

**PROPOSAL** — Place all excavation controls in the lower-right quadrant (right-handed default; mirror for left-handed in settings).

| Element | Placement | Min size |
|-|-|-|
| Swing / tap target | Wherever the seam projects on screen | 44 × 44 px inflated (§2.3) |
| Cancel drag zone | Radial from touch origin | 48 px radius |
| Vein confirm sheet | Bottom sheet, ≤ 50 % screen height | Buttons 48 × 48 px |
| Loot toast | 16 px above thumb resting arc (~bottom 25 %) | Font ≥ 14 sp |
| `veinRefusal` toast | Same region | Font ≥ 14 sp |

Ensure no interactive element sits in the top 40 % of a ≤ 6″ screen during active mining.

---

## 6  Acceptance Tests — Small Screens (≤ 375 × 667 logical px)

| # | Test | Pass criteria |
|-|-|-|
| T1 | Tap a `face === false` ground seam at player's feet | Downward dig animation plays; `seamDamage` > 0 for equipped pick. |
| T2 | Tap a `face === true` wall seam in the mine at `mineWidth` ≈ 5.2 m | Lateral dig animation plays; no mis-target on opposite wall. |
| T3 | Tap a seam where `seamDamage === 0` | "No effect" feedback shown; no damage applied; aim-assist does not lock. |
| T4 | Complete all `ORES[ore].hits` taps on a copper seam (`hits: 4`) one-handed | Drops (`seamDrops`) appear; thumb never leaves bottom-right quadrant. |
| T5 | Drag-away mid-sequence on an iron seam (`hits: 5`) | Swing cancels; `SeamState.left` preserves partial progress. |
| T6 | Long-press a `Vein` with insufficient pick | `veinRefusal()` message legible; no loot granted. |
| T7 | Confirm-break `v_over_quarry` (tier 2) with valid pick | Confirmation sheet fits screen; loot toast does not occlude next target. |
| T8 | Two seams < 44 px apart in narrow mine corridor | Aim-assist selects nearest; no dead zone between them. |
| T9 | Depleted seam tapped before `SEAM_RESPAWN_SECONDS` elapses | Visual "cooldown" indicator shown; tap is no-op. |
| T10 | Left-handed mode enabled | All controls mirror to lower-left quadrant; tests T1–T9 re-pass. |

---

## 7  Open Questions for Primary Lane

1. Does the terrain engine expose per-seam colliders, or should this lane propose a collider-generation pass from `SEAMS` coordinates?
2. Is the swing animation system driven by the terrain engine or a separate animation controller?
3. Should `SeamState` persistence (currently device-local per the codex note in `mining.ts`) sync to a server for mobile cloud-save?

---

*All items marked PROPOSAL are suggestions for the primary lane to accept, modify, or reject. No game code has been changed.*
