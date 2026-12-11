/**
 * AUDIO-02 — Veyrmarch music/ambience mapping.
 *
 * Wired 2026-12-11 to the real stems on disk (verified against
 * Docs/audio/AUDIO_MANIFEST.md and `ls web/public/audio/music amb`):
 * 4 music tracks + 6 ambience loops, each shipped as .opus + .m4a.
 *
 * Music roles per the manifest: The Forgotten Kingdom is the exploration
 * piece; Veyrmarch Chronicle is the main theme / world rotation; War of the
 * Veyrmarch is the existing manager's combat cue; The Grave King's
 * Awakening is the Grave King's fight alone. This config reuses the two
 * exploration-safe pieces for night/town — there is no night- or
 * town-specific track on disk, and the battle/boss pieces are NOT reused
 * here (the existing manager already plays them in those roles).
 * Ambience: forestDay/night, plains (wind), rain, village (wind — no
 * village-specific loop on disk), cave (crypt — the underground loop).
 * amb_water is on disk but unused: no river/lake biome key exists yet.
 *
 * Combat/boss stay undefined on purpose: their tracks are the CC0 shortlist
 * (Battle Theme A / Sinister Boss Appears — see AUDIO-02_CREDITS_PENDING.md),
 * not yet downloaded or processed. The director simply stays on the
 * exploration track during combat until they land; do NOT point these at
 * the existing battle/boss pieces here.
 *
 * Keys are paths under /audio/ without the extension, e.g. 'music/forest_day'.
 * config.test.ts fails if any wired key is not on disk.
 */
import { DEFAULT_FORMATS, makeUrlResolver, pickFormat } from './audioFormats.ts';
import type { MusicDirectorConfig } from './musicDirector.ts';

// ---- Wired to real on-disk stems (2026-12-11) ---------------------------
export const MUSIC = {
  explore1: 'music/the-forgotten-kingdom', // exploration piece (manifest)
  explore2: 'music/veyrmarch-chronicle', // main theme / world rotation
  night: 'music/the-forgotten-kingdom', // reuse: no night-specific track on disk
  town: 'music/veyrmarch-chronicle', // reuse: no town-specific track on disk
  combat: undefined as string | undefined, // Batch 1 shortlist: Battle Theme A (CC0) — not yet downloaded
  boss: undefined as string | undefined, // Batch 1 shortlist: Sinister Boss Appears! (CC0) — not yet downloaded
};

export const AMB = {
  forestDay: 'amb/amb_forest',
  forestNight: 'amb/amb_night',
  plains: 'amb/amb_wind',
  rain: 'amb/amb_rain',
  village: 'amb/amb_wind', // reuse: no village-specific loop on disk
  cave: 'amb/amb_crypt', // crypt is the underground loop
};

/** Biome ids — no biome/zone id system was found in src/game or the existing
 *  audio manager (checked 2026-12-11), so these are the ids the future
 *  wiring step must pass to music.update(); match them to the real zone ids
 *  when the game gains them. */
export const BIOME = {
  forest: 'forest',
  plains: 'plains',
  village: 'village',
  cave: 'cave',
};
// --------------------------------------------------------------------------

export function veyrmarchMusicConfig(
  canPlay: (mime: string) => string = (m) =>
    typeof Audio !== 'undefined' ? new Audio().canPlayType(m) : '',
): MusicDirectorConfig {
  const format = pickFormat(canPlay, DEFAULT_FORMATS);
  return {
    resolveUrl: makeUrlResolver(format, '/audio/'),
    fallbackTrack: MUSIC.explore1,
    fallbackAmbience: AMB.plains,
    combatTrack: MUSIC.combat,
    bossTrack: MUSIC.boss,
    rules: [
      { when: { biome: BIOME.forest, timeOfDay: 'day' }, track: MUSIC.explore1, ambience: AMB.forestDay },
      { when: { biome: BIOME.forest, timeOfDay: 'night' }, track: MUSIC.night, ambience: AMB.forestNight },
      { when: { biome: BIOME.plains }, track: MUSIC.explore2, ambience: AMB.plains },
      { when: { biome: BIOME.plains, timeOfDay: 'night' }, track: MUSIC.night, ambience: AMB.plains },
      { when: { biome: BIOME.village }, track: MUSIC.town, ambience: AMB.village },
      { when: { biome: BIOME.cave }, track: MUSIC.night, ambience: AMB.cave },
      // Weather overrides ambience everywhere outdoors (priority beats biome rules).
      {
        when: { biome: [BIOME.forest, BIOME.plains, BIOME.village], weather: ['rain', 'storm'] },
        ambience: AMB.rain,
        priority: 1,
      },
    ],
  };
}
