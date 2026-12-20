# Q04 / V01 audio foundation

Branch: `devin-b4-audio-soundtracks`
Base: `cb866a3fe6b39af73717a909012827a72ee5b993` (`origin/main`)

## Integration and rights

The existing streaming Director and Soundtrack still own cue selection, parking/resume and scene crossfades. Recorded cues use the music bus and the existing master and music controls. Combat intensity ducks ambience; recorded stingers additionally duck it. Normal exploration turns into a calm night cue or a threat cue in the Hunt, Mire and Wasteland. Title, cave, homestead, combat, generic boss, Grave King, victory and defeat have dedicated cues. Unmapped interiors use the synth themes; recorded audio is lazy-loaded after a gesture and only for selected cues. Stingers do not loop.

The build excludes the four previously shipped ElevenLabs-provenance music recordings pending Charlie's confirmation. Their files remain tracked, as do all existing SFX and ambience. No paid service or generation credits were used. FFmpeg was used on real tracks for decoding, editing, transcoding and measurements; Blender was unavailable and was not used.

### Legacy music replacement

The music replacement branch merges the soundtrack catalogue and hold policy without merging the separate SFX replacement branch. After building from `web`, run `node --experimental-strip-types scripts/report-music-delivery.mjs` to verify all eight held encodings are absent and every routed encoding is present and registered.

| Legacy track | Cleared replacement |
| --- | --- |
| Veyrmarch Chronicle (title, character menus, and world rotation) | Teller of the Tales (CC-BY 4.0) in menus; Lord of the Land (CC-BY 4.0) by day outdoors, with the cleared night and regional cues taking precedence |
| The Forgotten Kingdom (exploration) | Lord of the Land (CC-BY 4.0) and the exploration cues below |
| War of the Veyrmarch (combat) | RPG Battle Loop (CC0), with the existing CC0 Battle Theme A/B alternatives retained |
| The Grave King's Awakening (Grave King) | Agnus Dei X (CC-BY 4.0); other bosses use Boss Battle Music (CC0) |

Teller of the Tales is the full, uncut 212.38 s recording with a 2 s outro fade and a 6 s gap, not a hard loop. Both encodings measured −21.0 LUFS and −1.0 dBFS sample peak. At maximum manifest gain it is within 0.3 LU of Veyrmarch Chronicle at its old 0.5 gain. Source and delivery hashes are in the lock. Charlie still needs to check the title cue's opening, last note, gap and transitions to/from the world on headphones and phone speakers.

## Drive and source verification

