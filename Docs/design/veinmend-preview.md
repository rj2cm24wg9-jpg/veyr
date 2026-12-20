# Veinmend — solo elite preview

Base: `0dc5edd55ba663520d0974d11dbf07e976c2bb55`.

## Tracker

Re-read [all 53 active rows](https://app.notion.com/p/43c9e6f3587b8108ab97ff474037ce64) by Order, with no more pages. No eligible unowned row. Kennel Echo (`6626f96`), Dirge (`87c3535`), Waylay (`1c31783`), Siltbound (`027581a`) and Flintfang (`8f89e38`) are delivered previews.

| Order | Evidence |
| --- | --- |
| 1–10 | Q01 (Check first, blank owner and branch, no prerequisites) delivered at `58b422d`. Q03 (Queued, blank owner and branch, needs Q01) is on main. Q05/W01/P02 are Queued, with existing B3/A1/A3 heads `2ffadd5`, `5baa392`, `769576d`. W02 was delivered separately. Q02/Q04/Q06/Q07 are assigned. |
| 11–29 | P04/E01/S01/E02 list lane branches. W10 and W04 overlap B3 and B2, and W05/W12/P07 overlap delivered B1 work. W11 (24, Queued, no agent or branch) needs E03 and E04: the respective prep heads `cc2848b` and `e78334e` both fail main ancestry. P01 depends on V01–02. |
| 30–53 | W14/W06 overlap B1 prep. Later unowned rows are downstream of incomplete terrain, progression, weather or finale work. V08 (`b480fa5`) and V09 (`d7a184f`) are not on main. B09 needs Charlie’s settlement/trade decision. |

## Encounter

`?veinmend=1` in Single Player changes existing wolf `mn1` in Lanternvein Mine, outside the boss zones. When sufficiently wounded it crouches with a green warning and tries to heal. Hit it during the tell to cancel the heal; waiting out the warning instead lets it recover health. The warning is not a damaging area. Its ordinary close attacks and rewards remain.

Remote check: Grey Matron `1bb3ab6` uses a wolf pounce/charge phase; Veinmend has no pounce. Throne Guard `bf280dd` changes its cleave tell; Citadel nave guard `383f843` uses Ward Pulse; the new Latchjaw `288865c` uses jab, sweep and aimed slam. This does not repeat a lane pulse, tether, guard/riposte, or player-targeted field. No seed, spawn, shared authority or save changes.

## Art

Drive searched first for wolf files. This preview does not load the shipped Quaternius wolf GLB or assert a licence for it. It uses the existing code-built, code-animated wolf rig; no imported file, Blender processing or spend.

## Verification

The preview wolf has 150 HP; its neighbor kept 80. In the desktop and touch-portrait Playwright runs, a completed 1.65-second mend restored 30 HP without hurting the player. A normal sword hit interrupted the next mend, which restored nothing. Normal attacks defeated the wolf and awarded existing XP. The runner used a solo save fixture, a test-equipped sword, scripted positioning, and debug hits to set up the two mends. Both runs reported `browser errors: []`.

HEADLESS Low approach, median of five whole-frame samples:

| View | Main draws / triangles | Preview draws / triangles |
| --- | ---: | ---: |
| Desktop 1280×720 | 61 / 62,509 | 59 / 62,789 |
| Touch 390×844 | 56 / 62,013 | 56 / 62,365 |

Typecheck exit 0; 1927 tests passed, 0 failed, 0 skipped; production build and bundle check passed; 412 assets registered with 0 failures; regenerated seed and server tree unchanged. Headless counts do not verify real-phone timing. Live signed-in sync was not tested.
