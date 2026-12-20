# UI, gathering and crafting effects

Base: `origin/main` at `cb866a3fe6b39af73717a909012827a72ee5b993`. All new recordings are CC0 1.0 and cost £0. No ElevenLabs, Sonniss or Mixkit recordings were added. All existing audio files and fallback pools are preserved. Do not deploy this branch as-is: the base still includes uncleared legacy material, including ElevenLabs music.

## Gap audit and producers

| Existing call or gap | What this slice does |
| --- | --- |
| Generic UI has a mixed recorded/synth fallback; pickup and generic craft had only legacy recordings or synth. | Existing `ui()`, `pickup()`, and `craft()` prefer the new click, loot and successful craft takes, with their existing fallback preserved while loading. |
| Menu/inventory open and close, hover, equip, hotbar, shop, coins, quest acceptance/completion, progression, codex, and notifications lacked distinct dispatch to the audio engine. Generic deny already has CC0 takes. | Typed UI events are available; they are not wired in gameplay. Existing generic quest/reward/deny calls remain unchanged because they do not identify the originating action. |
| Wood has a mixed set of chops; tree fall was a pitched chop layered with thud. The fibre path is shared by resource gathering and carcass dressing. | Existing wood gather/spent calls prefer the new chop and falling wood recordings. Herbs and skinning have separate typed events; the ambiguous fibre path stays unchanged. Fishing is a future producer. Mining is out of scope. |
| Generic craft feedback has no station or stage; craft failures reach generic deny in some paths. | The typed contract has station-specific starts, shared completion and a refusal cue. No station gameplay wiring or recipe changes. |

## Audio contract

- `Audio.ui({ type })` is centered. Values: `click`, `hover`, `open`, `close`, `bag-open`, `bag-close`, `equip`, `hotbar`, `loot`, `coin`, `buy`, `sell`, `quest-accept`, `quest-complete`, `level-up`, `mark-earned`, `codex-discovery`, `error`, `notification`. Emit only on a real transition; hover is for deliberate hover/focus entry, not pointer movement. Use confirmed outcomes for loot, shop, quest and progression. Related actions share recordings (bag/menu, hover/hotbar, coin/buy/sell, level/mark); bag and sell play lower where useful.
- `Audio.gather({ type, at? })`: `wood-chop` at accepted contact, `tree-fall` on actual depletion, `herb-pick` or `fish-catch` on collection, `skin` when dressing is confirmed. This is an overload of the existing material call. A typed producer should replace, not echo, the corresponding old call.
- `Audio.craft({ station, type, at? })`: stations `workbench`, `forge`, `anvil`, `alchemy`, `tanning`, `cooking`; stages `start`, `success`, `fail`. Emit start only when work starts, success on committed output, fail once on rejection. Forge/anvil share an anvil strike; tanning and skinning share a leather handling recording. Success and refusal are shared across stations. Instant recipes may emit only their outcome.
- Optional `at` is the existing `{ pos: { x, y, z }, eventId?, vol? }` contract. Supply one stable ID per accepted replicated beat to deduplicate, not one ID for the whole action across stages. Producers own centered-event deduplication. Typed cues use synth fallbacks until decoded. No new dispatches in `Game.ts` or other gameplay/UI lanes.

## Sources and delivery

