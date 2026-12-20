/**
 * The recorded soundtrack as data. Adding a boss, combat, region or atmosphere track is a new
 * entry in TRACKS (with its files under web/public/audio/music) and a new or edited entry in CUES;
 * no code changes. Scenes that no cue claims keep the synthesised theme from engine/music.ts.
 * Docs/audio/AUDIO_MANIFEST.md describes every track and how it was measured.
 */

import { STORYLINE_ACTS, type StorylineAct } from "./storylineAudio.ts";

export type TrackFile = { src: string; type: string };

export type TrackDef = {
  title: string;
  /** delivery files, best first; the first one the browser says it can play is used */
  files: TrackFile[];
  /** the untouched original this was encoded from (not fetched by the game) */
  source: string;
  durationSec: number;
  /** linear gain on top of the player's music volume */
  gain: number;
  /** fade applied by the player over the last seconds, for a recording that stops at full level */
  outroFadeSec: number;
  /** Only for recordings with a verified end-to-start seam. */
  loop?: boolean;
  /** Retained in the repository, but withheld from the web build. */
  delivery?: "hold";
};

function q04Track(title: string, stem: string, source: string, durationSec: number, gain: number, outroFadeSec: number, loop = false): TrackDef {
  return {
    title, source, durationSec, gain, outroFadeSec, loop,
    files: [
      { src: `/audio/music/${stem}.opus`, type: 'audio/ogg; codecs="opus"' },
      { src: `/audio/music/${stem}.m4a`, type: 'audio/mp4; codecs="mp4a.40.2"' },
    ],
  };
}

function storylineTrack(act: StorylineAct, title: string, source: string, durationSec: number, gain: number): TrackDef {
  return {
    title, source, durationSec, gain, outroFadeSec: 2,
    files: [
      { src: `/audio/music/story-act-${act}.opus`, type: 'audio/ogg; codecs="opus"' },
      { src: `/audio/music/story-act-${act}.m4a`, type: 'audio/mp4; codecs="mp4a.40.2"' },
    ],
  };
}

