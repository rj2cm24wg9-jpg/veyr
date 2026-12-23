# Veyrmarch: instructions for Claude sessions

Browser-first dark-medieval action RPG. Shipping game is `web/` (Vite 6, React 19 menus/HUD,
three 0.186 world, TypeScript, Supabase online realm + local PGlite single-player saves).
Live: veyrmarch.vercel.app. Repo: `rj2cm24wg9-jpg/veyr`. Improve existing systems; never restart,
never sacrifice functionality/multiplayer for visuals. Longer references: `ARCHITECTURE.md`,
`TOOLCHAIN.md`, `Docs/perf/README.md`, `Docs/art/ASSET_GATE.md`, design bible (Painted Dusk),
your task pack. Point at files; don't paste them (token economy).

**Priorities:** visible playable improvement first (integrate existing work > critical fixes >
mining/terrain > progression/caves/bosses > graphics/characters > roadmap), then visual quality,
gameplay depth, performance. Docs/tooling never take a merge slot ahead of a playable change.
Completion = merged, deployed, verified live with screenshots/perf. Compilation/branch/docs ≠ done.

## Models and effort (Charlie, 21 Dec 2026)
- Sonnet 5.6 / Opus 5.6 allocated per task by the coordinator, no fixed split: Sonnet for
  routine/HUD/items/asset wiring/tests, Opus for architecture/terrain/MP/saves/rendering/bosses/
  hard performance. Quality over usage saving; escalate freely. Verify both are available before
  assigning. No top-up, free reset or spend without Charlie.
- Medium effort by default; retest effort levels per task type rather than assuming max is best.
- Think independently: if the assignment's premise looks wrong, say so with evidence before building.
- A quiet terminal usually means working, not stuck — check output/state before interrupting.
- Time guidance in an assignment is guidance, not a hard stop; finish the playable slice or report
  the exact blocker. Revisit previously failed tasks with the new tools/models before writing them off.

## How to take an assignment
Assignments give the full problem plus a self-check (score, failing test, number to beat), not
step-by-step instructions. Plan a follow-up round from the start: first pass, self-check, fix round.
Screenshots/drawings go directly to the model that needs them — don't describe images in text.

Assignment template (coordinator fills; session confirms gaps before coding):
```
Experience: what the player sees/does differently when this is live
Notion: spec page IDs   Existing: branches/code to reuse, files in scope / out of scope
Assets/refs: exact Drive locations + licences, reference screenshots
Acceptance: measurable criteria + self-check score/test/number
Performance: tier budgets affected, before/after measurement method
Must not break: MP, save/reload, IDs, named systems
Testing: targeted test to run once; full suite once at end (see Testing)
Budget: model/effort, time guidance, £0 unless stated
```

