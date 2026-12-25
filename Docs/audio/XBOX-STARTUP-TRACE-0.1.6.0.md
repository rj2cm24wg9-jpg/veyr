# Xbox 0.1.6.0 slow menu: audio trace (25 December 2026)

Measured in headless Chromium with software rendering (SwiftShader) against the live site,
`https://veyrmarch.vercel.app/?platform=xbox` (bundle `index-BP8n9HxL.js`). **Not measured on a console:** times are
inflated by software rendering; request counts and which code runs are what carry over.

## Audio does not block the menu
| Point | Audio requests | AudioContext created |
| --- | --- | --- |
| Title, 20 s, no input | 0 | no |
| After a controller-style "Single Player" (a synthetic click), 40 s more | 0 | no |

Recorded effects and ambience together are 2.3 MB in AAC, fetched only after a gesture. No audio change was made.

## What does hold the main thread
- Long tasks at the title: 2.0 s, 5.7 s and 10.4 s.
- A CPU profile of the first 30 s shows the main thread busy throughout: 16.2 s in native code (`(program)`), 9.0 s in
  three.js uniform setup reached from `renderBufferDirect` -> `getUniforms` (it waits for the shader to link), about 3 s in
  `shared-*.js` start-up code.
- So the 3D world drawn behind the title is compiling shaders synchronously while the menu is up. A thread that busy also
  misses controller presses, which are read once a frame. That this is what happens on the Series X is likely, not proven.

## For the rendering lane (not audio's files)
Candidates to measure, not tested: a still picture behind the title on Xbox, `renderer.compileAsync` before the first
drawn frame, a lower starting quality on console.

## For the packaging lane
The app loads the live site, so a web fix needs no new package.

## The hotfix commit (audio part of Safe Startup)
**Take `377962c9` only** (cherry-picks cleanly onto `main` at `9b6b446e`): `web/src/audio/menuHold.ts`,
`menuHold.test.ts`, `web/src/game/engine/audio.ts` (15 lines), `web/scripts/audio-menu-check.mjs`.

On Xbox nothing audio is created or fetched until a world screen is up or the player unmutes, so the menus are silent.

| Built game, after a click, a key, controller B and a touch at the title | Audio requests | AudioContexts |
| --- | --- | --- |
| `main` without the fix | 20 | 1 |
| `main` with `377962c9` | 0 | 0 |

**Keep out:** every other commit on `claude/friendly-bohr-p29tqq` (dialogue subtitles, sound captions, subtitle settings).

## Overlap with the Edge QA lane (`claude/wonderful-noether-9f0a2n`)
Keep theirs. This branch's second controller wake (`301e8dd2`, `audio/padWake.ts`) is removed in `0d9db180`.
Their `padPressed()` calls `unlock()`, which the hotfix holds at the menu. Merging their branch after `377962c9`
conflicts in `web/src/game/engine/audio.ts`: **keep both sides** (their `soundEngine` import and the `MenuHold` import).
Their "Sound is off" notice stays quiet at the held menu, because no engine exists there to be blocked.
