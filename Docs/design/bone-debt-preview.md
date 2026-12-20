# Bone Debt — solo elite preview

Fresh `origin/main`: `fd3d55642787dcfcf01a72c11d3dd0fedf89f864`. Mudstep was delivered at `5b945d3`; Patternkeeper remains proposal-only.

The [active tracker view](https://app.notion.com/p/43c9e6f3587b8108ab97ff474037ce64?v=43c9e6f3587b81a180cb000cfe9d96cd) returned 53 rows and no next page. Q01 has delivered baseline work; Q03 and P02 are on main. Q05, W01, W02, W04 (`4c149df`), W10, W05, W12, P01 and S07 (`7036698`) have remote lane work; P04/E01/S01/E02 have tracker branches. W11 is in Astra Review and needs E03/E04; later blank rows depend on unfinished work. Q08 is now in Astra Review, and B09 awaits Charlie. No eligible unowned row; no tracker edits.

Bone Debt uses the existing Wasteland skeleton `ws7` at (-60, 30), away from the Bone Gate. `?boneDebt=1` enables it in solo only. Its warning places a mark: avoid it, or strike the skeleton after being marked to clear the delayed debt. There is no immediate damage from the mark. Ordinary attacks, loot and XP remain; no new spawn, seed, migration or save change.

Remote comparisons: Mudstep `5b945d3` rewards occupying a relocation endpoint; Crumbcarver `cc72760` rewards baiting a slam onto a breadboard; Slatewarden `b6f34a2` verifies `cd1`'s ground tell; West Rise Cutpurse `c331e44` backs off before a half-health crosscut; West Blackwood Boar `de2054c` changes charge tells; West Tower Necromancer `8a63b1c` uses Twin Seals; Bone Gate Watch `ed29eda` uses a stationary lane at `wk1` and `wk2`. Unlike Cinderhush, the mark does not disable attacks; unlike Dirge it is not a damaging ground field; unlike Veinmend the counter hit happens after the warning resolves. Earlier comparisons are linked from the [Mudstep audit](https://github.com/rj2cm24wg9-jpg/veyr/blob/5b945d3/Docs/design/mudstep-preview.md).

Drive was searched for skeleton GLBs. None was selected; this variant uses the existing code-built skeleton and poses, with no third-party asset or Blender import.

## Verified preview

Bone Debt has 205 HP (ordinary skeleton: 150 HP). The violet warning lasts 1.7 seconds and shows the 2.15-unit mark. Step out or roll through the release. The mark itself does no damage. Strike the same skeleton within 3 seconds to clear it; otherwise, debt resolves once through the normal player damage path. The skeleton recovers for 1.35 seconds after the mark attempt.

- Focused tests: 2 passed, 0 failed. Full suite: 6,797 passed, 0 failed, 0 skipped.
- Production build: 24.69 seconds. Game bundle: 758.92 kB minified, 281.61 kB gzip (900 kB limit).
- Assets: 412 registered, 0 failures; 171 GLBs and 993,932 normals checked, 0 invalid. Seed, server, spawns, and assets were unchanged.
- Desktop and portrait touch Playwright: warning, safe exit, strike clears mark, uncleared debt damages once, defeat and XP. All flag-off/on runs reported `browser errors: []`. The runner uses a solo save fixture and scripted positioning to isolate the encounter.
- HEADLESS Low flag off → on (draws / triangles): desktop 87 / 159,581 → 87 / 158,267; touch 61 / 186,353 → 60 / 184,823.
- Inspected warning screenshots: `/home/ubuntu/evidence/bone-debt/bone-debt-desktop-warning.png` and `/home/ubuntu/evidence/bone-debt/bone-debt-touch-warning.png`.

[Private Drive findings](https://docs.google.com/document/d/12jvJmHYE5OEFs29YC4Ry_ztsszyk5DwHT_9PlrcKBH0/edit) returned owner-only permissions. Physical-phone timing and signed-in live sync remain unverified.
