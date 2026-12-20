# Patternkeeper — PROPOSAL only

Base: `0dc5edd55ba663520d0974d11dbf07e976c2bb55`. The [rank-4 tracker audit](https://docs.google.com/document/d/1zbJsoxvAvWQe2bHhfVT10XopGqAHDsa8h9DqC4EaSbo/edit) found no eligible unowned row. This proposal uses the approved fallback in an already-used zone.

## Encounter proposal

Patternkeeper is a working identity for `kd3`, the existing Deserter at Kingdom-local `(94, 100)`, by the Old Beacon. Waylay used `kd1`; neither that spawn nor `kd2` is part of this proposal. A future `?patternkeeper=1` would affect only this exact kind, key and zone in Single Player; the flag is not implemented.

Patternkeeper learns the player's **last landed direct melee attack class** (light or heavy). During a short reading window, repeating that class deals reduced damage; the other class lands at full strength and becomes the new remembered class. It does not counterattack, block by facing, deal damage on a repeat, or require holding still. An ordinary Deserter could still attack while the read is up.

Art proposal: retain the existing KayKit Knight silhouette and Deserter equipment; use two simple, distinct light/heavy marks for feedback. No asset, runtime, spawn, server, seed, migration, save, loot or item change on this branch.
