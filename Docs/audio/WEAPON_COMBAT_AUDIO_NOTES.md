# Weapon and combat hit variety

## Main audit

The game uses `fists`, `dagger`, `sword`, `axe`, `mace`, `spear`, `greatsword`, `pick`, `bow`, `staff` and off-hand `shield`. The generic swing call receives only whether it is heavy. The hit data has family and position, but the existing audio method receives only heavy; crit and block receive neither family nor target material. No current engine call receives weapon class, so no producer was rewired. `Game.ts`, gameplay, and all shipped audio are unchanged.

The separate combat slice already adds generic swing, hits, crit, guard, dodge, enemy and spell beats plus bow and armour. These takes do not reuse its exact recordings. Two artisticdude swishes are from the same publisher pack as that slice's dodge, but are different files. Bow release/impact and mining remain with their existing paths and earlier slices.

## Contract

`Audio.weaponHit({ weapon, type: "swing" | "hit" | "crit" | "block", heavy?, surface?, at? })`. Pass the actual item family, not its animation alias. Shield is supported for `block`; keep bows on their projectile path. Pick is supported for melee, not as a replacement for mining. The optional `at: { pos: { x, y, z }, eventId?, vol? }` uses the usual effects bus spatial culling and deduplication; omit it to center. Use one stable ID per replicated beat. A confirmed crit replaces the generic hit for the same contact; do not emit both. Emit on crossed animation swing markers or confirmed impact/block, not every frame.

| Family | Swing pool | Default flesh impact pool |
| --- | --- | --- |
| Sword | Blade | Blade |
| Greatsword | Weighted | Blade |
| Axe | Weighted | Axe |
| Mace | Weighted | Blunt |
| Dagger | Quick | Thrust |
| Spear | Quick | Thrust |
| Staff | Blade | Blunt |
| Fists | Quick | Fist |
| Pick (melee) | Weighted | Thrust |

Families sharing a pool have their own pitch and gain profiles. `wood` and `shield` share the wood contact pool; `metal` and `bone` have distinct pools. A block with no material defaults to wood for a shield, metal otherwise. Callers should describe the target/contact, not classify an entire creature as metal. Heavy lowers rate and adds gain; crit increases gain/rate rather than layering a second cue. The existing sampler equalizes sibling levels, chooses a random first take, and then excludes the previous take. When both successfully decode, each play alternates between two takes. Each playback varies gain by ±6% and speed by ±5% around its profile.

A pool is fetched and decoded only on first eligible use, outside the title load. Until decoding finishes (or if both takes fail), the corresponding existing generic cue plays through the same effects path. A pool with one decodable take can still play it. No additional effects or duck buses are introduced.

## Provenance

Drive folders 12 and 13 were consulted; all 22 selected originals came from folder 13. Publisher pages verified CC0 1.0 per recording on 2026-12-20. All Drive files matched their publisher files or archive members byte-for-byte. Artisticdude's pack also provides other licences; CC0 1.0 was selected. No original audio, paid sources, ElevenLabs, Sonniss, or Mixkit material was added. Unchanged baseline ElevenLabs material is not cleared for release.

