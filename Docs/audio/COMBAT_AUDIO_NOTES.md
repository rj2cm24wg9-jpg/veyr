# Combat sound effects

Base: `origin/main` at `cb866a3fe6b39af73717a909012827a72ee5b993`; branch `devin-b4-combat-sfx`. No new ElevenLabs-provenance asset, Sonniss, Mixkit, paid tool, or generated dialogue. Existing shipped audio is unchanged on disk. This is branch-only work: the legacy ElevenLabs delivery assets on this base are not cleared for a release by this change.

## Gap audit

- `Game.ts` dispatches light/heavy swings and impacts, guard/parry, dodge, crit, hurt and death. Baseline swing/parry/dodge/crit/hurt/death take pools were ElevenLabs-only; generic impacts and blocks already mixed legacy and CC0 takes. The new audio fills these existing events without changing gameplay dispatch or damage; baseline recordings and synths remain the immediate fallback.
- `play/mobs.ts` and boss code already call generic growl (legacy recording) and yelp/shriek (synth only); the new files voice those calls, not species-specific dialogue. Ember had a legacy recording; burn, charge and beam were synth only.
- Surface footsteps are already recorded and continue unchanged in combat. No new music or victory/defeat stinger here; the soundtrack branch is separate. Bow draw and arrow flight are not implemented in this slice. Bow release, confirmed arrow contact, metal-armour contact and low-health UI below are awaiting producers.
- Checked the open PR list and B1/B2/B3 branch diffs: `Game.ts` is shared by six such branches. No B1/B2/B3 paths were changed.

## Producer contract

`Audio.combat(event)` in `web/src/game/engine/audio.ts` uses `CombatAudioEvent` from `web/src/audio/combat.ts`. Existing call sites use their current methods unchanged. The four new catalogued cues below are **awaiting producer**; the browser contract checks exercise them directly, not through gameplay rules.

- `{ type: "bow-release", at }`: send at actual release, not nock or charge.
- `{ type: "bow-impact", at }`: send at confirmed arrow contact, not a miss or prediction.
- `{ type: "armour-impact", material: "plate" | "mail", at }`: send for a confirmed strike against the identified material; plate is pitched lower. A producer should choose this voice instead of a duplicate generic impact.
- `{ type: "low-health" }`: local-only UI cue; the producer owns the threshold and hysteresis and should send once on crossing into low health, never each frame.

`at` is the existing audio placement (`pos: { x, y, z }`, optional `eventId` for repeat suppression and `vol`), with a distinct ID for each sound. Each cue requests its recording once on demand; the first trigger plays an immediate fallback. Later triggers use the decoded take. Playback routes through the existing effects/spatial path; the ambience bus and its combat ducking are unchanged.

## Drive and licences

Drive-first inventory: vault `1qHk95WAQQpxIRU10U34tHECygbMZhzpe`; Folder 12 Music and Soundtracks `17nF1YMV3RNsgTJo0qjnzhblyOtA1GddH` (catalogues A/A round 2; no music used); Folder 13 Sound Effects and Ambience `18m0wSryv38Q02PfzbIsMndwv1xyI9ivC` (`catalog-B.csv`, `catalog-B-round2.csv`, existing-audio audit, Session B first pick); Folder 18 Ready for Claude Integration supplied the Session B first-pick reference. Exact paths below are relative to **Veyrmarch Master Asset Library / 13 - Sound Effects and Ambience**.

All 20 source bytes were downloaded directly from Drive and matched, file by file, to the WAV inside the publisher ZIP. Verified on 2026-12-20: SpritePilot expressly releases all 150 recordings under CC0 1.0; OpenGameArt's Battle Sound Effects lists CC0 as an available licence, elected here for artisticdude's `swish_2.wav`. Excluded the staged wolf-monster recording because its publisher URL returned HTTP 404.

