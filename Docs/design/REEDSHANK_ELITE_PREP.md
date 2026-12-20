# Reedshank — Old Quarry Road bandit baseline

Base: `fd3d55642787dcfcf01a72c11d3dd0fedf89f864`.

The [tracker default view](https://app.notion.com/43c9e6f3587b8108ab97ff474037ce64?v=43c9e6f3587b81a180cb000cfe9d96cd) returned 53 rows without another page. S07 already has a B3 branch, Q08 is with Astra, and B09 needs Charlie's decisions. P07 and B04 overlap pushed HUD/crafting and farming work, and W14/W06 already have B1 prep. This fallback stays out of W01/W02, Flooded Archive, Southwest Mire and the main boss sequence.

The solo fixture stages the player near the authored Old Quarry Road bandit `kb1` (55 HP), checks its attack tell and uses real dodge input. Desktop Space moved 2.06 m; an emulated touchscreen tap moved 2.85 m. Both reached `kb1`'s recovery without HP loss or browser errors. Other bandits remain active, including another tell in the mobile recovery frame.

From `web`, build, start `npx vite preview`, then run:

```sh
node scripts/reedshank-kingsroad.mjs --out /path/to/evidence
node scripts/reedshank-kingsroad.mjs --mobile --out /path/to/evidence
```

Use `--url http://127.0.0.1:4176/` if serving on port 4176. This is a stock-encounter baseline, not new elite behavior, and does not check normal progression access, hosted combat, physical-device input or rewards. Retuning the existing key needs combat-owner agreement; adding a spawn key also needs synchronized realm data. No IDs or saves change.
