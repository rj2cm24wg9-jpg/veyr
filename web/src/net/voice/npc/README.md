# NPC voices

Everyone who speaks in Veyrmarch is recorded: named people, Hearthfen's passers-by, the people met on the road, Corrin's
notices and the bosses. The words on screen come first and never wait for the sound.

| File | What it is |
| --- | --- |
| `cast.ts` | Who has which voice, what part of a line is spoken, and how a recording is named. Shipped in the game |
| `player.ts` | Plays a line: the talk box, people calling out as you pass, and announced lines. Shipped in the game |
| `manifest.ts` | Every line that can be shown, built from the game's own data. For the tools and the tests only: never import it in the game |
| `voice.test.ts` | Fails when a line has no recording, or a recording no line |
| `web/public/audio/voice/` | Two files a line: Opus, and AAC for browsers without it |
| `tools/npc-voice/` | `align.py` finds where each line is in a take, `ingest.py` cuts and encodes them |
| `Docs/audio/npc-voice-receipts.json` | Every paid generation: voice, credits, hash and the clips it gave |

A recording is named after its voice and its words, so the same person saying the same thing anywhere is one file, and a
changed line is a new one.

## When a line changes or a person is added

1. Give a new person a voice in `cast.ts`. If their lines come from somewhere new, add that to `manifest.ts`.
2. `voice.test.ts` now names what is missing. Until it is recorded the game shows the line in silence, or for a boss uses
   the device's own voice.
3. Generate only the missing lines with ElevenLabs, model `eleven_multilingual_v2`, voice id from `cast.ts`, default
   settings: several lines in one go with a blank line between them. This spends the owner's credits, so it needs the owner's word.
4. Save the finished takes as described at the top of `ingest.py`; run `align.py` if any came without word timings, then
   `ingest.py`, then `ingest.py --check`. Listen to the result.
5. Delete recordings the test reports as no longer planned, and take their names out of the receipts' `clips`.

## Rules

- Only ElevenLabs' stock voices. No clones, and nobody real.
- No credentials and no ElevenLabs links in the repository; its download links are signed.
- Speech follows the Effects slider, the master volume and Mute. With the sound off nothing is downloaded.
- There is no microphone here. Player voice chat is separate.
