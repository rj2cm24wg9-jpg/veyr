# Recorded sound effects and ambience

Generated with ElevenLabs Sound Effects v2 on 2026-12-06 (rights: `RIGHTS_ELEVENLABS_SFX.md`). Code: `web/src/audio/samples.ts` loads them after the first gesture; `web/src/game/engine/audio.ts` plays a recorded take when it is loaded and falls back to the synthesised cue when it is not, so nothing is ever silent or waits on the network. Each play varies pitch slightly and never repeats the same take twice running.

| Cue | Files | Prompt | Notes |
| --- | --- | --- | --- |
| `swing(light)` | `sfx/swing_l_1..2` | Fast light sword whoosh swishing through the air, close-mic | |
| `swing(heavy)` | `sfx/swing_h_1..2` | Heavy greatsword swing, deep powerful whoosh through the air | |
| `hit(light)` | `sfx/hit_l_1..3` | Steel sword slashing into a leather-armoured body, crisp metallic impact (1); Sword slash hitting a body, crisp fleshy impact with leather thwack (2, 3) | synth sub-thump layered under |
| `hit(heavy)` | `sfx/hit_h_1..2` | Heavy mace blow smashing into armour, deep crunching impact | synth sub-thump layered under |
| `hurt` | `sfx/hurt_1..2` | Man grunting in pain after being hit, short sharp grunt, close-mic | |
| `block` | `sfx/block_1` | Sword striking a wooden shield with an iron rim, solid thunk and short metal ring | second take was near-silent and dropped |
| `parry` | `sfx/parry_1..2` | Two steel swords clashing in a parry, bright metallic ring that sings out | |
| `crit` | `sfx/crit_1..2` | Brutal critical sword strike, sharp metallic shing and heavy slicing crunch | |
| `dodge` | `sfx/dodge_1..2` | Quick combat roll on dirt, cloth rustle and light chainmail jingle | |
| `death` | `sfx/death_1..2` | Dark ominous low boom followed by a slow distant funeral bell toll fading out | |
| `pickup` | `sfx/pickup_1..2` | Picking up a small pouch of gold coins, short bright coin jingle | |
| `reward` | `sfx/reward_1..2` | Fantasy treasure reward chime, ascending magical harp and bell shimmer | |
| `quest` | `sfx/quest_1..2` | Short medieval brass horn call, two rising notes, quest accepted | |
| `gate` | `sfx/gate_1..2` | Massive iron portcullis grinding open with heavy chains rattling | synth bell layered under |
| `craft` | `sfx/craft_1..2` | Blacksmith hammer striking an anvil three times, ringing metal | |
| `gather(wood)` | `sfx/chop_1..2` | Axe chopping into a log, single solid wooden chop | |
| `gather(ore etc.)` | `sfx/mine_1..2` | Pickaxe striking rock, sharp stone crack with falling pebbles | |
| `gather(fibre)` | `sfx/fibre_1..2` | Pulling up a handful of grass and plant stems, tearing rustle | |
| `ember` | `sfx/ember_1..2` | Magical fire igniting with a rising whoosh and crackling burst | |
| `growl` | `sfx/growl_1..2` | Wolf snarling, low menacing growl | |
| `thud` | `sfx/thud_1..2` | Heavy body collapsing onto a stone floor, deep thud | |
| `ui` | `sfx/ui_1` | Soft wooden button click, short and subtle | |
| `step(surface)` | `sfx/step_<grass,dirt,stone,wood>_1..2` | One single footstep, leather boot on soft grass / dry dirt path / a stone floor / wooden floorboards | |
| wind bed | `amb/amb_wind` | Cold wind blowing across open moorland, steady soft gusts (12 s loop) | follows the old gust maths; synth wind kept at a quarter for movement |
| rain bed | `amb/amb_rain` | Steady heavy rainfall on grass and stone (12 s loop) | the Keep and Finlay's storm; synth thunder kept |
| forest bed | `amb/amb_forest` | Daytime forest ambience, songbirds and gently rustling leaves (15 s loop) | by day, scaled by forest density; replaces synth birdsong. Darkened above 3.5 kHz, notched at 5.2 kHz and peak-compressed before the ambience bus, and swelled in and out over ~40-70 s so the birds are never constant |
| night bed | `amb/amb_night` | Night countryside ambience, crickets chirping, calm (12 s loop) | by night; replaces synth crickets |
| crypt bed | `amb/amb_crypt` | Dark crypt ambience, low eerie drone with distant water drips (15 s loop) | the Waste, the Citadel, the Grave King and the Kennel |
| water bed | `amb/amb_water` | Gentle stream flowing over rocks, close (10 s loop) | near water |

## CC0 takes (AUDIO-01, 2026-12-07)

These cues also have CC0 takes from OpenGameArt in the same pool: `step_<surface>_3..5`, `chop_3..5`, `mine_3..5`, `hit_l_4..5`, `hit_h_3..4`, `block_2..3` and `ui_2..3`. The new `deny` cue (`deny_1..2`) plays when the game refuses an action. Before this batch those refusals played `block`, the shield sound. Sources, licences and modifications for each file are in `AUDIO_ASSET_CREDITS.md` in the repository root. Takes are picked at random, never the same take twice running (`pickTake` in `samples.ts`).

Cues not listed (bell, clack, squeak, yelp, shriek, charge, beam, burn, music box, the forge hammer, far-off owls and wolves) stay synthesised.

## Mix notes

- Takes of one cue are matched in loudness when they load (loudest-50 ms RMS, to their geometric mean, at most +-6 dB), so repeats never jump in level.
- The ambience bus ducks by up to 40 % while fighting (music intensity), so blows read clearly.
- The mix bus high shelf is +1 dB at 6.5 kHz (was +2.5), which made birdsong and bright effects shrill on small speakers.