Drive-first audit: Veyrmarch Master Asset Library (`1qHk95WAQQpxIRU10U34tHECygbMZhzpe`), folders 12 and 13 and their catalogues. All chosen originals were downloaded from folder 13 and matched their publisher bytes. The publisher's CC0 statement was checked per source on 2026-12-20: SpritePilot's CC0 1.0 sound pack, Joseph Sardin's individual BigSoundBank sound pages, rubberduck's OpenGameArt pack, and [Kenney's OpenGameArt RPG page](https://opengameart.org/content/50-rpg-sound-effects) and archive licence. See `AUDIO_ASSET_CREDITS.md` and `tools/audio02/ui-gather-craft.lock.json` for per-file licence URLs, formats, source hashes, exact measured levels, clip windows and sizes. The source pack is shared with earlier work, but these recordings are not reused from the earlier combat, terrain, soundtrack or boss cue deliveries.

| Cue | Path under Veyrmarch Master Asset Library | Drive file ID | Creator (CC0 1.0) |
| --- | --- | --- | --- |
| `ui_click` | 13 — Sound Effects and Ambience / UI / click_spritepilot_click.wav | `1f_ioY-imqTrVtADvuyFSIJD_s8fojEpo` | SpritePilot |
| `ui_hover` | 13 — Sound Effects and Ambience / UI / tap_spritepilot_tap.wav | `1QJEVuQLyla_6Cu7dKdoDh7ZUKJjG4z8Z` | SpritePilot |
| `ui_open` | 13 — Sound Effects and Ambience / UI / menu_open_spritepilot_menu_open.wav | `1pdbAVBg6O5w3-Xgm1w0Qi7mQpw4AfUii` | SpritePilot |
| `ui_close` | 13 — Sound Effects and Ambience / UI / menu_close_spritepilot_menu_close.wav | `1kvSORLb9IKvYKAqYBfj-p0UOfph2CAbz` | SpritePilot |
| `ui_error` | 13 — Sound Effects and Ambience / UI / error_spritepilot_error.wav | `1O4IRMP85246-ICtAEC_MazwVCrKofXOb` | SpritePilot |
| `ui_notify` | 13 — Sound Effects and Ambience / UI / notification_spritepilot_notification.wav | `1vLvWQJX4Hk4eo4zsvrVcEqG5UcTN-jL_` | SpritePilot |
| `ui_trade` | 13 — Sound Effects and Ambience / Items Inventory / coin_bag_spritepilot_coin_bag.wav | `13RxiC7EG3Rm1v2C8xMwdl2jnNksriQIg` | SpritePilot |
| `ui_equip` | 13 — Sound Effects and Ambience / Items Inventory / item_equip_spritepilot_item_equip.wav | `1XD8c5lYWOlqvZWASEqLqFYUwf04ME1Mv` | SpritePilot |
| `ui_loot` | 13 — Sound Effects and Ambience / Items Inventory / gem_spritepilot_gem.wav | `1ai4gxFodcSLHsdX6J582N2T1Wexd2okH` | SpritePilot |
| `ui_quest` | 13 — Sound Effects and Ambience / Items Inventory / scroll_spritepilot_scroll.wav | `1yc25gsY2KBHLI5C9T8W9gKw7QezlfImk` | SpritePilot |
| `ui_quest_complete` | 13 — Sound Effects and Ambience / UI / quest_complete_spritepilot_quest_complete.wav | `1AQ7bF7QbKE4ieYfFYA569e7ZIYAhy3r1` | SpritePilot |
| `ui_level` | 13 — Sound Effects and Ambience / UI / level_up_spritepilot_level_up.wav | `1Sjv2s8w6ipZG21Qfdd2FfdOYFCZlqFhh` | SpritePilot |
| `ui_codex` | 13 — Sound Effects and Ambience / UI / page_turn_spritepilot_page_turn.wav | `1rrGHPbrbJveCIfNJ3tgo0t0OX3o3M5Ti` | SpritePilot |
| `gather_fish` | 13 — Sound Effects and Ambience / Weather and Environment / splash_spritepilot_splash.wav | `1LXxM2DMAbIroUSGVkNFrkvCRF5oBLu8B` | SpritePilot |
| `craft_cooking` | 13 — Sound Effects and Ambience / Weather and Environment / campfire_spritepilot_campfire.wav | `1eJOGSl8nRH3mFWhD2aPcVsx4JBjGg-wv` | SpritePilot |
| `craft_alchemy` | 13 — Sound Effects and Ambience / Items Inventory / potion_spritepilot_potion.wav | `1EyW2hkhINlGkC-EFT3fMjqXw6pAxzX40` | SpritePilot |
| `craft_success` | 13 — Sound Effects and Ambience / UI / confirm_spritepilot_confirm.wav | `1IE87yKfl-QF3gLdjvSDADuBqsX-j5v8N` | SpritePilot |
| `gather_chop` | 13 — Sound Effects and Ambience / Gathering Crafting Building / axe_on_wood_sardin_0536.mp3 | `1d86vq0-86IxdRmYv6a6-D1a0cxYlfR9s` | Joseph Sardin |
| `gather_herb` | 13 — Sound Effects and Ambience / Gathering Crafting Building / twigs_break_sardin_1300.mp3 | `1XRifkjQ8hebYiAewJCPqLOA3FKPvwSbw` | Joseph Sardin |
| `gather_fall` | 13 — Sound Effects and Ambience / Gathering Crafting Building / tree_wood_fall_rubberduck_wood_falling_06.ogg | `1znEXVSFEQzvPQNe8IQ-yZOGTSrbU4zrH` | rubberduck |
| `craft_workbench` | 13 — Sound Effects and Ambience / Gathering Crafting Building / hammer_nail_wood_sardin_0005.mp3 | `1jEsvqjGBYX3Abo42EQ77NlrXzd-9mJt2` | Joseph Sardin |
| `craft_forge` | 13 — Sound Effects and Ambience / Gathering Crafting Building / anvil_hammer_sardin_3590.mp3 | `1BcqVdSDv41r4mPgGHZolP-s7LyraOiON` | Joseph Sardin |
| `gather_skin` | 13 — Sound Effects and Ambience / Items Inventory / leather_bag_inventory_kenney_handlesmallleather2.ogg | `1u1hXVLTpBUsuniQIEOptBEaRuqAfgH2f` | Kenney |

23 pairs, **895,979 bytes**, 48 kHz mono Opus 128 kbps and AAC-LC 160 kbps. Entrants were gain-matched with a maximum 50 ms RMS reference of −18.77 dBFS (median of two shipped CC0 UI takes and a CC0 chop), cue offsets of −2 dB or −5 dB, and a −2 dBFS pre-encode peak ceiling. The clips for stations are short one-shots, not loops. No new file is eagerly fetched at unlock; even if a future menu emits both click and hover, their combined Opus payload is 8,231 bytes.

Charlie’s human ear-check remains owed for UI fatigue, wood/foliage and leather fit, station recognition, and cue balance. Browser bus evidence checks decoding and routing, not audibility or final mix.
