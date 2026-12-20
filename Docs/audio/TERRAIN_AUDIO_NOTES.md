# Terrain mining and Lanternvein cave audio

Base: `origin/main` at `cb866a3fe6b39af73717a909012827a72ee5b993`; branch `devin-b4-terrain-mining-sfx`. No paid tools, generation, or external service changes.

## Drive and rights

Verified via Drive metadata and folder listings (no sign-in redirect). The Master Asset Library (`1qHk95WAQQpxIRU10U34tHECygbMZhzpe`) contains `START_HERE_FOR_CLAUDE.md` (`1gqlnW42K8MGfqUFRbck2IyVUQ1Px2j11`), `VEYRMARCH_MASTER_ASSET_CATALOG.csv` (`1Cvgry6wcC7ROW-NGa-PTvqMcepx46cVj`), folder 12 Music and Soundtracks (`17nF1YMV3RNsgTJo0qjnzhblyOtA1GddH`) and folder 18 Ready for Claude Integration (`1TvWlJyZGfxyC13mCFuLyz2vD_3sAPLsk`). Meshy stuff (`1urlWF-UcIq6prLWEuNBs_ObmN4eL73vB`) listed Character Skins (`1DKpjAv4iAYfpPJ_xHULasVF4OkXIF4fr`) and Veyrmarch Free Assets (`1wwl_xfby3VnQAZY7wp66xZ2WYXrUUtdW`).

Folder `13 - Sound Effects and Ambience` (`18m0wSryv38Q02PfzbIsMndwv1xyI9ivC`) contains `catalog-B.csv` (`1fkIeDVK5fvQLVmW7qrjXGLRvAoSlvN1C`) and `catalog-B-round2.csv` (`1905zXQd1JEJCPI2u7jE9YRpInzWn0L60`). Folder 18 also lists `FIRST-PICK-SFX-B.md` (`18j-7TdcoKzQZSYYkDYUa4OZsuL7reuYF`) and `SESSION-B-START-HERE-SECTION.md` (`1ht_hjsfJmdDyTLd7ZZDtUURNfSWaUKEw`).

All six source bytes came directly from Drive. Paths below are relative to Master Asset Library / `13 - Sound Effects and Ambience`. Licence and attribution verified on each linked publisher page on 2026-12-20. OpenGameArt lists CC0 in its licence field; BigSoundBank's per-recording terms state the recording is released under CC0.

