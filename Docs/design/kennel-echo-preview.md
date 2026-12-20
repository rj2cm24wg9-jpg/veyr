# Kennel Echo — solo elite preview

Base: `0dc5edd55ba663520d0974d11dbf07e976c2bb55`.

## Tracker

Re-read all 53 active [tracker rows](https://app.notion.com/p/43c9e6f3587b8108ab97ff474037ce64) in order with no more pages. No eligible unowned row. Dirge (`87c3535`), Waylay (`1c31783`), Siltbound (`027581a`), and Flintfang (`8f89e38`) are delivered previews.

| Orders | Evidence |
| --- | --- |
| 1–10 | Q01 order 1 (Check first, blank owner/branch, no prerequisites) delivered at `58b422d`; Q03 order 4 (Queued, blank owner/branch, needs Q01) is on main. Queued Q05/W01/P02 have B3/A1/A3 refs `2ffadd5`, `5baa392`, `769576d`; W02 is delivered separately. Q02/Q04/Q06/Q07 are assigned. |
| 11–28 | P04/E01/S01/E02 have A2 branches; W10/W04/P01 have B3/B2/B3 branches; W05/W12 had B1 prep. W03/E03/E04/B02/B03/P03/P05 are Astra Review. W11 order 24 (Queued, blank owner/branch) needs E03/E04; `cc2848b` and `e78334e` are not on main. B01 needs W10/W03/E04. |
| 29–53 | P07 and W14/W06 overlap B1 work; E05/E08/S02 are assigned. W09 requires V08 (`b480fa5`), B04 requires V09 (`d7a184f`); neither head is on main. Remaining rows are downstream of terrain, progression, weather or finale work, or Charlie's B09 decisions. |

## Encounter

`?kennelEcho=1` in Single Player changes only `kn1`, an existing Royal Kennels hound. It plants its paws and sends two brief pulses down the same marked lane. The second pulse has its own warning; rolling or stepping out of the first pulse does not clear the lane. Stay off the lane until the echo passes, then use the recovery. The ordinary close bite, loot and XP remain. No new spawn, item, migration, shared authority or save data.

Burrlock (`1d86d74`) uses a tether broken behind cover; Tollbreaker (`ab48725`) uses guard/riposte; Ashglass (`7a05241`) casts different beam patterns including a splitting safe lane, not a repeated pulse down the same locked lane. The Kennelmaster remains untouched. Checked elite and Lane A refs, including Keep Knight `cee186c` and the tower necromancers. This is not a pounce, self-centred ring, frontal sweep or ground field under the player, and is in a different zone to the earlier B1 encounters.

## Art

Drive searched first. The [existing Husky source candidate](https://drive.google.com/file/d/1bsrLOqgOuopARlIOl6fHDe5dD5QtPsxq/view) lacks a verified per-file publisher grant, so this variant does not load it or use the register's licence label. It uses the repository's existing code-built, code-animated hound rig. No imported file, no Blender processing, and no spend.

## Verification

Desktop and touch portrait Playwright: safe sidestep, harmless gap, second pulse, one hit in that pulse, stationary recovery punish, defeat with normal attacks, existing XP reward, and `browser errors: []`. Used a solo save fixture, test-equipped sword, scripted positioning, and a debug kill to isolate the second hound. That neighboring hound kept its original 85 HP before isolation.

Matched HEADLESS Low approach, median of five whole-frame samples:

| View | Main draws / triangles | Preview draws / triangles |
| --- | ---: | ---: |
| Desktop 1280×720 | 97 / 76,003 | 94 / 76,577 |
| Touch 390×844 | 83 / 74,599 | 80 / 75,173 |

Typecheck exit 0; tests 1927 passed, 0 failed, 0 skipped; production build and bundle passed; 412 of 412 assets registered with 0 failures; regenerated seed and server tree unchanged. Headless counts do not verify real-phone timing. Live signed-in sync was not tested.
