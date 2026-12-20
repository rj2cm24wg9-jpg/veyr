# Boss encounter audio

Base: `origin/main` at `cb866a3fe6b39af73717a909012827a72ee5b993`. Branch: `devin-b4-boss-audio`. No new ElevenLabs, Sonniss, Mixkit, generated dialogue, or paid asset. Existing music, effects and ambience remain unchanged. This branch is not a release candidate by itself: the baseline still contains uncleared ElevenLabs files, including legacy music. The existing generic boss music and scene routing are unchanged; this bus does not use those legacy recordings as its fallback.

## Producer contract

Call `Audio.prepareBossAudio()` when an encounter activates, after audio unlock. This optional prewarm requests the five small shared recordings once per player. Without it, each family loads on first accepted use and plays an immediate synthesized fallback until ready. Neither path runs at the menu. The hook uses the existing effects bus, volume, positional audio and duplicate-event handling; soundtrack selection and combat ambience ducking remain where they already run.

Call `Audio.boss({ boss, type, ... })`. Boss IDs in approved intensity order: `cookie`, `bram`, `boe`, `finlay`, `grave_king`, `stevie`.

| Type | When to emit |
| --- | --- |
| `telegraph` | Once on entry to an attack tell, not on attack contact or every animation frame. |
| `phase` | Once on a committed phase transition; supply the actual new numeric `phase`. Phase 3 and above shift 10% lower. |
| `enrage` | Once on entry to enrage. If phase and enrage are the same beat, choose one instead of stacking them. |
| `death` | Once when the boss starts its death sequence, not when HP is predicted to reach zero. |
| `victory` | Once when the local player's encounter clear is confirmed. Always centered, not a positional death sound. |

Other than victory, calls accept optional `at` with world `pos: { x, y, z }`, optional `vol`, and a stable `eventId` to suppress duplicate notifications for one beat. Centered events without IDs must be deduplicated by the producer. On replicated fights, emit when the local client sees a committed transition; do not echo the same event from both prediction and replication.

**Awaiting producers.** Cookie (A3), Boe (existing mechanics lane), Grave King (B2), Bram, Finlay and Stevie keep their existing generic sounds until their mechanics lanes opt into this contract. Boe already dispatches generic `growl`, `charge` and other methods in state entry, but none carries boss ID and event family reliably across callers. The audio slice does not reinterpret those methods or modify `Game.ts`, boss gameplay or W05/W10. Replace a corresponding generic cue when wiring each hook, rather than playing it twice. If a soundtrack director already handles victory, select one stinger owner.

All six profiles use the same five recordings. Cookie plays at 0.46 gain and 1.10× rate; Bram 0.54/1.05×; Boe 0.62/1.00×; Finlay 0.70/0.96×; Grave King 0.78/0.92×; Stevie 0.90/0.86×. Stevie is the loudest and deepest for the same cue and phase. The profiles don't alter difficulty or timings; mechanics own those.

## Drive sources and licences

Drive-first: Veyrmarch Master Asset Library (`1qHk95WAQQpxIRU10U34tHECygbMZhzpe`), folders 12 and 13, Session A/B catalogues and first-pick packs. Sources are the previously downloaded Drive originals, checked against their current Drive entries. Each source matched its publisher's bytes (SpritePilot ZIP WAV or direct OpenGameArt MP3). Licence links rechecked 2026-12-20.

| Family | Path under Veyrmarch Master Asset Library | File ID | Licence and publisher |
| --- | --- | --- | --- |
| Telegraph | 13 — Sound Effects and Ambience / Combat / magic_shield_spritepilot_magic_shield.wav | `1tWUJkgCZc-Pqdm-nnuX8nzAX29SkULwg` | [CC0 1.0 — SpritePilot](https://spritepilot.com/free-game-assets/sound-effects) |
| Phase | 13 — Sound Effects and Ambience / Magic / lightning_spritepilot_lightning.wav | `1uirdpBtG7Gx-a-ZrOrp2IM07szABOsvi` | [CC0 1.0 — SpritePilot](https://spritepilot.com/free-game-assets/sound-effects) |
| Enrage | 13 — Sound Effects and Ambience / Creatures and Bosses / boss_roar_spritepilot_boss_roar.wav | `1_XhaqKXjdj37lIp74TLSb_rmuv-X2Du5` | [CC0 1.0 — SpritePilot](https://spritepilot.com/free-game-assets/sound-effects) |
| Death | 13 — Sound Effects and Ambience / Combat / body_fall_spritepilot_body_fall.wav | `1Fvcc0sAm1umN0fYD2bBh8Lr-cWDkoIAo` | [CC0 1.0 — SpritePilot](https://spritepilot.com/free-game-assets/sound-effects) |
| Victory | 12 — Music and Soundtracks / 10 Magical and Discovery / fanfare1.mp3 | `13bELr0oXlyM2XayX4hpFf7Hv79-1b1ya` | [CC0 1.0 — ARoachIFoundOnMyPillow](https://opengameart.org/content/victory-fanfare) |

Five pairs: **518,529 bytes**. FFmpeg delivered 48 kHz mono Opus 128 kbps and AAC-LC 160 kbps. Gain was matched by maximum 50 ms RMS to the median of three baseline CC0 impacts (−12.20 dBFS), with −2 to −5 dB cue offsets and a −2 dBFS pre-encode peak ceiling. Victory's tail is trimmed at 5.23 s, matching the earlier soundtrack treatment, but here delivered independently as a mono effects-bus cue. Exact input hashes, gains, output sizes and measured levels are in `tools/audio02/boss.lock.json`.

Charlie’s human ear-check remains owed for intelligibility during boss music, phase-to-enrage spacing, the six intensity profiles and victory balance. Browser playback does not establish audible fit.
