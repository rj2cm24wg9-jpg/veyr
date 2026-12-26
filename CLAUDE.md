# Veyrmarch: instructions for Claude sessions

Dark-medieval action RPG for Xbox, made in Godot 4.8 (GDScript). **The game is `native-godot/`**; the Xbox app and engine
port are `xbox-native/`. First console: Xbox Series X|S in Developer Mode. Keyboard and mouse on a desktop are for testing.
`web/` (Three.js) is backup and reference only: read it for behaviour, data and assets; do not build new work there.
Repo: `rj2cm24wg9-jpg/veyr`, base branch `main`. Improve existing systems; never restart, never start a second
implementation, never sacrifice functionality/multiplayer for visuals.

| Where | What |
| --- | --- |
| `native-godot/ARCHITECTURE.md` | How the game fits together and the rules of the house. Read before the first change |
| `native-godot/MIGRATION.md` | Every system of the web game and its state here. **Look a system up before building it** |
| `native-godot/README.md`, `TOGETHER.md` | Run it, controls, what plays today; playing together |
| `xbox-native/README.md` | The console package and the engine port |
| `web/` | The Three.js game, still served at veyrmarch.vercel.app. Its own rules: `web/CLAUDE.md` |
| `legacy/` | The Unity project that was never opened, and old root documents. Untouched |
| `TOOLCHAIN.md`, `Docs/art/ASSET_GATE.md` | Tools; licences and the asset register |

Plan and decisions: Notion "Veyrmarch — Game Brain". The complete browser version is kept on branch `legacy/threejs`.
Point at files; don't paste them (token economy).

**Priorities (Charlie, 25 Dec 2026):** stable Xbox > controller > 2-player multiplayer > saves > core loop > combat >
Hearthfen > bosses > graphics > expansion. Docs/tooling never take a merge slot ahead of a playable change.
Completion = merged, packaged by the `xbox-native` workflow and seen running: pictures looked at, a console report where
asked. Compilation/branch/docs ≠ done. **Never claim something works on Xbox, or quote a frame rate, unless it was seen
on a named console.**

## The same game (Charlie, 25 Dec 2026)
The Godot game is a port, not a redesign or a new game: the **same** world, places, story, quests, people, names, systems,
mechanics, progression, balance, look and feel as the web game and the Notion notes, unless the notes explicitly say otherwise.
- Before changing anything, read the web game's own code or table for it and its Notion page. Where the two disagree, flag it and
  report it. Never invent a third version.
- `node native-godot/tools/migration.mjs differs <lane>` names what differs today, with file and line on both sides. Put it right,
  or write into the row who decided otherwise.
- Every report carries a short parity check: what matches, what differs and why, what is still missing.

## Lanes (Charlie, 25 Dec 2026)
At most six sessions at once, pinned included. One owner for each kind of work; never two lanes on the same files. Before
starting, look at the running sessions; a duplicate stops the one with the least work and says so.

| Lane | Owns |
| --- | --- |
| 1 | Core, world, performance |
| 2 | Characters, combat, bosses |
| 3 | Mining, building, crafting, survival |
| 4 | Story, quests, NPCs |
| 5 | Graphics and audio |
| 6 | Xbox build, controller, multiplayer, HUD and menus, saves, packaging. **The only packager and uploader** |

