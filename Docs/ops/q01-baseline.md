# Q01 — Repository and release baseline

Audit of `rj2cm24wg9-jpg/veyr` at `0dc5edd55ba663520d0974d11dbf07e976c2bb55`, the GitHub main head at intake. [Q01](https://app.notion.com/p/43c9e6f3587b8190aa63f2eab950eba2) is order 1, unassigned, Check first, and has no dependencies.

## Production and release gates

- Vercel's `veyrmarch.vercel.app` alias resolves to deployment `dpl_DCU9VzNaVsY6YA83DePqWeNr7PJR` in project `veyrmarch`, with target `production` and state `READY`. Its Git ref is `main` and its Git SHA exactly matches the GitHub main SHA above. This verifies deployment metadata, not a live browser smoke test.
- [PR #88](https://github.com/rj2cm24wg9-jpg/veyr/pull/88) is **open**, authored by `rj2cm24wg9-jpg`, from `muse/asset-gate-02` to `main`. Its branch head is not an ancestor of this baseline. Its proposed second-tier gate and QAL-1.0 credit/rights changes are outside the main asset-gate result below; that result is not approval of #88 or its D28 licence question. Q04 is assigned to Devin on the tracker, in Review on `devin-b2-q04`; do not start a competing asset-gate change.
- The repo identifies Supabase `veyrmarch` as the shared realm. The read-only project listing did not expose that project to this connector, so live realm identity and schema are not independently verified. No database query or write was performed. The [private Drive vault](https://drive.google.com/drive/folders/1qHk95WAQQpxIRU10U34tHECygbMZhzpe) is the archive location. No Vercel write, deploy, tracker edit, PR or code change was requested.

## Ownership and branches

No `CODEOWNERS` exists at the audited main SHA (root, `.github/`, or `docs/`). `CLAUDE.md` explicitly reserves `web/src/game/engine/post.ts` for lighting work. The [Notion queue](https://app.notion.com/p/43b9e6f3587b8110877afa6634dd9f60) preserves pinned work and says Charlie selects builders and Muse records claims. Keep the handoff exclusions: A1 Grave King, A2's next work, A3 fresh-start, B2's lane, B3 W10, and B4 audio. Remote refs corroborate work in those lanes: A1 Grave King `142b3c9`, A2 Redcap branch at `0dc5edd` (a branch at main does not establish an active implementation), A3 fresh-start `97edf84`, B2 slot 4 `2bb5f0f`, B3 W10 implementation `3c118bf`, and B4 audio branches including `cd485ff`. Tracker blanks and branch names do not independently establish that an active pinned session is free; no ownership was changed.

Observed 276 GitHub heads after the early audit push, including 11 B1 heads. Each B1 branch had a corresponding local worktree. Ancestry below is against audited main, not a test of squash or cherry-pick equivalence. Q01's own row records the early pushed snapshot; the final audit commit supersedes it.

| Branch | Observed remote head | Ancestor of main |
| --- | --- | --- |
| `devin-b1-boss-boe-mechanics` | `7e542b48ad4a2c2e4e59fb1aa80798c59cbc2112` | No |
| `devin-b1-boss-slot8` | `8d1811f8461b8445445abfb42cb69fbe256845e6` | No |
| `devin-b1-e04-refining` | `07fc8d54d9ee5cc5c89594bd1f24acac88ce5a31` | No |
| `devin-b1-q01` | `7985a6bcde0f9bc569da4f439fabe96e4e38edef` | No |
| `devin-b1-v01a-hud-crafting` | `af665e84d07c28ed6025b07d16200d4d774acf92` | No |
| `devin-b1-v10-farming` | `b74c64b3f6efe45ae260c2444775a7cc302f0542` | No |
| `devin-b1-v10-farming-resume` | `f155e354b99fad134384a5b904e859b639ed0211` | No |
| `devin-b1-w02-destructible-chunks` | `456c862c75b9f5bee5e569afd5c75783cd0378a3` | No |
| `devin-b1-w05-e04-combined` | `95e37a9c622bd3e1dd417b8addca9fb28c017858` | No |
| `devin-b1-w05-underground-prep` | `9283e18affe5a28099e4a6c5a952bff5b33c716e` | No |
| `devin-b1-w14-w06-prep` | `3e2d0ddf7b13ee3a53d7be07a09683478fa2726b` | No |

## Local main checks

Ran from `web/` in a clean detached worktree at the audited SHA with Node `v22.23.5` and npm `10.9.9`. No dependency or tracked-file changes.

| Command | Result |
| --- | --- |
| `npx tsc --noEmit -p .` | `types_exit=0` |
| `npm test` | `# tests 1925`, `# pass 1925`, `# fail 0`, `# skipped 0` |
| `npm run build && npm run check:bundle` | `✓ built in 25.33s`; `ok   Game   Game-CwuRVcU6.js: 757.55 kB minified \| 281.06 kB gzip (limit 900.00 kB)` |
| `npm run check:assets` | `412 files, 412 registered, 0 failures`; `171 GLBs (130 Meshopt), 993932 vertex normals, 0 zero-length, 0 non-finite, 0 files failed` |
| `npm run seed` and tracked diff | `seed: clean`, `seed_exit=0` |

The build emitted PGlite dependency warnings about `eval` and browser-external Node filesystem imports. The build and bundle checks still exited 0. No new Playwright route, physical-device run, or Blender/asset edit was needed for this documentation audit.

## Queue reconciliation and next work

Use the [Muse tracker](https://app.notion.com/p/43c9e6f3587b8108ab97ff474037ce64) for current order and claims; the repo's programme and [source precedence](../SOURCE.md) provide design context, not current ownership. Q02 is Astra / Live verified and main includes its solo-save PR #160. Q03 is still blank-owner / Queued on the tracker, but A1's browser smoke is on main via #161; do not duplicate it. Q05 is blank-owner / Queued (order 5, Needs Q01), but B3 already pushed the Hearthfen baseline (`2ffadd5`); reuse it rather than rerunning the same scope. W01 has A1 protected-anchor work, W02 and W05 have B1 slices, and W10 has B3 implementation. W11 (order 24, blank owner / Queued) needs E03 and E04: the Astra prep heads `cc2848b` and `e78334e` and B1's E04 `07fc8d5` are neither ancestors nor patch-equivalent branch commits on this main. B09 remains a Charlie decision.

Recommend the already specified **Low-tier performance follow-on for farming and W02**, using B3's Q05 evidence rather than repeating the Hearthfen baseline. Compare matched route views against main and use a real Low-tier device for frame timing if available; otherwise report headless draw/triangle counts only. Keep the two unmerged route branches separate from main, and do not start W11 until the E03/E04 merge prerequisite is met.
