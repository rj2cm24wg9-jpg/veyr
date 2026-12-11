# AUDIO-02 · Batch 4: Game.ts hooks, music check, gathering voices

> **Status:** built against the 3c5792f context zip (44 files). The engine and
> audio modules pass `tsc` strict with your tsconfig. Game.ts passes a
> transpile check and a typecheck limited to the changed lines (the rest of
> its imports weren't in the zip). **Run `npm test` and `npm run build` on
> the real tree before committing.**

## 1. Game.ts call sites: already wired, with one fix

`setListener` (every frame), `stepFor` (remote players and NPCs), `forgetSteps`
(zone unload, reconnect, leave) and the four persisted `setVolume` kinds were
already in 3c5792f. The settings component is outside the zip: check that it
shows the `master` and `ambience` sliders. Its `setVolume` API already accepts
them.

**Changed: the ears now sit at the player's head, not on the camera.** The
camera trails 5.6 m behind and 3 m up (up to 12 m when zoomed out). Hearing
from it put a remote player standing beside you about 6 m away, roughly 11 dB
under your own unpositioned sounds. The listener is now `P + 1.6 m` facing
`camFwd`, which is the usual third-person choice. Title and character
creation still hear from the camera.

## 2. CC0 music: complete

- No FILL placeholders in `manifest.ts` or `AUDIO_ASSET_CREDITS.md`;
  `validateManifest()` returns no problems.
- 6 register rows, AUDIO_MANIFEST.md entries, and credits with SHA-256s are
  all present.
- **Stale:** `audioInventory.generated.json` still lists 178 files and lacks
  the six `cc0-*` music files. Run `node tools/audio02/inventory.mjs` and commit.

## 3. Gathering: variation, randomisation, position (files on disk only)

| What | Before | Now |
| --- | --- | --- |
| Strike voice | every rock material played the same `mine` takes at the same pitch | per material: iron 0.86× with a low ring, copper 0.94× with a lighter ring, flint 1.12× with a crack, stone unchanged; wood and fibre unchanged |
| Where | centred | at the node (`audio.gather(kind, at)`): a tree on your left sounds left |
| Node spent | silent (text only) | `audio.spent(kind, at)`: the material's take lower (0.82×), over a `thud` take (deep for a tree, small for rubble, none for fibre) |
| Other players | silent | heard from the node through the existing `node` network event. Our own echo (`from === me`) and replayed events (`again`) stay silent, and so does anyone in a dungeon (nodes are overworld). Each event plays once (`eventId`). |

Randomisation stays in `samples.ts` (no-repeat takes, loudness match) plus the
engine's ±5 % pitch spread, now centred on each material's rate.

**Known trade-off:** another player's strike is heard when the server confirms
it (the `node` event follows `vm_gather`), not at their swing. That's about one
network round trip late. Timing it to the swing would need a new network
message, which is outside the audio scope.

## Not done, and why

- **Nature one-shots** (birds, insects, water splashes): there are no
  recordings of them on disk. The ambience beds and the synthesised birds,
  owls and crows in `tick()` are what exists. Adding recorded ones needs new
  CC0 files (download them locally like the music), so they're a candidate for
  Batch 5.
- **Crafting:** `craft` has 2 takes and is player-local, so position adds
  nothing. Its variation is already the no-repeat pool. Homestead building
  also uses `craft()`. A separate build sound needs a new recording.
- `Docs/audio/SFX_MANIFEST.md` (outside the zip) may want a line noting the
  ElevenLabs `chop`/`mine`/`fibre`/`thud` takes' new uses.

## Tests

- `batch3.engineBridge.test.ts` (already in `npm test`) gains 5 Batch 4 tests:
  wood and fibre unchanged, rock voices ordered by weight, unknown ores fall
  back to stone, rates stay in range, and spent voices.
- **`samples.test.ts` changed:** its "every recorded effect is played by a
  cue" guard read only `engine/audio.ts`, and the pool choice for gather now
  lives in `engineBridge.ts`. It reads both now. A mutation check (dropping
  `mine` from the bridge) still fails it.
- `package.json` is unchanged.
