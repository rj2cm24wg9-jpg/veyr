# W01 protected bounds — WIP

The read-only mask is not wired into terrain edits. Supply the zone's unedited terrain height, before bridge decks or other walkable overlays replace it. The existing survey remains the source of anchor IDs for gameplay locations; no quest, portal or save data changes.

| Coverage | Authored evidence | Limits |
| --- | --- | --- |
| Hearthfen house plinths | Eight house placements in `overworld.ts`; rotated plinth dimensions and Y offsets from `village-kit.ts`, using its five-point placement datum. | Not the entire settlement: no palisade, forge, props or other villages. No depth below the modeled plinth is assumed. |
| Other settlements | Harrenvale and Millcross cottage plinths (`kingdom.ts` / `props.ts`), six Drear hut decks (`mire.ts`), and the Royal Lodge floor plinth (`hunt.ts`). | Stilts, porches beyond the modeled planks, connecting walks, town walls, mill, service buildings not using these cottage placements, Wasteland ruins, and camp supports are not measured. |
| Cookie's Castle | Gatehouse main body and 12 hill wall boxes in `overworld.ts`; five interior floor slabs and their lower wall courses, with door gaps, from `dungeon.ts`. | Towers, exterior stairs, nursery ring wall/floor and underlying foundation depth remain unresolved. |
| Bridges | Footbridge walkable footprint and deck level; Kingsbridge walkable span and four square stone piers, using the construction height samples in `overworld.ts`. | Rails, separate cylindrical piers, masonry abutments and riverbanks are not measured here. |
| Overworld road shoulders | Surface-only extension out to the authored terrain grading cutoff in `engine/terrain.ts`. | Core road bands remain provisional. No new below-surface shoulder depth or non-Overworld roads are inferred. |
| Outdoor zone roads | Surface-only grading widths from `zones/kingdom.ts`, `hunt.ts`, `mire.ts`, `waste.ts`, and `burger.ts`. The two curved lanes use piecewise sampling at their authored terrain spacing. | No shoulder or road bearing depth inferred. Harrenvale streets, indoor circulation and separate structural causeway supports are not covered here. |
| Bone Gate and Citadel | Shared outer wall boxes and Citadel mesa building base box in `zones/waste.ts`; the volumes extend down to the lower of the authored mesh floor and the sampled ground. | Central footing remains provisional. The outer mesa landform, ornamental towers and structural bearing depth are unmeasured. |

The road and structure dimensions are survey snapshots; no renderer or neighboring terrain source was changed. Check the snapshots against future authored geometry changes. Ground samples are approximations, not guarantees of terrain extrema under large edit boxes or overhangs. Existing volumes without measured data remain provisional and may not be sufficient for excavation denial. Actual denial, collision, and save/reload remain W02 checks.
