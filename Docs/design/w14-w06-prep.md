# W14 / W06 — terrain and five-layer prep

Base: `f74a89b7f826fc4d5ef77f038c3d61a78fc218ea`.

| Tracker row | Order | Status | Owner / branch | Needs |
| --- | ---: | --- | --- | --- |
| [W14](https://app.notion.com/p/43c9e6f3587b81abbdfbcaeaee45229f) | 36 | Queued | Unassigned / blank | W03, W05, B03, W07 pilot |
| [W06](https://app.notion.com/p/43c9e6f3587b81b583dcf2a2981d8882) | 37 | Queued | Unassigned / blank | W05, W07 pilot, S03; paired E08/S05 batches |

Neither row is marked Blocked. This branch prepares one opt-in solo destination in Lanternvein; it does not start regional or full-layer rollout, waive the listed dependencies, or update the tracker.

## Build on the pilots

- W02 `456c862`: use the existing mining hit window and the `ProtectedVolumeCheck` interface. Its experimental Hearthfen cut is not a cave mesh generator. The W02 unconditional allow predicate is not protection evidence.
- W05 `9283e18`: use existing Lanternvein topology, rockfall and seam rules, additive solo cave metadata, and the guarded W12 move-player seam. Keep existing positions, rewards and progression stable.
- W12 `bfdf140`: keep the fixed route inside the existing mine and leave construction and shared transport to later work. Do not treat one player connected to a realm as solo mode.
- [W01 revised survey](https://drive.google.com/file/d/1M_Vq512QfoxAkkYOaUsdUK7NedoM0RFY/view) and `6b8de6f` identify essential mine entry/return access and supports for protection. The survey does not approve numerical bounds; its code inventories boss arenas, not mine volumes. Use measured patch-local bounds against the existing protected-volume interface, not a whole-zone freeze or an assertion that W01 is complete.

Drive search resolved [ambientCG Ground106](https://drive.google.com/file/d/1hTmRck7RqSnST6VuoNMm465irBUuSI-n/view) (CC0 1.0 per [ambientCG](https://ambientcg.com/view?id=Ground106) and W05 evidence). No new textures or models needed: reuse the existing maintained cave geometry, dressing and Painted Dusk light. No Blender work or asset import.

## Playable prep: Amethyst Hollow

`?w14w06=1` enables the W05 solo rockfalls plus a two-way prompt between the Abandoned Cut and the existing Amethyst Hollow. Both seals must be cleared first. The walkable crawl and exit remain unchanged, and no harvestable seam, mesh, spawn or portal is added. The two authored local points (−7.8, 29.4) and (−12.6, 37.6) use W12's same-zone move, floor/collider check and saved position. A direct move cannot bypass the W05 seals. W05's existing `cave.v1.<world UUID>` stores rockfall HP; the destination uses the existing solo member position, with no second position record, new save key or migration.

Both endpoint footprints must be dry, inside the walkable layout and disjoint from the adit/landing and timber-support envelopes. The envelopes are derived from the portal positions and the same frame placements used by the renderer, including a foundation margin beneath the posts. This check protects placement of this route, not generic mining or placement throughout Lanternvein. The W02 surface test patch remains separately opt-in and is not part of this route. No worldwide protection bounds are implied.

## Five-layer path (design only)

| Layer | First batch | Progression and return |
| --- | --- | --- |
| 1. Weathered adits | Stone-tool copper and tin; exposed seams | Walkable sloped return to a surveyed entrance; no dependence on a mined reward to get back. |
| 2. Old galleries | Copper-tool coal/amethyst and hidden seam reveal | Rockfall opens a short branch; use the same surveyed return with a marked alternate link in later batches. |
| 3. Flooded workings | Iron/silver/gold, fossils and ruin pockets | Publish after W07 verifies bounded hazards; provide a dry route around any mandatory flooded crossing. |
| 4. Violet rifts | Black-iron deposits, uncommon gems and hazard chambers | Pair with E08/S05 unlocks; tools must be available before their gates, with a safe ascent route. |
| 5. Sealed depths | Grave iron, rare encounters and handcrafted ruins | Validate late-tier equipment IDs and avoid circular pick requirements; keep encounter footprints and return shaft protected. |

First freeze the authored paths and W01 anchor volumes, then generate a versioned, deterministic chamber graph with entrances and two-way edges. Test minimum-tool reachability and escape at every gate before placing ores, treasure and encounters. Build regional batches only after W03 verifies atomic edits and yield, revision/reconnect replay, neighbor rebuilds and matched solo/realm protection; B03 owns support and base interaction, and W07 owns the bounded hazard pilot. Author-once IDs and sparse deltas must preserve earlier saves. W14 coverage should enumerate natural regions and excluded footprints, not infer world coverage from one cave. Gate each expansion on Low counts, target-device timing, persisted edits and a two-client check.
