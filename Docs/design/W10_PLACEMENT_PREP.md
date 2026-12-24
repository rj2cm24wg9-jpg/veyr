# W10 — terrain-aware floor placement

W10 is based on main at `cb866a3fe6b39af73717a909012827a72ee5b993`. It updates the existing wooden **Floor** in the single-player Homestead builder. On ground the builder already accepts, the top stays level above the sampled footprint and the floor body extends to the low side. The green/red preview, material cost, placement limits, coordinates and salvage are unchanged. This prepares building placement; it does not level or modify the terrain.

## Audit and scope

- Main already samples the centre and four rotated corners for slope validation, checks reach and obstructions, and atomically saves the piece and debits inventory. The gap is that the preview, installed floor and walk surface use centre height alone, so the accepted slope can intersect a deck. The floor's supports are now derived from the same footprint samples. Furniture supported by a floor follows its deck.
- Branch-only V08 (`b480fa5`) adds terrain-ray aiming, edge snapping, overlap/footprint checks and an additive `free: true` marker through the solo transaction. It still anchors a deck at its centre. W10 does not import V08 or its HUD changes; it applies the terrain fit to main's existing wooden grid floor. When V08 is integrated, its wooden floors can use the same fit at their exact x/z. Do not use their legacy grid indices to support furniture.
- No new art, texture, asset processing, physics dependency, post effect, schema or terrain save data. The same floor mesh and instanced batch are reused. Saved pieces keep their coordinates and are refitted from terrain on load. Roofs, walls, stairs and flagstone floors retain their existing placement.

## Terrain handoff

Current support comes from the existing read-only ground-height sampler. Once destructible chunks have an authoritative, stable surface, validate placement against that surface and identify affected footprints when a chunk revision changes; refresh only after the new height queries and collision agree. Decide gameplay policy for foundations exposed by digging before enabling refits under existing pieces. Keep online placement off until the server can reproduce support checks from trusted chunk data. Compare the terrain prototype against the Q05 route on the same host and presets, with actual hardware checks for release budgets.

## Verified slice

In Single Player at x=−9, z=−46, the five footprint samples ranged from −0.50 m to −0.03 m. Desktop (1280×720) and touch emulation (390×844) both showed the valid preview, placed the floor for two wood, reloaded the saved homestead, and stood on the fitted top at 0.13 m. Neither run logged console errors. This does not validate adjacent-deck transitions or behaviour after terrain is edited.