export const TRACKS = {
  main_menu: q04Track("Teller of the Tales", "q04-main-menu", "https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1400020", 212.38, 1, 2),
  exploration_day: q04Track("Lord of the Land", "q04-exploration-day", "https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1400022", 186.49, 1, 2),
  cave_enter: q04Track("Dark Cavern Ambient", "q04-cave-enter", "https://opengameart.org/content/dark-cavern-ambient", 120.02, 1, 0, true),
  night_calm: q04Track("Nighttime Solitude", "q04-night-calm", "https://opengameart.org/content/nighttime-solitude", 192.02, 0.57, 2),
  night_threat: q04Track("Night Prowler", "q04-night-threat", "https://opengameart.org/content/night-prowler", 152.73, 0.46, 2),
  combat_start: q04Track("RPG Battle Loop", "q04-combat-start", "https://opengameart.org/content/rpg-battle-loop", 59.12, 0.55, 0, true),
  boss_start: q04Track("Boss Battle Music", "q04-boss-start", "https://opengameart.org/content/boss-battle-music", 123.44, 0.34, 0, true),
  boss_grave_king: q04Track("Agnus Dei X", "q04-boss-grave-king", "https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1100679", 91.11, 0.65, 2),
  homestead_build: q04Track("Medieval: The Old Tower Inn", "q04-homestead-build", "https://opengameart.org/content/medieval-the-old-tower-inn", 49.92, 0.69, 0, true),
  victory_stinger: q04Track("Victory Fanfare", "q04-victory-stinger", "https://opengameart.org/content/victory-fanfare", 5.24, 0.41, 0.18),
  defeat_death: q04Track("Game Over", "q04-defeat-death", "https://opengameart.org/content/game-over", 14.53, 0.47, 0.18),
  veyrmarch_chronicle: {
    title: "Veyrmarch Chronicle",
    files: [
      { src: "/audio/music/veyrmarch-chronicle.opus", type: 'audio/ogg; codecs="opus"' },
      { src: "/audio/music/veyrmarch-chronicle.m4a", type: 'audio/mp4; codecs="mp4a.40.2"' },
    ],
    source: "Docs/audio/source/Veyrmarch Chronicle.mp3",
    durationSec: 348.03,
    gain: 0.5,
    // the recording fades itself to silence over its last 7 s
    outroFadeSec: 0,
    delivery: "hold",
  },
  the_forgotten_kingdom: {
    title: "The Forgotten Kingdom",
    files: [
      { src: "/audio/music/the-forgotten-kingdom.opus", type: 'audio/ogg; codecs="opus"' },
      { src: "/audio/music/the-forgotten-kingdom.m4a", type: 'audio/mp4; codecs="mp4a.40.2"' },
    ],
    source: "Docs/audio/source/The Forgotten Kingdom.mp3",
    durationSec: 155.04,
    gain: 0.5,
    // the recording is still at full level in its last quarter second
    outroFadeSec: 5,
    delivery: "hold",
  },
  war_of_the_veyrmarch: {
    title: "War of the Veyrmarch",
    files: [
      { src: "/audio/music/war-of-the-veyrmarch.opus", type: 'audio/ogg; codecs="opus"' },
      { src: "/audio/music/war-of-the-veyrmarch.m4a", type: 'audio/mp4; codecs="mp4a.40.2"' },
    ],
    source: "Docs/audio/source/War of the Veyrmarch.mp3",
    durationSec: 180.04,
    gain: 0.5,
    // the recording falls to silence by itself over its last second
    outroFadeSec: 0,
    delivery: "hold",
  },
  the_grave_kings_awakening: {
    title: "The Grave King's Awakening",
    files: [
      { src: "/audio/music/the-grave-kings-awakening.opus", type: 'audio/ogg; codecs="opus"' },
      { src: "/audio/music/the-grave-kings-awakening.m4a", type: 'audio/mp4; codecs="mp4a.40.2"' },
    ],
    source: "Docs/audio/source/The Grave King's Awakening.mp3",
    durationSec: 210.05,
    gain: 0.5,
    // the recording falls to silence by itself over its last second
    outroFadeSec: 0,
    delivery: "hold",
  },
  // CC0, cynicmusic via OpenGameArt (AUDIO_ASSET_CREDITS.md). Numbers are measured on import:
  // `node tools/audio02/fetch-cc0-music.mjs --fill` writes them; until then validateManifest() fails.
  cc0_battle_theme_a: {
    title: "Battle Theme A",
    files: [
      { src: "/audio/music/cc0-battle-theme-a.opus", type: 'audio/ogg; codecs="opus"' },
      { src: "/audio/music/cc0-battle-theme-a.m4a", type: 'audio/mp4; codecs="mp4a.40.2"' },
    ],
    source: "https://opengameart.org/content/battle-theme-a (battleThemeA.mp3)",
    durationSec: 95.86,
    // matched to War of the Veyrmarch's integrated loudness
    gain: 0.42,
    outroFadeSec: 0,
  },
  // CC0, cynicmusic via OpenGameArt (AUDIO_ASSET_CREDITS.md). Numbers are measured on import:
  // `node tools/audio02/fetch-cc0-music.mjs --fill` writes them; until then validateManifest() fails.
  cc0_battle_theme_b: {
    title: "Battle Theme B for RPG",
    files: [
      { src: "/audio/music/cc0-battle-theme-b.opus", type: 'audio/ogg; codecs="opus"' },
      { src: "/audio/music/cc0-battle-theme-b.m4a", type: 'audio/mp4; codecs="mp4a.40.2"' },
    ],
    source: "https://opengameart.org/content/battle-theme-b-for-rpg (battleThemeB.mp3)",
    durationSec: 66.04,
    // matched to War of the Veyrmarch's integrated loudness
    gain: 0.54,
    outroFadeSec: 0,
  },
  // CC0, cynicmusic via OpenGameArt (AUDIO_ASSET_CREDITS.md). Numbers are measured on import:
  // `node tools/audio02/fetch-cc0-music.mjs --fill` writes them; until then validateManifest() fails.
  cc0_sinister_boss_appears: {
    title: "Sinister Boss Appears!",
    files: [
      { src: "/audio/music/cc0-sinister-boss-appears.opus", type: 'audio/ogg; codecs="opus"' },
      { src: "/audio/music/cc0-sinister-boss-appears.m4a", type: 'audio/mp4; codecs="mp4a.40.2"' },
    ],
    source: "https://opengameart.org/content/sinister-boss-appears (Sinister Boss Appears.wav)",
    durationSec: 44.64,
    // matched to War of the Veyrmarch's integrated loudness
    gain: 0.83,
    outroFadeSec: 0,
  },
  story_act_1: storylineTrack(1, "Skye Cuillin", "https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1100346", 193.42, 0.48),
  story_act_2: storylineTrack(2, "Stealth in the Woods", "https://opengameart.org/content/stealth-music", 152.80, 0.51),
  story_act_3: storylineTrack(3, "Clash Defiant", "https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1600003", 375.60, 0.49),
  story_act_4: storylineTrack(4, "Oppressive Gloom", "https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1100885", 199.40, 0.74),
  story_act_5: storylineTrack(5, "Celtic Impulse", "https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1100297", 158.24, 0.79),
} satisfies Record<string, TrackDef>;