| Cue | Exact relative Drive path | Drive file ID | Verified licence / publisher | Status |
|---|---|---|---|---|
| `swing` | `Combat / sword_swing_spritepilot_sword_swing.wav` | `1mNo1L6jTkYi8eVuc08avkoUvV6hbLD2d` | [CC0 1.0 – SpritePilot](https://spritepilot.com/free-game-assets/sound-effects) | Wired |
| `light_hit` | `Combat / dagger_stab_spritepilot_dagger_stab.wav` | `1bQP4Lz5ElaqmjXLRZgO4elz9niAwqeuk` | [CC0 1.0 – SpritePilot](https://spritepilot.com/free-game-assets/sound-effects) | Wired |
| `heavy_hit` | `Combat / hammer_smash_spritepilot_hammer_smash.wav` | `1dhuQC-swOI9UPnAQ44g_DKt4nocsIc0I` | [CC0 1.0 – SpritePilot](https://spritepilot.com/free-game-assets/sound-effects) | Wired |
| `block` | `Combat / shield_block_spritepilot_shield_block.wav` | `15ry_NNzccZooAbB8FgLioZcb8xwhlL3W` | [CC0 1.0 – SpritePilot](https://spritepilot.com/free-game-assets/sound-effects) | Wired |
| `parry` | `Combat / parry_spritepilot_parry.wav` | `1UshqdEScGmUJETDoQe43ECkyKRVjtZ7c` | [CC0 1.0 – SpritePilot](https://spritepilot.com/free-game-assets/sound-effects) | Wired |
| `dodge` | `Combat / weapon_swish_artisticdude_swish_2.wav` | `1SrCMEH5vbbDtHkaC4xeV5dsswzHS-4r8` | [CC0 1.0 – artisticdude](https://opengameart.org/content/battle-sound-effects) | Wired |
| `crit` | `Combat / sword_clash_spritepilot_sword_clash.wav` | `1f-waHZk2w-_5Hd0K-0dG3gWBYts9HKW_` | [CC0 1.0 – SpritePilot](https://spritepilot.com/free-game-assets/sound-effects) | Wired |
| `hurt` | `Combat / punch_spritepilot_punch.wav` | `1JSgx-7J-fdK5-YZ8u0XRIZuCpKniLHL1` | [CC0 1.0 – SpritePilot](https://spritepilot.com/free-game-assets/sound-effects) | Wired |
| `death` | `Combat / body_fall_spritepilot_body_fall.wav` | `1Fvcc0sAm1umN0fYD2bBh8Lr-cWDkoIAo` | [CC0 1.0 – SpritePilot](https://spritepilot.com/free-game-assets/sound-effects) | Wired |
| `growl` | `Creatures and Bosses / boss_roar_spritepilot_boss_roar.wav` | `1_XhaqKXjdj37lIp74TLSb_rmuv-X2Du5` | [CC0 1.0 – SpritePilot](https://spritepilot.com/free-game-assets/sound-effects) | Wired |
| `yelp` | `Creatures and Bosses / creature_squeak_spritepilot_creature_squeak.wav` | `1lxfTdjoIcM0McBjiSikIEcTrWKJLj6C9` | [CC0 1.0 – SpritePilot](https://spritepilot.com/free-game-assets/sound-effects) | Wired |
| `shriek` | `Creatures and Bosses / ghost_spritepilot_ghost.wav` | `1s9ivXvBQEstdkTeU2ieGEHfqNZMpPuQM` | [CC0 1.0 – SpritePilot](https://spritepilot.com/free-game-assets/sound-effects) | Wired |
| `ember` | `Magic / spell_cast_spritepilot_spell_cast.wav` | `1GxdeIkK25FM3KxExuRcZBwewVoJp4SEJ` | [CC0 1.0 – SpritePilot](https://spritepilot.com/free-game-assets/sound-effects) | Wired |
| `burn` | `Magic / fireball_spritepilot_fireball.wav` | `1OV6xIajQbh1-1qhvqWAnuUZoOIgb6RFv` | [CC0 1.0 – SpritePilot](https://spritepilot.com/free-game-assets/sound-effects) | Wired |
| `charge` | `Combat / magic_shield_spritepilot_magic_shield.wav` | `1tWUJkgCZc-Pqdm-nnuX8nzAX29SkULwg` | [CC0 1.0 – SpritePilot](https://spritepilot.com/free-game-assets/sound-effects) | Wired |
| `beam` | `Magic / lightning_spritepilot_lightning.wav` | `1uirdpBtG7Gx-a-ZrOrp2IM07szABOsvi` | [CC0 1.0 – SpritePilot](https://spritepilot.com/free-game-assets/sound-effects) | Wired |
| `bow_release` | `Combat / bow_shot_spritepilot_bow_shot.wav` | `1UenIKgf33nFHmrvkXvEKjZ6eADWd_58-` | [CC0 1.0 – SpritePilot](https://spritepilot.com/free-game-assets/sound-effects) | Awaiting producer |
| `bow_impact` | `Combat / arrow_hit_spritepilot_arrow_hit.wav` | `1PAPQKSJfIRJUkjq5_nFkQ5-k9SwufTMC` | [CC0 1.0 – SpritePilot](https://spritepilot.com/free-game-assets/sound-effects) | Awaiting producer |
| `armour_impact` | `Combat / armor_hit_spritepilot_armor_hit.wav` | `1rQ_lIcm2JViZMvjuMMC8XiA5ziM_Eia4` | [CC0 1.0 – SpritePilot](https://spritepilot.com/free-game-assets/sound-effects) | Awaiting producer |
| `low_health` | `UI / warning_spritepilot_warning.wav` | `1gZJ_ptS4Zbro5jH3UXMJIx52d_tbFey_` | [CC0 1.0 – SpritePilot](https://spritepilot.com/free-game-assets/sound-effects) | Awaiting producer |

FFmpeg delivered 48 kHz mono Opus 128 kbps and AAC-LC 160 kbps. Gain was matched by maximum 50 ms RMS (the same window used by Samples), against analogous existing sounds; previously synthetic cues used authored targets of −20 to −24 dBFS. Pre-encode peaks were capped at −2 dBFS by reducing gain. `tools/audio02/combat.lock.json` records the exact source SHA-256, gain and delivery sizes and RMS. Total new delivery: **846,861 bytes** in 40 files (no source WAVs).

Charlie’s ear-check remains owed for gain, timing, creature fit and listening fatigue. Browser routing and decoder checks do not establish audible balance.
