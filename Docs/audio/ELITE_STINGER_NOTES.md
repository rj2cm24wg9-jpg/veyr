# Elite encounter stingers

Drive-first: folders 12 (boss and musical discovery) and 13 (creature/boss and combat effects) were checked. The two cues are non-overlapping excerpts of one previously unused recording. No existing boss, combat, portal/quest or soundtrack recording is reused.

| Cues | Exact Drive path under Veyrmarch Master Asset Library | Drive ID | Publisher / licence |
| --- | --- | --- | --- |
| Engage, defeat | `12 — Music and Soundtracks / 07 Boss and Grave King / fearme31_0.ogg` | `1fEjyUDvDoV8qG8hm7UuYIePGOzZhK8Tu` | [Fear Me](https://opengameart.org/content/fear-me) by Centurion_of_war, [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |

The publisher's attachment is 1,246,558 bytes and its SHA-256 matched Drive file metadata: `1ce69398a2519c4632859ca0b4e38efa14f9e407636fc884e6378fe95f095bc6`. Only delivery encodings are committed. Engage uses 0.05–2.30 s; defeat uses 35.35–38.35 s. Both have short fades, use 48 kHz stereo, and target Opus 128 kbps and AAC-LC 160 kbps. Measured format differences are 0.2 LU per pair. Total: **197,106 bytes** (Opus 92,536; AAC 104,570). See the lock for exact processing, per-file bytes and SHA-256.

## Hook and producers

- `Audio.elite({ elite, type: "engage" | "defeat", at })` uses the spatial effects bus and existing event deduplication. Playback lazy-loads, synthesizes when the recording is not decoded, and briefly lowers music and ambience without relaxing combat ducking.
- The mob loop tracks one local encounter across chase, tells, attacks and recovery. It emits defeat only for an engaged mob and resets on idle/death. Includes kennelmaster, rocking horse, standard bearer, grave confessor, witch and Ironclad Warlord. These actors have no discrete elite phase or enrage state; no health threshold or unused recording was added. The established map and tutorial classifications are unchanged.
- The boss arena loop preloads on local activation and observes one state stream (runner simulation or applied snapshots), dispatching tell entry, numeric phase advances, explicit enrage and dying. Existing attack Foley and intro bell are unchanged. Confirmed encounter finish and rematch win substitute the boss victory cue for generic reward audio. Already-cleared loads, remote finishes with no observed local fight and abandoned rematches do not play victory.

## Release

No source audio or new uncleared material. Existing uncleared baseline material is still on release hold. Charlie’s human ear-checks are owed: elite engage readability and defeat tail against mob Foley, whether the shared motif fits each elite, duck timing/recovery, and boss tell/phase/enrage/death/victory balance on headphones and phone speakers. Browser evidence is not an ear-check.

## Waylay and Tollbreaker

The Drive catalogues for folders 12 and 13 were checked first. These six cues use separate, non-overlapping excerpts of two recordings unused by the existing boss, elite, combat, quest and soundtrack catalogues. No “Fear Me” excerpts are reused.

| Cues | Exact Drive path under Veyrmarch Master Asset Library | Drive ID | Publisher / licence |
| --- | --- | --- | --- |
| Waylay engage, defeat | `12 — Music and Soundtracks / 06 Combat / Menace.ogg` | `1yEmijtsyT069QWK0OEc-s2A0Y-_2sGs2` | [Menace](https://opengameart.org/content/menace) by yd, [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| Tollbreaker engage, phase, enrage, defeat | `12 — Music and Soundtracks / 07 Boss and Grave King / Great Boss_0.ogg` | `1Loq7WDR1W7yA2kaGTBy-0lY7gkvuhKlK` | [Great Boss](https://opengameart.org/content/great-boss) by Spring Spring, [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |

Both publisher pages explicitly grant CC0. The publisher files match the Drive catalogue's exact byte counts and 16-digit SHA-256 prefixes. Direct Drive file access was unavailable; complete hashes in the lock are of the publisher files, not a second download from Drive.

| Cue | Excerpt (s) | Opus (bytes) | AAC (bytes) |
| --- | ---: | ---: | ---: |
| Waylay engage | 0–2.25 | 45,197 | 47,128 |
| Waylay defeat | 94.70–97.70 | 52,465 | 56,248 |
| Tollbreaker engage | 0–2.25 | 38,365 | 46,786 |
| Tollbreaker phase | 23.25–24.90 | 25,760 | 34,268 |
| Tollbreaker enrage | 60–62 | 30,323 | 41,426 |
| Tollbreaker defeat | 107.95–110.95 | 44,553 | 61,655 |

Delivery is 48 kHz stereo Opus (128 kbps target) and AAC-LC (160 kbps target), with fades and linear gain adjustment. Total: **524,174 bytes**. Matched pairs differ by no more than 0.2 LU. See the lock for processing, hashes and measured levels.

Use `Audio.elite({ elite: "waylay", type: "engage" | "defeat", at })` and `Audio.elite({ elite: "tollbreaker", type, at })`, where Tollbreaker also accepts `"phase"` and `"enrage"`. Callers should supply distinct stable `at.eventId` values per encounter and beat; they use the same spatial dispatch, deduplication, synth fallback and ducking as the shared elite cues.

Neither producer is on main. [Waylay](https://github.com/rj2cm24wg9-jpg/veyr/tree/1c3178352a53b372351d7c991963374eeff947a4) is the opt-in solo `kd1` deserter in Kingdom; pass the explicit Waylay ID only when that variant is actually active, never for the default deserter. It has no phase or enrage transition. [Tollbreaker](https://github.com/rj2cm24wg9-jpg/veyr/tree/ab487254ed52507a72f3ccd8a13fca12d336dc78) is a gated proposal preview. Its producer can observe encounter start, applied phase/enrage transitions and confirmed defeat; withdrawal must not play defeat. No code from either producer branch is included here.

Charlie’s ear-checks are owed: distinguish both elite motifs and each encounter beat against weapon and mob Foley; check phase/enrage separation, defeat tails, ducking and recovery on headphones and phone speakers. Do not deploy these hooks alone.

## Per-elite motifs

Publisher pages and attachments rechecked on 2026-12-20. All six sources are OpenGameArt CC0 1.0. Drive provenance: **not verified (Drive 403)**; no Drive paths, IDs, full-hash comparisons or private uploads claimed for this slice.

| Elite | Publisher and credit | Source bytes and SHA-256 | Engage excerpt; Opus / AAC | Defeat excerpt; Opus / AAC |
| --- | --- | --- | --- | --- |
| `kennelmaster` | [Boss Fight](https://opengameart.org/content/boss-fight-0), Lisboa, CC0 1.0 | 2,068,550 B; `274387eec24462e2685f2814cb57cefe4a98af198ceff3b089ccc2ddff443d92` | 0s + 2.25s; 36,239 / 49,226 B | 125.8s + 2.95s; 52,330 / 64,560 B |
| `horse` | [Spooky Waltz (4 Music Box Tracks)](https://opengameart.org/content/4-music-box-tracks), Aureolus_Omicron, CC0 1.0 | 2,601,767 B; `942fa53fd72dc52cd4d9beae79854d1f111fba6e3d8891b0c95ad70a000e7070` | 0s + 2.25s; 45,035 / 46,791 B | 10.65s + 2.95s; 60,536 / 60,986 B |
| `standard_bearer` | [War Theme (version 2)](https://opengameart.org/content/war-theme), Spring Spring, CC0 1.0 | 6,890,306 B; `1291731b7f99e58655954e5e6d1f256dc522601664bcd9c3d9d0d4618f020d3e` | 0s + 2.25s; 38,076 / 54,903 B | 23s + 2.95s; 48,877 / 60,420 B |
| `grave_confessor` | [Dark Shrine Loop](https://opengameart.org/content/dark-shrine-loop), qubodup and yd, CC0 1.0 | 678,630 B; `9580618dc851f70c3a11b5ff87672867de44cd38b35dabf926d6befde20e78d0` | 0s + 2.25s; 41,976 / 46,277 B | 14.1s + 2.95s; 51,295 / 60,578 B |
| `witch` | [Spooky Tune](https://opengameart.org/content/spooky-tune), tamesu, CC0 1.0 | 3,609,969 B; `3392b2e535f01b3a93629c168e877086893e6287a4b93ff4ed8aac45722f6c61` | 0s + 2.25s; 38,307 / 50,284 B | 16.1s + 2.95s; 59,915 / 62,580 B |
| `warlord` | [Dramatic Boss Encounter](https://opengameart.org/content/dramatic-boss-encounter), cynicmusic, CC0 1.0 | 7,045,424 B; `f0cbc3f72525df74f1de3be122e13e8c4116f109a3344df0d94aa9579b96a715` | 0s + 2.25s; 38,954 / 46,589 B | 34.5s + 2.95s; 52,824 / 60,430 B |

For the Rocking Horse, extract `musicbox1_spooky_waltz.ogg` from the publisher’s `4_music_box_tracks_ogg.zip`; the lock identifies both the archive and its member. Dark Shrine Loop is qubodup’s remix of yd’s Shrine. None of the six uses Fear Me, Menace, Great Boss, or another existing B4 source.

Delivery: 24 files, **1,227,988 bytes**. Both formats use the same faded, gain-adjusted 48 kHz stereo PCM: 35 ms attack; 270 ms engage or 440 ms defeat fade-out; linear gain targeting −19 LUFS with a pre-encode −2 dBTP cap. Encoded pairs measured within 0.1 LU. Exact attachment URLs, excerpt offsets, gain, delivery sizes, hashes and measured peaks are in the [lock](../../tools/audio02/elite-stingers.lock.json).

The existing mob loop dispatches `Audio.elite({ elite, type, at })` on the first observed combat state and on death after engage. `eliteCue` selects the dedicated recording or shared Fear Me when no dedicated key exists. Waylay and Tollbreaker retain their existing cues. Dispatch still uses lazy loading, positional playback, per-encounter event deduplication, ducking, and synth fallback.

Charlie’s ear-checks are owed for all 12 new excerpts: motif fit and separation, engage attack, defeat tail, balance against Foley, and ducking/recovery on headphones and phone speakers. Browser evidence does not establish the audible mix. Do not deploy this slice alone.