Verified access by listing known items in the [Veyrmarch Master Asset Library](https://drive.google.com/drive/folders/1qHk95WAQQpxIRU10U34tHECygbMZhzpe), including [12 — Music and Soundtracks](https://drive.google.com/drive/folders/17nF1YMV3RNsgTJo0qjnzhblyOtA1GddH) and [FIRST-PICK-CUE-PACK-A.md](https://drive.google.com/open?id=1xbsig3LJAtN1nO8Vu7H1VWK9HDqEb6Mr); also checked [Meshy stuff](https://drive.google.com/drive/folders/1urlWF-UcIq6prLWEuNBs_ObmN4eL73vB). Used the vault copy if recoverable and identical to the publisher download by file hash or decoded PCM hash. For files above the connector's 10 MB read limit, used the publisher download. Uncommitted transcodes are staged locally outside the repository.

| Cue | Publisher licence evidence | Exact vault path and file ID | Source used and status |
| --- | --- | --- | --- |
| `main_menu` | [OGA-BY 3.0 CC0](https://opengameart.org/content/tragic-ambient-main-menu), 2026-12-20 | [`12 — Music and Soundtracks/01 Main Theme and Menu/ambientmain_0.ogg`](https://drive.google.com/open?id=1cN7qOIKE29qxlKFL8UTrZvd6o6t2TAHf) (`1cN7qOIKE29qxlKFL8UTrZvd6o6t2TAHf`) | blocked: source licence differs |
| `main_menu` (shipped instead) | [CC-BY 4.0](https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1400020), Kevin MacLeod, 2026-12-20 | [`12 — Music and Soundtracks/01 Main Theme and Menu/incompetech-Teller_of_the_Tales.mp3`](https://drive.google.com/open?id=12MVWqLFYddyUmOUz_LksKEDgYSEliY75) (`12MVWqLFYddyUmOUz_LksKEDgYSEliY75`) | Drive and publisher SHA-256 identical; 8,265,155 delivery bytes |
| `exploration_day` | [CC-BY 4.0](https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1400022), 2026-12-20 | [`12 — Music and Soundtracks/02 Exploration and Forest/incompetech-Lord_of_the_Land.mp3`](https://drive.google.com/open?id=1c3tX7iDR0-tNWd002Zw8bpZZr-AQjzwr) (`1c3tX7iDR0-tNWd002Zw8bpZZr-AQjzwr`) | Drive (SHA-256 identical); branch: 7,065,765 bytes |
| `forest_dark` | [OGA-BY 3.0 CC0](https://opengameart.org/content/creepy-forest-f), 2026-12-20 | [`12 — Music and Soundtracks/02 Exploration and Forest/forest.ogg`](https://drive.google.com/open?id=11N3NNdMRFeyv4GG-GKL0qdvZ6y1mIwaU) (`11N3NNdMRFeyv4GG-GKL0qdvZ6y1mIwaU`) | blocked: source licence differs |
| `mountain_peaks` | [CC-BY 4.0](https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1100346), 2026-12-20 | [`12 — Music and Soundtracks/03 Mountain and Adventure/incompetech-Skye_Cuillin.mp3`](https://drive.google.com/open?id=1CkXxJ_0O6h89RA9FFzhpnQerRJiSk36v) (`1CkXxJ_0O6h89RA9FFzhpnQerRJiSk36v`) | Drive (SHA-256 identical); staged, not committed |
| `cave_enter` | [CC0](https://opengameart.org/content/dark-cavern-ambient), 2026-12-20 | [`12 — Music and Soundtracks/04 Cave and Dungeon/dark_cavern_ambient_002.ogg`](https://drive.google.com/open?id=1umlKJbDV6IxRYWYEK0t00PSQLseAJPeB) (`1umlKJbDV6IxRYWYEK0t00PSQLseAJPeB`) | Drive (SHA-256 identical); branch: 4,294,029 bytes |
| `dungeon_deep` | [CC-BY 4.0](https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1300025), 2026-12-20 | [`12 — Music and Soundtracks/04 Cave and Dungeon/incompetech-The_Complex.mp3`](https://drive.google.com/open?id=1U_S-k99hwRVq2V-SKy9OZgXuQlX_NkUd) (`1U_S-k99hwRVq2V-SKy9OZgXuQlX_NkUd`) | original source URL (Drive tool size limit); staged, not committed |
| `night_calm` | [CC0](https://opengameart.org/content/nighttime-solitude), 2026-12-20 | [`12 — Music and Soundtracks/05 Night/Nighttime Solitude [CC0].mp3`](https://drive.google.com/open?id=1j_N_F5ztVyuFbEjqZQPYjuCzucrU4s-_) (`1j_N_F5ztVyuFbEjqZQPYjuCzucrU4s-_`) | Drive (SHA-256 identical); branch: 7,051,977 bytes |
| `night_threat` | [CC0](https://opengameart.org/content/night-prowler), 2026-12-20 | [`12 — Music and Soundtracks/05 Night/S31-Night Prowler.ogg`](https://drive.google.com/open?id=1T2MNnY6eW4XQHX_CNT1Hx2Kud0GKnBVi) (`1T2MNnY6eW4XQHX_CNT1Hx2Kud0GKnBVi`) | Drive (SHA-256 identical); branch: 6,587,614 bytes |
| `combat_start` | [CC0](https://opengameart.org/content/rpg-battle-loop), 2026-12-20 | [`12 — Music and Soundtracks/06 Combat/rbl_0.mp3`](https://drive.google.com/open?id=1_vvfiPlNsjd9q_eOXdQCyG0F-duvCQ26) (`1_vvfiPlNsjd9q_eOXdQCyG0F-duvCQ26`) | Drive (SHA-256 identical); branch: 2,281,216 bytes |
| `combat_large` | [CC-BY 4.0](https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1600003), 2026-12-20 | [`12 — Music and Soundtracks/06 Combat/incompetech-Clash_Defiant.mp3`](https://drive.google.com/open?id=1A912G_C_pewkVcCSIlreutHDfiu1yGZ4) (`1A912G_C_pewkVcCSIlreutHDfiu1yGZ4`) | original source URL (Drive tool size limit); staged, not committed |
| `boss_start` | [CC0](https://opengameart.org/content/boss-battle-music), 2026-12-20 | [`12 — Music and Soundtracks/07 Boss and Grave King/Juhani Junkala - Epic Boss Battle [Seamlessly Looping].wav`](https://drive.google.com/open?id=1jAcFjE0tzdDkYWjt6tYSp6CMnsHZ9jym) (`1jAcFjE0tzdDkYWjt6tYSp6CMnsHZ9jym`) | original source URL (Drive tool size limit); branch: 4,459,865 bytes |
| `boss_grave_king` | [CC-BY 4.0](https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1100679), 2026-12-20 | [`12 — Music and Soundtracks/07 Boss and Grave King/incompetech-Agnus_Dei_X.mp3`](https://drive.google.com/open?id=1e0sq8iapCpCjMPRwYpEZtDYhjuRsG_F7) (`1e0sq8iapCpCjMPRwYpEZtDYhjuRsG_F7`) | Drive (SHA-256 identical); branch: 3,232,932 bytes |
| `citadel_explore` | [CC0](https://opengameart.org/content/forgoten-tomb-ambience), 2026-12-20 | [`12 — Music and Soundtracks/08 Undead Wasteland and Dead Citadel/Forgoten_tombs_1.mp3`](https://drive.google.com/open?id=1bzPZ7W0cJPDuT5VYZ2FZFCPa4T-ct3Hy) (`1bzPZ7W0cJPDuT5VYZ2FZFCPa4T-ct3Hy`) | Drive (SHA-256 identical); staged, not committed |
| `wasteland_explore` | [CC-BY 4.0](https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1100885), 2026-12-20 | [`12 — Music and Soundtracks/08 Undead Wasteland and Dead Citadel/incompetech-Oppressive_Gloom.mp3`](https://drive.google.com/open?id=1h6qSvff0HRkR_UZELV0Sl-OKW9Bfs9ox) (`1h6qSvff0HRkR_UZELV0Sl-OKW9Bfs9ox`) | Drive (SHA-256 identical); staged, not committed |
| `homestead_build` | [CC0](https://opengameart.org/content/medieval-the-old-tower-inn), 2026-12-20 | [`12 — Music and Soundtracks/09 Building Crafting and Homestead/Loop_The_Old_Tower_Inn.wav`](https://drive.google.com/open?id=1M0GZUX7-VNNLwq_XxW0fGDzrBRKG97Az) (`1M0GZUX7-VNNLwq_XxW0fGDzrBRKG97Az`) | Drive (decoded PCM SHA-256 identical); branch: 1,918,909 bytes |
| `tavern` | [CC-BY 4.0](https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1100297), 2026-12-20 | [`12 — Music and Soundtracks/03 Mountain and Adventure/incompetech-Celtic_Impulse.mp3`](https://drive.google.com/open?id=1C8lXz13WBwaFDd-p_71eX0qQ8mtH93rw) (`1C8lXz13WBwaFDd-p_71eX0qQ8mtH93rw`) | Drive (SHA-256 identical); staged, not committed |
| `stealth` | [CC0](https://opengameart.org/content/stealth-music), 2026-12-20 | [`12 — Music and Soundtracks/04 Cave and Dungeon/Stealth in the Woods_0.mp3`](https://drive.google.com/open?id=1DkVi99FV40wWeqqAt0biQXngfurpjG4B) (`1DkVi99FV40wWeqqAt0biQXngfurpjG4B`) | Drive (SHA-256 identical); staged, not committed |
| `discovery` | [CC0](https://opengameart.org/content/mythica), 2026-12-20 | [`12 — Music and Soundtracks/10 Magical and Discovery/mythica.mp3`](https://drive.google.com/open?id=1s1V4io7wGrgaylqCuvc7qUmNQOj93b3Y) (`1s1V4io7wGrgaylqCuvc7qUmNQOj93b3Y`) | blocked: Drive and current publisher asset differ (312.06 s vs 314.79 s) |
| `victory_stinger` | [CC0](https://opengameart.org/content/victory-fanfare), 2026-12-20 | [`12 — Music and Soundtracks/10 Magical and Discovery/fanfare1.mp3`](https://drive.google.com/open?id=13bELr0oXlyM2XayX4hpFf7Hv79-1b1ya) (`13bELr0oXlyM2XayX4hpFf7Hv79-1b1ya`) | Drive (SHA-256 identical); branch: 222,421 bytes |
| `defeat_death` | [CC0](https://opengameart.org/content/game-over), 2026-12-20 | [`12 — Music and Soundtracks/10 Magical and Discovery/Game Over_1.ogg`](https://drive.google.com/open?id=1OO57ijL4rgTka3kpoMX2ToGUVjH8mhMD) (`1OO57ijL4rgTka3kpoMX2ToGUVjH8mhMD`) | Drive (SHA-256 identical); branch: 521,836 bytes |

Total new branch audio: **37,636,564 bytes** combined, in 20 delivery files. Track attribution and edits are recorded in [AUDIO_ASSET_CREDITS.md](../../AUDIO_ASSET_CREDITS.md) and processing and licence evidence in [the audio lock](../../tools/audio02/cc0-music.lock.json).

## Mix and loop checks

Used `tools/audio02/process.sh` to resample to 48 kHz stereo, peak-normalise with codec overshoot checks, and encode Opus at 128 kbps and AAC-LC at 160 kbps. Integrated loudness was measured with FFmpeg EBU R128 and matched using the existing playback-gain calculator against War of the Veyrmarch (−13.4 LUFS at a reference gain of 0.5); quieter clips remain below the target where the gain cap prevents matching. Through-composed tracks fade out and use the existing crossfade on scene changes; they do not hard-loop. Ogg/MP4 decoded sample boundaries were measured after discarding codec padding where applicable.

| Author loop | Opus seam / nearby 99.9th percentile step (dBFS) | AAC seam / nearby 99.9th percentile step (dBFS) |
| --- | ---: | ---: |
| Dark Cavern Ambient | −42.5 / −44.8 | −45.1 / −44.2 |
| RPG Battle Loop | −45.4 / −20.6 | −88.4 / −20.8 |
| Epic Boss Battle | −19.2 / −8.8 | −10.1 / −8.7 |
| The Old Tower Inn | −55.0 / −23.5 | −17.9 / −23.8 |
| Stealth Music (staged) | −60.4 / −22.4 | ≤−160 / −22.2 |

The Old Tower Inn was trimmed by about 13 ms at the head and 22 ms at the tail. Its AAC edge is still above the nearby sample-step reference, so that seam merits first listen. The sample measurement alone does not establish that any loop is click-free in a browser. Charlie's human ear-check of full tracks and loop boundaries is still owed. Next: confirm the mixed-licence forest source or choose an alternative recording, reconcile the Mythica source discrepancy before encoding, and review the mixes and seam measurements in-browser before expanding the cue pack.

## Browser evidence

The low-tier Chromium runs use `web/scripts/music.mjs` and `web/scripts/music-fight.mjs` against Vite preview. The scripts report the director state and sounding media; screenshots only document game state, not audible quality. Evidence is saved outside the branch under `/home/ubuntu/veyr-q04-browser/` and `/home/ubuntu/veyr-q04-fight/` with sibling `.log` files.

Both original Q04 runs exited successfully and reported no page errors. Screenshots: `music-title.png`, `music-world.png` and `music-settings.png` in the first directory; `music-combat.png`, `music-grave-king.png` and `music-defeat.png` in the second. Those runs predate the Teller of the Tales title route. Exploration resumed after a fight; the Grave King and Boe took different tracks, and the defeat cue interrupted the boss track and did not repeat. Victory was covered by the director test, not by a browser run.

The private findings Markdown was uploaded to the vault. The seven staged cue pairs remain outside the branch and are not in Drive: the connector can write Markdown but cannot upload binary encodings. They are available in `/home/ubuntu/Music/veyr-q04/transcodes/` for manual vault upload.
