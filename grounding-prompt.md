# GROUNDING-01: fix floating player character / ground collision (Codex)

You are working in git worktree `~/workspace/veyrmarch-grounding-01`, branch
`codex/grounding-01`, repo `rj2cm24wg9-jpg/veyr`, base `930b1dc` (origin/main).
Grounding / player-physics work ONLY — do not touch combat mechanics, quests,
audio, networking, HUD, lighting, or unrelated systems. Do not touch any other
worktree or branch. The main checkout holds another lane's uncommitted
LIGHTING-01 work — leave it alone.

## Audit first — verify, do not assume

Starting points found by the parent (re-check each in this tree; they may be
the cause, or a red herring):

- `web/src/game/Game.ts`: the player state `P.y` is snapped to the ground
  every frame (`P.y = groundAt(P.x, P.z)`, also `homeView?.walkHeight(...)`
  in the overworld; see ~L4978 and the other `P.y = groundAt` sites), and
  the visual rig is then placed at `g.position.set(P.x, P.y, P.z)` (~L5010).
  There is NO gravity / vertical velocity / jump in this path — if the
  character floats, the offset is almost certainly in the rig/model or in
  what `groundAt` returns vs the rendered terrain, NOT in `P.y`. Prove it.
- `web/src/game/engine/rig.ts`: `buildRealisticHuman` — root bone at
  (0,0,0), hips at y 0.98, thigh/shin/foot chain below it. `poseHuman`
  (~L802) sets hips height / bob / root offsets. Work out exactly where
  the lowest foot sole sits relative to the rig group origin, at rest and
  through idle/walk/run poses. Also check the GLB actor path if it is the
  one actually used in game: `poseAdventurer` / `playerActor` in Game.ts,
  `web/src/game/engine/models.ts`, `web/public/models/shared_player_*.glb`
  — model origin, scale, and skeleton root. Whichever path renders the
  player in game is the one to fix; fix both only if both are live.
- `web/src/game/engine/terrain.ts`: `heightAt` / `buildTerrain` /
  `buildFieldTerrain` — bilinear grid sampling. Check the sampled height
  matches the rendered terrain mesh vertices (same heights, same triangle
  split, same zone offsets `ox` / bounds). Check per-zone `groundAt` in
  Game.ts (~L647) and zone overrides (castle returns 0; homestead
  `walkHeight`; mire decks; `world.col.resolve` radius 0.42).
- Spawn: find where `P` is initialised / respawned / zone-changed and what
  `P.y` is set to there.
- Animations: `poseHuman` / `poseAdventurer` / `procedural-locomotion.ts` —
  idle, walk, run, combat, jump/land if any. Look for root-motion, vertical
  bone offsets, hips bob that lifts both feet, and blending that raises
  the root.
- Remote players (`web/src/game/play/remote.ts`): check they use the same
  grounding rule, so a fix here does not desync multiplayer.

## Fix the underlying cause

- Feet (both soles) must sit on the terrain at rest, walking, running,
  standing still, on flat ground, slopes, hills, uneven terrain, near
  buildings/props, and at different elevations — spawn included.
- Do NOT fix this with a hardcoded Y offset on the model. Fix the actual
  cause: rig origin / bone chain / pose root height / `heightAt` vs mesh
  mismatch / zone ground function, whichever the audit proves.
- The character must not sink through the ground, hover on flat ground,
  or float while idle. If the game genuinely has no jump, do NOT add one;
  if it does, jumping/falling/landing must place the character correctly.
  Preserve the existing snap-to-ground behaviour where it is correct —
  only replace it with real gravity/ground-detection if the audit shows
  the snap itself is the problem (e.g. it disagrees with the rendered
  mesh), and then keep it cheap (no per-frame raycasts against the whole
  scene; reuse `heightAt`).
- Collider: there is no separate physics capsule in the current path —
  movement collision is `env.col.resolve(P.x, P.z, 0.42, P.y)` plus zone
  bounds. Verify the 0.42 radius still matches the real character width
  after any rig change, and that model and controller stay synchronised
  (one source of truth for position: `P`).
- Preserve: movement, camera tracking, combat, weapon/armour attachment
  (sockets/grips), all animations, multiplayer sync, terrain/world gen.
  Keep it efficient.

## Tests & verification

- Add regression tests where the fix lives (e.g. a test that the rig's
  lowest foot sole is at y≈0 relative to the group origin at rest and
  through the gait cycle; a test that `heightAt` matches the terrain mesh
  at sampled points incl. slopes; a test that the player update leaves
  `P.y == groundAt(P.x, P.z)` across several spawn/terrain points).
- `cd web && npm ci` first if node_modules is missing. `npm test` and
  `npm run build` in `web/` must both be green.
- Visual check: build + preview, screenshot the play screen at desktop
  width with a headless browser if one is available; report honestly what
  you visually verified vs only code-tested. Headless Chromium is blocked
  in this sandbox — do NOT spend time fighting it; if captures fail,
  record that plainly and move on. Do NOT claim the fix is visually
  verified if it was not.

## Finish

- `git add` only grounding files + tests + this prompt file; commit as
  `GROUNDING-01: fix floating player character, feet on terrain`.
  Do NOT push, do NOT open a PR, do NOT merge, do NOT deploy. Leave the
  commit on this branch for the parent.
- End with a short summary: root cause (file:line each), what changed,
  test/build results, what you visually verified vs did not, and any
  place the fix is still unproven.
