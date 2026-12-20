# Dirge — solo elite preview

Base: `0dc5edd55ba663520d0974d11dbf07e976c2bb55`.

## Tracker recheck

Read all 53 active [tracker](https://app.notion.com/p/43c9e6f3587b8108ab97ff474037ce64) rows in order; no more pages. Added Waylay (`1c31783`) to delivered B1 work alongside Siltbound (`027581a`) and Flintfang (`8f89e38`). No eligible unowned row.

| Rows | Evidence |
| --- | --- |
| 1–10 | Q01 (order 1, Check first, blank owner and branch, no prerequisite) already delivered at `58b422d`; Q03 (order 4, Queued, blank owner and branch, needs Q01) is on main. Blank Queued Q05/W01/P02 already have B3/A1/A3 branches (`2ffadd5`, `5baa392`, `e806166`); W02 is delivered separately. Q02/Q04/Q06/Q07 are assigned. |
| 11–28 | P04/E01/S01/E02 have A2 branches; W10/W04/P01 have B3/B2/B3 branches; W05/W12 are delivered B1 prep. W03/E03/E04/B02/B03/P03/P05 are Astra Review. W11 (order 24, Queued, blank owner and branch) requires E03 and E04; neither `cc2848b` nor `e78334e` is an ancestor of main. B01 depends on W10/W03/E04. |
| 29–53 | P07 and W14/W06 overlap delivered B1 work; E05/E08/S02 are assigned to Astra. W09 needs V08 (`b480fa5`), B04 needs V09 (`d7a184f`); neither is on main. Later rows are downstream of unmerged terrain, progression, weather, and finale work, or Charlie's B09 decisions. |

## Preview

`?dirge=1` in Single Player turns the existing `cg1` Ghost in the Dead Citadel into Dirge. The Ghost marks the player's location in cyan; it locks early and the mark turns violet as a lingering curse activates. Step out and stay out until the field fades, then close during recovery. The stationary field, not a lunge, sweep, or caster-centered blast, controls when the player may reclaim ground. Close chill, standard damage and defenses, usual loot and XP remain. No seed, spawn table, shared authority, migration, item or save change.

Remote Tollbreaker (`ab48725`) is a Kingdom deserter with a guard and riposte, and Ashglass (`7a05241`) a Wasteland beam encounter. Waylay is a Kingdom Deserter with a frontal fan; the Grave Confessor is already on main and has its own Wasteland spawn. Dirge does not alter these or the Armoury Captain. Checked the Standard Bearer, Rocking Horse, Redcap, Warlord, Mire Witch, Brackenhorn, Lampsnuffer, Kilnbreaker, and Stingers refs; no Dirge branch existed.

## Art

Drive first: [gobkit_sheet_ghost_01.glb](https://drive.google.com/file/d/11Xw8tFXNp1CDxEgGXjDk8PpeF2ttRHvN/view) is byte-identical to the publisher's [SheetGhost.glb](https://gobkit-freebies.pages.dev/freebies/human011/SheetGhost.glb) (SHA-256 `84bed2ccc76fe656dd5ec882dc7a54748573d846e41bfeda119c02b9b60bcb26`). The publisher's [manifest](https://gobkit-freebies.pages.dev/freebies.json), linked from [Gobkit Freebies](https://gobkit.com/freebies), lists that file and its clips under CC0-1.0. The shipped, texture-transcoded `shared_mob_sheetghost_a.glb` has identical GLB node, skin, mesh, and animation definitions to that source. No asset import, Blender processing or spend. No change to Charlie's separate Flintfang licence record.
