# WIP — W07 cave hazard pilot

[W07](https://app.notion.com/p/43c9e6f3587b81868903d37c0fbbc1dc) is #35, unassigned and Queued, with W05, W03 and B03 prerequisites. The Notion row lists no branch and the remote branch audit found no W07 branch. Base: `0dc5edd55ba663520d0974d11dbf07e976c2bb55` from fresh `origin/main`.

After P01 (#27, pending Charlie's slot decision): P05 (#28) is Astra's; P07 (#29, P04/P05) overlaps B1 HUD/crafting and shared UI; P06 (#30, P04/P05/P07/E04/B03) overlaps lane A's starter loop; E05/E08/S02 (#31–33) are Astra's; the S03 first-boss pilot (#34) needs Astra's S02/E08, and its progression unlocks are outside this checkpoint. W07 is the next unowned row where the rules can be tested without those owners' files. The full ticket is still blocked on its prerequisites.

## Pilot

Model one authored loose-roof footprint: entering signals a warning, then the footprint resolves once. Clearing its edge before impact avoids damage. The zone can re-arm only after cooldown and after the area is empty. This is a timed local hazard, not a collapse of editable or unsupported terrain. No fluids, persistence, seed, or gate changes.

The existing Lanternvein event deals damage immediately and is in the W05-owned mine builder. This checkpoint does not add a second damaging trap on top of it. A playable trial needs W05 to replace that event through a solo-only zone binding and W03/B03 to define shared hazard timing and protections before world rollout. The eventual wrapper must use one simulation clock for warning and impact, draw the actual footprint, clear pending state on zone disposal, and route damage through realm authority rather than trusting a remote client. No assets are needed for the rules checkpoint.
