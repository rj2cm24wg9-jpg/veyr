# Gloamspoke — Giant Forest goblin baseline

Base: `fd3d55642787dcfcf01a72c11d3dd0fedf89f864`.

The [tracker default view](https://app.notion.com/43c9e6f3587b8108ab97ff474037ce64?v=43c9e6f3587b81a180cb000cfe9d96cd) returned 53 rows with no next page. W10 still needs W02/P04/E02. W02 `364c7ad` updates protected starter excavation without a fill transaction; P04 `39df1a6` changes touch controls without a fill material; E02 `45efb01` is unchanged. S07 is already B3's, Q08 is with Astra, B09 needs Charlie's decision, and P07/B04 overlap pushed HUD/crafting and farming work.

The solo fixture stages a fresh character near the authored Giant Forest goblin `g1` (30 HP). Desktop Space moved 2.27 m; an emulated touchscreen tap moved 2.36 m. Both reached `g1`'s recovery with zero HP loss and no browser console or page errors.

From `web`, build and start a Vite preview, then run:

```sh
node scripts/gloamspoke-forest.mjs --out /path/to/evidence
node scripts/gloamspoke-forest.mjs --mobile --out /path/to/evidence
```

Use `--url http://127.0.0.1:4176/` for a preview on port 4176. This is a stock encounter baseline, outside the main boss order. Normal access, hosted combat, physical-device input and rewards were not tested. Retuning the existing key needs combat-owner agreement; a new key would also require synchronized realm spawn data. IDs and saves are unchanged.
