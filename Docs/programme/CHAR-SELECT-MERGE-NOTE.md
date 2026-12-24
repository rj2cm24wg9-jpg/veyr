# Character selection branch: what blocks the merge with main

Branch `claude/determined-galileo-3e1vk8` holds main up to `bf8ebef` (#230). #231 (`f1ef639`) and
#232 (`008ff24`, built on #231) are **not** in it: merging them conflicts, and this lane does not edit
`remote.ts`. For the Remote lane or the merge queue:

**`web/src/game/play/remote.ts`, two places. Keep both sides of each.**

1. `RemotePlayer` fields: this branch adds `bodyUrl` (test hook); main adds `ring`, `tag` and the
   activity, fight, travel and `cue` fields. They are independent: keep all of them.
2. `gear()`, the held weapon: main names the held model `peer-held`; this branch swaps in the textured
   model once it loads (`resolveWeapons01Held`). Keep the swap, and give **both** the first model and
   the swapped one the name `peer-held`, or `web/scripts/remote-kneel-mp-check.mjs` cannot find
   the weapon after the swap.

Also check where the body is rebuilt, which merges without a conflict: a roster hero returns early there, after
main's new `legs` and `bent` resets, so main's worn-gear work below that return does not reach them.

**`Docs/art/ASSET_REGISTER.csv`** (from #232): both sides add rows. Keep both.

After resolving: `npx tsc --noEmit -p .`, `npm test`, then MP-T0 in CI. Delete this note with the merge.
