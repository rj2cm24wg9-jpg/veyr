# W01 protected bounds — WIP

The read-only mask is not wired into terrain edits. Supply the zone's unedited terrain height, before bridge decks or other walkable overlays replace it. The existing survey remains the source of anchor IDs for gameplay locations; no quest, portal or save data changes.

| Coverage | Authored evidence | Limits |
| --- | --- | --- |
| Hearthfen house plinths | Eight house placements in `overworld.ts`; rotated plinth dimensions and Y offsets from `village-kit.ts`, using its five-point placement datum. | Not the entire settlement: no palisade, forge, props or other villages. No depth below the modeled plinth is assumed. |
| Cookie's Castle | Gatehouse's rectangular main stone body and fixed construction datum in `overworld.ts`. | Towers, walls on the hill, stairs and interior foundations remain unresolved. |
| Bridges | Footbridge walkable footprint and deck level; Kingsbridge walkable span and four square stone piers, using the construction height samples in `overworld.ts`. | Rails, separate cylindrical piers, masonry abutments and riverbanks are not measured here. |
| Overworld road shoulders | Surface-only extension out to the authored terrain grading cutoff in `engine/terrain.ts`. | Core road bands remain provisional. No new below-surface shoulder depth or non-Overworld roads are inferred. |
| Outdoor zone roads | Surface-only grading widths from `zones/kingdom.ts`, `hunt.ts`, `mire.ts`, `waste.ts`, and `burger.ts`. The two curved lanes use piecewise sampling at their authored terrain spacing. | No shoulder or road bearing depth inferred. Harrenvale streets, indoor circulation and separate structural causeway supports are not covered here. |
| Bone Gate and Citadel | Shared outer wall boxes and Citadel mesa building base box in `zones/waste.ts`; the volumes extend down to the lower of the authored mesh floor and the sampled ground. | Central footing remains provisional. The outer mesa landform, ornamental towers and structural bearing depth are unmeasured. |

The Overworld dimensions are survey snapshots because the builder batches the meshes and the neighboring terrain slice owns those source files. They must be checked against future authored geometry changes. The ground samples are approximations, not guarantees of terrain extrema under large edit boxes or overhangs. Existing volumes without measured data remain provisional and may not be sufficient for excavation denial. Actual denial, collision, and save/reload remain W02 checks.
