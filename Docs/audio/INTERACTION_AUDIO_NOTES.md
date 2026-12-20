# Environmental interaction audio

## Existing coverage and integration

The Green Gate and the keep's portcullis and crypt grate already call `Audio.gate()` only on opening. That entry point now prefers the new CC0 metal opening after it loads, keeping its bell and its previous recorded/synth fallback. The painted nursery and armoury doors use generic thuds, starter and other loot chests share pickup or reward sounds, and storage panels do not have lid cues. The keep has a lever and a winch, while waystones and authored portal links travel through generic bell or zone transition code. Most links in `PORTALS` are ordinary roads or doors, not magic portals. None of these generic calls carries a fixture or material, so their behavior is unchanged.

The unmerged UI/gathering/crafting branch covers menu/bag open/close, deny and loot/pickup rather than any of these mechanical cues; use inventory feedback only for the respective UI/transaction outcome. Combat/boss magic cues use different files. No interaction recording is shared with the earlier B4 locks audited; the branches do share the engine, sample catalogue, credits and asset-register files, so reconcile those edits on integration.

## Producer contract

- `Audio.interact({ object: "door", type: "open" | "close" | "locked", material?: "wood" | "iron", at? })`. Defaults to wood. Iron uses a quicker variant of the gate recording.
- `Audio.interact({ object: "gate" | "chest", type: "open" | "close" | "locked", at? })`. Locked uses a shared lock rattle with a lighter chest variant.
- `Audio.interact({ object: "lever", type: "pull", at? })`. Emit on accepted movement or switch commit, not each animation frame.
- `Audio.interact({ object: "portal", type: "open" | "travel", at? })`. Emit open on activation, and travel once on confirmed magical travel (not routine walking across a zone edge). Travel uses a faster variant of the same recording.
- `Audio.interact({ object: "portal", type: "ambience-enter" | "ambience-leave" })`. One centered local field on the existing ambience bus with combat ducking. Enter once when the nearest active portal becomes audible, in play; leave on moving out, travel or deactivation. A zone change or leaving play automatically fades it out. Re-enter after returning to play. The loop begins only after decoding; a leave during loading cancels playback but retains a successfully decoded buffer for the next visit.

For one-shots, `at` is `{ pos: { x, y, z }, eventId?, vol? }`: pass world position and a stable event ID for replicated beats; omit it to center. The effects bus handles spatial rendering and culling. If a take has not decoded, a synth plays immediately. Do not emit a generic sound and its typed replacement for the same beat; keep `Audio.gate()` for already-wired openings. Other gameplay producers are pending. No `Game.ts` or gameplay lane files changed.

## Drive and publisher evidence

Drive folders 12 and 13 were consulted; no soundtrack was needed. Nine original source files from folder 13 matched the publisher downloads or archive members byte-for-byte. Publisher pages were checked 2026-12-20. The portal bed and one-shot both derive from the same original. The lever and locked sounds are selected excerpts of mechanical lock recordings. No ElevenLabs, Sonniss or Mixkit material or source audio was added; shipped audio is unchanged. The unchanged baseline still includes uncleared ElevenLabs material, including the original gate fallback.