A finished lane hands lane 6 its branch and head, lines under **Next** in `native-godot/CHANGELOG.md`, known issues, and its
rows in `native-godot/ASSETS.md`. Lane 6 joins it, packages it and fills "Ready to Install" in Google Drive.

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
Experience: what the player sees/does differently on the console when this is in a package
Notion: spec page IDs   Existing: MIGRATION.md rows, web files to read, Godot files in scope / out of scope
Assets/refs: exact Drive locations + licences, reference screenshots; the 3D route for each item (Drive, Blender, code)
Acceptance: measurable criteria + self-check score/test/number
Performance: frame budget affected, before/after measurement method
Must not break: MP, save/reload, IDs, controller-only play, named systems
Testing: targeted test to run once; full suite once at end (see Testing)
Budget: model/effort, time guidance, £0 unless stated
```

## Bringing something over from the web game
1. Find its rows: `node native-godot/tools/migration.mjs find <words>`. They say what is there already, on which branch, what is
   missing and which way over is chosen (`native-godot/MIGRATION.md`).
2. Numbers, words, places and ids come from `web/src` through `tools/export_data.mjs`, never typed again by hand. Ids never change.
3. Rules go into `Realm` (`scripts/rules/`): it decides, nodes show.
4. Follow the web's behaviour, not its code: engine jobs (collision, animation, particles, light) use Godot's own.
5. Prove it against the web game with a test, wire it into the running game, look at it, then change its rows. No row changed, not
   finished.
A file copied over that nothing uses is not migrated.

## Visual loop (max 2 rounds)
Rough pass → picture of the real game → critique subagent against the reference and
Painted Dusk → blind old-vs-new comparison (critic doesn't know which is new) → fix round → stop.
Specify whether the target is real-time 60fps gameplay or an offline render; never judge one by
the other's standards. A visual change needs a screenshot you have actually looked at.

## Design and performance
- Painted Dusk: painterly environments, realistic light/materials, warm amber light, cool violet
  shadows; bone/soot/moss/copper/antique gold. Grounded dark-medieval — never photorealistic GTA
  clone, never Roblox/chibi as final art.
- 60 fps is 16.6 ms a frame in all, scripts and physics under 5 ms on a Series S (targets until measured on one); 5 GB of
  memory. Never make a lower preset worse. How to stay inside: `native-godot/ARCHITECTURE.md`.
- A controller and a television three metres away come first: everything playable without keyboard or mouse, text no smaller
  than `HudLayout.TEXT`, inside the safe area. Phones and touch are not in the first version.
- A software renderer gives counts, never frame rate. FPS claims need a named real device/GPU.
- Hotbar 7 / backpack 20 (21 Dec decision; older HUD brief said 10 — flag if a spec still says 10).
- Boss order: 1 Cookie, 2 Bram, 3 The Shift Below, 4 Keeper of Tolls, 5 Boe. Voice chat is a plain On/Off setting.

## Controls (source `native-godot/scripts/core/pad.gd`, `scripts/input/pad_layout.gd`)
LS move, RS look, L3 sprint, R3 first/third person, RT attack or mine, LT block (parry in its first 0.22 s), A target lock,
B dodge, X interact, Y sword or pick, LB/RB hotbar, D-pad up bag, down crafting, left journal, right map, Menu pause, View gear.
LB held with: B heal, X ember, A steed, Y build, D-pad up write, D-pad down earthworks.
Keys for testing: WASD and mouse, Shift, J, F, Space/K, T, E, R, H, Q, V, I, O, L, Esc, Enter.

## Testing (capped — do not burn usage re-running)
- Targeted test for the change: run once while iterating. Full suite: once at the end, before push.
- No benchmark or suite re-runs unless the assignment asks or a result changed. List unrelated
  failures/work you noticed instead of fixing them in this slice.
- Every push that touches the game runs the whole suite on GitHub (`godot.yml`), on any branch. A push to `main`, or to a
  lane 6 branch, also builds the engine and the signed package (`xbox-native.yml`).
- Tests are never weakened: no skipping/deleting/loosening to go green. Classify every failure
  from readable logs against main; merge past only proven pre-existing/untouched-code failures.
- Two runs at once need a user folder each: `run.sh` gives each part its own; by hand set `XDG_DATA_HOME`.

## Everyday commands (from the repository root)
```sh
export GODOT="$(native-godot/tools/engine.sh)"          # the one engine build we use; fetched and checked the first time
native-godot/tests/run.sh                               # import, every script compiles, whole suite (about 80 seconds)
"$GODOT" --headless --fixed-fps 60 --path native-godot res://tests/one_suite.tscn -- tests/core/test_systems.gd   # one file
xvfb-run -a "$GODOT" --path native-godot res://tests/shots.tscn -- /absolute/folder   # pictures of the real game
node native-godot/tools/migration.mjs find <words>      # is a system here already, where, and what is missing
node native-godot/tools/export_data.mjs --check         # are the tables still the web game's? Without --check it writes them anew
```
`export_data.mjs` needs the web game's packages: `npm ci --prefix web`, or `VEYR_WEB_MODULES=<a node_modules folder>`.

## Which tool for which task
| Task | Use | Notes |
| --- | --- | --- |
| Anything in the game | skill `godot` | Run, test, see and measure it; what bites in 4.8 |
| Make/convert/decimate/export a model | skill `blender-glb` | Headless Blender 5.3.0; Drive's models first |
| Red check / merging | skill `ci-triage` | Classify against main; never weaken a test |
| Library docs (Godot, Direct3D, Supabase) | MCP `context7` | Free tier; needs `context7.com` allowed |
| PRs, checks, logs | `gh api` (REST) | GitHub MCP needs a token; not in `.mcp.json` |
| Reading the web game | skills `threejs`, `playwright-gameplay-test`, `performance-profiling`; MCP `playwright`, `chrome-devtools` | To see how something behaves, never to build there |
| Live web site | Vercel connector | Project `veyrmarch` only; deploys from `main`; Godot work owes no deploy |
| Realm database (web) | Supabase connector | Read first; ask before any write/migration |

MCP servers are declared in `.mcp.json`, started by `tools/mcp/launch.mjs`, no secrets.
A listed tool is not proof it works — test before relying on it, report what you ran.
Blender MCP is not installed (GPL/GUI) — don't plan around it.

## Session startup (permanent, Charlie 22 Dec 2026)
Before any development work, every session (pinned, resumed, new) must:
1. Read Anthropic's guide https://claude.dev/blog/getting-the-most-out-of-opus-5-6/ in full
   and apply it: full problem + self-check, screenshots/drawings direct, planned follow-up
   round (max two), capped testing, medium effort default, real-time vs offline explicit,
   documented controls, quiet terminal = working, independent thinking.
2. Check available tools/plugins/skills (Godot, Blender, Playwright, Chrome DevTools, Context7,
   GitHub, Copilot, Supabase, Vercel, Drive, Notion, 53 toolkit skills) and
   actively use the relevant ones — Blender is default for all 3D work (characters, armour,
   weapons, tools, animation, environment, buildings, creatures, materials, optimisation).
   Never force irrelevant tools; verify a tool works before relying on it.
3. Confirm in your first update: guide read, tools verified, model/effort, objective.

## Branches, merge, deploy
- Branch from `main`, push only your own branch, merge `main` in often. Say "Godot, Xbox first" in commits and PR notes.
- Max two open feature branches; one merge at a time; nearly-finished first; pinned sessions
  never paused/terminated/deprioritised. Never two lanes on the same files/prompt. Never force-push.
- Coordinator assigns PR slots; report PR number, head, check states.
- `main` must always run: the `godot` check is green before anything goes in.
- Godot releases: lane 6 only, to Google Drive "Ready to Install", with certificate, instructions, changelog, known issues,
  rollback and asset manifest. GitHub is the source of truth; Drive holds backups and installable releases.
- The web site: deploy only Vercel project `veyrmarch` (`prj_oeaYJFmdFkvuggYEJEY0Mv6BZAyH`), never veyr/web. It is
  Git-linked to main and builds only when `web/` or `vercel.json` changes.

## Money, licences, assets
- £0 default. Graphics lifetime cap £20 (£16 spent, £4 left); audio £0. No Meshy tokens,
  subscriptions, trials, paid GPU or card spend without Charlie approval (cost/count/remaining).
- Drive-first: the Meshy models already in Drive and Blender come before anything built in code; search Master Asset Library +
  Meshy library, licence-check, build from scratch only where it gives a better result (say briefly why). Register
  licence/attribution/size/polys/status, and every asset in `native-godot/ASSETS.md`. Report gaps instead of inventing.
- Meshy = CC-BY-4.0 + attribution in `CREDITS.md` and in-game, never CC0. Quaternius generally
  QAL v1.0, quarantined (Medieval Weapons CC0 exception); never record clean CC0 on conflicting labels.
- Reuse permissive only (MIT/Apache-2.0/BSD/CC0, plus CC-BY with attribution where the register
  allows): check the licence file, keep attribution, record source/licence in PR.
- Mixamo clips baked into models only, never share raw/AI-train. ElevenLabs recordings (music, effects, voices) held until
  Charlie confirms licence: they never go into a package. Never commit a secret; no keys/tokens/`.env` in repo or `.mcp.json`.

## Data safety and escalation
- A save made by any package must load in every later one: add fields, never rename or remove them. Never rename, remove or
  reuse an item, quest or save ID.
- No live DB migration without Charlie's explicit approval for that migration (merging ≠ approval).
  Held: MARKS-02, STEVIE-01, settlement-well, GP-bag_slots, GP-terrain_overflow,
  character-selection, Ch.2 causeway, PROG-02. Preserve item/save IDs; test save conversions.
- Notion: Command Centre `43b9e6f3587b8110877afa6634dd9f60`, Tracker DB
  `43c9e6f3587b8108ab97ff474037ce64`, Storyline 'The Second Bell'
  `43c9e6f3587b81338d38dc89b1d05c90` — preserve IDs/saves, flag conflicts, don't settle them.
- Escalate only money/billing/security, live migrations, licence/budget exceptions, storyline/
  boss-slot conflicts, genuinely ambiguous high-downside calls. Everything else: decide, do,
  report what is newly playable. Keep repo artefacts free of session details beyond trailers.
