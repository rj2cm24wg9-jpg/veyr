# Crosshair Customisation — Verification Checklist

> **⚠️ PROPOSAL — This document describes checks to perform, not implemented
> features. Nothing below should be read as confirmation that a setting or
> behaviour already exists in Veyrmarch.**

---

## 1 · Purpose

Veyrmarch's terrain spans sunlit desert, snow glare, deep caves, and boss
arenas with heavy particle effects. A customisable crosshair must remain
legible across all of these contexts for solo and co-op (up to 4 players)
sessions. This checklist covers the properties that should be verified once a
crosshair-customisation feature is available for testing:

- Size
- Colour (including presets and free-pick)
- Opacity / transparency
- Centre dot toggle
- Visibility against bright terrain and in dark caves

---

## 2 · Verification Checks

| # | Check | How to Verify | Pass Criterion |
|---|-------|---------------|----------------|
| 1 | **Size — minimum** | Set crosshair size to the smallest offered value. Walk through an open terrain area. | Crosshair renders at the expected pixel dimensions; no sub-pixel artefacts. |
| 2 | **Size — maximum** | Set crosshair size to the largest offered value. Engage a boss encounter. | Crosshair does not obscure critical gameplay feedback (health bars, telegraphs). |
| 3 | **Size — mid value** | Set a middle size value. Resize the browser window to the smallest supported resolution. | Crosshair scales or clamps appropriately; remains fully on-screen. |
| 4 | **Colour — preset swap** | Cycle through every preset colour option. | Each preset applies immediately; hue matches its label. |
| 5 | **Colour — custom pick** | If a free-colour picker is provided, choose an arbitrary RGB value. | Rendered crosshair colour matches the chosen value (screenshot compare). |
| 6 | **Colour — persistence** | Set a custom colour, close and reopen the settings panel. | Previously chosen colour is still selected. |
| 7 | **Opacity — fully opaque** | Set opacity to 100 %. | Crosshair shows no transparency against a mid-tone background. |
| 8 | **Opacity — semi-transparent** | Set opacity to roughly 50 %. | Background terrain is partially visible through the crosshair. |
| 9 | **Opacity — minimum usable** | Set opacity to the lowest allowed value. | Crosshair is still perceptible; setting does not allow 0 % if that would hide it entirely. |
| 10 | **Centre dot — enable** | Toggle centre dot on. | A dot appears at the exact centre of the crosshair. |
| 11 | **Centre dot — disable** | Toggle centre dot off. | Dot disappears; no residual pixel remains. |
| 12 | **Centre dot — respects colour** | Change crosshair colour while centre dot is enabled. | Dot colour updates to match (or to its own designated colour if independent). |
| 13 | **Bright terrain visibility** | Walk onto the brightest terrain type (e.g., snow or sand at midday). | Crosshair remains clearly distinguishable without manual adjustment. |
| 14 | **Cave / dark visibility** | Enter the darkest cave environment available. | Crosshair remains clearly distinguishable. |
| 15 | **Boss arena particles** | Trigger a boss ability with heavy particle or glow effects. | Crosshair is not lost behind VFX layers. |
| 16 | **Mining interaction** | Begin a mining action on a terrain node. | Crosshair state (visible/hidden/changed) behaves as designed during the interaction. |
| 17 | **Co-op — host settings** | In a 4-player session, host changes crosshair settings. | Changes apply only to the host's view; other players are unaffected. |
| 18 | **Co-op — client settings** | A non-host player changes crosshair settings mid-session. | Settings apply locally without desyncing gameplay. |
| 19 | **Settings saved across sessions** | Configure crosshair, close the browser tab, relaunch. | All crosshair settings restore to the previously saved values. |
| 20 | **Reset to default** | If a "reset" or "default" action is provided, activate it. | All crosshair properties return to their default values in one step. |

---

## 3 · Edge Cases

- **Rapid toggling** — Quickly enable/disable the centre dot and change size
  in succession. Verify no visual glitch or stuck state.
- **Extreme aspect ratios** — Test on ultra-wide (21 : 9) and narrow
  (4 : 3 letterboxed) viewports to confirm the crosshair stays centred.
- **Tab-out / focus loss** — Alt-tab away and return. Crosshair should
  reappear without requiring a settings re-apply.
- **Multiple monitors / DPI scaling** — If the browser window is moved to a
  display with different DPI, the crosshair should re-render at the correct
  physical size.
- **Colour-blind consideration** — Note whether any preset colours are
  labelled for colour-blind friendliness; if so, verify contrast against the
  five terrain types listed above.

---

## 4 · Transfer Notes for the Primary Lane

1. This checklist is **not** a test plan — it is a verification outline to be
   expanded once implementation details (setting ranges, storage mechanism,
   render layer) are confirmed.
2. Checks 13 – 16 depend on specific terrain and encounter assets; coordinate
   with the environment art lane for representative test scenes.
3. Co-op checks (17 – 18) require a networked session; local-only stubs are
   insufficient.
4. Any adaptive-outline or dynamic-contrast feature (e.g., automatic dark
   stroke on bright backgrounds) should be added as new rows in the table
   above once designed.
5. File bugs against this checklist using the tag
   `crosshair-customisation-verify` so they can be traced back here.

---

*Document status: PROPOSAL — awaiting implementation milestone before first
verification pass.*
