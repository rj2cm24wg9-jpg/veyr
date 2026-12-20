# Realm transition and quest stinger audio

## Main audit and overlap

Portal travel and waystone travel commit their new zone in `Game.ts`. The existing audio frame exposes the zone and mode, not the travel type, start of fade, destination confirmation, or a persistent discovery ID. The castle's first arrival and assorted quest-related milestones already use one generic `Audio.quest()` cue without quest identity or stage. The waystone discovery bell is also generic. None of these existing producers or shipped sounds was changed.

Only an active play-to-play zone change emits an automatic centered arrival cue. First load, menus and same-zone travel do not. The cue is generic: the frame does not distinguish portals, roads, waystones or other play-to-play relocations. Region names alone do not establish first discovery. There are no changes to `Game.ts` or gameplay files.

The interaction slice's SpritePilot `portal.wav` is object audio (open/travel/local loop), not this arrival sound. Avoid stacking the object's travel sound with realm departure if both signify the same instant. The earlier UI quest accept/complete sounds are UI acknowledgement; avoid firing that feedback and a musical stinger for the same beat unless deliberately mixed. No recordings from those slices or the soundtrack/boss victory/defeat cues were reused.

## Producer contract

- `Audio.realm({ type: "depart" | "arrive" | "waystone", eventId? })` is centered effects audio. Emit departure on accepted transition, waystone on confirmed use, and explicit arrival only when the automatic zone edge will not emit one (e.g. a same-zone warp). Use the same stable ID for replicated copies of a beat. Different types may share a trip ID.
- `Audio.questStinger({ type, ... })` is centered musical audio independent of the ducked soundtrack. Use `questId` for `start`, `objective`, `complete`, or `failed`; `objective` requires a stable `stage` key. Use `chapterId` for `chapter` and `placeId` for `discovery`. Optional `eventId` supersedes the natural key; if supplied, use it consistently for all deliveries of that beat. For repeatable content, use a run-specific quest/beat ID. Dedupe shares the existing last-256-event cache. Emit only on a committed milestone, never each frame or on journal redraw.
- The music slider and mute govern stingers. While a stinger plays, the soundtrack and synth music are scaled to 42% and ambience to 67% of their current targets. Combat ducking still applies. The targets recover after the longest active stinger ends. Realm cues use the effects volume and do not duck the mix.
- Both families lazy-load one take per cue, with an immediate synth fallback rather than replaying a stale event after decoding. Producers may call `Audio.prepareQuestStinger(type)` after unlock to warm an imminent one-off story cue. The first play-to-play cross-zone arrival needs no new producer; waystone/departure and named quest/discovery beats still need them.

## Provenance

Drive folders 12 and 13 were consulted. Each selected original was verified as CC0 1.0 on its publisher page on 2026-12-20 and matched the publisher download or archive member byte-for-byte. Kistol’s *Sigil* supplies three separately cut stingers. No source audio or ElevenLabs, Sonniss, or Mixkit material was added. Existing ElevenLabs material remains uncleared.

