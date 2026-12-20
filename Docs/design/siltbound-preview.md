# Siltbound — solo elite preview

Base: `origin/main` at `0dc5edd55ba663520d0974d11dbf07e976c2bb55`.

## Tracker

Re-read all 53 active rows of the [Muse tracker](https://app.notion.com/p/43c9e6f3587b8108ab97ff474037ce64) in Order, with no more pages. Disposition is unchanged from the Flintfang audit, except Flintfang is now delivered at `8f89e38`.

| Rows | Disposition |
| --- | --- |
| Q01–Q07 | Q01 remains Check first/blank, but B1 already delivered `58b422d` (not on main). Q03 is Queued/blank but already merged; Q05 is Queued/blank but has B3's `2ffadd5`. Q02/Q04/Q06/Q07 have agents. |
| W01/W02/P02/P04/E01/S01/E02 | Queued; W01, W02 and P02 have blank tracker branches but remote work exists (A1 `5baa392`, B1 `456c862`, A3 `e806166` respectively). P04/E01/S01/E02 name A2 branches. |
| W10/W03/W04/W05/E03/E04/B01–B03 | W10 and W04 have B3/B2 branches; W05 has a B1 prep branch. W03/E03/E04/B02/B03 are Astra Review; B01 needs W10, W03 and E04 and already has B3 prep. |
| W11/W12/P03/P01 | W11 is order 24, Queued/blank, needs E03/E04, and neither `cc2848b` nor `e78334e` is an ancestor of main. W12 needs W05/B03 and overlaps B1/B3 prep. P03 is Astra Review; P01 has B3's `8ed4787`. |
| Orders 28–53 | Astra owns P05/E05/E08/S02. P07, W14/W06 and farming overlap B1 prep; the other Queued rows have unmet terrain, progression, placement/weather, or finale dependencies. B09 needs Charlie's settlement/trade decisions. |

## Fallback

`?siltbound=1` in Single Player modifies one existing Drowned One, `md3`, in the Dark Mire. Siltbound is a slow close-range enemy with a planted footwork check: a long, pale, self-centred ground-ring tell, a stationary burst, and a recovery opening. Leave the ring, then step back in; its shorter grab covers close range. It uses the existing enemy damage, tell, dodge and reward systems, not a new item, caster, summon, support aura or rushing attack.

Remote references checked: Standard Bearer `390e29d`, Rocking Horse `a974918`, Redcap `1b960cb`, Ironclad Warlord `db73f05`, Mire Witch `690902d`, Brackenhorn `2bd204a`, Lampsnuffer `f6fea35`, Kilnbreaker `4520d00`. Main already has its own Drowned One and Grave Confessor. Siltbound is neither Flintfang's Hunt pouncer nor the Mire's ranged witch. No change to the spawn table, seed, server, migrations or save format.

## Art

Drive first: [Rogue](https://drive.google.com/file/d/1mO-t8GTpWIzy7mGZpOrgDTnsy-qebsdD/view) and [Rogue Hooded](https://drive.google.com/file/d/1OsC9HkFAQWz0ASBaWS0U4DpbYvpOq7Av/view) match the shipped Drowned One's two model paths. The [author's KayKit Adventurers pack](https://kaylousberg.itch.io/kaykit-adventurers) explicitly lists both Rogue variants and Creative Commons Zero v1.0 Universal. No new asset or Blender work. Do not reuse the Quaternius wolf or infer its licence; that record remains Charlie's decision. The shipped Meshy boar and caiman have no per-file CC0 proof and are not candidates.
