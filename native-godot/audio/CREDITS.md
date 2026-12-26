# Sound credits for the native game

Everything in this folder is made from the web game's sound by `tools/audio/build.mjs`. The credits and licences are
the web game's; they stay the record:

- Recorded effects and ambience: ElevenLabs Sound Effects (`Docs/audio/SFX_MANIFEST.md`,
  `Docs/audio/RIGHTS_ELEVENLABS_SFX.md`) and CC0 recordings by Fantozzi, Kenney, TinyWorlds, rubberduck,
  CaveboyTup and WuxiaScrub (`AUDIO_ASSET_CREDITS.md`).
- Recorded music: ElevenLabs (`Docs/audio/AUDIO_MANIFEST.md`, `Docs/audio/RIGHTS_ELEVENLABS.md`) and three CC0
  pieces by cynicmusic (cynicmusic.com; `AUDIO_ASSET_CREDITS.md`).
- `synth/`, `themes/` and the noise loops: the game's own synthesised sound, rendered from its source.
- `free/`: recordings in the public domain, listed below.

The ElevenLabs recordings are held out of every package until the owner confirms their licence (`ASSETS.md`). A package plays
`free/` in their place, and two sounds of the game's own synthesiser (a new level, the hero's fall).

Changes made here: re-encoded to Ogg Vorbis; effects placed in the world mixed to mono; the forest bed passed
through the same filters the web game plays it through.

## The recordings in `free/`

