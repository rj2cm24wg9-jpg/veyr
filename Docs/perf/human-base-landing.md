# Realistic human base: landing on main

Cherry-pick of `a5e62d6` (Graphics Batch 8: realistic human base, rig, locomotion) onto `main` `d5ce855`. One conflict, the
`Game.ts` import block, resolved by keeping both sides. Method: `scripts/bench.mjs --run cold --tier low --viewport 1280x720`
(SwiftShader; counts valid, frame time not).

| view | main (calls / tris) | with human base |
| --- | --- | --- |
| 1 hearthfen_square | 179 / 638,801 | 173 / 640,066 |
| 7 kingsroad_open (hero) | 252 / 754,211 | 246 / 755,476 |

Screenshots: `Docs/screenshots/character-artwork-15/hero-main-low.webp`, `hero-human-base-low.webp`,
`hero-zoom-main-vs-human-base.webp`. The bench freezes animation, so the walk cycle was not seen.
