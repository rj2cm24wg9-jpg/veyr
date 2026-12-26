# Hand-over to the build lane: the held-content guard in CI

Godot is the primary game, Xbox first. The workflow files are the build lane's; this page and `tools/xbox-bundle/` are the
bundling lane's. **Nothing here is in CI yet.** Until it is, the guard runs only by hand, and in validation's own acceptance gate.

**Taken by the build lane, 26 December 2026, in another place than proposed below:** a job "may it ship" in its own
`xbox-two-consoles.yml`, on the finished package, after validation's gate; both run even if the first says no. That is better: runs of
`xbox-native` keep their own colour, so the two-console check still starts for lane 6. When this was written the job was not yet
pushed and had not run on GitHub. That workflow starts by itself after every package only once its file is on `main`.

It reads `tools/xbox-bundle` from this branch as it stands, so **a change here counts at once**. To keep: the folder's path,
`guard.mjs <pack>`, and the exit codes 0 (nothing held), 1 (held or damaged) and 2 (could not be read). Tell the build lane if the
folder moves to `main`. The proposal below stays as the fallback; its first, third and fourth "done when" lines hold for either place.

**Why:** 0.2.24.0 passed all eight of its CI jobs with clothes in it that the owner holds back. A green run looked shippable.

## The job as first proposed

In `.github/workflows/xbox-native.yml`, between the jobs `game` and `package`:

```yaml
  held:
    name: nothing held back is in it
    needs: game
    runs-on: ubuntu-24.04
    timeout-minutes: 5
    steps:
      - uses: actions/checkout@11d5960a326750d5838078e36cf38b85af677262 # v4.4.0
        with:
          persist-credentials: false
          sparse-checkout: tools/xbox-bundle
      - uses: actions/download-artifact@d3f86a106a0bac45b974a628896c90dbdf5c8093 # v4
        with: { name: game, path: parts/game }
      - name: the guard's own tests
        run: node --test tools/xbox-bundle/*.test.mjs
      - name: what the owner holds back
        run: node tools/xbox-bundle/guard.mjs parts/game/Veyrmarch.pck
```

And add `"tools/xbox-bundle/**"` to `paths` under `push`, so that a changed list is tried at once.

The job needs the folder on the same branch. Without a merge: `git checkout origin/claude/focused-hamilton-yx8hu0 -- tools/xbox-bundle`.
It uses no secret, no paid runner and no package from npm.

## Why a job of its own

- `package` must **not** wait for it. Lane 6's branch has the held bodies today; if packaging stopped, so would its console tests,
  and with them the two-console work. This way the tests run and the run as a whole is red.
- A red run cannot be taken for a candidate: validation's gate refuses a run with any failed job.
- **To decide by the build lane:** `xbox-two-consoles.yml` starts by itself only after a run that ended in `success`. With this job,
  lane 6's runs end red until the bodies are replaced, so the two-console check would no longer start by itself for them.
  Starting it by hand with the run's number in `two_consoles.json` still works.
- The signed package of a red run can still be downloaded from the run. The job marks it; it does not hide it.

## Done when

- [ ] A run on a branch **with** the held bodies: this job red, naming `art/heroes/aldric.res`; `signed package` and the console jobs still run
- [ ] A run on a branch **without** them (`main`): this job green, `0 held`
- [ ] A pack that cannot be read is red, not green (the guard ends with 2)
- [ ] The job has no `continue-on-error` and no `if: always()`
- [ ] `held.json` names the same files as `clothes` in `xbox/validate/native-baseline.json`

## When the characters lane replaces the clothes

Both lists get the new bodies under `remade`, in the same words: what the body wears now, its licence, the commit. Whoever writes
that vouches for it; no check can see what a body wears.

## Rehearsed on 26 December 2026, here and not on GitHub

- The job above, put into `xbox-native.yml` of `main` and of the four branches that change that file: `actionlint` finds nothing.
- Its two commands in a checkout with only `tools/xbox-bundle`, Node 22: 10 tests pass; 0.2.18.0, 0.2.20.0, 0.2.25.0 and 0.2.26.0
  end with 0; 0.2.24.0 and 0.2.28.0 end with 1 and 21 files; a cut-off pack and a missing one end with 2.
- Its list and validation's are the same 21 files with the same checksums.
- Not done: a run on GitHub, and anything on a console. The guard reads files; it says nothing about whether a package starts.
