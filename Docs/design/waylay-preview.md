# Waylay — solo elite preview

Base: `0dc5edd55ba663520d0974d11dbf07e976c2bb55`.

## Tracker recheck

Re-read all 53 active [Muse tracker](https://app.notion.com/p/43c9e6f3587b8108ab97ff474037ce64) rows in dependency order; no more pages. No eligibility changes since the Siltbound audit. Add Siltbound (`027581a`) alongside Flintfang (`8f89e38`) to the completed B1 previews.

| Order / rows | Disposition |
| --- | --- |
| 1–7 | Q01 Check first, blank owner/branch, already delivered on B1 (`58b422d`); Q03 Queued and blank but merged; Q05 Queued and blank but B3 has `2ffadd5`. Q02/Q04/Q06/Q07 are already assigned. |
| 8–18 | W01/W02/P02/W10/W04/W05 already have branch work despite blank tracker ownership; P04/E01/S01/E02 name A2 branches; W03 is Astra Review. |
| 19–27 | E03/E04/B02/B03/P03 are Astra Review; B01/W12/P01 already have branch work or unmet dependencies. W11 is Queued, unassigned and branchless at order 24, needs E03/E04, and neither `cc2848b` nor `e78334e` is an ancestor of main. |
| 28–53 | Astra owns P05/E05/E08/S02; P07, W14/W06 and farming overlap B1 work. W09 and B04 require V08 (`b480fa5`) and V09 (`d7a184f`) respectively; neither branch head is on main. Remaining rows depend on unmerged terrain, progression, weather or finale work, or Charlie's B09 decisions. |

## Preview

`?waylay=1` in Single Player changes only `kd1`, an existing Deserter in the Kingdom. Waylay plants in place and commits to a wide fan-shaped blade sweep: its direction stops tracking the player early in the tell, so staying close and moving across the warning's edge opens a flank punish. It retains its normal overhand strike at short range. Ordinary Deserter loot and XP; no server, seed, spawn-table, migration, item or save changes.

Checked remote Standard Bearer `390e29d`, Rocking Horse `0ca1366`, Redcap `1b960cb`, Ironclad Warlord `ba7fb38`, Mire Witch `690902d`, Brackenhorn `2bd204a`, Lampsnuffer `f6fea35` and Kilnbreaker `4520d00`. Ashglass `7a05241` uses aimed cinder beams in the Wasteland (including a two-beam safe lane), not a planted melee fan. Waylay is not a banner, caster, armoured warlord, pounce, charge or self-centred ring. Main's Grave Confessor and existing Deserter were checked.

## Art

Drive first: [adv_knight.glb](https://drive.google.com/file/d/1QsaEHJT6gu5mcvQTG9Sj8tuNvRVNue3K/view) and the repository file have the same SHA-256 (`29eb6466d0410ab81a13543f18245a811973fa038e255d0f631019ec83df1b16`). The [author's KayKit Adventurers source](https://kaylousberg.itch.io/kaykit-adventurers) identifies the Knight and licenses the pack under Creative Commons Zero v1.0 Universal. This existing file supplies both the Deserter model and shared animations. The existing Deserter's procedural weapon stays; no new asset or Blender processing. The Flintfang wolf licence remains for Charlie to record.
