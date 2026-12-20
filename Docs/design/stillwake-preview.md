# Stillwake — solo elite preview

Fresh main: `0dc5edd55ba663520d0974d11dbf07e976c2bb55`.

## Tracker

Re-read all 53 active [Notion rows](https://app.notion.com/p/43c9e6f3587b8108ab97ff474037ce64) by order; no additional pages and no eligible unowned row. Veinmend (`06b9dea`) joins Kennel Echo, Dirge, Waylay, Siltbound and Flintfang as delivered previews.

| Order | Evidence |
| --- | --- |
| 1–10 | Q01 (Check first, blank agent/branch, no dependencies) already delivered at `58b422d`; Q03 (Queued, blank agent/branch, needs Q01) is on main. Q05/W01/P02 are Queued but already have B3/A1/A3 branches at `2ffadd5`, `5baa392`, `769576d`. W02 was delivered separately; Q02/Q04/Q06/Q07 are assigned. |
| 11–29 | P04/E01/S01/E02 have Lane-A branches; W10/W04 overlap B3/B2 and W05/W12/P07 overlap delivered B1 work. W11 (24) is now Claimed by Astra on `codex/w11-prospecting-prep` (`29b3c14`); E03 `cc2848b` and E04 `e78334e` still fail main ancestry. |
| 30–53 | P06 is now Claimed by Astra. S03 and W07 are in Astra Review. W14/W06 overlap B1 prep. The remaining rows are downstream of incomplete terrain, progression, weather or finale work; V08 `b480fa5` and V09 `d7a184f` are not on main. B09 needs Charlie’s settlement and trade decision. |

## Encounter

In Single Player, `?stillwake=1` changes only `wz1`, an existing zombie in the Dead Village of the Undead Wasteland. “Hold still” warns the player to stop moving: moving too far during the listening window exposes the player to one hit if still in reach when the tell resolves. Standing still, or getting completely out of reach, avoids the hit. It keeps the base grab, loot and XP. This is not a ground hazard, line pulse, guard/riposte, tether, or interruptible heal.

`waste` is the only remaining zone after excluding the six prior B1 zones and the zones listed in `BOSSES`. Stillwake is separate from Ashglass’s Lost Survey beams and Bone Gate Watch’s northern knight pair. Checked Rindhook (`d1f9fea`, Burger Land cleaver), Kennel Widow (`480f5f6`, bite/sweep), Citadel Necromancer (`7c449b4`, soulfire phase), and Lanternvein Deep Wolf (`5f76314`, cave snap).

Drive was searched first for Brute GLBs. The preview instead uses the repository’s existing code-built zombie rig and animations; no asset added, no licence asserted for a third-party file, no Blender processing, and no spend. No spawn, seed, migration, shared authority, or save changes.

## Verification

Playwright (`web/scripts/stillwake-check.mjs`) loaded the same solo fixture on both builds. On the preview it isolated Stillwake, verified that remaining still inside the tell avoids damage, then moved out and back within the warning to verify one damage event. Normal attack inputs defeated Stillwake and paid XP. Both viewports reported no browser errors.

| HEADLESS Low approach | Main draws / triangles | Preview draws / triangles |
| --- | ---: | ---: |
| Desktop 1280×720 | 50 / 204,397 | 50 / 205,839 |
| Touch portrait 390×844 | 48 / 188,526 | 50 / 190,220 |

These are render counts, not physical-phone timings. Live signed-in sync was not checked. The captured warning shows the cyan range decal and procedural rig on both viewports; the portrait rotation notice remains visible.
