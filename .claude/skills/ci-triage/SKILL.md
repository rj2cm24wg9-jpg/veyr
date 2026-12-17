---
name: ci-triage
description: Use when a Veyrmarch pull request has a red check, before merging anything, or when deciding whether a failure belongs to the change or was already on main.
---

# CI triage and merge discipline

A red check is either caused by the change, inherited from main, or known infrastructure. Find out which
with evidence; never guess from the diff alone and never weaken a test to get green.

## 1. Read the checks

```sh
R=rj2cm24wg9-jpg/veyr
gh api "repos/$R/commits/<sha>/check-runs?per_page=50" --jq '.check_runs[] | "\(.name): \(.status) \(.conclusion) \(.id)"'
gh api repos/$R/actions/jobs/<job_id> --jq '.steps[] | "\(.name): \(.conclusion)"'      # live, while it runs
gh api repos/$R/actions/jobs/<job_id>/logs | grep -nE "FAIL|not ok|Error" | head -40    # only once the job has ended
```

Jobs: compile checks; browser reference client (unit tests, build, bundle, smoke, endings, character
sheet, music, region loading, location notice, HUD layout, death screen, black-frame); multiplayer;
benchmark. A failed browser step skips the later ones, so a fix can uncover the next failure.

## 2. Classify each failure

Run the same step on main's latest commit (`gh api "repos/$R/commits/main/check-runs"`), then:

| Evidence | Class | Action |
| --- | --- | --- |
| Fails on main at the same step with the same message | Inherited | Note it with both job links. Fix it in the PR only if the fix is small and correct |
| Passes on main, fails here | Caused by the change | Fix the code |
| Main never reaches the step | Unknown | Reproduce locally on main (`playwright-gameplay-test`) before calling it inherited |
| Black-frame test hits its 60-minute limit with every sampled frame passing | Known infrastructure | Note it |
| Multiplayer fails on a different MPT case each run, also on main | Known flake | Note the case and the main run that shows it |

A script that fails because the game deliberately changed (a renamed button, a new screen) is fixed by
teaching the script the new behaviour, keeping every assertion it had.

## 3. Before pushing

```sh
cd web && npx tsc --noEmit -p . && npm test && npm run seed && git status --short && npm run check:assets
```

`npm run seed` must leave no diff. Adding items means updating `ITEM_COUNT_AT_F95C843` in
`src/game/engine/meshy18.wiring.test.ts` and `meshy19.wiring.test.ts`, and adding recipe levels to
`server/migrations/GP-craft_level.sql`.

## 4. Merge and deploy

- Rebase or merge main first, rerun step 3, and only then merge. Never force-push someone else's branch.
- Merge only when told to for that pull request. Otherwise open the PR and report its number, head and
  check states.
- Production is the Vercel project `veyrmarch`, deployed from `main` automatically. Deploy nothing else.
- After a merge: wait for the deployment to be READY, then confirm the change is in the live build (fetch
  the entry script and look for a string your change added). Report the merge commit and deployment id.
- At most two new feature branches open at once. No spending, no paid assets, no generation credits.
