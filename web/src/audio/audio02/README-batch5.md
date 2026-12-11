# AUDIO-02 Batch 5: nature sounds with real recordings

Five nature sounds can now play from CC0 recordings: **owl, wolf, crow, thunder, citadel drips**. Each falls back to
its synthesised version when no recording is loaded, so **with no takes imported the game sounds exactly as before**
(the five pools in `samples.ts` hold 0 takes; `engine/audio.ts` only changed from "always synthesise" to "try the
recording, else synthesise").

## How they play

| Sound | Where | Through |
| --- | --- | --- |
| owl | random spot 35-70 m away, 6-12 m above the listener (in the trees) | spatial audio (PannerNode), ambience bus |
| wolf | random spot 35-70 m away, at ground level | spatial audio, ambience bus |
| crow | random spot 35-70 m away, 8-20 m above the listener (in the air) | spatial audio, ambience bus |
| thunder | not placed: panned left or right (up to 0.7) | stereo pan, ambience bus |
| citadel drips | not placed: panned left or right (up to 0.8) | stereo pan, ambience bus |

When each plays is unchanged (`tick()`): crow over the ash (grave themes), owl or wolf at night, thunder in storms
(keep, Finlay), drips in the citadel. Pure functions are in `engineBridge.ts` (`natureVoice`, `farSpot`, `sidePan`,
`natureGain`) and are tested in `batch3.engineBridge.test.ts` (26 tests).

## Importing recordings: `tools/audio02/nature.mjs`

1. `node tools/audio02/nature.mjs`: re-check each pack's licence on its OpenGameArt page. Only exactly `CC0` passes
   (`CC0 CC-BY 3.0`, `CC-BY 3.0`, `CC-BY-SA` all stop the run), because `samples.test.ts` requires every non-ElevenLabs
   effect to be registered CC0.
2. `node tools/audio02/nature.mjs --fetch`: download and unpack the packs into the temp work folder and write
   `audition.html` there.
3. Put the chosen takes in `tools/audio02/nature-picks.json`. A take can carry `start` and `duration` (seconds) to cut a
   section out of a long recording (a cut keeps its exact length).
4. `node tools/audio02/nature.mjs --import`: process as in AUDIO-01 (`process.sh`; owl/wolf/crow mono), write
   `web/public/audio/sfx/<id>_<n>.opus/.m4a`, the take counts in `samples.ts`, the credit rows in
   `AUDIO_ASSET_CREDITS.md`, the register rows in `Docs/art/ASSET_REGISTER.csv` (no commas in any field), and
   regenerate `audioInventory.generated.json`. A smaller second import deletes the leftover files and rows.

Tested offline (fake OpenGameArt pages and packs): `node --test tools/audio02/nature.test.mjs`. That file is not in
`npm test` (package.json is unchanged).

## Imported (2026-12-11), all CC0, each page's licence field read exactly "CC0" by the tool

| Sound | Takes | Source |
| --- | --- | --- |
| wolf | `wolf_1` (`howl.ogg`), `wolf_2` (`wolf_monster_6.mp3`) | rubberduck "80 CC0 creature SFX"; CaveboyTup "Wolf Monster Sound" |
| thunder | `thunder_1`: 14 s cut from 20 s of `rain-thunder.ogg` | WuxiaScrub "Rain + Long Thunder" |
| drip | `drip_1` (`bubble_02.ogg`), `drip_2` (`bubble_03.ogg`) | rubberduck "40 CC0 water / splash / slime SFX" |

Credits: `AUDIO_ASSET_CREDITS.md` (Batch 5 block). Register rows: `Docs/art/ASSET_REGISTER.csv`.

The tool needs `NODE_USE_ENV_PROXY=1` where Node's `fetch` must go through a proxy (Node 22.21+).

## Not done, and why

- **Owl and crow stay synthesised**: no CC0 recording was found (the good owl is CC-BY-SA 4.0, and ShareAlike is not
  allowed). Add a CC0 page to the picks file to give them recordings.
- **Picked without listening.** Nobody has auditioned these takes in the game. In particular: the water pack has no
  true drip, so the drips are its two smallest bubble plops; the wolf howl in `howl.ogg` is only 0.7 s. Listen via
  `node tools/audio02/nature.mjs --fetch` (writes `audition.html`) and swap picks if needed; `--import` replaces the
  previous import. `80 CC0 creture SFX #2` is listed in the picks file but no take uses it.
- `wolf_2.m4a` peaks at -0.5 dBFS (its source is full scale; `process.sh` stops after 3 correction passes).
- Placed levels (wolf 8 times, owl and crow 6 times) are calculated to leave 0.14-0.38 gain at 35-70 m, not tuned by ear.
