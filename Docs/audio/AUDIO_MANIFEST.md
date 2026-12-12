# Audio manifest

The recorded soundtrack: what the four supplied pieces are, how they were examined, where each is used and why, and how to add more.

Code: `web/src/audio/manifest.ts` (data), `web/src/audio/director.ts` (which piece, when; no browser APIs), `web/src/audio/player.ts` (media elements on the game's existing `AudioContext`). The game's existing synthesised music (`web/src/game/engine/music.ts`) is unchanged and still scores every scene no recorded cue claims.

## How the pieces were examined

Nobody listened to them. The files were measured with `ffprobe`, `ffmpeg` (`ebur128`, `silencedetect`, `astats`) and a short numpy script (RMS envelope in 1 s windows, spectrum of the first and last 10 s, chroma correlation between head and tail). Every statement below about how a piece "begins" or "ends" is a reading of those numbers, not a musical judgement. The owner should confirm the choices by ear.

## Source assets

Supplied by the project owner in `Veyrmarch new.zip`, made with ElevenLabs. Kept byte-for-byte in `Docs/audio/source/` (outside `web/public`, so they are not shipped to players).

| File | SHA-256 | Format | Length |
|---|---|---|---|
| `Veyrmarch Chronicle.mp3` | `5a5eaef54a40ed423f3a6631687545ae6b54445952ae052dd04e134cc0063f4d` | MP3, stereo, 44.1 kHz, 192 kbps | 348.03 s (5:48) |
| `The Forgotten Kingdom.mp3` | `f8fb16f68cd040f5dc262045e4346880b9ef9378057cdc4f37fad4499eca3a12` | MP3, stereo, 44.1 kHz, 192 kbps | 155.04 s (2:35) |
| `War of the Veyrmarch.mp3` | `0ce3252e2dccdefe784d6a9f65e67d7cc4b3bd78f9f64ab84fae08b5d0606d63` | MP3, stereo, 44.1 kHz, 192 kbps | 180.04 s (3:00) |
| `The Grave King's Awakening.mp3` | `46194ee419d41123a2351d43361a6def4578d163c85869fa765aa0c4af822b9e` | MP3, stereo, 44.1 kHz, 192 kbps | 210.05 s (3:30) |

The last two were attached by the owner to the request of 2026-11-29 as `War of the Veyrmarch.mp3` and `The Grave King's Awakening.mp3`; the request calls them "War on Veyrmarch" and "The Grave King". The titles shown in the game are the file names.

### Rights

The eight delivery files are registered with `web_delivery_ok` = `confirmed` and `rights_evidence` = `Docs/audio/RIGHTS_ELEVENLABS.md`. That file records the owner's ElevenLabs Starter receipt (18 October to 18 November 2026), the owner's statement that both tracks were generated in that period, and the clauses of ElevenLabs' Music Terms that permit commercial use of Starter output in an Indie Game. It also lists what is the owner's word only and the conditions that come with the licence (no music streaming distribution, no music library, Indie Game revenue limits).

## Measurements

| | Veyrmarch Chronicle | The Forgotten Kingdom |
|---|---|---|
| Integrated loudness | -13.2 LUFS | -12.6 LUFS |
| Loudness range | 23.7 LU | 5.6 LU |
| True peak | -0.1 dBFS | -0.2 dBFS |
| Silence at the start | 0.99 s | 0.60 s |
| Ending | fades out by itself; digital silence from about 346.3 s | still near full level in the last quarter second; no fade, no tail |
| Head/tail chroma correlation | 0.66 | 0.91 |

### The two later pieces

Measured the same way (`ebur128`, `silencedetect`); nobody listened to them either.

| | War of the Veyrmarch | The Grave King's Awakening |
|---|---|---|
| Integrated loudness | -11.9 LUFS | -12.1 LUFS |
| Loudness range | 5.4 LU | 7.5 LU |
| True peak | -0.1 dBFS | -0.1 dBFS |
| Silence at the start | none found | 0.65 s |
| Ending | falls to silence by itself; below -50 dB from 179.4 s | falls to silence by itself; below -50 dB from 209.05 s |

Both are about 1 LU louder than the first two pieces and carry the same `gain` of 0.5; whether battle music should sit louder or quieter than the world music is for the owner's ears.

## Loop suitability

Neither piece is looped end to start.

- **Veyrmarch Chronicle** has a wide dynamic range, a silent second at the start and a composed fade at the end. It is a through-composed piece with a beginning and an end. Joining its end to its start would put a quiet fade against a silent lead-in: audible, and not what was written.
- **The Forgotten Kingdom** is steadier and its head and tail are harmonically close, but it starts from 0.6 s of silence and stops at full level without a tail. No measurement here shows that the last bar leads into the first, and a join cannot be checked without ears. A hard loop was therefore not made.

Instead each piece plays to its end, then there is a pause of silence (the world's own ambience carries on), then the next piece in the cue's list begins. The Forgotten Kingdom gets a 5 s fade-out applied by the player at its end because the recording stops abruptly; Veyrmarch Chronicle is left alone.

## Where each piece is used

| Cue | When | Playlist | Pause between pieces |
|---|---|---|---|
| `menu` | title screen and character creation | Veyrmarch Chronicle | 6 s |
| `grave_king` | the Grave King's fight, from his entrance until he falls or the player leaves (including death and menus) | The Grave King's Awakening, repeating | none |
| `combat` | fighting anywhere in the world, indoors or out, that is not a boss fight | War of the Veyrmarch, repeating | none |
| `world` | in the world, out of doors, no boss fight, no fighting (including bag, map, journal, shop, pause, talk, death) | The Forgotten Kingdom, then Veyrmarch Chronicle, repeating | 20 s |

- Veyrmarch Chronicle is the main theme: it opens the game on the menu and returns in the world rotation.
- The Forgotten Kingdom is exploration music: its narrow loudness range sits under play without swelling over it.
- War of the Veyrmarch is battle music. "Fighting" is the game's existing measure: at least one hostile creature within 24 m that is chasing, attacking or recovering (deer, horses and mice do not count).
- The Grave King's Awakening is the Grave King's alone. Cookie, Boe and Finlay keep their synthesised themes; the battle piece is not used for any boss.
- Dungeons (`indoor` zones) without a fight, the other three boss fights and the ending keep their existing synthesised themes. There is no recorded music for them, and none was invented.
- A piece that both cues share is not restarted when the scene moves between them: starting a game from the title lets Veyrmarch Chronicle play on, and returning to the title does the same.

## Behaviour

- **Autoplay.** Nothing is created, fetched or played until the first pointer, touch or key event. If the browser still refuses `play()`, the player waits for the next gesture and the piece keeps its place in the list.
- **One piece at a time.** Two pieces overlap only during a 2 s crossfade.
- **No restarts.** Changing zone or region, opening any menu, dying and waking do not change the cue. A cue change must hold for 1.5 s before it is acted on, so a door threshold does not flap.
- **Battle music.** It begins 1.5 s after fighting starts, crossfaded over 2 s, and is started once: more foes joining, menus and death do not restart it. It stays for 8 s after the last foe stops fighting, so a lull between two foes does not end it. Then the world piece (or, indoors, the synthesised theme) returns; a world piece carries on from where it was interrupted, and a second fight within 10 minutes takes the battle piece up from where it stopped.
- **The Grave King.** His piece takes the music at once when his entrance begins, with a 2 s crossfade if something was playing, and plays round without a pause for as long as the fight lasts. It is not restarted by his phase changes, by the player dying and waking inside the fight, or by a dropped connection that does not reload the page. When he falls, or the player leaves his hall, it fades over 0.6 s.
- **Multiplayer.** There is no music message between players. Each client chooses from the boss and creature state it already shares, so players in the same fight get the same piece within the settle and crossfade times above. Their playback positions are not aligned: a player who arrives late, or reloads the page, starts the piece from its beginning.
- **Phases.** The Grave King's piece does not change with his phases; it is one recording with no stems or markers to move between.
- **Boss fights and dungeons.** In a boss fight the recorded boss piece plays (the Grave King's own piece for him, Sinister Boss Appears! for every other boss); in a dungeon with no boss the synthesised theme takes over. The recorded piece fades out and is paused in place; coming back within 10 minutes resumes it from where it was; later than that, or within 10 s of its end, the next piece starts instead.
- **Volumes.** Music and effects have separate sliders (as before). Music now also has its own on/off switch. The recorded bus bypasses the reverb and compressor used for the synthesised sound. Delivery files carry -1.5 dB of headroom and each track has a `gain` in the manifest (0.5 for both).
- **Preferences** are in `localStorage` under the existing keys `veyrmarch.muted`, `veyrmarch.vol.music`, `veyrmarch.vol.sfx`, plus one new key beside them, `veyrmarch.muted.music`. No save format changed.
- **Loading and memory.** Pieces are streamed through `<audio>` elements made only when a piece is due, never decoded whole into memory. A file is requested only when its piece is first due. A paused piece is kept for resuming; a finished or failed one is released.
- **Hidden tab.** Playback pauses when the page is hidden and resumes when it returns.
- **Failure.** If a file cannot be loaded, that piece is skipped; if no piece in the cue can play, the synthesised theme sounds.
- **Offline.** The service worker does not keep audio (media requests are range requests, which it passes through). Offline, the synthesised music plays as it did before.

## Delivery files

In `web/public/audio/music/`. Transcoded from the MP3s with ffmpeg, `volume=-1.5dB`, nothing trimmed. The Opus files are in an Ogg container because the asset checker lists `.opus` and not `.webm`.

| File | Codec | Size |
|---|---|---|
| `veyrmarch-chronicle.opus` | Opus 96 kbps | 4.2 MB |
| `veyrmarch-chronicle.m4a` | AAC-LC 128 kbps | 5.4 MB |
| `the-forgotten-kingdom.opus` | Opus 96 kbps | 1.9 MB |
| `the-forgotten-kingdom.m4a` | AAC-LC 128 kbps | 2.4 MB |
| `war-of-the-veyrmarch.opus` | Opus 96 kbps | 2.0 MB |
| `war-of-the-veyrmarch.m4a` | AAC-LC 128 kbps | 2.8 MB |
| `the-grave-kings-awakening.opus` | Opus 96 kbps | 2.2 MB |
| `the-grave-kings-awakening.m4a` | AAC-LC 128 kbps | 3.2 MB |
| `cc0-battle-theme-a.opus` | Opus 128 kbps | 1.5 MB |
| `cc0-battle-theme-a.m4a` | AAC-LC 160 kbps | 1.9 MB |
| `cc0-battle-theme-b.opus` | Opus 128 kbps | 1.0 MB |
| `cc0-battle-theme-b.m4a` | AAC-LC 160 kbps | 1.3 MB |
| `cc0-sinister-boss-appears.opus` | Opus 128 kbps | 0.7 MB |
| `cc0-sinister-boss-appears.m4a` | AAC-LC 160 kbps | 0.9 MB |

The CC0 tracks (Battle Theme A, Battle Theme B for RPG, Sinister Boss Appears!, all by cynicmusic via OpenGameArt, CC0) were encoded as loop music at 128 kbps Opus / 160 kbps AAC with gains matched to War of the Veyrmarch (manifest gains 0.42, 0.54, 0.83). Their originals are not kept under `Docs/audio/source/`; the page URL, original file URL, SHA-256 and licence check are recorded in `tools/audio02/cc0-music.lock.json` and `AUDIO_ASSET_CREDITS.md`.

The player picks the first file the browser says it can play: Ogg/Opus, else M4A/AAC (older Safari). These are second-generation lossy encodes of a 192 kbps MP3; if lossless masters exist, re-encode from those.

```
ffmpeg -i "Docs/audio/source/NAME.mp3" -af volume=-1.5dB -c:a libopus -b:a 96k web/public/audio/music/name.opus
ffmpeg -i "Docs/audio/source/NAME.mp3" -af volume=-1.5dB -c:a aac -b:a 128k -movflags +faststart web/public/audio/music/name.m4a
```

## Adding a track

Data only; no player code changes.

1. Put the original in `Docs/audio/source/` and the two delivery files in `web/public/audio/music/`.
2. Add a row per delivery file to `Docs/art/ASSET_REGISTER.csv` (`npm run check:assets` fails otherwise).
3. Add an entry to `TRACKS` in `web/src/audio/manifest.ts` (title, files, source, length, gain, and an `outroFadeSec` if the recording stops abruptly).
4. Add it to an existing cue's `playlist`, or add a cue to `CUES`. Cues are tried in order and the first match wins, so put specific ones first:

```ts
{ id: "boss_cookie", when: { boss: ["cookie"] }, playlist: ["cookie_theme"], gapSec: 0 },
{ id: "combat", when: { modes: WORLD_MODES, combatMin: 0.5 }, playlist: ["skirmish"], gapSec: 0 },
{ id: "mire", when: { modes: WORLD_MODES, zones: ["mire"] }, playlist: ["mire_theme"], gapSec: 30 },
```

A cue can match on `modes`, `zones`, `regions`, `indoor`, `boss` (true, false or a list of boss ids) and `combatMin`. A cue with `combatMin` may also give `holdSec`: how long it keeps the music after the fighting stops. `validateManifest()` runs in `npm test` and rejects a cue naming a track that does not exist, or a track whose files are missing.

## Checks

- `web/src/audio/director.test.ts` (in `npm test`): selection and state logic against a fake deck.
- `web/scripts/music-fight.mjs`: a real page in headless Chromium; a fight brings in the battle piece once, the world piece carries on afterwards, the Grave King's piece begins with his entrance and is the only one sounding, Boe gets no recorded piece. HEADLESS, with the same limits as the script below.
- `web/scripts/music.mjs`: a real page in headless Chromium; gesture gating, one piece sounding, no restart across zone change, bag, pause, death, waking and return to title, settings kept across a reload. HEADLESS: it checks state and media-element clocks. It does not check what the music sounds like, levels, crossfade smoothness, or behaviour on iOS Safari or any real device.

## Biome and boss pieces (ElevenLabs, 2026-12-12)

Sixteen 40 s instrumental pieces, one per region or zone and one for each of Cookie, Boe and Finlay. Generated with ElevenLabs Music v2.5 through the ElevenLabs connector on the owner's **Free** plan; rights are not yet confirmed (`Docs/audio/RIGHTS_ELEVENLABS_FREE.md`, and `npm run check:assets` reports the 32 files until they are). Originals: `Docs/audio/source/elevenlabs-free/`. Every prompt ended with "Instrumental, no vocals." and was run with `lyrics_type: instrumental`.

Encoded with `tools/audio02/process.sh --loop`. Measured like the earlier pieces (`ebur128`, mean level of the last 0.5 s); nobody has listened to them. `gain` matches War of the Veyrmarch's integrated loudness (-13.4 LUFS as delivered), capped at 1: the kennel and castle-depths pieces are quieter than that even at full gain. The two pieces still at full level in their last half second get a 3 s fade from the player.

| Track | Cue (where) | LUFS | Gain | Outro fade | Prompt |
|---|---|---|---|---|---|
| `el_hearthfen_hearth` | `hearthfen`: region hearthfen | -17.7 | 0.82 | 3 s | Cosy pastoral folk village theme for a fantasy video game, warm and safe. Gentle acoustic guitar, lute, soft wooden flute and light hand percussion, relaxed 90 bpm in D major, steady and calm for background play. |
| `el_giant_forest` | `forest`: overworld region forest | -13.1 | 0.48 | none | Gentle orchestral exploration theme, full of wonder and calm scale. Flowing harp arpeggios, solo oboe and clarinet melody, soft string pads, distant French horn calls, slow 80 bpm, steady background energy. |
| `el_cookies_hill` | `cookies_hill`: regions castle (Cookie's Hill) and nursery | -15.8 | 0.66 | 3 s | Creepy whimsical lullaby waltz, a children's tune gone wrong. Slightly detuned music box and celesta melody, pizzicato strings, low cello drone, slow 3/4 at 72 bpm in a minor key, uneasy and quiet. |
| `el_kingsbridge_road` | `kingsbridge`: regions bridge and gate | -14.3 | 0.55 | none | Celtic folk travelling theme, hopeful wanderlust with a touch of melancholy. Folk fiddle melody over steady marching low strings, frame drum and bodhran, 100 bpm, even energy throughout. |
| `el_cookies_castle_depths` | `cookies_castle`: region dungeon | -20.3 | 1.0 | none | Tense, mysterious clockwork dungeon theme. Ticking mechanical percussion, low bassoon and contrabass line, muted brass stabs, sparse glockenspiel notes, 70 bpm in a minor key, quiet suspense. |
| `el_harrenvale_kingdom` | `kingdom`: zone kingdom | -14.8 | 0.59 | none | Proud medieval town theme, bustling and regal. Hurdy-gurdy and recorder melody, short brass fanfare motifs, tambourine and lively hand drums, 110 bpm in a mixolydian mode, festive market energy. |
| `el_blackwood_hunt` | `hunt`: zone hunt | -15.6 | 0.64 | none | Dark woodland orchestral theme, watchful and lonely. Distant echoing hunting horns, low string tremolo, sparse snare taps, slow 85 bpm in a minor key, restrained tension. |
| `el_royal_kennels` | `kennel`: zone kennel | -21.8 | 1.0 | none | Uneasy suspense score for a dark dungeon. Low tremolo strings, creaking wooden percussion, faint jingling chains, a muted French horn motif, 75 bpm in a minor key, creeping tension. |
| `el_dark_mire` | `mire`: zone mire | -12.4 | 0.45 | none | Eerie dark ambient swamp score, murky and heavy. Low droning strings, slow detuned bells, bowed glass textures, bass clarinet phrases, very slow 60 bpm, foggy and still. |
| `el_black_keep` | `keep`: zone keep | -15.4 | 0.63 | none | Grim, cold militant orchestral dungeon theme. Steady martial snare, low brass chorale, iron anvil hits, ominous low strings, 80 bpm in a minor key, heavy and relentless. |
| `el_undead_wasteland` | `waste`: zone waste | -13.0 | 0.48 | none | Bleak, haunting desolate score. Lonely solo cello melody over wordless dark synth pads, slow distant war drums, 65 bpm in a minor key, sparse and empty. |
| `el_dead_citadel` | `citadel`: zone citadel | -12.8 | 0.47 | none | Regal and morbid gothic score. Slow funeral pipe organ chords, tolling church bells, low strings, ghostly high violin harmonics, 60 bpm in a minor key, solemn and dark. |
| `el_lanternvein_mine` | `mine`: zone mine | -13.5 | 0.51 | none | Earthy, determined folk-orchestral underground theme. Hammered dulcimer melody, low plucked bass, rhythmic metallic clinks like pickaxes, soft dripping textures, 90 bpm, steady working groove. |
| `el_boss_cookie` | `boss_cookie`: Cookie's fight | -12.2 | 0.44 | none | Frantic dark orchestral waltz for a video game boss battle, menacing yet playful. A music-box melody doubled by full orchestra, pounding timpani, shrieking strings, toy snare drums and brass stabs, fast 3/4 at 160 bpm in a minor key, building intensity throughout. |
| `el_boss_boe` | `boss_boe`: Boe's fight | -13.9 | 0.53 | none | Relentless orchestral chase music for a video game boss battle, savage and urgent. Galloping taiko and low string ostinato, snarling low brass, frantic high violins, fast 170 bpm in a minor key, constant driving energy. |
| `el_boss_finlay` | `boss_finlay`: Finlay's fight | -14.7 | 0.58 | none | Epic martial orchestral sword-duel theme for a video game boss battle, heroic but hostile. Snare drum battle rhythm, bold trumpets and French horns, clashing cymbals, driving strings, 150 bpm in a minor key with rising intensity. |

- Cues sit below `grave_king`, the three boss cues, `boss` and `combat`, and above `world`, so a fight anywhere still brings in the battle music, and a boss with no piece of their own falls back to `boss`.
- Region and zone cues apply indoors too, so the dungeons that kept the synthesised theme now have recorded music; the generic `world` cue is reached only out of doors where no region cue matches.
- Each region plays its one piece, then a pause (25 s out of doors, 15 s in dungeons, 20 s on Cookie's Hill), then plays it again. At 40 s a piece, it repeats often.
- `web/scripts/music-fight.mjs` still expects Boe to have no recorded piece; that headless check is out of date now that Boe has one.
