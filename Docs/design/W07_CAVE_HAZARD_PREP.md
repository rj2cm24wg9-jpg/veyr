# WIP — W07 cave hazard pilot

[W07](https://app.notion.com/p/43c9e6f3587b81868903d37c0fbbc1dc) is #35, unassigned and Queued, with W05, W03 and B03 prerequisites. The Notion row lists no branch and the remote branch audit found no W07 branch. Base: `0dc5edd55ba663520d0974d11dbf07e976c2bb55` from fresh `origin/main`.

After P01 (#27, pending Charlie's slot decision): P05 (#28) is Astra's; P07 (#29, P04/P05) overlaps B1 HUD/crafting and shared UI; P06 (#30, P04/P05/P07/E04/B03) overlaps lane A's starter loop; E05/E08/S02 (#31–33) are Astra's; the S03 first-boss pilot (#34) needs Astra's S02/E08, and its progression unlocks are outside this checkpoint. W07 is the next unowned row where the rules can be tested without those owners' files. The full ticket is still blocked on its prerequisites.

## Pilot

`web/src/game/world/w07-loose-roof.ts` models one authored loose-roof footprint. Call `stepLooseRoof(state, now, footprint, localPlayer)` with monotonic simulation milliseconds, the same world-space bounds throughout the cycle, and `null` when no living solo player is in the zone. Entering emits a warning for a proposed 1.5-second tell; the first simulation step at or after the deadline emits one impact and samples the current position. Clearing the inclusive edge before that step avoids damage. Re-arming takes eight seconds after the actual impact and requires an empty footprint. The model does not change health or terrain. This is a timed local hazard, not a collapse of editable or unsupported terrain. No fluids, persistence, seed, or gate changes.

The existing Lanternvein event deals damage immediately and is in the W05-owned mine builder. This checkpoint does not add a second damaging trap on top of it. A playable trial needs W05 to replace that event through a solo-only zone binding and W03/B03 to define shared hazard timing and protections before world rollout. The eventual wrapper must use one simulation clock for warning and impact, draw the actual footprint, clear pending state on zone disposal, and route damage through realm authority rather than trusting a remote client. No assets are needed for the rules checkpoint.