All are CC0 1.0 (https://creativecommons.org/publicdomain/zero/1.0/), read on each publisher's own page on 2026-12-25. Changed
here: cut, tuned, laid over each other, set to the loudness of the sound they stand in for (`tools/audio/free.mjs`, which writes
this table and holds the checksum of every original).

| File | Made of | Licence |
| --- | --- | --- |
| `free/swing_l_1.ogg` | "RPG Sound Pack" (`swing.wav`) by artisticdude, https://opengameart.org/content/rpg-sound-pack | CC0 1.0 |
| `free/swing_l_2.ogg` | "RPG Sound Pack" (`swing3.wav`) by artisticdude, https://opengameart.org/content/rpg-sound-pack | CC0 1.0 |
| `free/swing_l_3.ogg` | "Whoosh #9" by Joseph Sardin, https://bigsoundbank.com/sound-s1802.html | CC0 1.0 |
| `free/swing_h_1.ogg` | "Whoosh #10" by Joseph Sardin, https://bigsoundbank.com/sound-s1798.html | CC0 1.0 |
| `free/swing_h_2.ogg` | "Whoosh #9" by Joseph Sardin, https://bigsoundbank.com/sound-s1802.html | CC0 1.0 |
| `free/swing_h_3.ogg` | "Battle Sound Effects" (`swish_4.wav`) by artisticdude, https://opengameart.org/content/battle-sound-effects | CC0 1.0 |
| `free/parry_1.ogg` | "20 Sword Sound Effects (Attacks and Clashes)" (`sword_clash.4.ogg`) by StarNinjas, https://opengameart.org/content/20-sword-sound-effects-attacks-and-clashes | CC0 1.0 |
| `free/parry_2.ogg` | "20 Sword Sound Effects (Attacks and Clashes)" (`sword_clash.8.ogg`) by StarNinjas, https://opengameart.org/content/20-sword-sound-effects-attacks-and-clashes | CC0 1.0 |
| `free/parry_3.ogg` | "20 Sword Sound Effects (Attacks and Clashes)" (`sword_clash.10.ogg`) by StarNinjas, https://opengameart.org/content/20-sword-sound-effects-attacks-and-clashes | CC0 1.0 |
| `free/crit_1.ogg` | "75 CC0 breaking / falling / hit SFX" (`bfh1_hit_12.ogg`) by rubberduck, https://opengameart.org/content/75-cc0-breaking-falling-hit-sfx; "75 CC0 breaking / falling / hit SFX" (`bfh1_metal_falling_02.ogg`) by rubberduck, https://opengameart.org/content/75-cc0-breaking-falling-hit-sfx | CC0 1.0 |
| `free/crit_2.ogg` | "75 CC0 breaking / falling / hit SFX" (`bfh1_hit_01.ogg`) by rubberduck, https://opengameart.org/content/75-cc0-breaking-falling-hit-sfx; "20 Sword Sound Effects (Attacks and Clashes)" (`sword_clash.10.ogg`) by StarNinjas, https://opengameart.org/content/20-sword-sound-effects-attacks-and-clashes | CC0 1.0 |
| `free/crit_3.ogg` | "Sword That Cuts" by Joseph Sardin, https://bigsoundbank.com/sound-s0127.html; "20 Sword Sound Effects (Attacks and Clashes)" (`sword_clash.4.ogg`) by StarNinjas, https://opengameart.org/content/20-sword-sound-effects-attacks-and-clashes | CC0 1.0 |
| `free/hurt_1.ogg` | "5 Hit Sounds + Dying" (`hit1.ogg`) by TinyWorlds, https://opengameart.org/content/5-hit-sounds-dying | CC0 1.0 |
| `free/hurt_2.ogg` | "5 Hit Sounds + Dying" (`hit2.ogg`) by TinyWorlds, https://opengameart.org/content/5-hit-sounds-dying | CC0 1.0 |
| `free/hurt_3.ogg` | "5 Hit Sounds + Dying" (`hit3.ogg`) by TinyWorlds, https://opengameart.org/content/5-hit-sounds-dying | CC0 1.0 |
| `free/dodge_1.ogg` | "Battle Sound Effects" (`swish_4.wav`) by artisticdude, https://opengameart.org/content/battle-sound-effects; "50 RPG sound effects" (`beltHandle2.ogg`) by Kenney, https://opengameart.org/content/50-rpg-sound-effects; "80 CC0 RPG SFX" (`chain_01.ogg`) by rubberduck, https://opengameart.org/content/80-cc0-rpg-sfx | CC0 1.0 |
| `free/dodge_2.ogg` | "Whoosh #10" by Joseph Sardin, https://bigsoundbank.com/sound-s1798.html; "50 RPG sound effects" (`clothBelt.ogg`) by Kenney, https://opengameart.org/content/50-rpg-sound-effects; "80 CC0 RPG SFX" (`chain_02.ogg`) by rubberduck, https://opengameart.org/content/80-cc0-rpg-sfx | CC0 1.0 |
| `free/dodge_3.ogg` | "Whoosh #9" by Joseph Sardin, https://bigsoundbank.com/sound-s1802.html; "50 RPG sound effects" (`clothBelt2.ogg`) by Kenney, https://opengameart.org/content/50-rpg-sound-effects; "80 CC0 RPG SFX" (`chain_01.ogg`) by rubberduck, https://opengameart.org/content/80-cc0-rpg-sfx | CC0 1.0 |
| `free/thud_1.ogg` | "75 CC0 breaking / falling / hit SFX" (`bfh1_metal_falling_02.ogg`) by rubberduck, https://opengameart.org/content/75-cc0-breaking-falling-hit-sfx | CC0 1.0 |
| `free/thud_2.ogg` | "75 CC0 breaking / falling / hit SFX" (`bfh1_metal_falling_01.ogg`) by rubberduck, https://opengameart.org/content/75-cc0-breaking-falling-hit-sfx | CC0 1.0 |
| `free/thud_3.ogg` | "75 CC0 breaking / falling / hit SFX" (`bfh1_falling_05.ogg`) by rubberduck, https://opengameart.org/content/75-cc0-breaking-falling-hit-sfx | CC0 1.0 |
| `free/ember_1.ogg` | "80 CC0 RPG SFX" (`spell_fire_06.ogg`) by rubberduck, https://opengameart.org/content/80-cc0-rpg-sfx | CC0 1.0 |
| `free/ember_2.ogg` | "80 CC0 RPG SFX" (`spell_fire_04.ogg`) by rubberduck, https://opengameart.org/content/80-cc0-rpg-sfx | CC0 1.0 |
| `free/ember_3.ogg` | "80 CC0 RPG SFX" (`spell_fire_05.ogg`) by rubberduck, https://opengameart.org/content/80-cc0-rpg-sfx | CC0 1.0 |
| `free/fibre_1.ogg` | "Fantasy Weapons and Apparel SFX Library" (`arrow-grab-from-quiver-05.wav`) by Jan Schupke, https://opengameart.org/content/fantasy-weapons-and-apparel-sfx-library | CC0 1.0 |
| `free/fibre_2.ogg` | "Fantasy Weapons and Apparel SFX Library" (`arrow-grab-from-quiver-06.wav`) by Jan Schupke, https://opengameart.org/content/fantasy-weapons-and-apparel-sfx-library | CC0 1.0 |
| `free/fibre_3.ogg` | "Fantasy Weapons and Apparel SFX Library" (`arrow-grab-from-quiver-02.wav`) by Jan Schupke, https://opengameart.org/content/fantasy-weapons-and-apparel-sfx-library | CC0 1.0 |
| `free/pickup_1.ogg` | "RPG Sound Pack" (`coin2.wav`) by artisticdude, https://opengameart.org/content/rpg-sound-pack; "80 CC0 RPG SFX" (`item_coins_03.ogg`) by rubberduck, https://opengameart.org/content/80-cc0-rpg-sfx | CC0 1.0 |
| `free/pickup_2.ogg` | "80 CC0 RPG SFX" (`item_coins_03.ogg`) by rubberduck, https://opengameart.org/content/80-cc0-rpg-sfx | CC0 1.0 |
| `free/pickup_3.ogg` | "RPG Sound Pack" (`coin2.wav`) by artisticdude, https://opengameart.org/content/rpg-sound-pack | CC0 1.0 |
| `free/craft_1.ogg` | "100 CC0 metal and wood SFX" (`hammer_01.ogg`) by rubberduck, https://opengameart.org/content/100-cc0-metal-and-wood-sfx; "100 CC0 metal and wood SFX" (`hammer_02.ogg`) by rubberduck, https://opengameart.org/content/100-cc0-metal-and-wood-sfx; "100 CC0 metal and wood SFX" (`hammer_04.ogg`) by rubberduck, https://opengameart.org/content/100-cc0-metal-and-wood-sfx | CC0 1.0 |
| `free/craft_2.ogg` | "100 CC0 metal and wood SFX" (`hammer_02.ogg`) by rubberduck, https://opengameart.org/content/100-cc0-metal-and-wood-sfx; "100 CC0 metal and wood SFX" (`hammer_04.ogg`) by rubberduck, https://opengameart.org/content/100-cc0-metal-and-wood-sfx; "100 CC0 metal and wood SFX" (`hammer_01.ogg`) by rubberduck, https://opengameart.org/content/100-cc0-metal-and-wood-sfx | CC0 1.0 |
| `free/craft_3.ogg` | "100 CC0 metal and wood SFX" (`hammer_04.ogg`) by rubberduck, https://opengameart.org/content/100-cc0-metal-and-wood-sfx; "100 CC0 metal and wood SFX" (`hammer_01.ogg`) by rubberduck, https://opengameart.org/content/100-cc0-metal-and-wood-sfx; "100 CC0 metal and wood SFX" (`hammer_02.ogg`) by rubberduck, https://opengameart.org/content/100-cc0-metal-and-wood-sfx | CC0 1.0 |
| `free/quest_1.ogg` | "Horn #5" by Joseph Sardin, https://bigsoundbank.com/sound-s2524.html | CC0 1.0 |
| `free/quest_2.ogg` | "Horn #1" by Joseph Sardin, https://bigsoundbank.com/sound-s2520.html | CC0 1.0 |
| `free/gate_1.ogg` | "Grinding metal gate" by Joseph Sardin, https://bigsoundbank.com/sound-s0683.html; "Medium chain" by Joseph Sardin, https://bigsoundbank.com/sound-s0619.html | CC0 1.0 |
| `free/growl_1.ogg` | "Zombie #7" by Joseph Sardin, https://bigsoundbank.com/sound-s2112.html | CC0 1.0 |
| `free/growl_2.ogg` | "Zombie #6" by Joseph Sardin, https://bigsoundbank.com/sound-s2111.html | CC0 1.0 |
| `free/growl_3.ogg` | "Growling cat #3" by Joseph Sardin, https://bigsoundbank.com/sound-s1887.html | CC0 1.0 |
| `free/amb_wind.ogg` | "Strong Wind in a Village" by Joseph Sardin, https://bigsoundbank.com/sound-s0625.html | CC0 1.0 |
| `free/amb_forest.ogg` | "Forest" by Joseph Sardin, https://bigsoundbank.com/sound-s0100.html | CC0 1.0 |
| `free/amb_night.ogg` | "Field cricket" by Joseph Sardin, https://bigsoundbank.com/sound-s1020.html | CC0 1.0 |
| `free/amb_rain.ogg` | "Summer Rain on Terrace" by Joseph Sardin, https://bigsoundbank.com/sound-s1019.html | CC0 1.0 |
| `free/amb_water.ogg` | "Small Stream" by Joseph Sardin, https://bigsoundbank.com/sound-s0823.html | CC0 1.0 |
