# Map Legend Legibility — Verification Checklist

> **PROPOSAL — not implemented fact.**
> Everything below describes checks *to perform*, not features that are confirmed working.
> Authored for the Veyrmarch browser action RPG (terrain / mining / boss gameplay, co-op up to 4 players).

---

## 1 · Purpose

The map legend must remain legible across zoom levels, display sizes, and colour-vision
conditions so that every player can quickly distinguish terrain types, cave entrances,
and boss-arena markers — without revealing spoiler information (boss names, loot tables,
phase counts, etc.).

This checklist is intended to be executed against whatever legend implementation exists
at the time of review. If a check references a feature that has not yet been built,
record it as **N/A — not yet implemented** rather than **Fail**.

---

## 2 · Verification Checks

| # | Check | How to Verify | Pass Criterion |
|---|-------|---------------|----------------|
| 1 | **Terrain symbol distinctness** | Display all terrain symbols (e.g. rock, sand, water, lava, ice) side-by-side at default zoom. Ask 3+ reviewers to label each without a key. | ≥ 90 % correct identification per symbol. |
| 2 | **Cave-entrance icon clarity** | Place a cave-entrance marker on each terrain type. Screenshot at default zoom. | Icon remains identifiable against every background terrain colour. |
| 3 | **Boss-arena marker — no spoilers** | Inspect the legend entry and the in-world marker for boss arenas. | Marker conveys "boss area" only — no boss name, element, phase count, or loot hint is visible. |
| 4 | **Boss-arena marker — visual weight** | Compare boss-arena marker to regular POI markers at default zoom. | Boss marker is noticeably distinct (size, shape, or border) without overwhelming nearby symbols. |
| 5 | **Minimum zoom legibility** | Zoom the map to the smallest supported level. Inspect every legend symbol. | All symbols remain distinguishable at ≥ 16 × 16 CSS pixels (or equivalent minimum). |
| 6 | **Maximum zoom legibility** | Zoom to the largest supported level. Inspect legend symbols and labels. | No pixelation, clipping, or overlap of labels at maximum zoom. |
| 7 | **Mid-zoom snap (if applicable)** | If discrete zoom steps exist, step through each. | Symbols scale smoothly or snap cleanly; no frame where two symbols become identical. |
| 8 | **Deuteranopia safe** | Apply a deuteranopia simulation filter to the full legend. | Every symbol pair remains distinguishable by shape, pattern, or value (lightness) alone. |
| 9 | **Protanopia safe** | Apply a protanopia simulation filter. | Same criterion as check 8. |
| 10 | **Tritanopia safe** | Apply a tritanopia simulation filter. | Same criterion as check 8. |
| 11 | **Achromatopsia (greyscale) safe** | Convert legend to greyscale. | Each symbol retains a unique silhouette or pattern; no two collapse to the same grey blob. |
| 12 | **High-contrast mode** | Enable OS or browser high-contrast / forced-colours mode. | Legend symbols and text remain visible; no invisible-on-background symbols. |
| 13 | **Legend text size** | Measure rendered font size of legend labels. | Text meets or exceeds the project's minimum readable size (verify against UI style guide if one exists). |
| 14 | **Co-op player markers vs legend symbols** | In a 4-player co-op session, overlay player markers on the map near legend symbols. | Player markers are visually distinct from every terrain / cave / boss symbol. |
| 15 | **Touch-target size (mobile browsers)** | On a mobile viewport (≤ 430 px wide), tap each legend entry. | Tap target is ≥ 44 × 44 CSS pixels; no mis-taps on adjacent entries. |
| 16 | **Screen-reader announcement** | Navigate the legend with a screen reader. | Each entry announces a meaningful label (e.g. "Cave entrance symbol — underground area"). |
| 17 | **Legend toggle / collapse** | Open and close the legend panel repeatedly. | Panel does not obscure critical map area when open; map remains usable when legend is closed. |
| 18 | **Localised label length** | If i18n is supported, switch to the longest-known locale string set. | Labels do not overflow, truncate without tooltip, or overlap symbols. |

---

## 3 · Edge Cases

- **Overlapping markers:** Two cave entrances or a cave entrance adjacent to a boss arena at minimum zoom — verify both icons stay individually selectable or at least visually countable.
- **Terrain transitions:** Symbols placed exactly on a biome boundary (e.g. sand-to-rock) should not blend into either background.
- **Dynamic legend:** If the legend updates as the player explores (fog-of-war reveal), verify that newly appearing entries do not re-layout and shift existing entries mid-session.
- **Co-op latency ghosts:** If player markers lag, ensure a "ghost" marker cannot be confused with a cave or boss symbol.
- **Browser zoom ≠ map zoom:** Confirm that using the browser's own Ctrl +/− zoom (up to 200 %) does not break legend layout independently of the in-game map zoom.

---

## 4 · Transfer Notes for the Primary Lane

1. This checklist should be attached to the terrain-held-docs lane ticket and linked from the primary map-UI epic.
2. Any **Fail** results should generate child tickets tagged `map-legend` and `accessibility`.
3. Colour-vision checks (8–11) may require a shared set of simulation filters or a recommended browser extension — coordinate with the accessibility working group.
4. The spoiler-free requirement (check 3) should be cross-referenced with the narrative design document to confirm which boss details are considered spoilers.
5. After all checks pass, request sign-off from at least one colour-vision–affected tester if available.

---

*End of checklist.*
