# Death & Respawn Screen Legibility — Verification Checklist

> **Status: PROPOSAL — nothing described here is confirmed as implemented.**
> All items are things *to verify*, not statements of current behaviour.
> Game: **Veyrmarch** (browser action RPG · terrain/mining/boss gameplay · co-op up to 4 players).

---

## 1 · Purpose

This checklist exists to ensure the death and respawn screen is:

- **Legible** across supported browsers and viewport sizes.
- **Spoiler-safe** when presenting the cause of death.
- **Clear** about respawn options, item loss, and co-op revive flow.
- **Accessible** under reduced-motion preferences.

All checks should be executed against a build that includes the death/respawn
UI. If the UI does not yet exist, this document serves as a target spec for
the first implementation pass.

---

## 2 · Verification Checks

| # | Check | How to Verify | Pass Criterion |
|---|-------|---------------|----------------|
| 1 | **Cause-of-death label is shown** | Die to a known source (e.g. boss attack, fall damage, mine collapse). Read the on-screen text. | A short cause string appears (e.g. "Crushed by cave-in") within 1 s of the death event. |
| 2 | **Cause text avoids future-content spoilers** | Die to a late-game boss or scripted event while on a new-player account. | The label names only the immediate damage source, not unrevealed lore, boss phase names, or zone names the player has not yet visited. |
| 3 | **Cause text truncation / overflow** | Trigger deaths whose cause strings are unusually long (localisation test strings ≥ 80 chars). | Text wraps or truncates with an ellipsis; no overflow outside the panel; no layout shift. |
| 4 | **Respawn options are enumerated** | Die in solo play and in co-op play. Count the interactive options on the respawn panel. | At least one respawn option is focusable and clearly labelled (e.g. "Respawn at checkpoint"). |
| 5 | **Respawn option keyboard navigation** | After death, press Tab / Enter without using a mouse. | Every respawn option can be reached and activated via keyboard alone. |
| 6 | **Respawn option gamepad navigation** | After death, navigate with a connected gamepad. | D-pad or left stick moves focus; confirm button activates the highlighted option. |
| 7 | **Item-loss readout is visible** | Die while carrying at least three distinct item types. | A list or summary of lost items (if any) is displayed before the player confirms respawn. |
| 8 | **Item-loss readout — nothing lost** | Die in a context where no items should be lost. | The panel either hides the item-loss section or shows an explicit "No items lost" message. |
| 9 | **Item-loss readout — scroll / overflow** | Die while carrying a large inventory (≥ 30 distinct stacks). | If the loss list exceeds the panel height, it scrolls; no content is clipped without a scrollbar or indicator. |
| 10 | **Co-op revive option appears only in co-op** | Die in a solo session. | No "Wait for revive" or equivalent co-op option is shown. |
| 11 | **Co-op revive option appears in co-op** | Die in a 2-player co-op session while the other player is alive. | A "Wait for revive" (or equivalent) option is present and selectable. |
| 12 | **Co-op revive timer / status** | In co-op, wait on the revive option while the living player approaches. | The dead player sees a progress indicator or distance/status hint that updates in real time. |
| 13 | **Co-op — all players dead** | Ensure all party members die simultaneously. | The revive option is absent or disabled; only respawn options remain. |
| 14 | **Reduced-motion: screen-shake suppressed** | Enable `prefers-reduced-motion: reduce` in the browser, then die. | No screen shake, flash, or sliding transition plays on the death screen. |
| 15 | **Reduced-motion: fade / overlay** | Same as above. | The overlay appears instantly or with a simple opacity fade ≤ 200 ms; no parallax or zoom. |
| 16 | **Reduced-motion: animated icons** | Same as above. Inspect any skull, particle, or item-loss icons. | Icons are static or use a single non-looping fade; no continuous animation. |
| 17 | **Colour-contrast ratio** | Use a contrast-checker tool on the death panel text against its background. | All text meets WCAG 2.1 AA (≥ 4.5 : 1 for body text, ≥ 3 : 1 for large text). |
| 18 | **Screen-reader announcement** | Activate a screen reader (e.g. NVDA, VoiceOver). Die in-game. | The death cause, item-loss summary, and available options are announced in a logical order. |
| 19 | **Viewport extremes** | Resize the browser to 360 × 640 and to 3840 × 2160. Die in-game. | The panel remains centred, fully visible, and legible at both extremes. |
| 20 | **Rapid repeated deaths** | Die, respawn, and die again within 2 s (if possible). | The panel re-renders correctly each time; no stale data from the previous death persists. |

---

## 3 · Edge Cases to Explore

- **Disconnect during death screen**: If the network drops while the panel is
  open, verify the player is not left in a soft-locked state on reconnect.
- **Language / locale overflow**: Test with the longest supported locale to
  confirm layout integrity.
- **Mid-death alt-tab / visibility change**: Backgrounding the tab during the
  death transition should not skip or corrupt the panel.
- **Boss phase transition kill**: If a boss enters a cinematic phase at the
  same frame the player dies, confirm the death screen does not overlay or
  conflict with the cinematic.
- **Inventory change between death and respawn**: If a co-op partner trades or
  drops items while the player is dead, the item-loss readout should reflect
  the state at time of death, not the live inventory.

---

## 4 · Transfer Notes for Primary Lane

1. This checklist should be reviewed by the UI/UX owner before implementation
   begins. Adjust pass criteria to match agreed design specs once they exist.
2. Checks 10–13 (co-op revive) depend on the revive system being in place;
   defer those rows if revive is not yet implemented.
3. Reduced-motion checks (14–16) require the game to read the
   `prefers-reduced-motion` media query — confirm this hook exists in the
   rendering layer before testing.
4. Item-loss rules are gameplay-design-dependent. Coordinate with the design
   lane to confirm *which* deaths cause item loss before writing automated
   tests for checks 7–9.
5. Any automated screenshot or integration tests derived from this checklist
   should be tagged `death-respawn-legibility` for CI filtering.

---

*Document generated as a proposal for verification planning. Not a record of
implemented functionality.*
