---
name: ci-triage
description: Use when a Veyrmarch branch or pull request has a red check, before anything goes into main, or when deciding whether a failure belongs to the change or was already on main.
---

# Red checks, and what may go into main

A red check is caused by the change, was red on main already, or comes from the machine it ran on. Find out which with evidence;
never guess from the diff alone and never weaken a test to get green.

## 1. Read the checks

```sh
R=rj2cm24wg9-jpg/veyr
gh api "repos/$R/commits/<sha>/check-runs?per_page=100" --jq '.check_runs[] | "\(.name): \(.status) \(.conclusion) \(.id)"'
gh api repos/$R/actions/jobs/<job_id> --jq '.steps[] | "\(.name): \(.conclusion)"'      # live, while it runs
gh api repos/$R/actions/jobs/<job_id>/logs | grep -nE "FAIL|SCRIPT ERROR|^.*ERROR|not ok" | head -40    # once the job has ended
```

| Workflow | Runs when | Says |
| --- | --- | --- |
| `godot.yml` | any push that touches the game | "tests, and the game's files": import, every script compiles, the whole suite, the exported files. "the same game as the web one": the map of what came over, and the tables against `web/src` |
| `xbox-native.yml` | `main` and lane 6 branches | the console app, the engine port, the signed package. Lane 6 owns it |
| `ci.yml` | `web/` changed | the web game kept for reference |
| `legacy-unity.yml` | `legacy/unity/` changed | the old Unity code still compiles |

## 2. Classify each failure

Look at the same step on main's latest commit (`gh api "repos/$R/commits/main/check-runs"`), then:

| Evidence | Class | Do |
| --- | --- | --- |
| Fails on main at the same step with the same words | Was there before | Note it with both links. Fix it here only if the fix is small and right |
| Passes on main, fails here | Caused by the change | Fix the code |
| Main never reached that step | Unknown | Run it here on main's commit before calling it old |
| A download, a machine or a time limit failed, and a second run of the same commit passes | The machine | Note it with both runs |
| Web: the black-frame check hits 60 minutes with every frame passing; multiplayer fails on another case each run, on main too | Known | Note it and the main run that shows it |

A test that fails because the game was changed on purpose learns the new behaviour and keeps every check it had. One that holds a
number to the web game (`tests/tables`, `migration.mjs`, `export_data.mjs`) is right until Charlie decides otherwise.

## 3. Before pushing

```sh
native-godot/tests/run.sh                               # with GODOT set, see the skill godot
node native-godot/tools/migration.mjs --check
node native-godot/tools/export_data.mjs --check         # when data/ or web/src changed
```

When `web/` had to change: `cd web && npx tsc --noEmit -p . && npm test && npm run seed && git status --short && npm run check:assets`.
`npm run seed` must leave no difference.

## 4. Into main

- Merge main in first, run step 3 again, and only then. Never force-push.
- Only the coordinator or lane 6 puts work on `main`, one piece at a time, with `godot` green on that very commit. Everybody else
  pushes a branch and reports its name, head and checks. Open a pull request only when Charlie asks for one.
- Lane 6 makes the package from what is on its branch and fills "Ready to Install" in Drive. No other session builds or uploads one.
- The web site is the Vercel project `veyrmarch` and builds only when `web/` or `vercel.json` changes. Godot work owes no deploy.
