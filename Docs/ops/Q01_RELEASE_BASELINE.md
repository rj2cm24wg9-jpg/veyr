# Q01 · Repository and release baseline

**Snapshot:** 20 December 2026 UTC · `rj2cm24wg9-jpg/veyr` · audit branch `devin-b2-q01`.
**GitHub `origin/main`:** `0dc5edd55ba663520d0974d11dbf07e976c2bb55` (merge of #161).
This is a read-only audit, not a release authorization, deployment, or gameplay smoke.

## Production and environments

- **Production matches main.** The Vercel `veyrmarch` project's public alias [veyrmarch.vercel.app](https://veyrmarch.vercel.app) points to `dpl_DCU9VzNaVsY6YA83DePqWeNr7PJR`. Vercel reports `READY`, target `production`, Git ref `main` and SHA `0dc5edd55ba663520d0974d11dbf07e976c2bb55`. The alias served HTTP 200 and its entry script references the Game chunk below. The deployment-specific hostname returned HTTP 302 on direct asset access, so the observed digests are from the public production alias, not an independent byte comparison to that hostname. The requested `veyrmarch.com` did not resolve in this environment and Vercel did not list it on this project.

  | Public production asset | SHA-256 |
  | --- | --- |
  | `index-DS9NkCJS.js` | `af99800cb7676958b0885a9d85d9b7cebc360500a28b1fb77ae21d9354d06639` |
  | `Game-DStA0GYL.js` | `98f5fe09533722f7fb18f5eed4d565097f5892bf772c506b44405a727fee90a1` |
  | `index-Dy-Ic5L3.css` | `032193ed2728407b550fdedb64f60de54a7b77ee5003b2a8dfd01268c38c1c33` |
  | `three-WidV91E8.js` | `1b2cbe886bdd071d1c8ee38886bfb87e932cef7ef9f898be3999fbb6cad3ee76` |

- **Vercel:** Vite, Node 24.x in project settings; [root config](../../vercel.json) builds via `npm run build --prefix web` and serves `web/dist`. The latest deployment in project metadata was not the deployment behind the production alias; use the alias rather than the latest deployment when reconciling production.
- **Supabase:** Connector metadata identifies the `veyrmarch` project as `ACTIVE_HEALTHY` in `eu-west-2`. The public endpoint hostname in the live JavaScript matches that project. No credentials or environment values were requested from either connector or recorded. No database SQL, row data, schema, or migration operations were used. Project health is not proof of live gameplay or schema parity.
- **Local and CI:** [README](../../README.md) documents the local Vite client, in-device PGlite solo saves, and `npm run realm` with PGlite and a WebSocket relay for local co-op. Local Node was 22.23.5. [CI](../../.github/workflows/ci.yml) uses Node 22 and `npm ci` for web, runs web checks, browser/Low benchmarks and local four-client multiplayer, and uses .NET 8 for the sim and Unity compile checks. Vercel's Node major differs from CI. [Run 50618547104](https://github.com/rj2cm24wg9-jpg/veyr/actions/runs/50618547104) was in progress at inspection: sim and benchmark jobs succeeded; browser reference and multiplayer were still running. The [release checklist](RELEASE_CHECKLIST.md) remains the gate for approving a future release.

## Repository and ownership

`gh pr list --state open` returned two non-draft PRs targeting main:

| PR | Branch / head | Scope |
| --- | --- | --- |
| [#88](https://github.com/rj2cm24wg9-jpg/veyr/pull/88) | `muse/asset-gate-02` · `f33f80a600a451aade87e17b93e7e33f29aa97f8` | Open, unmerged; second-tier asset checks and Quaternius licence correction. Not Q01 work. |
| [#162](https://github.com/rj2cm24wg9-jpg/veyr/pull/162) | `muse/aws-integrity-wave2` · `97faa63e189352eb4a463a86d384ac6b246492d2` | Open; AWS integrity and terrain support. |

`git ls-remote --heads origin` returned 264 refs at inspection, including historical refs. The current lane handoff and matching refs establish the following exclusions; plain ref existence does not establish an owner or approval.

| Lane | Reserved work and GitHub evidence |
| --- | --- |
| A1 / A2 | Slot 13: `devin/devin-a1-boss-slot13` (`a3e37b4`); Slot 12: `devin/devin-a2-boss-slot12` (`187d031`). |
| A3 | Fresh-start smoke reserved by the handoff; no matchingly named remote ref found. The already-merged #161 is a separate Q03 browser-smoke branch, `devin/devin-a1-q03-browser-smoke`. Q01 did not repeat either smoke. |
| B1 | W14/W06 prep: `devin-b1-w14-w06-prep` (`3e2d0dd`); E04 refining and combined W05/E04 are also branch-only. |
| B2 | Burger Land place approval: `devin-b2-burgerland-places` (`bff4f9f`); this audit: `devin-b2-q01`; no W11 remote branch. |
| B3 / B4 | Weather/seasons implementation: `devin-b3-v09-weather-seasons` (`d7a184f`); separate audio: `devin-b4-weather-seasons-ambience` (`5b2674a`). |
| Astra | Tracker assigns E03/E04 prep and realm authority work to Astra. E03 `cc2848b` and E04 `e78334e` are on `codex/e03-ore-tool-prep` and `codex/e04-discovery-crafting-prep`, not ancestors of main. |

**LFS:** `git lfs status` showed 15 pre-existing unstaged worktree deletions: four source MP3s under `Docs/audio/source/` and eleven numbered rehearsal PNGs under `Docs/design/sim/e2e-2026-11-29/kill-share-1.0/`. They remain tracked LFS pointers at the baseline commit. No LFS recovery, fetch of missing payloads, or staging was attempted. Missing worktree files do not establish remote object loss.

## Drive and roadmap

Drive connector metadata confirmed folder IDs, hierarchy, and access for the connected account. Folder placement is not file-level redistribution approval.

| Folder | Drive | Location |
| --- | --- | --- |
| VEYRMARCH — MASTER ASSET LIBRARY | [Vault root](https://drive.google.com/drive/folders/1qHk95WAQQpxIRU10U34tHECygbMZhzpe) | Canonical vault |
| 18 — Ready for Claude Integration | [Folder 18](https://drive.google.com/drive/folders/1TvWlJyZGfxyC13mCFuLyz2vD_3sAPLsk) | Vault child; includes game-ready Aldric folder |
| Meshy stuff | [Meshy stuff](https://drive.google.com/drive/folders/1urlWF-UcIq6prLWEuNBs_ObmN4eL73vB) | Vault child |
| Character Skins | [Character Skins](https://drive.google.com/drive/folders/1DKpjAv4iAYfpPJ_xHULasVF4OkXIF4fr) | Meshy stuff child |
| Veyrmarch Free Assets | [Free Assets](https://drive.google.com/drive/folders/1wwl_xfby3VnQAZY7wp66xZ2WYXrUUtdW) | Meshy stuff child, not a sibling |
| 12 — Music and Soundtracks | [Folder 12](https://drive.google.com/drive/folders/17nF1YMV3RNsgTJo0qjnzhblyOtA1GddH) | Vault child; includes a licences/attribution folder |

The [Q01 card](https://app.notion.com/p/43c9e6f3587b8190aa63f2eab950eba2) and its [engineering/release spec](https://app.notion.com/p/43b9e6f3587b81a085b9e66a38efe04d) cover this audit. The [Notion Build order](https://app.notion.com/p/43c9e6f3587b8108ab97ff474037ce64) has 53 cards; Q01 is order 1, `Check first`, with no prerequisite or tracker owner at inspection. The local [V5 backlog](../programme/TRANSFORMATION_BACKLOG.md) is the detailed, generated engineering backlog with a historical November baseline. The newer [Muse queue](https://app.notion.com/p/43b9e6f3587b8110877afa6634dd9f60) explicitly controls current Round 6 dispatch order. Treat the local backlog as engineering context, not an alternative dispatch queue or a live status ledger; subjects can overlap without a one-to-one ID mapping. Q02 being live-verified and #161 being merged do not automatically mark Q01 or Q03 complete. W11 (order 24) stays queued: E03 and E04 are both in Review and not integrated. No tracker or roadmap status was changed.

## Local verification

| Command (in `web/`) | Result |
| --- | --- |
| `npx tsc --noEmit -p .` | Exit 0. |
| `npm run check:assets` | `412 files, 412 registered, 0 failures`; normals: `0 files failed`. |
| `npm run build && npm run check:bundle` | `✓ built in 24.28s`; `Game-CwuRVcU6.js: 757.55 kB minified \| 281.06 kB gzip (limit 900.00 kB)`. |
| `npm test` | `# tests 1925`, `# pass 1924`, `# fail 1`. The shipped audio-manifest test could not read `Docs/audio/source/Veyrmarch Chronicle.mp3`, tracked at base but already missing in this worktree. No test was weakened and the LFS deletions were left untouched. |

Local CSS and Three.js assets matched the production SHA-256 digests above. Local entry and Game filenames were different (`index-BQPCz_Xa.js` and `Game-CwuRVcU6.js`); the local check does not establish a byte-for-byte reproduction of the entire Vercel build. The deployed source match is based on Vercel's production alias and Git metadata. No seed generation or Playwright smoke was run: the audit prohibits seed changes, adds no playable change, and leaves smoke to the assigned lane.