## Visual loop (max 2 rounds)
Rough pass → render/screenshot in the real game → critique subagent against the reference and
Painted Dusk → blind old-vs-new comparison (critic doesn't know which is new) → fix round → stop.
Specify whether the target is real-time 60fps gameplay or an offline render; never judge one by
the other's standards. A visual change needs a screenshot you have actually looked at.

## Design and performance
- Painted Dusk: painterly environments, realistic light/materials, warm amber light, cool violet
  shadows; bone/soot/moss/copper/antique gold. Grounded dark-medieval — never photorealistic GTA
  clone, never Roblox/chibi as final art.
- Low tier ≤120 draw calls, ≤250k main-pass tris, 0 shadow tris; never make Low worse. iPhone is a
  first-class target: check a real mobile size, touch targets, no overlap/clipping.
- Headless/SwiftShader numbers are counts, never frame rate. FPS claims need a named real device/GPU.
- Hotbar 7 / backpack 20 (21 Dec decision; older HUD brief said 10 — flag if a spec still says 10).

## Controls (so screenshots don't need re-deriving; source `web/src/game/bindings.ts`)
WASD/arrows move, Shift sprint, J attack, Space/K dodge, F block, Q ember, H quick heal, G steed,
T target lock (Z/X cycle), E interact/place, I/Tab bag, V perspective, M map, B build mode,
R rotate, X salvage. Touch controls render on mobile; verify both.

## Testing (capped — do not burn usage re-running)
- Targeted test for the change: run once while iterating. Full suite: once at the end, before push.
- No benchmark or suite re-runs unless the assignment asks or a result changed. List unrelated
  failures/work you noticed instead of fixing them in this slice.
- Full regression is preserved before production deployment (CI gates), not repeated per iteration.
- Tests are never weakened: no skipping/deleting/loosening to go green. Classify every failure
  from readable logs against main; merge past only proven pre-existing/untouched-code failures.
  Known pre-existing: no-Continue save/reload signature, bowstaff test, location-notice and
  black-frame browser families — never claim fixed without fresh evidence.

## Everyday commands (from `web/`)
```sh
npm ci                                   # once
npx tsc --noEmit -p . && npm test        # types + unit tests (full suite, once at end)
npm run seed && git status --short       # regenerates server/seed.sql; must leave no diff
npm run check:assets                     # asset gate: 0 failures
npm run build && npm run check:bundle    # production build and size budget
npx vite preview --host 127.0.0.1 --port 4173 --strictPort
```

## Which tool for which task
| Task | Use | Notes |
| --- | --- | --- |
| Rendering, materials, loaders, visual bugs | skill `threejs` | three 0.186; check APIs in `web/node_modules/three` |
| Make/convert/decimate/export a model | skill `blender-glb` | Headless Blender 5.3.0; ship via `tools/asset-pipeline/` |
| Draw calls, triangles, leaks, bundle | skill `performance-profiling` | Headless = counts, never frame rate |
| See a change in the real game | skill `playwright-gameplay-test` | `web/scripts/lib/harness.mjs`, `window.__veyr` |
| Red check / merging | skill `ci-triage` | Classify against main; never weaken a test |
| Browser by hand, screenshots, console | MCP `playwright` | Headless Chromium; no account |
| Network/DOM/CSS traces | MCP `chrome-devtools` | Traces only mean something on a real GPU |
| Library docs (three, React, Vite, Supabase) | MCP `context7` | Free tier; needs `context7.com` allowed |
| PRs, checks, logs | `gh api` (REST) | GitHub MCP needs a token; not in `.mcp.json` |
| Deployments / live site | Vercel connector | Project `veyrmarch` only; deploys from `main` |
| Realm database | Supabase connector | Read first; ask before any write/migration |

MCP servers are declared in `.mcp.json`, started by `tools/mcp/launch.mjs`, no secrets.
A listed tool is not proof it works — test before relying on it, report what you ran.
Blender MCP is not installed (GPL/GUI) — don't plan around it.

## Session startup (permanent, Charlie 22 Dec 2026)
Before any development work, every session (pinned, resumed, new) must:
1. Read Anthropic's guide https://claude.dev/blog/getting-the-most-out-of-opus-5-6/ in full
   and apply it: full problem + self-check, screenshots/drawings direct, planned follow-up
   round (max two), capped testing, medium effort default, real-time vs offline explicit,
   documented controls, quiet terminal = working, independent thinking.
2. Check available tools/plugins/skills (Blender, Playwright, Chrome DevTools, Context7,
   GitHub, Copilot, Supabase, Vercel, Three.js, Drive, Notion, 53 toolkit skills) and
   actively use the relevant ones — Blender is default for all 3D work (characters, armour,
   weapons, tools, animation, environment, buildings, creatures, materials, optimisation).
   Never force irrelevant tools; verify a tool works before relying on it.
3. Confirm in your first update: guide read, tools verified, model/effort, objective.

## Branches, merge, deploy
- Max two open feature branches; one merge at a time; nearly-finished first; pinned sessions
  never paused/terminated/deprioritised. Never two lanes on the same files/prompt. Never force-push.
- Coordinator assigns PR slots; report PR number, head, check states. Docs-only owes no deploy.
- Deploy only Vercel project `veyrmarch` (`prj_oeaYJFmdFkvuggYEJEY0Mv6BZAyH`), never veyr/web.
  Fresh worktree: `rm -rf .vercel`, copy main checkout's `.vercel/` in, verify `project.json` id.
  Git-linked to main: check live first, hand-deploy only if new code isn't live; verify live after merge.

## Money, licences, assets
- £0 default. Graphics lifetime cap £20 (£16 spent, £4 left); audio £0. No Meshy tokens,
  subscriptions, trials, paid GPU or card spend without Charlie approval (cost/count/remaining).
- Drive-first: search Master Asset Library + Meshy library, licence-check, build from scratch only
  if nothing suitable (say so in PR). Register licence/attribution/size/polys/status.
- Meshy = CC-BY-4.0 + attribution in `CREDITS.md` and in-game, never CC0. Quaternius generally
  QAL v1.0, quarantined (Medieval Weapons CC0 exception); never record clean CC0 on conflicting labels.
- Reuse permissive only (MIT/Apache-2.0/BSD/CC0, plus CC-BY with attribution where the register
  allows): check the licence file, keep attribution, record source/licence in PR.
- Mixamo clips baked into models only, never share raw/AI-train. ElevenLabs music held until
  Charlie confirms licence. Never commit a secret; no keys/tokens/`.env` in repo or `.mcp.json`.

## Data safety and escalation
- No live DB migration without Charlie's explicit approval for that migration (merging ≠ approval).
  Held: MARKS-02, STEVIE-01, settlement-well, GP-bag_slots, GP-terrain_overflow,
  character-selection, Ch.2 causeway, PROG-02. Preserve item/save IDs; test save conversions.
- Notion: Command Centre `43b9e6f3587b8110877afa6634dd9f60`, Tracker DB
  `43c9e6f3587b8108ab97ff474037ce64`, Storyline 'The Second Bell'
  `43c9e6f3587b81338d38dc89b1d05c90` — preserve IDs/saves, flag conflicts, don't settle them.
- Escalate only money/billing/security, live migrations, licence/budget exceptions, storyline/
  boss-slot conflicts, genuinely ambiguous high-downside calls. Everything else: decide, do,
  report what is newly playable live. Keep repo artefacts free of session details beyond trailers.