| Delivery stem | Exact Drive path | Drive file ID | Publisher and licence | Opus / AAC bytes |
| --- | --- | --- | --- | --- |
| `audio/sfx/pq_depart_1` | `Veyrmarch Master Asset Library / 13 — Sound Effects and Ambience / Magic / wind_spell_spritepilot_wind_spell.wav` | [1vU2momoTJOFpHb2STFEczHTmXIBYSBqV](https://drive.google.com/open?id=1vU2momoTJOFpHb2STFEczHTmXIBYSBqV) | [SpritePilot](https://spritepilot.com/free-game-assets/sound-effects), CC0-1.0 | 22,989 / 30,782 |
| `audio/sfx/pq_arrive_1` | `Veyrmarch Master Asset Library / 13 — Sound Effects and Ambience / Magic / summon_spritepilot_summon.wav` | [13pif4KtzYzSv_hgTr-Tp5mHV9bwZYA4R](https://drive.google.com/open?id=13pif4KtzYzSv_hgTr-Tp5mHV9bwZYA4R) | [SpritePilot](https://spritepilot.com/free-game-assets/sound-effects), CC0-1.0 | 29,375 / 41,115 |
| `audio/sfx/pq_waystone_1` | `Veyrmarch Master Asset Library / 13 — Sound Effects and Ambience / Magic / teleport_spritepilot_teleport.wav` | [1Y9hgosNBA312ddwkb55aViXfxwpXfkAm](https://drive.google.com/open?id=1Y9hgosNBA312ddwkb55aViXfxwpXfkAm) | [SpritePilot](https://spritepilot.com/free-game-assets/sound-effects), CC0-1.0 | 20,812 / 29,686 |
| `audio/sfx/pq_start_1` | `Veyrmarch Master Asset Library / 13 — Sound Effects and Ambience / Weather and Environment / crystal_chimes_sardin_2086.mp3` | [1xGrERzea7h0P9Igsf4LVLgP6hyeMQHqH](https://drive.google.com/open?id=1xGrERzea7h0P9Igsf4LVLgP6hyeMQHqH) | [Joseph Sardin](https://bigsoundbank.com/sound-s2086.html), CC0-1.0 | 41,287 / 45,969 |
| `audio/sfx/pq_objective_1` | `Veyrmarch Master Asset Library / 13 — Sound Effects and Ambience / Weather and Environment / triangle_chime_sardin_1687.mp3` | [1mIV1st94hC07PX_n93FhJvkhNg7u6MIQ](https://drive.google.com/open?id=1mIV1st94hC07PX_n93FhJvkhNg7u6MIQ) | [Joseph Sardin](https://bigsoundbank.com/sound-s1687.html), CC0-1.0 | 17,692 / 18,296 |
| `audio/sfx/pq_discovery_1` | `Veyrmarch Master Asset Library / 13 — Sound Effects and Ambience / Weather and Environment / crystal_chimes_sardin_2089.mp3` | [1fvgmyjgbpDu6z05Ju8q2nrCwFU2tXo0F](https://drive.google.com/open?id=1fvgmyjgbpDu6z05Ju8q2nrCwFU2tXo0F) | [Joseph Sardin](https://bigsoundbank.com/sound-s2089.html), CC0-1.0 | 38,370 / 35,916 |
| `audio/sfx/pq_complete_1` | `Veyrmarch Master Asset Library / 12 — Music and Soundtracks / 10 Magical and Discovery / Sigil_3.ogg` | [1CWlzMVXN7ifasY2K1GDiyASfpT7a5E4q](https://drive.google.com/open?id=1CWlzMVXN7ifasY2K1GDiyASfpT7a5E4q) | [Kistol](https://opengameart.org/content/sigil), CC0-1.0 | 56,735 / 71,762 |
| `audio/sfx/pq_failed_1` | `Veyrmarch Master Asset Library / 12 — Music and Soundtracks / 10 Magical and Discovery / Sigil_3.ogg` | [1CWlzMVXN7ifasY2K1GDiyASfpT7a5E4q](https://drive.google.com/open?id=1CWlzMVXN7ifasY2K1GDiyASfpT7a5E4q) | [Kistol](https://opengameart.org/content/sigil), CC0-1.0 | 46,482 / 57,572 |
| `audio/sfx/pq_chapter_1` | `Veyrmarch Master Asset Library / 12 — Music and Soundtracks / 10 Magical and Discovery / Sigil_3.ogg` | [1CWlzMVXN7ifasY2K1GDiyASfpT7a5E4q](https://drive.google.com/open?id=1CWlzMVXN7ifasY2K1GDiyASfpT7a5E4q) | [Kistol](https://opengameart.org/content/sigil), CC0-1.0 | 77,224 / 97,409 |

**779,473 bytes across 18 files.** Both encodings use the same processed 48 kHz mono PCM with 20 ms attack and 100 ms tail fades (250 ms on musical excerpts), Opus 128 kbps and AAC-LC 160 kbps target rates. Gain targets the shipped quest cue median loudest 100 ms (−5.25 dBFS) subject to a −2 dBFS input peak cap; the lock records actual decoded results. All are one-shots.

## Charlie’s ear-checks still owed

- Check that departure, arrival and waystone are distinguishable and align with fade, movement and discovery. Listen for overlap with object-portal audio.
- Check whether start, objective and discovery read as distinct musical notifications. Check completion, failure and chapter excerpts for emotional clarity, cadence and natural tails.
- Check perceived balance and recovery against existing quest UI, regional scores, combat and ambience, including back-to-back milestones and small speakers.
- Check first-use synth versus the loaded takes, and listen on headphones and phone speakers. Bus and decode evidence are not human listening approval.
