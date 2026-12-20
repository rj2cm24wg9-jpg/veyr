# W01 protected bounds — WIP

The read-only mask is not wired into terrain edits. Supply the zone's unedited terrain height, before bridge decks or other walkable overlays replace it. The existing survey remains the source of anchor IDs for gameplay locations; no quest, portal or save data changes.

| Coverage | Authored evidence | Limits |
| --- | --- | --- |
| Hearthfen house plinths | Eight house placements in `overworld.ts`; rotated plinth dimensions and Y offsets from `village-kit.ts`, using its five-point placement datum. | Not the entire settlement: no palisade, forge, props or other villages. No depth below the modeled plinth is assumed. |
| Other settlements | Harrenvale and Millcross cottage plinths (`kingdom.ts` / `props.ts`), six Drear hut decks (`mire.ts`), and the Royal Lodge floor plinth (`hunt.ts`). | Stilts, porches beyond the modeled planks, connecting walks, town walls, mill, service buildings not using these cottage placements, Wasteland ruins, and camp supports are not measured. |
| Cookie's Castle | Gatehouse main body and 12 hill wall boxes in `overworld.ts`; five interior floor slabs and their lower wall courses, with door gaps, from `dungeon.ts`. | Towers, exterior stairs, nursery ring wall/floor and underlying foundation depth remain unresolved. |
| Bridges | Footbridge walkable footprint and rotated stringers; Kingsbridge walkable deck, separate masonry spans at the banks and four square stone piers, using the construction height samples in `overworld.ts`. | No separate masonry abutment meshes are authored at either crossing. No riverbank support depth is inferred; rails, separate cylindrical piers and the individual planks remain unmeasured. |
| Overworld road shoulders | Surface-only extension out to the authored terrain grading cutoff in `engine/terrain.ts`. | Core road bands remain provisional. No new below-surface shoulder depth is inferred. |
| Outdoor zone roads | Surface-only grading widths from `zones/kingdom.ts`, `hunt.ts`, `mire.ts`, `waste.ts`, and `burger.ts`. The two curved lanes use piecewise sampling at their authored terrain spacing. | No shoulder or road bearing depth inferred. Harrenvale streets, indoor circulation and separate structural causeway supports are not covered here. |
| Bone Gate and Citadel | Outer wall and mesa building base boxes from `zones/waste.ts` extend down to sampled ground; central stone posts and lintel use exact box extents, leaving the opening out of the measured IDs. | The original central survey footing ID still uses a provisional below-grade band; no buried footing is modeled. The outer mesa landform and ornamental geometry are unmeasured. |

The road and structure dimensions are survey snapshots; no renderer or neighboring terrain source was changed. Check the snapshots against future authored geometry changes. Ground samples are approximations, not guarantees of terrain extrema under large edit boxes or overhangs. Existing volumes without measured data remain provisional and may not be sufficient for excavation denial. Actual denial, collision, and save/reload remain W02 checks.

Next: reconcile survey snapshots with the owning lane before extracting shared geometry, resolve which provisional supports need authored bearing depths, then verify any future W02 integration against untouched ground with real boundary-denial, collision and reload checks.
