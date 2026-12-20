# E04 · Solo refining follow-on

Base: `cb866a3fe6b39af73717a909012827a72ee5b993`. E04 was reported in Astra Review; this is the explicitly requested follow-on, not a tracker reassignment.

- Astra E04 `e78334e` already validated town recipe amounts, station kinds, home storage and discovery. Use its existing iron + coal → Steel Ingot → Steel Dagger chain and its funded-retry finding. Do not duplicate the graph audit or change unrelated fallback recipes.
- Astra E03 `cc2848b` found iron stalls on a seam-only progression, Black Iron Pick requires its own input tier, and legacy Grave Iron and seam tiers differ. Preserve those gates; the solo cellar already offers iron to a Copper Pick, and ordinary coal uses the same `mat_coal` ID as W05.
- E01 equipment ID audit `00459e1`, P04/E01 terrain `5ef0d82`, and E02 registry `45efb01` distinguish deposit, tool tier, station/level and stable material IDs. Do not import their terrain, registry or SQL changes. No item, station or recipe additions planned.
- Reuse existing crafting discovery and station checks. At Holt's Smithy, Steel Ingot unlocks at level 6 and uses two iron and one coal per ingot. Steel Dagger unlocks at level 7 and uses two ingots and one bone.
- Scope replay safety to these two solo recipes. The pending click is stored in `veyrmarch.refining.v1.<character>.<world>.<recipe>` on the device, and the receipt in the existing solo metadata as `refining.v1.<character>.<request>`. The existing `vm_craft` call debits, grants and credits progression in the same transaction as the receipt. A replay reads the current bag without another debit. Craft acknowledgement waits for the local snapshot; a pending recipe can be retried at the smithy after reload. No schema change, existing save conversion or shared craft authority.
- W02 and W05 are not in this branch's base. The original Lanternvein seam and W05's gate-revealed seam pay the same coal item; this branch does not cherry-pick terrain or gate code. Shared-realm replay and terrain integration remain separate.
- No model, texture or icon is needed: the current blacksmith, item art and craft screen already support this chain. No Blender work or paid assets.
