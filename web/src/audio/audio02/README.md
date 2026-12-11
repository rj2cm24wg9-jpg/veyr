# AUDIO-02 · Batch 1 — buses, spatial audio, dynamic music

> **Status: UNVERIFIED against the repo. Not applied. Not tested in the repo.**
> Written in a cloud session that could not load `charliebrock2004/veymarch`
> (account suspended) and had no link to the local copy. These files were
> unit-tested in isolation only (vitest 2.1.9 + tsc 5.9 strict, lib DOM).
> The claim that the free audio files were deleted is **unconfirmed from
> here**. The local check (178 files tracked at f95c843, no deletion in
> history) is still the only evidence.

All files are **new and additive**. Nothing existing is edited. Nothing here
touches models, `engine/models.ts`, `Game.ts` character/model code or `meshy-1500/`.

## What it adds

| Module | What it does |
|---|---|
| `audioBuses.ts` | master / music / ambience / sfx gain buses, perceptual sliders, mute, saved settings (localStorage in try/catch), reference-counted **ducking** |
| `spatialAudio.ts` | PannerNode per voice, Web Audio-spec **distance attenuation**, inaudible one-shots culled, per-key and global **voice limits** (steals the oldest), **eventId de-dupe** for multiplayer echoes |
| `musicDirector.ts` | rules for biome × day/night × weather → music track + ambience loop; **equal-power crossfades**; **combat** layer with hysteresis and cooldown; **boss** override; ambience dip in combat; streams via `<audio>` (no huge decoded buffers) |
| `audioFormats.ts` | Opus first, m4a fallback via `canPlayType`; key → URL |
| `audioEngine02.ts` | one call creates all three on **one** AudioContext, plus autoplay unlock |
| `veyrmarchMusic.config.ts` | **template**: maps your 4 tracks + 6 loops. The placeholders must be edited |

Honest limits: the combat and boss "layers" are separate tracks crossfaded,
not beat-synced stems. Footsteps and SFX triggers are not re-wired in this
batch (that's Batch 2, once the repo is visible).

## Apply locally

```bash
cd path/to/veymarch
git checkout -b audio-02          # local branch only — do NOT push
git apply --check audio-02-batch1.patch && git apply audio-02-batch1.patch
# or save the files by hand into the paths shown in the patch
```

## Edit the config (required)

```bash
ls web/public/audio/music web/public/audio/amb
```

Put the real stems (filenames without the extension) into `MUSIC`, `AMB` and
`BIOME` in `veyrmarchMusic.config.ts`. Also check `DEFAULT_FORMATS` in
`audioFormats.ts` matches the real extensions (`.opus`? `.webm`? `.ogg`?).

## Run the tests

```bash
cd web
npx vitest run src/audio/audio02        # if the project uses vitest
npx tsc --noEmit -p .                   # project typecheck
```

`config.test.ts` **fails on purpose** until the placeholders match the files
on disk. Its output lists every wrong key. If the project uses Jest, swap
`from 'vitest'` for `@jest/globals` (the APIs used are `describe/it/expect`
plus `describe.skipIf`; replace that with a plain `if`).

## Wiring (optional — add by hand after reading your own code)

These are notes, not edits I made. Adapt the names to what the AUDIO-01
manager and `samples.ts` actually export.

**1. One AudioContext.** If the AUDIO-01 manager already creates one, pass
it in so they share it:

```ts
// in the existing audio manager, after its AudioContext exists
import { createAudioEngine02 } from './audio02';
import { veyrmarchMusicConfig } from './audio02/veyrmarchMusic.config';

export const audio02 = createAudioEngine02({ ctx: existingCtx, music: veyrmarchMusicConfig() });
audio02.installUnlock(window);
```

**2. Route existing SFX through the SFX bus.** Wherever `samples.ts`
connects a source to `ctx.destination`, connect to the bus instead.
Positional sounds go through `spatial`:

```ts
// before: src.connect(ctx.destination)
src.connect(audio02.buses.input('sfx'));
// positional (keeps AUDIO-01 random-take + pitch variation):
audio02.spatial.play(pickedBuffer, worldPos, { key: 'footstep.grass', playbackRate: pickedRate, eventId: ev.id });
```

**3. Per frame** (in the game loop, NOT inside character/model code):

```ts
audio02.spatial.setListener(camera.position, cameraForward);
audio02.music.update({ biome, timeOfDay: isNight ? 'night' : 'day', weather, combat: threat01, boss: inBossFight });
```

**4. Settings menu.** Use `audio02.buses.setVolume('master' | 'music' | 'ambience' | 'sfx', 0..1)` and `setMuted(...)`.

**5. Duck music under big moments**, for example `audio02.buses.duckFor('music', 2, { depth: 0.3 })` on a boss roar.

If the existing manager already plays the 4 tracks and 6 loops itself,
switch that off when you enable `music.update`. Otherwise both will play.
