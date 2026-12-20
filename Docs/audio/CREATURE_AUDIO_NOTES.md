# Creature and wildlife audio

## Producer contract

Call `Audio.creature({ kind, type, at? })` once per committed audible beat: `kind` is a `MobKind` or the non-mob ambient emitter `"bird"`; `type` is `"idle" | "aggro" | "attack" | "hurt" | "death"`. Use idle for an occasional call (bird is a takeoff), aggro on alert acquisition, attack on the attack beat, hurt on accepted non-lethal damage, and death on a confirmed kill. Optional `at` carries `{ pos: { x, y, z }, eventId?, vol? }`; use world coordinates and one stable ID per replicated beat. Omit `at` for centered playback. Unmapped combinations are no-ops; keep their current producers and sounds. Do not emit both this hook and the legacy generic vocalization for the same beat.

| Kind | Recorded beats |
| --- | --- |
| wolf, blackwolf | Idle howl; pitch/gain variation for aggro |
| boar | Idle, aggro and attack variants of a domestic pig grunt |
| deer | Idle Sika deer rut call |
| mouse (rat model) | Attack, hurt, death |
| zombie | Aggro and attack |
| bird (ambient emitter) | Idle pigeon takeoff |

All gameplay producers are pending. Existing mob calls into `Audio` carry no explicit kind and boss/zone callers share the same methods; no scene or gameplay producers were repurposed. Rabbit, hounds, horse, skeleton and other unmapped kinds keep their current behavior. Existing distant owl, wolf and crow handling stays on the ambience bus. The new one-shots use the effects bus, leaving the existing combat ambience ducking unchanged. Idle shares an eight-second cooldown per recording across emitters (including wolf and blackwolf). Loading begins on the first eligible hook call, not at unlock, and the first call or failed load uses synth. Positional playback uses the existing culling and event deduplication. The unmerged combat branch's generic growl/yelp/shriek use different recordings; neither those nor the shipped legacy effects were edited. Both branches edit the shared samples/engine, credits and register files.

## Sources

