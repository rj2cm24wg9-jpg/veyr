# HUD & Display Scaling — Verification Checklist

> **STATUS: PROPOSAL — nothing described below is confirmed as implemented.**
> This document lists things that *should* be verified, not things that already pass.
> Treat every item as an open question until tested against a running build.

---

## 1 · Purpose

Veyrmarch is a browser-based action RPG (terrain traversal, mining, boss encounters, up to 4-player co-op). Because it runs in a browser tab, the HUD must remain usable across a wide range of viewport sizes, pixel densities, and user-chosen scale settings. This checklist covers:

- UI scale options (if any exist or are planned)
- Minimap legibility at every supported resolution
- Prompt and tooltip overlap at small or narrow viewports
- Co-op HUD stacking (multiple player frames, shared objective prompts)

---

## 2 · Verification Checks

| # | Check | How to Verify | Pass Criterion |
|---|-------|---------------|----------------|
| 1 | **Default scale at 1920×1080** | Open the game in a 1920×1080 browser window. Inspect every persistent HUD element (health, stamina, inventory bar, minimap, objective prompt). | All elements are fully visible, non-overlapping, and readable without squinting. |
| 2 | **Default scale at 1280×720** | Resize or open at 1280×720. Repeat element inspection. | No element is clipped by the viewport edge; text remains ≥ 12 px effective size. |
| 3 | **Minimum viable viewport (960×540)** | Resize to 960×540. Interact with every HUD element. | Core gameplay HUD (health, minimap, prompts) is still usable. Decorative elements may hide gracefully. |
| 4 | **Ultra-wide (2560×1080 or 21:9)** | Open at an ultra-wide resolution. | HUD anchors to expected corners/edges; no element drifts to the center or stretches. |
| 5 | **Portrait / extreme narrow (e.g. 540×960)** | Resize to a tall, narrow viewport. | Game either letterboxes or reflows HUD without overlapping interactive elements. |
| 6 | **Browser zoom 125 %** | Set browser zoom to 125 % at 1920×1080. | HUD scales proportionally; no overflow or scroll bars appear on the game canvas. |
| 7 | **Browser zoom 75 %** | Set browser zoom to 75 %. | Elements remain legible; click/touch targets still align with visual positions. |
| 8 | **High-DPI / Retina (devicePixelRatio ≥ 2)** | Test on a HiDPI display or emulate via DevTools. | Text and icons render crisply; no blurry upscaling artifacts on HUD sprites. |
| 9 | **UI scale slider (if present)** | If an in-game UI scale option exists, sweep it from min to max. | All HUD elements resize smoothly; no layout breakage at either extreme. |
| 10 | **Minimap icon legibility** | At each resolution above, examine minimap icons (player dot, resource nodes, boss marker, co-op allies). | Icons are distinguishable from each other and from the terrain background. |
| 11 | **Minimap at smallest viewport** | At 960×540, check minimap size. | Minimap is large enough to identify at least the player's immediate surroundings. |
| 12 | **Prompt overlap — single player** | Trigger an objective prompt, a loot tooltip, and a system message simultaneously. | No two text blocks overlap; the most recent prompt is fully readable. |
| 13 | **Prompt overlap — 4-player co-op** | In a 4-player session, have all players trigger prompts at once. | Player-specific prompts (damage numbers, pickup confirmations) do not pile on top of shared prompts. |
| 14 | **Co-op player frames** | In a 4-player session at 1280×720, verify ally health/name frames. | All four frames are visible and do not overlap the minimap or objective area. |
| 15 | **Boss HUD bar** | Engage a boss at 960×540. | Boss health bar is fully visible and does not obscure the player's own health bar. |
| 16 | **Mining / interaction prompt** | Stand at a mineable node at each test resolution. | The interaction prompt ("Press E to mine", etc.) is visible and does not overlap the inventory bar. |
| 17 | **Resize during gameplay** | Drag-resize the browser window while in active gameplay. | HUD re-layouts within one frame (no lingering misplaced elements); no crash or loss of input focus. |
| 18 | **Fullscreen toggle** | Enter and exit fullscreen (F11 or in-game button). | HUD adapts correctly in both transitions; no elements stuck at old positions. |

---

## 3 · Edge Cases

- **Mixed DPI multi-monitor:** Drag the browser window from a 1× display to a 2× display mid-session. Verify the canvas and HUD re-render at the correct density.
- **Minimum spec GPU / software rendering:** If WebGL falls back to software rasterisation, confirm HUD draw calls do not tank frame rate below playable thresholds.
- **Text overflow with long player names:** In co-op, use a maximum-length player name and verify it truncates or ellipses rather than breaking layout.
- **Localisation placeholder:** If future localisation produces longer strings, verify prompt containers can grow or scroll without overlapping neighbours. (Not testable now; note for later.)
- **OS-level display scaling (e.g. 150 % on Windows/Linux):** Combined with browser zoom, this can produce unexpected effective DPR values. Test at least one such combination.

---

## 4 · Transfer Notes for Primary Lane

1. **No assumptions about existing settings.** This checklist does not presume a UI-scale slider, a minimap-size option, or any specific HUD framework exists yet. Each check should first confirm whether the relevant feature is present before evaluating behaviour.
2. **Resolution matrix.** At minimum, test the four viewports called out in checks 1-5. Automate screenshot capture at each size if CI tooling allows.
3. **Co-op checks require a multi-client setup.** Checks 13-14 need at least two real browser instances (or a bot harness) to produce simultaneous HUD events.
4. **File bugs with viewport size in the title** (e.g. "Minimap icons indistinguishable at 960×540") so they can be batched by resolution tier.
5. **Re-run after any HUD or camera PR.** Display scaling regressions are common after anchor-point or canvas-resize changes.

---

*Checklist prepared as a proposal for the Terrain-Held docs lane. Revise once implementation details are known.*
