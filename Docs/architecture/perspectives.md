# Player perspectives

Third person is the default. During play, press V (rebindable), tap the eye button or choose Camera in Settings. If V was already bound, the keyboard menu lists the replacement. The first-person sliders control vertical field of view, look sensitivity and head bob. Zero disables bob. OS reduced motion also disables camera jolts and weapon sway.

Click in the world to capture the mouse, left-click to attack and right-click to guard. Escape releases capture. Dragging still works without capture. On touch, move on the left and drag on the right. Look down at small items to bring up their interaction prompt. The reticle changes to a gold diamond for an available action. Use the same interact, lock, attack and block controls in both views.

## Implementation

- `veyrmarch.view` lives in browser storage. Character, equipment, world and network formats are unchanged. Character setup, boss introductions and death keep their scene cameras.
- The lens follows the collision-resolved player centre. Height follows stature or saddle with a floor and ceiling margin. The normal third-person boom retains its own pitch. The slide in field of view and weapon raise avoid moving a lens through the character mesh.
- Prompt ranking in first person uses the horizontal and vertical extent of in-range candidates and the zone collision map. Proximity, eligibility, combat hit windows, costs, arc and server validation stay in the game. Do not use reticle colour as authorisation.
- Only the local avatar group is hidden. Remote clients continue to animate their own external representation. The local hands use a separate depth pass after the existing world pass. Equipment borrows meshes and materials from the existing held-item pipeline. The nocked arrow uses the projectile template. Model credits remain in the repository's asset records.
- The hands are the chosen person's own, with the sleeves and gloves of the suit they wear (`engine/people-hands.ts`, a chunk of its own that Game.ts reaches only by dynamic import). `HandKit` copies the arm sections out of the files the body is drawn from, by the same rule (`engine/people-cut.ts`), and `FirstPerson.wear` puts it on. Until it has loaded, or if a file is missing, the sculpted hands in `engine/firstPerson.ts` are drawn. A change of person, look, suit or light/full models rebuilds the player and with it the hands.
- `FirstPerson` still moves only two empty groups. The kit hangs an arm on each: it cuts the held thing across at the hand, closes each finger on what it finds, and bends the arm to a shoulder below the view, with the elbow never above the hand. Greatswords, spears, staves, picks and axes and maces of 0.9 m or more are held in both hands; the second slides along the haft as a blow goes out, and lets go to pick something up or to carry a shield. A new weapon needs nothing here as long as its haft runs along y through the origin.
- A worn ring sits on the right thumb, at the place the kit keeps in `right.userData.ring`.
- First-person draw cost depends on the equipped item. The person's hands and sleeves are one draw bare and at most three in mixed armour, both arms together, and under 6,000 triangles on Low; the sculpted ones are four draws. The local body no longer contributes to the visible scene. Compare renderer counts with the same camera route and quality, and use a real phone for thermal and frame-time checks.

## Reproduction

Run from `web/` with the project's Playwright dependencies and browsers installed. The browser checks use fresh, loopback-only contexts. They are unsuitable for hosted realms.

```sh
node --experimental-strip-types --test src/game/perspective.test.ts src/game/engine/firstPerson.test.ts src/game/engine/people-hands.test.ts
npm run build
npx vite preview --host 127.0.0.1 --port 4173 --strictPort
# In a separate terminal
node scripts/perspective-check.mjs --stepped
node scripts/perspective-check.mjs --browser webkit
npm run mp:build
node scripts/perspective-realm.mjs
node scripts/perspective-check.mjs --browser webkit --stepped --test-realm
node scripts/perspective-check.mjs --browser webkit-portrait --stepped --test-realm
npx vite preview --outDir scripts/mp/.build/test --host 127.0.0.1 --port 4177 --strictPort
# In a separate terminal
node scripts/perspective-check.mjs --url http://127.0.0.1:4177/ --gameplay
```

`scripts/people/hands.mjs job.json out.jpg` draws any person, suit, weapon and moment of a move with the dev server on port 5180, in seconds; `scripts/people/hands.ts` lists what a job can say.

The solo checks use the Single Player menu and a fresh character. The gameplay fixture places the player at relevant landmarks, supplies crafting materials and equipment, and spawns a local bandit. The realm check uses two Play clients, a temporary realm, separate device keys and an invitation code. Software GL checks throttle draws during navigation. Screenshots are taken at the target viewport. Playwright WebKit with phone dimensions does not measure physical Safari performance.
