# ElevenLabs replacement: effects and ambience

Started from main `fd3d556`, then continued from `829c011`. The originals and their register rows stay in the repository. The sample loader and production build use the same delivery policy: the former stops requesting retired takes, and the latter removes both their encodings. Existing cue IDs, spatial routes, mix controls, and synthesised fallbacks are unchanged.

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
| UI | `ui_1` | `cc0_ui_click` + `ui_2–3`: [51 UI sound effects](https://opengameart.org/content/51-ui-sound-effects-buttons-switches-and-clicks), Kenney | CC0, three distinct takes |
| Light hit | `hit_l_1–3` | `cc0_hit_light` + `hit_l_4–5`: [100 CC0 SFX #2](https://opengameart.org/content/100-cc0-sfx-2) and [75 CC0 breaking / falling / hit SFX](https://opengameart.org/content/75-cc0-breaking-falling-hit-sfx), rubberduck | CC0, three distinct takes |
| Heavy hit | `hit_h_1–2` | `cc0_hit_heavy` + `hit_h_3–4`: same rubberduck packs, distinct takes | CC0, three distinct takes |
| Block | `block_1` | `cc0_block` + `block_2–3`: same rubberduck packs, distinct takes | CC0, three distinct takes |
| Light swing | `swing_l_1–2` | `wc_sw_blade_1–2`: [Whoosh #3](https://bigsoundbank.com/sound-s1795.html), [Whoosh #4](https://bigsoundbank.com/sound-s1796.html), Joseph Sardin | Staged CC0, same weapon-swing meaning |
| Heavy swing | `swing_h_1–2` | `wc_sw_weight_1–2`: [Whoosh #10](https://bigsoundbank.com/sound-s1798.html), [Whoosh #9](https://bigsoundbank.com/sound-s1802.html), Joseph Sardin | Staged CC0, same weapon-swing meaning |
| Rain | `amb_rain` | `cc0_rain`: [Summer Rain on Terrace](https://bigsoundbank.com/sound-s1019.html), Joseph Sardin | CC0, looped outdoor rainfall |
| Forest | `amb_forest` | `cc0_forest`: [Forest](https://bigsoundbank.com/sound-s0100.html), Joseph Sardin | CC0, looped outdoor forest |
| Crypt | `amb_crypt` | `cc0_crypt`: [Cave #1](https://bigsoundbank.com/sound-s2135.html), Joseph Sardin | CC0, looped cave drips and reverb |
| Water | `amb_water` | `cc0_stream`: [Small Stream](https://bigsoundbank.com/sound-s0823.html), Joseph Sardin | CC0, looped stream |
| Hurt | `hurt_1–2` | `cc0_hurt_1–2`: [`hit4.mp3`](https://opengameart.org/content/5-hit-sounds-dying), [`hit5.mp3`](https://opengameart.org/content/5-hit-sounds-dying) | Two CC0 takes |
| Parry | `parry_1–2` | `cc0_parry_1–2`: [`metal_hit_01.ogg`](https://opengameart.org/content/100-cc0-metal-and-wood-sfx), [`metal_hit_02.ogg`](https://opengameart.org/content/100-cc0-metal-and-wood-sfx) | Two CC0 takes |
| Crit | `crit_1–2` | `cc0_crit_1–2`: [`bfh1_hit_10.ogg`](https://opengameart.org/content/75-cc0-breaking-falling-hit-sfx), [`bfh1_hit_11.ogg`](https://opengameart.org/content/75-cc0-breaking-falling-hit-sfx) | Two CC0 takes |
| Dodge | `dodge_1–2` | `cc0_dodge_1–2`: [`swish_2.wav`](https://opengameart.org/content/battle-sound-effects), [`cloth4.ogg`](https://opengameart.org/content/50-rpg-sound-effects) | Two CC0 takes |
| Death | `death_1–2` | `cc0_death_1–2`: [`0135.mp3`](https://bigsoundbank.com/sound-s0135.html), [`0830.mp3`](https://bigsoundbank.com/sound-s0830.html) | Two CC0 takes |
| Growl | `growl_1–2` | `cc0_growl_1–2`: [`creature_monster_01.ogg`](https://opengameart.org/content/80-cc0-rpg-sfx), [`creature_monster_02.ogg`](https://opengameart.org/content/80-cc0-rpg-sfx) | Two CC0 takes |
| Thud | `thud_1–2` | `cc0_thud_1–2`: [`2452.mp3`](https://bigsoundbank.com/sound-s2452.html), [`2453.mp3`](https://bigsoundbank.com/sound-s2453.html) | Two CC0 takes |
| Pickup | `pickup_1–2` | `cc0_pickup_1–2`: [`handleCoins.ogg`](https://opengameart.org/content/50-rpg-sound-effects), [`handleCoins2.ogg`](https://opengameart.org/content/50-rpg-sound-effects) | Two CC0 takes |
| Reward | `reward_1–2` | `cc0_reward_1–2`: [`2087.mp3`](https://bigsoundbank.com/sound-s2087.html), [`2088.mp3`](https://bigsoundbank.com/sound-s2088.html) | Two CC0 takes |
| Quest | `quest_1–2` | `cc0_quest_1–2`: [`1687.mp3`](https://bigsoundbank.com/sound-s1687.html), [`1688.mp3`](https://bigsoundbank.com/sound-s1688.html) | Two CC0 takes |
| Gate | `gate_1–2` | `cc0_gate_1–2`: [`2355.mp3`](https://bigsoundbank.com/sound-s2355.html), [`2357.mp3`](https://bigsoundbank.com/sound-s2357.html) | Two CC0 takes |
| Craft | `craft_1–2` | `cc0_craft_1–2`: [`3589.mp3`](https://bigsoundbank.com/sound-s3589.html), [`3590.mp3`](https://bigsoundbank.com/sound-s3590.html) | Two CC0 takes |
| Fibre | `fibre_1–2` | `cc0_fibre_1–2`: [`1299.mp3`](https://bigsoundbank.com/sound-s1299.html), [`1300.mp3`](https://bigsoundbank.com/sound-s1300.html) | Two CC0 takes |
| Ember | `ember_1–2` | `cc0_ember_1–2`: [`spell_fire_02.ogg`](https://opengameart.org/content/80-cc0-rpg-sfx), [`spell_fire_04.ogg`](https://opengameart.org/content/80-cc0-rpg-sfx) | Two CC0 takes |

All publisher licences above were rechecked. Exact original filenames and attribution for the existing six pools are in [the credits](../../AUDIO_ASSET_CREDITS.md). The two staged 48 kHz mono beds are byte-identical to the weather catalogue; they are not new recordings. Publisher downloads match the local source hashes. Drive was **not verified**. Processing uses a 60 Hz high-pass, a 16 s excerpt starting at 4 s, a 650 ms overlap splice, gain matching and peak limiting, and a 5 ms edge taper. Both encodings are within 0.05 dB RMS per bed. See [the delivery lock](../../tools/audio02/elevenlabs-replacement.lock.json) for hashes, sizes and gains.

The four swings are byte-identical to the B4 weapon-combat deliveries and reuse the same stems. When integrating, preserve the specific weapon routes before the generic swing and reconcile duplicate credit/register entries. New UI and impact takes match the retained take pools using the loudest 50 ms; new ambience matches the outgoing bed RMS using a 500 ms cosine splice. The lock records offsets, gains, processing and all source/delivery hashes. The staged SpritePilot rain and forest were not used because the publisher licence could not be re-verified; the Sardin recordings are independent substitutes.

The final SFX batch decodes to 48 kHz mono, trims source windows to the audible action, applies 5 ms edge tapers, and matches the outgoing pool's median loudest-50 ms level up to a -2 dBFS pre-encode peak cap. The two variations remain distinct and the engine still trims take-to-take level. The second gate and craft takes, first quest and dodge takes, and second fibre take use recordings also present in the typed B4 catalogues for the same gate/forge/quest/dodge/gather meanings. On integration, let typed cues replace generic playback rather than playing both.

After a production build, run `cd web && node --experimental-strip-types scripts/report-audio-delivery.mjs` for the exact remaining list: **0 SFX, 0 ambience**, and 8 baseline music deliveries. All 114 original SFX and ambience encodings are absent from production, and the originals and rights notes remain in the repository.

The B4 soundtrack branch covers the old title/world, castle/region, war/combat and Grave King roles through its CC0/CC-BY scene cues, with synth fallback for unclaimed scenes. Its delivery-hold policy explicitly excludes all four old stems (eight encodings). Use its manifest, director and Vite hold policy together in integration; copying only the files would not reroute playback. It was not merged here. This branch is not a clean-audio release.

Charlie still needs to listen on headphones and phone speakers: four footstep surfaces and repetition, chop/mining transient and material distinction, wind level against the world mix, and night insect fit, volume and loop seams. Neither offline processing nor browser playback verifies those qualities.

For this continuation, also check UI click fatigue, swing weight and timing, light/heavy hit and block distinction, rain and stream masking, daytime forest balance, and cave drips and loop seams.

For the final SFX batch, check hurt vs enemy snarls, parry vs crit readability, cloth/swishes on dodge, death bell onset and tail, pickup vs quest/reward distinction, and gate, craft, fibre, ember, and body-fall balance.
