# AUDIO-02 · Batch 2: footsteps, gathering, crafting, combat and UI SFX

> **Status: UNVERIFIED against the repo. Not applied. Not tested in the repo.**
> Written without seeing `web/public/audio/` or `samples.ts`. Unit-tested in
> isolation with `node:test` (via tsx) on Node 22 and `tsc --strict`.
> **No new audio files.** Batch 2 uses only what is already on disk.

Only new files. The patch doesn't touch `veyrmarchMusic.config.ts` (already
wired to real stems in d247722), `index.ts`, `samples.ts`, Meshy, models,
Game.ts or Combat files.

## Why the stems aren't listed here

I can't see the 178 filenames from here, and inventing them would put silent
or wrong sounds into the game. So the batch **discovers** them instead:

1. `tools/audio02/inventory.mjs` scans `web/public/audio/` and writes
   `audioInventory.generated.json` (the browser can't list folders).
2. `sfxCatalog.ts` maps 30 cues to stems by name pattern, with fallbacks
   (snow → dirt, saw → chop, hammer → mine, and so on).
3. The script prints **the exact stems each cue will use**. Check that list,
   then pin anything wrong in `sfxPins.config.ts`.

## Apply and verify (in this order)

```bash
git checkout audio-02                       # local branch, on top of d247722
git apply --check audio-02-batch2.patch && git apply audio-02-batch2.patch
node tools/audio02/inventory.mjs --credits AUDIO_ASSET_CREDITS.md
#  -> writes the manifest, prints the cue -> stem table, lists stems missing an
#     m4a/opus twin, and lists every stem on disk NOT named in the credits file
npx tsx --test web/src/audio/audio02/__tests__/batch2.*.test.ts
```

- `batch2.inventory.test.ts` runs against the **real** manifest. It fails if a
  cue is silent, a pin points at a missing file, one of the four core surfaces
  has fewer than two takes of its own, or an SFX stem lacks either format.
- Commit `audioInventory.generated.json`, since the game imports it. Re-run the
  script whenever files change. `--check` exits 1 if it's stale, which is
  useful in a pre-commit hook.
- Batch 2 tests import `./fakeAudio` from Batch 1. If your port moved or
  renamed it, fix the import.
- Run them the way you ran the ported Batch 1 suite if that isn't tsx.

## Credits

Batch 2 adds **no audio files**, so it adds no rows to `AUDIO_ASSET_CREDITS.md`.
The `--credits` flag **audits** the existing file instead: every stem on disk
should be named there. Add a row for each stem it reports, using the source
record from AUDIO-01 or PR #75. Use `--strict` to make it fail CI.

## Wiring (optional; add by hand after reading your own code)

In scope: `web/src/game/engine/audio.ts`. This is a sketch, not an edit I made.

```ts
import inventory from '../../audio/audio02/audioInventory.generated.json';
import { SfxPlayer } from '../../audio/audio02/sfxPlayer';
import { FootstepDriver, surfaceFromHint } from '../../audio/audio02/footsteps';
import { GameAudioRouter, type GameAudioEvent } from '../../audio/audio02/gameAudioEvents';
import { SFX_PINS } from '../../audio/audio02/sfxPins.config';
import { makeUrlResolver, pickFormat } from '../../audio/audio02/audioFormats';

const fmt = pickFormat((m) => new Audio().canPlayType(m));
export const sfx = new SfxPlayer({
  ctx: audio02.ctx, buses: audio02.buses, spatial: audio02.spatial,
  inventory, pins: SFX_PINS, resolveUrl: makeUrlResolver(fmt, '/audio/'),
});
void sfx.preload(['footstep.grass', 'footstep.dirt', 'footstep.stone', 'footstep.wood',
                  'gather.chop', 'gather.mine', 'combat.swing', 'combat.hit', 'combat.block', 'ui.click']);

export const footsteps = new FootstepDriver(sfx);
const router = new GameAudioRouter(sfx, audio02.buses);
export const emitAudio = (ev: GameAudioEvent) => router.handle(ev);
```

- **Footsteps, per frame**, for the local player and every visible remote
  player:
  `footsteps.update(id, { position, grounded, surface: surfaceFromHint(materialOrBiomeName) })`.
  Call `footsteps.forget(id)` on despawn. Steps come from distance travelled,
  so nothing new goes over the network.
- **Gameplay** calls `emitAudio({...})` where it already knows something
  happened, for example `{ type: 'chop', pos, felled }`, `{ type: 'hit', pos, eventId, heavy }`
  or `{ type: 'craft', stage: 'work', station: 'anvil' }`. Combat is out of
  audio scope, so whoever owns Combat adds those calls. Audio only listens.
- **Pass `eventId`** on anything replicated, so a server echo doesn't play twice.

### Overlap with AUDIO-01 `samples.ts` (decide before wiring)

`samples.ts` already does random take plus pitch variation. Running both gives
two variation systems and doubled sounds. Recommended: point `samples.ts`'s
cue calls at `sfx.play(...)` and keep `samples.ts` only for loading anything
Batch 2 doesn't cover. The alternative is to keep `samples.ts` and use only
`FootstepDriver` and `GameAudioRouter` with a thin adapter that has a
`play(cue, opts)` method. Both classes only need that one method.