| Delivery take | Exact Drive path | Drive file ID | Publisher / licence | Opus / AAC bytes |
| --- | --- | --- | --- | --- |
| `audio/sfx/wc_sw_blade_1` | `Veyrmarch Master Asset Library / 13 — Sound Effects and Ambience / Combat / weapon_swing_whoosh_sardin_1795.mp3` | [1aiw51-7O-phKVCHwMOeGshPpE0tRKM3I](https://drive.google.com/open?id=1aiw51-7O-phKVCHwMOeGshPpE0tRKM3I) | [Joseph Sardin](https://bigsoundbank.com/sound-s1795.html), CC0-1.0 | 14,604 / 22,241 |
| `audio/sfx/wc_sw_blade_2` | `Veyrmarch Master Asset Library / 13 — Sound Effects and Ambience / Combat / weapon_swing_whoosh_sardin_1796.mp3` | [129sCCgPBizKTgnW6vB0mbwMYOXE9vw-C](https://drive.google.com/open?id=129sCCgPBizKTgnW6vB0mbwMYOXE9vw-C) | [Joseph Sardin](https://bigsoundbank.com/sound-s1796.html), CC0-1.0 | 16,524 / 24,308 |
| `audio/sfx/wc_sw_weight_1` | `Veyrmarch Master Asset Library / 13 — Sound Effects and Ambience / Weather and Environment / weapon_swing_whoosh_sardin_1798.mp3` | [1t5wBIUOfy2ShTheUOXSSDU6L4fIj3aH5](https://drive.google.com/open?id=1t5wBIUOfy2ShTheUOXSSDU6L4fIj3aH5) | [Joseph Sardin](https://bigsoundbank.com/sound-s1798.html), CC0-1.0 | 8,062 / 11,671 |
| `audio/sfx/wc_sw_weight_2` | `Veyrmarch Master Asset Library / 13 — Sound Effects and Ambience / Weather and Environment / weapon_swing_whoosh_sardin_1802.mp3` | [1JCfrOLz1vCfSTAsDLJNwvTxi32TFfW9Q](https://drive.google.com/open?id=1JCfrOLz1vCfSTAsDLJNwvTxi32TFfW9Q) | [Joseph Sardin](https://bigsoundbank.com/sound-s1802.html), CC0-1.0 | 6,183 / 8,321 |
| `audio/sfx/wc_sw_quick_1` | `Veyrmarch Master Asset Library / 13 — Sound Effects and Ambience / Combat / weapon_swish_artisticdude_swish_3.wav` | [104VfikZyXdKy00NaECl2P-1T1QGL5lLw](https://drive.google.com/open?id=104VfikZyXdKy00NaECl2P-1T1QGL5lLw) | [artisticdude](https://opengameart.org/content/battle-sound-effects), CC0-1.0 | 9,816 / 12,109 |
| `audio/sfx/wc_sw_quick_2` | `Veyrmarch Master Asset Library / 13 — Sound Effects and Ambience / Combat / weapon_swish_artisticdude_swish_4.wav` | [1SrO-bEjDRujGkbwCwS6UsStn0w9GcHDT](https://drive.google.com/open?id=1SrO-bEjDRujGkbwCwS6UsStn0w9GcHDT) | [artisticdude](https://opengameart.org/content/battle-sound-effects), CC0-1.0 | 7,244 / 10,124 |
| `audio/sfx/wc_hit_blade_1` | `Veyrmarch Master Asset Library / 13 — Sound Effects and Ambience / Combat / sword_cut_flesh_sardin_0127.mp3` | [1YHU6NwjugFWJ2-Rgg5XOPXEHgvR1fCvd](https://drive.google.com/open?id=1YHU6NwjugFWJ2-Rgg5XOPXEHgvR1fCvd) | [Joseph Sardin](https://bigsoundbank.com/sound-s0127.html), CC0-1.0 | 16,081 / 17,697 |
| `audio/sfx/wc_hit_blade_2` | `Veyrmarch Master Asset Library / 13 — Sound Effects and Ambience / Combat / hit_death_hit5_hit1.mp3` | [1CsOWfjV62U1HenEh1pZKcemcOPQo16-e](https://drive.google.com/open?id=1CsOWfjV62U1HenEh1pZKcemcOPQo16-e) | [TinyWorlds](https://opengameart.org/content/5-hit-sounds-dying), CC0-1.0 | 8,241 / 11,031 |
| `audio/sfx/wc_hit_axe_1` | `Veyrmarch Master Asset Library / 13 — Sound Effects and Ambience / Combat / axe_hit_spritepilot_axe_hit.wav` | [1bqa57Rbgho4rXqfHNlUy_Q_2_BQLw9yS](https://drive.google.com/open?id=1bqa57Rbgho4rXqfHNlUy_Q_2_BQLw9yS) | [SpritePilot](https://spritepilot.com/free-game-assets/sound-effects), CC0-1.0 | 6,235 / 6,626 |
| `audio/sfx/wc_hit_axe_2` | `Veyrmarch Master Asset Library / 13 — Sound Effects and Ambience / Combat / hit_death_hit5_hit3.mp3` | [1EFvrpM8Tu_Pa8tdL3mY_x7ikRRaThBEB](https://drive.google.com/open?id=1EFvrpM8Tu_Pa8tdL3mY_x7ikRRaThBEB) | [TinyWorlds](https://opengameart.org/content/5-hit-sounds-dying), CC0-1.0 | 9,643 / 12,834 |
| `audio/sfx/wc_hit_thrust_1` | `Veyrmarch Master Asset Library / 13 — Sound Effects and Ambience / Combat / arrow_impact_target_sardin_0548.mp3` | [1-ijVPJVLkKDecVq7UYEdfr1NbvAn6r1b](https://drive.google.com/open?id=1-ijVPJVLkKDecVq7UYEdfr1NbvAn6r1b) | [Joseph Sardin](https://bigsoundbank.com/sound-s0548.html), CC0-1.0 | 11,250 / 2,800 |
| `audio/sfx/wc_hit_thrust_2` | `Veyrmarch Master Asset Library / 13 — Sound Effects and Ambience / Combat / hit_death_hit5_hit2.mp3` | [1ruiLOCfTF2wKZYajggn_u8FZJz4Uz0yH](https://drive.google.com/open?id=1ruiLOCfTF2wKZYajggn_u8FZJz4Uz0yH) | [TinyWorlds](https://opengameart.org/content/5-hit-sounds-dying), CC0-1.0 | 8,441 / 10,348 |
| `audio/sfx/wc_hit_blunt_1` | `Veyrmarch Master Asset Library / 13 — Sound Effects and Ambience / Combat / heavy_thud_spritepilot_heavy_thud.wav` | [1HXbDrdcWSTGSzBUjfco80WgH07CD0jdc](https://drive.google.com/open?id=1HXbDrdcWSTGSzBUjfco80WgH07CD0jdc) | [SpritePilot](https://spritepilot.com/free-game-assets/sound-effects), CC0-1.0 | 11,455 / 13,544 |
| `audio/sfx/wc_hit_blunt_2` | `Veyrmarch Master Asset Library / 13 — Sound Effects and Ambience / Weather and Environment / shovel_hit_hard_sardin_1084.mp3` | [1VDAsAh_CQHqQkS-6FC5_-r9g4XiSwteV](https://drive.google.com/open?id=1VDAsAh_CQHqQkS-6FC5_-r9g4XiSwteV) | [Joseph Sardin](https://bigsoundbank.com/sound-s1084.html), CC0-1.0 | 11,058 / 13,390 |
| `audio/sfx/wc_hit_fist_1` | `Veyrmarch Master Asset Library / 13 — Sound Effects and Ambience / Combat / kick_spritepilot_kick.wav` | [1nqazMWIMCEucIBL-_ro_cMKYSW-ygrCx](https://drive.google.com/open?id=1nqazMWIMCEucIBL-_ro_cMKYSW-ygrCx) | [SpritePilot](https://spritepilot.com/free-game-assets/sound-effects), CC0-1.0 | 5,614 / 5,575 |
| `audio/sfx/wc_hit_fist_2` | `Veyrmarch Master Asset Library / 13 — Sound Effects and Ambience / Combat / punch_combo_spritepilot_punch_combo.wav` | [1P1c_UmSlJOn0qBqRyHm8Bc4LGPCdXo5u](https://drive.google.com/open?id=1P1c_UmSlJOn0qBqRyHm8Bc4LGPCdXo5u) | [SpritePilot](https://spritepilot.com/free-game-assets/sound-effects), CC0-1.0 | 5,289 / 5,086 |
| `audio/sfx/wc_hit_wood_1` | `Veyrmarch Master Asset Library / 13 — Sound Effects and Ambience / Gathering Crafting Building / wood_hammer_blow_sardin_1588.mp3` | [1U7J2YiuS576nO5oNc_9ASn7W37ZQLkk0](https://drive.google.com/open?id=1U7J2YiuS576nO5oNc_9ASn7W37ZQLkk0) | [Joseph Sardin](https://bigsoundbank.com/sound-s1588.html), CC0-1.0 | 6,285 / 6,511 |
| `audio/sfx/wc_hit_wood_2` | `Veyrmarch Master Asset Library / 13 — Sound Effects and Ambience / Weather and Environment / chopping_board_sardin_2070.mp3` | [1g4SWVAlSokYHkBMtFIdMMGH6OMLYYNKA](https://drive.google.com/open?id=1g4SWVAlSokYHkBMtFIdMMGH6OMLYYNKA) | [Joseph Sardin](https://bigsoundbank.com/sound-s2070.html), CC0-1.0 | 7,258 / 6,137 |
| `audio/sfx/wc_hit_metal_1` | `Veyrmarch Master Asset Library / 13 — Sound Effects and Ambience / Gathering Crafting Building / axe_wedge_metal_sardin_0706.mp3` | [1iJddWVkkIzIqzFtmKpzX6UtwFvdyvypr](https://drive.google.com/open?id=1iJddWVkkIzIqzFtmKpzX6UtwFvdyvypr) | [Joseph Sardin](https://bigsoundbank.com/sound-s0706.html), CC0-1.0 | 12,112 / 8,860 |
| `audio/sfx/wc_hit_metal_2` | `Veyrmarch Master Asset Library / 13 — Sound Effects and Ambience / Combat / metal_impact_spritepilot_metal_impact.wav` | [1qYpR5h5-ztuMO5he-vAnU62-pU6dLJSN](https://drive.google.com/open?id=1qYpR5h5-ztuMO5he-vAnU62-pU6dLJSN) | [SpritePilot](https://spritepilot.com/free-game-assets/sound-effects), CC0-1.0 | 7,785 / 10,523 |
| `audio/sfx/wc_hit_bone_1` | `Veyrmarch Master Asset Library / 13 — Sound Effects and Ambience / Weather and Environment / bones_cracking_sardin_0596.mp3` | [1kqF0NhPbYzrwFivAOVA7724g3uSX6YI3](https://drive.google.com/open?id=1kqF0NhPbYzrwFivAOVA7724g3uSX6YI3) | [Joseph Sardin](https://bigsoundbank.com/sound-s0596.html), CC0-1.0 | 9,826 / 8,960 |
| `audio/sfx/wc_hit_bone_2` | `Veyrmarch Master Asset Library / 13 — Sound Effects and Ambience / Weather and Environment / bone_crack_sardin_1409.mp3` | [1yd-ghLEmp0OXZkpWtWxck_r35C8OHMN_](https://drive.google.com/open?id=1yd-ghLEmp0OXZkpWtWxck_r35C8OHMN_) | [Joseph Sardin](https://bigsoundbank.com/sound-s1409.html), CC0-1.0 | 22,665 / 18,204 |

**468,571 bytes across 44 files.** Processed once to 48 kHz mono with 5 ms attack and 25 ms tail fades, then encoded as Opus 128 kbps and AAC-LC 160 kbps targets. Gain matching targets the loudest 50 ms of shipped swing or hit cues (−6.50 dBFS and −4.44 dBFS), subject to a −2 dBFS input peak cap. Material transients can sit lower; both delivery formats and exact measurements are recorded in the lock. Punch combo contributes only its first contact; longer recordings supply one selected strike, never a sequence.

## Charlie’s ear-checks still owed

- Check light and heavy swings against actual animation markers, especially greatsword/axe/mace weight versus dagger and spear speed.
- Check sword, axe, puncture, blunt and fist contact clarity. Listen for obvious source foley (board/wedge/target) or inconsistent tails.
- Check wood shield, metal armour and bone separation and severity against nearby swings and crit feedback.
- Try repeated attacks, dual-target hits and remote positions; check that alternating two takes, speed and gain variation, and fallback-to-recording transitions do not draw attention.
- Check headphones and phone speakers against existing combat, ambience and soundtrack levels. Bus/decode verification is not a listening test.
