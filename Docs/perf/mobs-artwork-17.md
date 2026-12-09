# Mobs artwork 17 — Gobkit bodies: perf and visuals

Headless (SwiftShader) `scripts/bench.mjs --run cold --tier low`, 1280x720, seed 1. Counts are valid, frame time is not.
Evidence: HEADLESS. Budget for Low is 120 calls / 250k triangles; view 1 is over it on `main` already and is unchanged here.

| View | main | this branch |
| --- | --- | --- |
| 1 hearthfen_square | 179 calls / 638,801 tris | 179 / 638,801 (no mob in frame) |
| 11 combat_stress (8 bandits) | 177 calls / 312,817 tris | 126 / 301,765 |

Low is not made worse; with mobs in view it is better (a 2.5k-triangle single-mesh body replaces a multi-mesh KayKit adventurer).

Screenshots (software GL, Low): `mobs-artwork-17/before-mobs.jpg`, `mobs-artwork-17/after-mobs.jpg`.
Left to right, top row then bottom: bandit, redcap, goblin, kennelmaster / keep_knight, ghost, zombie, crypt_dead.
The goblin, ghost, zombie and crypt_dead spawns were mostly out of frame in these shots; they were seen in-game in
earlier passes (ghost and mummy as white figures near the smithy, minion as a green one-eyed blob) but not framed cleanly.

Not verified here: other tiers, real-GPU frame time, the Vercel preview (see the PR).