Drive folders 12 and 13 and their catalogues were checked; no music was needed. All nine originals came from folder 13 and matched the publisher file or archive member byte-for-byte. Each listed publisher page was checked on 2026-12-20. The boar cue is **“Pig grunt - Erdie” by Erdie**, under [Creative Commons Attribution 3.0 Unported](https://creativecommons.org/licenses/by/3.0/), from the [Wikimedia Commons file page](https://commons.wikimedia.org/wiki/File:Pig_grunt_-_Erdie.ogg). Modified by trimming, filtering, making mono, adjusting gain, fading and re-encoding. Eight other cues are CC0 1.0. No ElevenLabs, Sonniss or Mixkit assets were added and no shipped audio was altered. The base still contains legacy uncleared ElevenLabs audio; this slice does not clear it for delivery.

| Cue | Exact Drive path | Drive file ID | Publisher and licence | Opus / AAC bytes |
| --- | --- | --- | --- | --- |
| `wild_wolf_howl_1` | `Veyrmarch Master Asset Library / 13 — Sound Effects and Ambience / Wildlife / wolf_howl_spritepilot_wolf_howl.wav` | [1Egpxz0dTW7vP2Q0Uzj7bX-3Okh7yfmF-](https://drive.google.com/open?id=1Egpxz0dTW7vP2Q0Uzj7bX-3Okh7yfmF-) | [SpritePilot](https://spritepilot.com/free-game-assets/sound-effects), CC0-1.0 | 66,728 / 80,978 |
| `wild_boar_grunt_1` | `Veyrmarch Master Asset Library / 13 — Sound Effects and Ambience / Wildlife / pig_grunt_erdie_pig_grunt_erdie.ogg` | [1EtF-fSxHmvzdxaXHJ9amKfNKi9exjJMc](https://drive.google.com/open?id=1EtF-fSxHmvzdxaXHJ9amKfNKi9exjJMc) | [Erdie](https://commons.wikimedia.org/wiki/File:Pig_grunt_-_Erdie.ogg), CC-BY-3.0 | 11,364 / 14,739 |
| `wild_deer_call_1` | `Veyrmarch Master Asset Library / 13 — Sound Effects and Ambience / Wildlife / deer_rut_call_sardin_3618.mp3` | [1kai5XSPx9xNI_McOHfRtnMDW7rdPSGJj](https://drive.google.com/open?id=1kai5XSPx9xNI_McOHfRtnMDW7rdPSGJj) | [Joseph Sardin](https://bigsoundbank.com/sound-s3618.html), CC0-1.0 | 100,815 / 114,833 |
| `wild_mouse_attack_1` | `Veyrmarch Master Asset Library / 13 — Sound Effects and Ambience / Wildlife / rat_squeak_qubodup_qubodupsqueakyratattack.ogg` | [1XOvmg4re4JqyRn-Zer64xAGHDX0hkwBE](https://drive.google.com/open?id=1XOvmg4re4JqyRn-Zer64xAGHDX0hkwBE) | [qubodup](https://opengameart.org/content/squeaky-rat), CC0-1.0 | 4,164 / 4,995 |
| `wild_mouse_hurt_1` | `Veyrmarch Master Asset Library / 13 — Sound Effects and Ambience / Wildlife / rat_squeak_qubodup_qubodupsqueakyratpain.ogg` | [1TlNyHqnng5G5nPAkuCPtwNpRsAqsAVf8](https://drive.google.com/open?id=1TlNyHqnng5G5nPAkuCPtwNpRsAqsAVf8) | [qubodup](https://opengameart.org/content/squeaky-rat), CC0-1.0 | 3,890 / 4,050 |
| `wild_mouse_death_1` | `Veyrmarch Master Asset Library / 13 — Sound Effects and Ambience / Wildlife / rat_squeak_qubodup_qubodupsqueakyratdeath.ogg` | [1ZNNU4yEgIlLNg5OYkm-rYvk-nGuuchkx](https://drive.google.com/open?id=1ZNNU4yEgIlLNg5OYkm-rYvk-nGuuchkx) | [qubodup](https://opengameart.org/content/squeaky-rat), CC0-1.0 | 7,973 / 9,102 |
| `wild_zombie_aggro_1` | `Veyrmarch Master Asset Library / 13 — Sound Effects and Ambience / Wildlife / zombie_growl_sardin_2111.mp3` | [1Q6bLRfDF_ZCZQbLT9OFF2vfvdN0VTXhQ](https://drive.google.com/open?id=1Q6bLRfDF_ZCZQbLT9OFF2vfvdN0VTXhQ) | [Joseph Sardin](https://bigsoundbank.com/sound-s2111.html), CC0-1.0 | 16,651 / 22,243 |
| `wild_zombie_attack_1` | `Veyrmarch Master Asset Library / 13 — Sound Effects and Ambience / Wildlife / zombie_growl_sardin_2112.mp3` | [1_SXZUWlLI59LfywJ9cgpArW0LWl76q39](https://drive.google.com/open?id=1_SXZUWlLI59LfywJ9cgpArW0LWl76q39) | [Joseph Sardin](https://bigsoundbank.com/sound-s2112.html), CC0-1.0 | 22,299 / 28,469 |
| `wild_bird_takeoff_1` | `Veyrmarch Master Asset Library / 13 — Sound Effects and Ambience / Wildlife / pigeon_takeoff_sardin_0840.mp3` | [1_F8jtQsL22ip3kkH647NoX1IadVM9rJT](https://drive.google.com/open?id=1_F8jtQsL22ip3kkH647NoX1IadVM9rJT) | [Joseph Sardin](https://bigsoundbank.com/sound-s0840.html), CC0-1.0 | 17,620 / 22,992 |

**Total: 553,905 bytes** across 18 delivery files (48 kHz mono; 128 kbps Opus / 160 kbps AAC-LC targets). Both formats use the same processed PCM: 70 Hz high-pass, silence trim, short fades and gain toward the median loudest 50 ms of the shipped wolf takes (−7.00 dBFS), subject to a −2 dBFS source-PCM peak cap. Per-file source hashes, gain and decoded level measurements are in `tools/audio02/creature.lock.json`. No source audio is committed.

## Browser verification

With Vite dev running, use `node scripts/creature-audio.mjs --url http://127.0.0.1:5173/ --out creature-audio-out` from `web/`. Low-quality Chromium exercised each family through the live game's typed effects hook, including positional playback and centered bird playback. It checked no title fetches, first-use synth, one fetch per take, unmapped and out-of-range suppression, shared wolf idle cooldown, and duplicate positional death suppression. No page or console errors were reported. Chromium selected Opus; AAC was checked by offline decoding and the catalogue test, not by the browser. This is direct bus evidence, not live gameplay producer evidence.

## Human ear-checks owed

- Check wolf howl length and aggro timing, and whether its pitch variation fits both wolf types.
- Check that the pig grunt reads as boar, the rat calls fit the game's mouse, and the deer call fits the encounter and setting.
- Check zombie aggro versus attack distinction and bird takeoff placement against existing place and weather audio.
- Check positional gain, timing, and balance against player combat; check nearby packs for overlap, repetition and listening fatigue despite the idle cooldown.
- Listen on headphones and phone speakers, including the first-trigger synth transition. Browser decoder and routing evidence does not establish audibility, balance or fit.
