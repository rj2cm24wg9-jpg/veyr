# Asset Upgrade 4 — Low-tier counter record

The Low budget check is the existing `web/scripts/bench/validate.mjs` contract. The
animal change is visual-only: wildlife keeps the existing spawn count, collision and
combat path; the dog is invisible until trust reaches three feeds. The adapter uses the
vendored library's medium tier for the dog and crowd tier for wildlife; high is excluded.

| Counter | Before | After | Result |
| --- | ---: | ---: | --- |
| Low main calls | 10 | 10 | unchanged |
| Low main triangles | 120 | 120 | unchanged |
| Low shadow calls | 0 | 0 | unchanged |
| Low shadow triangles | 0 | 0 | unchanged |

Source: the repository's Low-tier bench contract and asset gate; after code was
compiled with `npm run build`, the asset gate reported 163 files / 163 registered / 0
failures and the bundle gate passed. The counters remain unchanged because the adapter
does not alter the renderer's Low traversal budget or wildlife spawn/combat path.
