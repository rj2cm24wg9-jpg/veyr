# Flintfang — solo elite preview

Base: `origin/main` at `0dc5edd55ba663520d0974d11dbf07e976c2bb55`.

## Tracker decision

Read all 53 rows of the [Muse build tracker](https://app.notion.com/p/43c9e6f3587b8108ab97ff474037ce64) in Order and checked remote branch ownership because blank tracker fields are not proof of availability.

| Order / item | Tracker state, agent, branch | Why not |
| --- | --- | --- |
| 1 Q01 | Check first, blank, blank | Already delivered by B1 (`58b422d`). |
| 2 Q02, 3 Q04, 6 Q06, 7 Q07 | Q02 Live verified; Q04 and Q06 Review; Q07 Review | Assigned to Astra or B2. |
| 4 Q03, 5 Q05, 8 W01 | Queued, blank, blank; need Q01 or Q01/Q02/Q03 | Remote evidence: A1 smoke `e8a8b49` and anchors `5baa392`; B3 performance `2ffadd5`. Q03 is already in main. |
| 9–18 | Queued except Astra W03 in Review | W02/W05 already prepared by B1; P02/P04/E01/S01/E02/W10/W04 overlap occupied lanes or need the unmerged terrain/progression chain. |
| 19–26 | Astra owns E03/E04/B02/B03/P03; B01, W11 and W12 are Queued with blank agent/branch | B01 has W10/W03/E04 unmet. W11 needs E03/E04; prep heads `cc2848b`/`e78334e` are not main ancestors. W12 is already a B1 prep slice, B3 has its own branch, and W05/B03 are unmet. |
| 27 P01 | Queued, blank, blank; needs V01–02 | B3 branch `devin-b3-p01` at `8ed4787`. |
| 28–40 | Queued if unassigned; Astra owns P05/E05/E08/S02 | P07 already covered by HUD work; P06, S03, W07, W14/W06, W08 and E06/E07 depend on the unfinished terrain/progression chain. |
| 41–46 | Queued, blank agent and branch | W09 needs V08 (B3 branch); B05/B06 need W09, B07 needs B05; B04/B08 need V09 (B3 branch), and B08 also needs B02. Core farming already delivered by B1. |
| 47–53 | Queued except B09 Decision needed | S04/S05/W13/S06/S07/Q08 depend on unfinished pilots or the V14 finale; B09 requires Charlie's settlement/trade decisions. |

No eligible row. Existing remote work includes A1 Standard Bearer, A2 Rocking Horse and Redcap, A3 Mire Witch, and B2 Lampsnuffer, Kilnbreaker and the Brackenhorn branch. Main already uses the Grave Confessor and reserves the Grove Matron and Mossback identities in its design. Flintfang is a lone hunting wolf, not a banner/support elite, toy, goblin, witch, artisan or antlered beast.

## Playable slice

`?flintfang=1` in Single Player modifies the existing central Blackwolf encounter in the Hunting Grounds. Keep its key, spawn, wolf rig and animation. Give it a longer, conspicuous windup into a forward pounce, with enough recovery to punish a missed leap, and one short bite if cornered. Reuse the enemy tell, collision, dodge and loot paths. The preview offers existing materials, not an item or progression unlock. No shared authority, seed, spawn, database or save-schema changes.

The Drive search surfaced a [black wolf candidate](https://drive.google.com/file/d/1NUQW7SOT2QrPVjmX1sBTb6QdDuLNjV8t/view) and the [existing wolf asset](https://drive.google.com/file/d/1DyPKscYtK2Nq8h4Vv9B8QOeWMwyXciuJ/view). Reuse the shipped Quaternius wolf listed as CC0-1.0 in `Docs/art/ASSET_REGISTER.csv`; no external candidate selected, new asset, Blender processing or spend.
