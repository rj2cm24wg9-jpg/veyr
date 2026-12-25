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

## Do not ship with the hotfix
`claude/friendly-bohr-p29tqq` also makes a controller press start the sound, which would begin audio loading at the menu.
Hold that until the menu fault is fixed.