export type TrackId = keyof typeof TRACKS;

/** What the game is doing this frame, as far as music is concerned. */
export type Scene = {
  /** the game's Mode: title, create, play, bag, dead, ... */
  mode: string;
  zone: string;
  region: string;
  indoor: boolean;
  /** id of the boss being fought, or null */
  boss: string | null;
  /** 0..1, how hard the fighting is */
  combat: number;
  night?: boolean;
  building?: boolean;
  bossRewardSfx?: boolean;
  storylineAct?: StorylineAct;
};

/** Every field given must match; a list matches any of its members. */
export type CueWhen = {
  modes?: string[];
  zones?: string[];
  regions?: string[];
  indoor?: boolean;
  /** true: any boss fight; false: no boss fight; a list: those bosses */
  boss?: boolean | string[];
  /** at least this much combat intensity */
  combatMin?: number;
  night?: boolean;
  building?: boolean;
  bossRewardSfx?: boolean;
  storylineAct?: StorylineAct;
};

export type CueDef<T extends string = string> = {
  id: string;
  when: CueWhen;
  /** played in order, round and round; a track already playing that is in the list is left alone */
  playlist: T[];
  /** silence (ambience only) between one track ending and the next beginning */
  gapSec: number;
  /** once playing, the cue keeps the music this long after `combatMin` stops being met (the rest of `when` must still hold) */
  holdSec?: number;
  /** Play once on entering the scene, then leave the music bus quiet. */
  oneShot?: boolean;
};

/** every mode in which the player is in the world, menus over play and death included */
export const WORLD_MODES = ["play", "bag", "talk", "dead", "reward", "pause", "shop", "journal", "map"];

