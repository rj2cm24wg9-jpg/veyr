# ElevenLabs replacement: footsteps, gathering, wind and night insects

First partial slice, from main `fd3d556`. The originals and their register rows stay in the repository. The sample loader and production build use the same delivery policy: the former stops requesting retired takes, and the latter removes both their encodings. Existing cue IDs, spatial routes, effects/ambience levels, and synthesised fallbacks are unchanged.

| Cue | Retired stems (Opus and AAC) | Playable stems and source | Status |
| --- | --- | --- | --- |
| Grass steps | `step_grass_1`, `step_grass_2` | `step_grass_3–5`: [Fantozzi](https://opengameart.org/content/fantozzis-footsteps-grasssand-stone) | Existing CC0, same cue |
| Dirt steps | `step_dirt_1`, `step_dirt_2` | `step_dirt_3–5`: [Kenney](https://opengameart.org/content/50-rpg-sound-effects) | Existing CC0, same cue |
| Stone steps | `step_stone_1`, `step_stone_2` | `step_stone_3–5`: [Fantozzi](https://opengameart.org/content/fantozzis-footsteps-grasssand-stone) | Existing CC0, same cue |
| Wood steps | `step_wood_1`, `step_wood_2` | `step_wood_3–5`: [TinyWorlds](https://opengameart.org/content/different-steps-on-wood-stone-leaves-gravel-and-mud) | Existing CC0, same cue |
| Chop | `chop_1`, `chop_2` | `chop_3–5`: [Kenney](https://opengameart.org/content/50-rpg-sound-effects) and [rubberduck](https://opengameart.org/content/75-cc0-breaking-falling-hit-sfx) | Existing CC0, same cue |
| Mine | `mine_1`, `mine_2` | `mine_3–5`: [rubberduck](https://opengameart.org/content/75-cc0-breaking-falling-hit-sfx) | Existing CC0, same cue |
| Wind | `amb_wind` | `wx_gust`: [Strong Wind #1](https://bigsoundbank.com/sound-s0146.html), Joseph Sardin | Staged CC0, same meaning as the B4 weather bed |
| Night | `amb_night` | `wx_insects`: [Insect song #4](https://bigsoundbank.com/sound-s3187.html), Joseph Sardin | Staged CC0, same meaning as the B4 weather bed |
| UI | `ui_1` | `ui_2–3`: [51 UI sound effects](https://opengameart.org/content/51-ui-sound-effects-buttons-switches-and-clicks), Kenney | Existing CC0, same cue |
| Light hit | `hit_l_1–3` | `hit_l_4–5`: [100 CC0 SFX #2](https://opengameart.org/content/100-cc0-sfx-2) and [75 CC0 breaking / falling / hit SFX](https://opengameart.org/content/75-cc0-breaking-falling-hit-sfx), rubberduck | Existing CC0, same cue |
| Heavy hit | `hit_h_1–2` | `hit_h_3–4`: same rubberduck packs, distinct takes | Existing CC0, same cue |
| Block | `block_1` | `block_2–3`: same rubberduck packs, distinct takes | Existing CC0, same cue |

All publisher licences above were rechecked. Exact original filenames and attribution for the existing six pools are in [the credits](../../AUDIO_ASSET_CREDITS.md). The two staged 48 kHz mono beds are byte-identical to the weather catalogue; they are not new recordings. Publisher downloads match the local source hashes. Drive was **not verified**. Processing uses a 60 Hz high-pass, a 16 s excerpt starting at 4 s, a 650 ms overlap splice, gain matching and peak limiting, and a 5 ms edge taper. Both encodings are within 0.05 dB RMS per bed. See [the delivery lock](../../tools/audio02/elevenlabs-replacement.lock.json) for hashes, sizes and gains.

After a production build, run `cd web && node --experimental-strip-types scripts/report-audio-delivery.mjs` for the exact remaining list: 64 SFX, 8 ambience files (rain, forest, crypt, water), and the 8 baseline music files. The generic UI click, light hit, heavy hit and block each retain two distinct CC0 takes; deny already used CC0. Other combat replacements remain open. Rain and forest were not promoted from the staged SpritePilot pack because its publisher licence could not be re-verified here. This branch is not a clean-audio release.

Charlie still needs to listen on headphones and phone speakers: four footstep surfaces and repetition, chop/mining transient and material distinction, wind level against the world mix, and night insect fit, volume and loop seams. Neither offline processing nor browser playback verifies those qualities.