| Delivery stem | Exact Drive path | Drive file ID | Publisher and licence | Opus / AAC bytes |
| --- | --- | --- | --- | --- |
| `audio/sfx/ix_door_open_1` | `Veyrmarch Master Asset Library / 13 — Sound Effects and Ambience / Doors Chests Interactions / door_creak_open_sardin_3205.mp3` | [1i-V56gB6LxspSetmcJXULAjYx5LjvYfs](https://drive.google.com/open?id=1i-V56gB6LxspSetmcJXULAjYx5LjvYfs) | [Joseph Sardin](https://bigsoundbank.com/sound-s3205.html), CC0-1.0 | 51,011 / 67,341 |
| `audio/sfx/ix_door_close_1` | `Veyrmarch Master Asset Library / 13 — Sound Effects and Ambience / Doors Chests Interactions / door_creak_close_sardin_3211.mp3` | [1Pz6N2T-9AZdM_ELjf4BplVFfQCw1L8FP](https://drive.google.com/open?id=1Pz6N2T-9AZdM_ELjf4BplVFfQCw1L8FP) | [Joseph Sardin](https://bigsoundbank.com/sound-s3211.html), CC0-1.0 | 41,942 / 50,692 |
| `audio/sfx/ix_gate_open_1` | `Veyrmarch Master Asset Library / 13 — Sound Effects and Ambience / Doors Chests Interactions / metal_gate_open_sardin_2357.mp3` | [1rDdOPJ9J9_PEByaJDDYYzcr3jeb9yV0H](https://drive.google.com/open?id=1rDdOPJ9J9_PEByaJDDYYzcr3jeb9yV0H) | [Joseph Sardin](https://bigsoundbank.com/sound-s2357.html), CC0-1.0 | 34,791 / 39,997 |
| `audio/sfx/ix_gate_close_1` | `Veyrmarch Master Asset Library / 13 — Sound Effects and Ambience / Doors Chests Interactions / metal_gate_close_rubberduck_metal_close_01.ogg` | [167mRlcRrwRjo8A8h4SsZIONtBAJJPbm4](https://drive.google.com/open?id=167mRlcRrwRjo8A8h4SsZIONtBAJJPbm4) | [rubberduck](https://opengameart.org/content/100-cc0-metal-and-wood-sfx), CC0-1.0 | 12,529 / 16,583 |
| `audio/sfx/ix_chest_close_1` | `Veyrmarch Master Asset Library / 13 — Sound Effects and Ambience / Doors Chests Interactions / wooden_door_chest_close_rubberduck_wood_close_01.ogg` | [1MwtVZjEogIs7TlHJougmImkBqu2QM8-S](https://drive.google.com/open?id=1MwtVZjEogIs7TlHJougmImkBqu2QM8-S) | [rubberduck](https://opengameart.org/content/100-cc0-metal-and-wood-sfx), CC0-1.0 | 7,627 / 7,782 |
| `audio/sfx/ix_locked_1` | `Veyrmarch Master Asset Library / 13 — Sound Effects and Ambience / Doors Chests Interactions / old_lock_big_key_sardin_0378.mp3` | [147wYHj0hav0Kc4UEpIsmkAhl64AfAqk6](https://drive.google.com/open?id=147wYHj0hav0Kc4UEpIsmkAhl64AfAqk6) | [Joseph Sardin](https://bigsoundbank.com/sound-s0378.html), CC0-1.0 | 24,227 / 28,318 |
| `audio/sfx/ix_lever_1` | `Veyrmarch Master Asset Library / 13 — Sound Effects and Ambience / Doors Chests Interactions / bolt_lock_unlock_sardin_0191.mp3` | [1YLXFU__nrrHwFbkZsLJ4uh6237v5Tt3m](https://drive.google.com/open?id=1YLXFU__nrrHwFbkZsLJ4uh6237v5Tt3m) | [Joseph Sardin](https://bigsoundbank.com/sound-s0191.html), CC0-1.0 | 19,066 / 17,954 |
| `audio/sfx/ix_chest_open_1` | `Veyrmarch Master Asset Library / 13 — Sound Effects and Ambience / Items Inventory / chest_open_spritepilot_chest_open.wav` | [1fB1Z47j03ej32Hpkd3X4mIzp1Wb90QaO](https://drive.google.com/open?id=1fB1Z47j03ej32Hpkd3X4mIzp1Wb90QaO) | [SpritePilot](https://spritepilot.com/free-game-assets/sound-effects), CC0-1.0 | 32,616 / 41,524 |
| `audio/sfx/ix_portal_1` | `Veyrmarch Master Asset Library / 13 — Sound Effects and Ambience / Magic / portal_spritepilot_portal.wav` | [1044EvGwbcebWP1r42-10YBixnWzrVtVG](https://drive.google.com/open?id=1044EvGwbcebWP1r42-10YBixnWzrVtVG) | [SpritePilot](https://spritepilot.com/free-game-assets/sound-effects), CC0-1.0 | 58,270 / 72,553 |
| `audio/amb/ix_portal_bed` | `Veyrmarch Master Asset Library / 13 — Sound Effects and Ambience / Magic / portal_spritepilot_portal.wav` | [1044EvGwbcebWP1r42-10YBixnWzrVtVG](https://drive.google.com/open?id=1044EvGwbcebWP1r42-10YBixnWzrVtVG) | [SpritePilot](https://spritepilot.com/free-game-assets/sound-effects), CC0-1.0 | 48,459 / 50,750 |

**724,032 bytes across 20 files**. 48 kHz mono; Opus 128 kbps and AAC-LC 160 kbps targets, both fed the same gain-matched PCM. One-shot gain targets the median of the loudest 50 ms from shipped CC0 UI/block takes, with a −2 dBFS input peak cap; the portal bed targets 8 dB lower. The 3.008 s portal bed uses a 250 ms overlap and 5 ms seam fades. Full decoded seam step vs interior 95th-percentile step: Opus 0.001122 vs 0.0020529; AAC 0.0000271 vs 0.0020564. These measurements do not replace an ear-check. Source hashes, excerpts, sizes and level measurements are in `tools/audio02/interaction.lock.json`.

## Browser verification

Run `node scripts/interaction-audio.mjs --url http://127.0.0.1:5173/ --out interaction-audio-out` from `web/` with Vite dev running. Low-tier Chromium exercised the five object families via the live game's typed bus. It verified title laziness, spatial culling and event deduplication, first-use synth, one fetch for each of ten cues, and the existing gate entry point's new priority. It checked portal loop routing to the existing ambience bus, explicit leave, cached re-entry and zone-change cleanup, with no page or console errors. Chromium used Opus; AAC was decoded offline. These calls exercise the audio endpoints directly, not the new gameplay producers.

## Ear-checks still owed

- Check wood swing and latch timing, iron versus large gate weight, and the existing gate bell against the new recording.
- Check chest lid open/close rhythm and that a locked rattle reads as refusal, not unlocking. Listen with loot and bag sounds enabled.
- Check that the lever reads as a single committed pull rather than a key turn, including repeated use.
- Check portal open versus travel clarity, ambience fade and seam, distance/leave timing, combat ducking, and balance against weather and place beds.
- Listen on speakers and headphones for spatial fit, fallback-to-recording transitions and repetition. Browser evidence checks routing and decoding, not audibility or mix quality.
