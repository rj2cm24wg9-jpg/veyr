# AUDIO-02 · Batch 3: wiring into the engine, plus the CC0 combat and boss music

> **Status:** built against the 17 context files (base f95c843 + 31f6771). Not
> applied to the repo, and not run with the repo's own test runner.
> `game/engine/music.ts`, `audio/director.ts`, `audio02/types.ts` and
> `audio02/audioFormats.ts` were not in the zip. They were stubbed locally
> (types.ts and audioFormats.ts from Batch 1) only to typecheck and run.
> **No audio was downloaded here.** This session's network blocks
> opengameart.org and kenney.nl. The download, and the licence re-check, run on
> your machine with `tools/audio02/fetch-cc0-music.mjs`.

## The finding that shaped this batch

Batches 1 and 2 were written without seeing the engine. Having read
`engine/audio.ts`, `samples.ts`, `player.ts` and `manifest.ts`, most of what
they built already exists, and the existing versions are better integrated:

| Batch 1/2 module | Already in the engine | Decision |
| --- | --- | --- |
| `audioBuses.ts` (master/music/ambience/sfx, ducking) | `sfx`/`amb`/`mus`/`rec` buses into a compressor + shared reverb, combat duck of ambience | **Not wired.** Wiring it would bypass the compressor and reverb and create a second set of volumes. The engine gains `master` and `ambience` levels instead. |
| `musicDirector.ts` + `veyrmarchMusic.config.ts` + `audioEngine02.ts` | `Soundtrack` + `Director` + `manifest.ts` CUES, updated every frame from `tick()`, with combat hold, boss cues, outro fades, iOS unlock and hidden-tab hold | **Not wired.** A second director would play a second track on top. The new music is **data** in `manifest.ts`, the way that file says tracks should be added. |
| `sfxPlayer.ts` + `gameAudioEvents.ts` (take variation, router) | `Samples` (no-repeat `pickTake`, loudness trim, synth fallback) and the named cues `hit()`, `block()`, … | **Not wired.** See decision 1. |
| `spatialAudio.ts` | nothing (random stereo pan only) | **Wired.** Recorded takes play through a PannerNode into the effects bus. |
| `footsteps.ts` | the local player's stride in Game.ts | **Wired for characters the game doesn't step itself** (remote players, NPCs), via `audio.stepFor`. |
| `sfxCatalog.ts`, `inventory.mjs`, coverage | — | Kept as tooling (inventory, credits audit). |

I recommend deleting the unwired modules and their tests in a cleanup patch
once you agree. I haven't deleted your committed work without asking.

## Decision 1: samples.ts double variation (resolved)

**`samples.ts` is the one variation system.** It already does what
`SfxPlayer` does, plus two things `SfxPlayer` doesn't: per-take loudness
matching, and falling back to the synthesised cue so the game is never silent.
Batch 3 adds `Samples.take(id)`, so positional playback picks its take through
the same `pickTake` + `trim` path as flat playback. Each cue has one pool and
one "never the same take twice" rule, whether it plays flat or in 3D.

## Decision 2: tools/audio02/ placement (resolved: keep it, needs your sign-off)

Keep `tools/audio02/` at the repo root and add it to the audio session's owned
paths. The alternatives are worse:

- `web/src/audio/` is browser source. Node-only scripts there (`node:fs`,
  `child_process`) would be pulled into the web typecheck and could be imported
  by game code.
- `web/public/audio/` is **served to players**, so the scripts would ship.

It holds `process.sh`, `inventory.mjs`, `coverage.ts` and now `cc0Music.mjs` +
`fetch-cc0-music.mjs` + `cc0Music.test.mjs` + the lock file. **This is the one
place Batch 3 writes outside the four owned paths.** Say if you'd rather move it.

## What changed in the engine (`web/src/game/engine/audio.ts`)

Additive. Every existing call sounds and behaves exactly as before
(`git diff -w` shows the real change; the rest is re-indentation).

- **Levels:** `setVolume("master" | "music" | "ambience" | "sfx", v)`. `music`
  and `sfx` are unchanged. `ambience` follows `sfx` until it's set on its own,
  so today's two-slider panel keeps working. `volume` now returns all four. The
  mix constants (0.9 master, 0.62 ambience, 0.46 synth music) are unchanged,
  and a test pins them.
- **Positional cues:** `swing, hit, block, crit, parry, dodge, step, gather,
  growl, yelp, shriek, thud, death` take an optional last argument
  `at: { pos, eventId?, vol? }`. With it:
  - the recorded take plays through a PannerNode, with spec distance fade and direction;
  - the synthesised layers are faded and panned to match;
  - anything beyond 80 m or too quiet is culled;
  - a repeated `eventId` (a multiplayer echo) plays once.
- **`setListener(pos, forward?, up?)`** places the ears. Until it's called,
  the listener sits at the origin facing -z.
- **`stepFor(id, { position, grounded, surface })`** and **`forgetSteps(id)`**
  give remote players and NPCs footsteps from their positions alone.
- **`spatialState`** feeds the debug overlay.
- **Music: no new per-frame call.** `tick()` already updates the recorded
  soundtrack every frame. The new tracks reach it through `manifest.ts`.

### Call sites for Game.ts (not owned and not in the zip, so not edited)

```ts
// each frame, after the camera moves
audio.setListener(camera.position, cameraForward /* world-space unit vector */);
// each frame, for every remote player / NPC that walks (NOT the local player: Game.ts already steps it)
audio.stepFor(p.id, { position: p.position, grounded: p.grounded, surface: p.surface });
audio.forgetSteps(p.id); // on despawn
// settings panel: two new sliders
audio.setVolume("master", v);
audio.setVolume("ambience", v);
```

The Combat session passes `at` when it wants a blow placed in the world, for
example `audio.hit(heavy, soft, { pos: target.position, eventId: hit.id })`.
No combat trigger was added here.

## The music (second patch, after the download)

Apply `audio-02-batch3-music.patch` only when you're ready to import:

```bash
git apply audio-02-batch3-music.patch          # manifest entries + credits rows, numbers left as FILL placeholders
node tools/audio02/fetch-cc0-music.mjs           # re-checks each licence on its page; stops unless exactly "CC0"; prints notices
node tools/audio02/fetch-cc0-music.mjs --confirmed   # downloads (to the OS temp folder), runs process.sh, measures
node tools/audio02/fetch-cc0-music.mjs --fill    # writes duration / gain / outro fade / SHA-256 / dates into manifest.ts + credits
```

While FILL placeholders remain, `validateManifest()` reports bad duration and
gain, so a half-imported track can't pass the tests. Playback gain matches each
new track's integrated loudness to War of the Veyrmarch.

## Tests

```bash
node --test web/src/audio/audio02/__tests__/batch3.*.test.ts tools/audio02/cc0Music.test.mjs
```

- 16 engine-bridge + samples tests and 9 licence-gate tests, all native `node:test`.
- `.ts` imports, no parameter properties (checked with `erasableSyntaxOnly`).
- The real `Audio` class was also smoke-tested here with a fake AudioContext
  (legacy levels, all four sliders, mute, culling, PannerNode, echo de-dupe,
  listener, remote footsteps, disabled engine). That smoke test isn't shipped:
  `engine/audio.ts` uses extensionless imports, which Node's own runner can't
  load.