/** First match wins, so put the narrow cues (a boss, a region, combat) above the broad ones. */
export const CUES: CueDef<TrackId>[] = [
  { id: "menu", when: { modes: ["title", "select", "create"] }, playlist: ["main_menu"], gapSec: 6 },
  { id: "defeat", when: { modes: ["dead"] }, playlist: ["defeat_death"], gapSec: 0, oneShot: true },
  { id: "victory", when: { modes: ["reward", "end"], bossRewardSfx: false }, playlist: ["victory_stinger"], gapSec: 0, oneShot: true },
  { id: "grave_king", when: { modes: WORLD_MODES, boss: ["grave_king"] }, playlist: ["boss_grave_king"], gapSec: 0 },
  { id: "boss", when: { modes: WORLD_MODES, boss: true }, playlist: ["boss_start", "cc0_sinister_boss_appears"], gapSec: 0 },
  { id: "combat", when: { modes: WORLD_MODES, boss: false, combatMin: 0.5 }, playlist: ["combat_start", "cc0_battle_theme_a", "cc0_battle_theme_b"], gapSec: 0, holdSec: 8 },
  { id: "homestead", when: { modes: WORLD_MODES, zones: ["over"], building: true }, playlist: ["homestead_build"], gapSec: 0 },
  { id: "cave", when: { modes: WORLD_MODES, zones: ["mine", "kennel"] }, playlist: ["cave_enter"], gapSec: 0 },
  { id: "night_threat", when: { modes: WORLD_MODES, zones: ["hunt", "mire", "waste"], night: true }, playlist: ["night_threat"], gapSec: 6 },
  { id: "night", when: { modes: WORLD_MODES, indoor: false, night: true }, playlist: ["night_calm"], gapSec: 6 },
  ...STORYLINE_ACTS.map((act): CueDef<TrackId> => ({
    id: `story_act_${act}`, when: { modes: WORLD_MODES, indoor: false, boss: false, storylineAct: act },
    playlist: [`story_act_${act}`], gapSec: 6,
  })),
  { id: "world", when: { modes: WORLD_MODES, indoor: false, boss: false }, playlist: ["exploration_day"], gapSec: 6 },
];

export function cueMatches(w: CueWhen, s: Scene): boolean {
  if (w.modes && !w.modes.includes(s.mode)) return false;
  if (w.zones && !w.zones.includes(s.zone)) return false;
  if (w.regions && !w.regions.includes(s.region)) return false;
  if (w.indoor !== undefined && w.indoor !== s.indoor) return false;
  if (w.boss !== undefined) {
    if (typeof w.boss === "boolean" ? w.boss !== (s.boss !== null) : s.boss === null || !w.boss.includes(s.boss)) return false;
  }
  if (w.combatMin !== undefined && s.combat < w.combatMin) return false;
  if (w.night !== undefined && w.night !== s.night) return false;
  if (w.building !== undefined && w.building !== s.building) return false;
  if (w.bossRewardSfx !== undefined && w.bossRewardSfx !== !!s.bossRewardSfx) return false;
  if (w.storylineAct !== undefined && w.storylineAct !== s.storylineAct) return false;
  return true;
}

/** Problems in the tables, as text; empty when they are sound. */
export function validateManifest(tracks: Record<string, TrackDef> = TRACKS, cues: CueDef[] = CUES): string[] {
  const out: string[] = [];
  const ids = new Set<string>();
  for (const [id, t] of Object.entries(tracks)) {
    if (!t.files.length) out.push(`${id}: no delivery file`);
    for (const f of t.files) if (!f.src.startsWith("/audio/")) out.push(`${id}: ${f.src} is outside /audio/`);
    if (!(t.durationSec > 0)) out.push(`${id}: no duration`);
    if (!(t.gain > 0 && t.gain <= 1)) out.push(`${id}: gain outside (0, 1]`);
    if (t.outroFadeSec < 0 || t.outroFadeSec >= t.durationSec) out.push(`${id}: bad outro fade`);
  }
  for (const c of cues) {
    if (ids.has(c.id)) out.push(`cue ${c.id}: defined twice`);
    ids.add(c.id);
    if (!c.playlist.length) out.push(`cue ${c.id}: empty playlist`);
    for (const t of c.playlist) {
      if (!(t in tracks)) out.push(`cue ${c.id}: unknown track ${t}`);
      else if (tracks[t].delivery === "hold") out.push(`cue ${c.id}: withheld track ${t}`);
      else if (c.oneShot && tracks[t].loop) out.push(`cue ${c.id}: a stinger cannot loop (${t})`);
    }
    if (c.gapSec < 0) out.push(`cue ${c.id}: negative gap`);
    if (c.holdSec !== undefined && !(c.holdSec >= 0 && c.when.combatMin !== undefined)) out.push(`cue ${c.id}: holdSec needs combatMin`);
  }
  return out;
}
