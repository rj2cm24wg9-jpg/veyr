# Terrain Mining — UI Target-Feedback Spec

## 1  Existing HUD / Hotbar Feedback Mechanisms (grounded in code)

### 1.1  Hotbar slot states (`Hotbar.tsx`)

| CSS class / data        | Meaning                                                        |
|-------------------------|----------------------------------------------------------------|
| `is-selected`           | Slot is the current selection (`s.selected`).                  |
| `is-equipped`           | Item is actively equipped (`s.equipped`).                      |
| `is-empty`              | Slot contains no item (`!s.id`).                               |
| `is-consumable`         | Slot holds a consumable; a green dot distinguishes it visually.|

- Selection is driven by `api.hotbarSelect(i)` and by keyboard (1-9, 0) / mouse-wheel.
- A **name label** (`vm-hot-label`) appears for 2 500 ms on selection change, positioned above the bar on desktop and overlaid at vertical centre on mobile/coarse-pointer (`docked` flag derived from `useMedia("(pointer: coarse), (max-width: 720px)")`).
- Consumable re-press hint adapts to input: *"Tap again to use"* on touch vs *"Press N again to use"* on desktop.
- `aria-label` on every slot includes name, count, key number, and consumable action hint. `aria-pressed` tracks selection.

### 1.2  Quest tracker (`HudParts.tsx`)

- `QuestTracker` shows a collapsible objective title + description.
- Collapse state persists via `localStorage` key `veyrmarch.quest.open`.
- Chevron and mark icons are `aria-hidden`; the toggle button carries a full `aria-label` with expanded/collapsed state.

### 1.3  Shared icon conventions

- `ItemIcon` renders per-item SVG at a caller-chosen size (30 px in hotbar).
- A shared `stroke` constant defines consistent line style (`strokeWidth: 2.2`, round caps/joins).

---

## 2  PROPOSAL — Excavation Targeting Feedback

> Everything below is **PROPOSAL**: not yet present in the codebase.
> This spec defines UI feedback only; it does not propose edits to terrain or mining systems.

### 2.1  Targeted-Block Highlight

- When the player aims at a mineable block, a **wireframe outline** is drawn on the block face closest to the camera.
- Outline uses the shared stroke style (`strokeWidth: 2.2`, round joins) for visual consistency.
- Colour: `--clr-target-valid` (default `#f0e2c1`) for mineable, `--clr-target-blocked` (default `#c45040`) for invalid/protected.
- On **mobile (coarse pointer)**: the highlight appears on the block nearest screen-centre; a subtle **crosshair dot** (6 px, same colour) is shown.
- On **desktop (fine pointer)**: the highlight follows the cursor ray; no crosshair is needed.

### 2.2  Hardness / Tool-Gate Indicator

- A small **hardness badge** appears beside the highlight when the block requires a specific tool tier.
- Badge content: tool icon (reuses `ItemIcon`) + tier number.
- If the currently equipped item **meets** the requirement: badge border is `--clr-target-valid`.
- If the equipped item **does not meet** the requirement: badge border is `--clr-target-blocked`, and a **lock icon** is appended (not colour-only — see §2.6).

### 2.3  Mining Progress Feedback

- On sustained interaction (hold click / hold tap), a **radial progress ring** fills around the crosshair/cursor point.
- Ring arc: 2.2 px stroke, colour transitions from `--clr-target-valid` to `#b7cd8e` (the green already used for consumable hints in `Hotbar.tsx`).
- At 100 % the ring briefly flashes and the block breaks.
- If the player releases early, the ring rewinds over 300 ms and resets.
- Progress percentage is exposed via `aria-valuenow` on a live region so screen readers can announce it at intervals.

### 2.4  Yield Preview

- While targeting (before mining begins), a **tooltip** shows expected yields: item icon(s), name(s), and quantity range.
- Tooltip positioning follows the `docked` pattern from `Hotbar.tsx`: below the highlight on desktop, overlay-centred on mobile.
- Style matches `vm-hot-label`: `background: #211b16e0`, `border: 1px solid #725a39`, `border-radius: var(--r-md-l)`, `font-size: var(--fs-caption)`.

### 2.5  Invalid / Protected-Target Feedback

- **Unmineable blocks** (bedrock, quest-locked terrain): highlight uses `--clr-target-blocked`, and the wireframe is **dashed** (distinguishable without colour).
- A **shake micro-animation** (±3 px, 200 ms) plays on the highlight if the player attempts to mine an invalid target.
- A short text toast (*"Cannot mine"* / *"Tool too weak"*) appears in the same live region used for progress, auto-dismissed after 2 000 ms.

### 2.6  Accessibility (not colour-only)

| Signal              | Visual cue beyond colour                        | Assistive cue                                    |
|----------------------|-------------------------------------------------|--------------------------------------------------|
| Valid target         | Solid outline                                   | `aria-label="Mineable: <block name>"`            |
| Invalid target       | Dashed outline + lock icon                      | `aria-label="Protected: <block name>"`           |
| Tool gate unmet      | Lock icon on badge                              | `aria-label` includes "requires <tool> tier <N>" |
| Mining progress      | Radial ring size change                         | `aria-valuenow` on live region (0-100)           |
| Yield preview        | Icon + text (not colour-coded)                  | Tooltip text readable by screen reader           |
| Shake on rejection   | Motion (respects `prefers-reduced-motion: reduce` by substituting opacity pulse) | Toast text in `role="status"` live region |

### 2.7  Mobile vs Desktop Summary

| Aspect              | Desktop (fine pointer)         | Mobile (coarse pointer)          |
|----------------------|-------------------------------|----------------------------------|
| Target acquisition   | Cursor raycast               | Screen-centre raycast + dot      |
| Tooltip position     | Below highlight              | Overlay centre (docked pattern)  |
| Progress ring origin | Cursor position              | Screen centre                    |
| Action hint text     | "Hold click to mine"         | "Hold to mine"                   |

---

## 3  Acceptance Checks

1. Aiming at a mineable block shows a solid wireframe highlight within one frame.
2. Aiming at a protected/unmineable block shows a dashed highlight with `--clr-target-blocked` and a lock icon.
3. Equipping a tool below the required tier displays the hardness badge with lock icon and blocked border.
4. Holding the mine action fills the radial progress ring proportionally to elapsed / required time.
5. Releasing the mine action before completion rewinds the ring within 300 ms.
6. Completing the ring breaks the block and briefly flashes the ring.
7. Yield preview tooltip appears on hover/target before mining begins and matches `vm-hot-label` styling.
8. On `(pointer: coarse)` devices, a centre-screen crosshair dot is visible and tooltips use the docked layout.
9. All colour-based signals have a non-colour alternative (dash pattern, icon, or shape change).
10. `prefers-reduced-motion: reduce` replaces the shake animation with an opacity pulse.
11. Screen reader announces block name, protection status, tool requirement, and mining progress via live regions.
12. Toast messages auto-dismiss after 2 000 ms and do not stack more than one at a time.
