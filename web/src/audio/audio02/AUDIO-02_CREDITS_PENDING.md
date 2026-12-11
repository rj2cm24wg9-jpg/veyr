# AUDIO-02 Batch 1 — asset shortlist (NOT downloaded, NOT in the repo)

Licences were checked on the source pages on 2026-12-11. **Re-check each
page's licence line yourself when you download.** Licences can change, and
uploaders sometimes relicense. Only move a row into `AUDIO_ASSET_CREDITS.md`
once the file has been processed, wired to gameplay and tested.

| Use in game | Asset | Creator | Source URL | Licence | Notes |
|---|---|---|---|---|---|
| Combat layer (`MUSIC.combat`) | Battle Theme A | cynicmusic | https://opengameart.org/content/battle-theme-a | CC0 | Strings and horns. Process with `--loop`. Check the loop seam |
| Alt combat / variety | Battle Theme B for RPG | cynicmusic | https://opengameart.org/content/battle-theme-b-for-rpg | CC0 | Optional second combat track |
| Boss layer (`MUSIC.boss`) | Sinister Boss Appears! | cynicmusic | https://opengameart.org/content/sinister-boss-appears | CC0 | WAV source. Intro-style, so check it loops acceptably |
| Stingers (Batch 2 hook) | Music Jingles (85 files) | Kenney | https://kenney.nl/assets/music-jingles | CC0 | Combat-won / discovery / level-up stingers |

Caveat: cynicmusic's OGA pages also mention that *other* Pixelsphere music
needs permission. That applies only to tracks not uploaded to OGA as CC0. The
three above are each marked CC0 on their own OGA page.

**Sonniss GDC bundle:** not used in Batch 1. The licence allows commercial
use in games without attribution, but bans AI training and bans supplying the
sounds "as sound effects" to anyone, and the page doesn't address web games.
A browser game serves files players can download from `/audio/`, so treat
Sonniss as a **grey area for web distribution**: use it only for sounds that
are heavily mixed or layered into game-specific cues, never raw, and never in
a downloadable pack.

## Process (AUDIO-01 targets: trim, -1 dBFS peak, 48 kHz, Opus + m4a)

```bash
tools/audio02/process.sh ~/Downloads/battleThemeA.mp3 web/public/audio/music combat_battle_a --loop
tools/audio02/process.sh "~/Downloads/Sinister Boss Appears.wav" web/public/audio/music boss_sinister --loop
# one-shot positional SFX (trimmed, mono):
tools/audio02/process.sh in.wav web/public/audio/sfx some_sfx --mono
```

Then set `MUSIC.combat = 'music/combat_battle_a'` and
`MUSIC.boss = 'music/boss_sinister'` in `veyrmarchMusic.config.ts`.

## Rows to paste into AUDIO_ASSET_CREDITS.md (fill in the date when imported)

```
| combat_battle_a.opus / .m4a | cynicmusic | https://opengameart.org/content/battle-theme-a | CC0 | YYYY-MM-DD | Combat music layer |
| boss_sinister.opus / .m4a | cynicmusic | https://opengameart.org/content/sinister-boss-appears | CC0 | YYYY-MM-DD | Boss music layer |
```