| Cue | Relative Drive path | Drive file ID | Publisher and verified licence | New Opus + AAC bytes |
| --- | --- | --- | --- | ---: |
| Soil | `Weather and Environment/digging_shovel_loop_sardin_1305.mp3` | `1t74UD9ufRccp4jsDTarnnzw3HbMvU7oV` | [Joseph Sardin, CC0](https://bigsoundbank.com/dig-shovel-s1305.html) | 6,539 + 10,037 |
| Stone | `Gathering Crafting Building/stones_mining_rubberduck_sfx100v2_stones_02.ogg` | `1KHYxvgj9NF19SY04feEZrp9LmxQY95gG` | [rubberduck, CC0](https://opengameart.org/content/100-cc0-sfx-2) | 11,538 + 8,833 |
| Ore | `Gathering Crafting Building/rock_break_mining_rubberduck_bfh1_rock_breaking_01.ogg` | `17y77uLFqAv1ybHpOBCAjzcvgqXxKe2gU` | [rubberduck, CC0](https://opengameart.org/content/75-cc0-breaking-falling-hit-sfx) | 14,152 + 12,425 |
| Rubble | `Gathering Crafting Building/rock_fall_crumble_rubberduck_bfh1_rock_falling_07.ogg` | `1mT7gQl9rAu8hKuagmOIZjST59ou7wrZP` | [rubberduck, CC0](https://opengameart.org/content/75-cc0-breaking-falling-hit-sfx) | 7,507 + 6,616 |
| Drips | `Weather and Environment/cave_dripping_water_loop_independentnu.flac` | `1Jo_XfgWzwuJvnLy2w8Y_wCPCqCnSXwsc` | [Independent.nu, CC0](https://opengameart.org/content/dripping-water-loop) | 309,778 + 408,492 |
| Deep | `Weather and Environment/cave_ambience_loop_sardin_2136.mp3` | `17lOq8D9pxACykI7NM1BAwDymBLarMlER` | [Joseph Sardin, CC0](https://bigsoundbank.com/cave-2-s2136.html) | 1,244,553 + 1,460,830 |

**3,501,300 bytes** across 12 delivery files. Source files are not tracked. No licence mismatch among the selected files. Alternate catalogued assets were not transcoded or imported. No new ElevenLabs, Sonniss, or Mixkit material. Existing baseline recordings are untouched; this is not a clearance for delivery of the legacy recordings.

## Integration contract

`Audio.terrain(event)` in `web/src/game/engine/audio.ts` consumes `TerrainAudioEvent` from `web/src/audio/terrain.ts`:

- `{type: "impact", material: "soil" | "stone" | "ore", tier, at, item?}` once on accepted local contact, not when a swing is queued or denied. Use the equipped tier for seams. Tier 0 is the untiered/unknown voice. A higher tier drops pitch and raises level; item accents follow the existing gather voice.
- `{type: "rubble" | "collapse", at}` on confirmed material depletion or a collapse notification. A collapse uses slower rubble with a synthetic low thump. `at` carries a world position and may carry a stable `eventId` to suppress replay.
- Existing producers in `Game.ts` are seam contact/depletion, successful gathered mineral nodes, legacy ore walls, and the mine-scoped `ZoneEnv.hurt` callback. The current mine zone uses that callback only for the deep roof collapse. Existing replicated node events have no tool tier and use tier 0. Chunk excavation/soil has no producer on this base: the new W02 code should call the typed interface at the actual accepted contact/collapse boundary. No chunk files were changed.
- Mine ambience takes the existing `zone` and `region` scene values. Mouth: drips; galleries: drips plus low resonance; lake: strongest drips; deep/hollow: strongest resonance. No new cave requests outside Lanternvein. Layers use the existing Samples loop player and ambience bus, including combat ducking.

## Processing and seam evidence

FFmpeg via `tools/audio02/process.sh`: 48 kHz, Opus 128 kbps and AAC-LC 160 kbps, peak target -1 dBFS with codec overshoot correction. Shovel take cut at 1.16–1.48 s. Cave beds measure about -29.4 to -30.1 LUFS; playback levels are selected by depth. Drips have 8 ms edge fades; deep retains the source edge.

Decoded maximum stereo last-to-first sample step, versus the largest adjacent sample step in the first or last 10 ms (full scale = 1):

| Bed/format | Seam | Nearby maximum |
| --- | ---: | ---: |
| Drips Opus | 0.0003373 | 0.0045002 |
| Drips AAC | 0.0002088 | 0.0038099 |
| Deep Opus | 0.0122894 | 0.0365886 |
| Deep AAC | 0.0041146 | 0.0382500 |

These measurements do not establish audibility. Charlie's in-game ear-check is still owed for cue balance, the loop seams, and collapse weight.

## Verification and release hold

In the low-tier Chromium game, `web/scripts/terrain-audio.mjs` recorded copper impacts with Stone Pick (rate 1.01) and Iron Pick (0.92), rubble on copper depletion, a distinct stone impact, and the deep roof collapse (0.69). The mine mouth loaded only drips (gain 0.18); the deep section loaded both beds (gains 0.12 and 0.42). Both requests used Opus; AAC delivery and loop seams were checked separately, not played in the browser. No page or console errors. Soil is covered by the cue tests, not by an in-game producer.

Typecheck, 1,922 tests, seed regeneration (no diff), the asset gate (424 registered files, 0 failures), build, and bundle checks passed.

This is branch-only work, not a release. A production build from this base still contains 122 pre-existing ElevenLabs delivery encodings (102 SFX, 12 ambience, and 8 music encodings); do not deploy it pending rights confirmation or a delivery gate. The soundtrack worktree is separate.
