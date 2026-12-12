/**
 * The recorded soundtrack as data. Adding a boss, combat, region or atmosphere track is a new
 * entry in TRACKS (with its files under web/public/audio/music) and a new or edited entry in CUES;
 * no code changes. Scenes that no cue claims keep the synthesised theme from engine/music.ts.
 * Docs/audio/AUDIO_MANIFEST.md describes every track and how it was measured.
 */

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
};

export const TRACKS = {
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
  // ElevenLabs Music v2.5, generated 2026-12-12 on the owner's Free plan (Docs/audio/RIGHTS_ELEVENLABS_FREE.md).
  // 40 s each; gain matched to War of the Veyrmarch's integrated loudness (capped at 1).
  el_hearthfen_hearth: {
    title: "Hearthfen Hearth",
    files: [
      { src: "/audio/music/el-hearthfen-hearth.opus", type: 'audio/ogg; codecs="opus"' },
      { src: "/audio/music/el-hearthfen-hearth.m4a", type: 'audio/mp4; codecs="mp4a.40.2"' },
    ],
    source: "Docs/audio/source/elevenlabs-free/hearthfen-hearth.mp3",
    durationSec: 40.01,
    gain: 0.82,
    outroFadeSec: 3,
  },
  el_giant_forest: {
    title: "Under the Giant Forest",
    files: [
      { src: "/audio/music/el-giant-forest.opus", type: 'audio/ogg; codecs="opus"' },
      { src: "/audio/music/el-giant-forest.m4a", type: 'audio/mp4; codecs="mp4a.40.2"' },
    ],
    source: "Docs/audio/source/elevenlabs-free/giant-forest.mp3",
    durationSec: 40.01,
    gain: 0.48,
    outroFadeSec: 0,
  },
  el_cookies_hill: {
    title: "Cookie's Hill Lullaby",
    files: [
      { src: "/audio/music/el-cookies-hill.opus", type: 'audio/ogg; codecs="opus"' },
      { src: "/audio/music/el-cookies-hill.m4a", type: 'audio/mp4; codecs="mp4a.40.2"' },
    ],
    source: "Docs/audio/source/elevenlabs-free/cookies-hill.mp3",
    durationSec: 40.01,
    gain: 0.66,
    outroFadeSec: 3,
  },
  el_kingsbridge_road: {
    title: "The Kingsbridge Road",
    files: [
      { src: "/audio/music/el-kingsbridge-road.opus", type: 'audio/ogg; codecs="opus"' },
      { src: "/audio/music/el-kingsbridge-road.m4a", type: 'audio/mp4; codecs="mp4a.40.2"' },
    ],
    source: "Docs/audio/source/elevenlabs-free/kingsbridge-road.mp3",
    durationSec: 40.01,
    gain: 0.55,
    outroFadeSec: 0,
  },
  el_harrenvale_kingdom: {
    title: "Harrenvale Market",
    files: [
      { src: "/audio/music/el-harrenvale-kingdom.opus", type: 'audio/ogg; codecs="opus"' },
      { src: "/audio/music/el-harrenvale-kingdom.m4a", type: 'audio/mp4; codecs="mp4a.40.2"' },
    ],
    source: "Docs/audio/source/elevenlabs-free/harrenvale-kingdom.mp3",
    durationSec: 40.01,
    gain: 0.59,
    outroFadeSec: 0,
  },
  el_blackwood_hunt: {
    title: "Blackwood Horns",
    files: [
      { src: "/audio/music/el-blackwood-hunt.opus", type: 'audio/ogg; codecs="opus"' },
      { src: "/audio/music/el-blackwood-hunt.m4a", type: 'audio/mp4; codecs="mp4a.40.2"' },
    ],
    source: "Docs/audio/source/elevenlabs-free/blackwood-hunt.mp3",
    durationSec: 40.01,
    gain: 0.64,
    outroFadeSec: 0,
  },
  el_dark_mire: {
    title: "Bells Under the Mire",
    files: [
      { src: "/audio/music/el-dark-mire.opus", type: 'audio/ogg; codecs="opus"' },
      { src: "/audio/music/el-dark-mire.m4a", type: 'audio/mp4; codecs="mp4a.40.2"' },
    ],
    source: "Docs/audio/source/elevenlabs-free/dark-mire.mp3",
    durationSec: 40.01,
    gain: 0.45,
    outroFadeSec: 0,
  },
  el_undead_wasteland: {
    title: "Ash Without Birds",
    files: [
      { src: "/audio/music/el-undead-wasteland.opus", type: 'audio/ogg; codecs="opus"' },
      { src: "/audio/music/el-undead-wasteland.m4a", type: 'audio/mp4; codecs="mp4a.40.2"' },
    ],
    source: "Docs/audio/source/elevenlabs-free/undead-wasteland.mp3",
    durationSec: 40.01,
    gain: 0.48,
    outroFadeSec: 0,
  },
  el_lanternvein_mine: {
    title: "Lanternvein",
    files: [
      { src: "/audio/music/el-lanternvein-mine.opus", type: 'audio/ogg; codecs="opus"' },
      { src: "/audio/music/el-lanternvein-mine.m4a", type: 'audio/mp4; codecs="mp4a.40.2"' },
    ],
    source: "Docs/audio/source/elevenlabs-free/lanternvein-mine.mp3",
    durationSec: 40.01,
    gain: 0.51,
    outroFadeSec: 0,
  },
  el_cookies_castle_depths: {
    title: "Painted Wood, Then Brass",
    files: [
      { src: "/audio/music/el-cookies-castle-depths.opus", type: 'audio/ogg; codecs="opus"' },
      { src: "/audio/music/el-cookies-castle-depths.m4a", type: 'audio/mp4; codecs="mp4a.40.2"' },
    ],
    source: "Docs/audio/source/elevenlabs-free/cookies-castle-depths.mp3",
    durationSec: 40.01,
    gain: 1.0,
    outroFadeSec: 0,
  },
  el_royal_kennels: {
    title: "The Royal Kennels",
    files: [
      { src: "/audio/music/el-royal-kennels.opus", type: 'audio/ogg; codecs="opus"' },
      { src: "/audio/music/el-royal-kennels.m4a", type: 'audio/mp4; codecs="mp4a.40.2"' },
    ],
    source: "Docs/audio/source/elevenlabs-free/royal-kennels.mp3",
    durationSec: 40.01,
    gain: 1.0,
    outroFadeSec: 0,
  },
  el_black_keep: {
    title: "The Black Keep",
    files: [
      { src: "/audio/music/el-black-keep.opus", type: 'audio/ogg; codecs="opus"' },
      { src: "/audio/music/el-black-keep.m4a", type: 'audio/mp4; codecs="mp4a.40.2"' },
    ],
    source: "Docs/audio/source/elevenlabs-free/black-keep.mp3",
    durationSec: 40.01,
    gain: 0.63,
    outroFadeSec: 0,
  },
  el_dead_citadel: {
    title: "The Kneeling Court",
    files: [
      { src: "/audio/music/el-dead-citadel.opus", type: 'audio/ogg; codecs="opus"' },
      { src: "/audio/music/el-dead-citadel.m4a", type: 'audio/mp4; codecs="mp4a.40.2"' },
    ],
    source: "Docs/audio/source/elevenlabs-free/dead-citadel.mp3",
    durationSec: 40.01,
    gain: 0.47,
    outroFadeSec: 0,
  },
  el_boss_cookie: {
    title: "Cookie's Toy Waltz",
    files: [
      { src: "/audio/music/el-boss-cookie.opus", type: 'audio/ogg; codecs="opus"' },
      { src: "/audio/music/el-boss-cookie.m4a", type: 'audio/mp4; codecs="mp4a.40.2"' },
    ],
    source: "Docs/audio/source/elevenlabs-free/boss-cookie.mp3",
    durationSec: 40.01,
    gain: 0.44,
    outroFadeSec: 0,
  },
  el_boss_boe: {
    title: "Boe Off the Leash",
    files: [
      { src: "/audio/music/el-boss-boe.opus", type: 'audio/ogg; codecs="opus"' },
      { src: "/audio/music/el-boss-boe.m4a", type: 'audio/mp4; codecs="mp4a.40.2"' },
    ],
    source: "Docs/audio/source/elevenlabs-free/boss-boe.mp3",
    durationSec: 40.01,
    gain: 0.53,
    outroFadeSec: 0,
  },
  el_boss_finlay: {
    title: "Finlay, Captain of the March",
    files: [
      { src: "/audio/music/el-boss-finlay.opus", type: 'audio/ogg; codecs="opus"' },
      { src: "/audio/music/el-boss-finlay.m4a", type: 'audio/mp4; codecs="mp4a.40.2"' },
    ],
    source: "Docs/audio/source/elevenlabs-free/boss-finlay.mp3",
    durationSec: 40.01,
    gain: 0.58,
    outroFadeSec: 0,
  },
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
};

/** every mode in which the player is in the world, menus over play and death included */
export const WORLD_MODES = ["play", "bag", "talk", "dead", "reward", "pause", "shop", "journal", "map"];

/** First match wins, so put the narrow cues (a boss, a region, combat) above the broad ones. */
export const CUES: CueDef<TrackId>[] = [
  { id: "menu", when: { modes: ["title", "create"] }, playlist: ["veyrmarch_chronicle"], gapSec: 6 },
  // the Grave King has his own piece, from his introduction to his fall; no other boss uses it
  { id: "grave_king", when: { modes: WORLD_MODES, boss: ["grave_king"] }, playlist: ["the_grave_kings_awakening"], gapSec: 0 },
  // every other boss (AUDIO-02): one recorded boss piece in place of their synthesised themes.
  // Remove this line to give those bosses their synthesised themes back.
  // each boss with their own ElevenLabs piece (2026-12-12); any boss not named here falls through to "boss"
  { id: "boss_cookie", when: { modes: WORLD_MODES, boss: ["cookie"] }, playlist: ["el_boss_cookie"], gapSec: 0 },
  { id: "boss_boe", when: { modes: WORLD_MODES, boss: ["boe"] }, playlist: ["el_boss_boe"], gapSec: 0 },
  { id: "boss_finlay", when: { modes: WORLD_MODES, boss: ["finlay"] }, playlist: ["el_boss_finlay"], gapSec: 0 },
  { id: "boss", when: { modes: WORLD_MODES, boss: true }, playlist: ["cc0_sinister_boss_appears"], gapSec: 0 },
  // fighting outside a boss room; three pieces in rotation so long fights don't loop one track (AUDIO-02)
  { id: "combat", when: { modes: WORLD_MODES, boss: false, combatMin: 0.5 }, playlist: ["war_of_the_veyrmarch", "cc0_battle_theme_a", "cc0_battle_theme_b"], gapSec: 0, holdSec: 8 },
  // one piece per region or zone (ElevenLabs, 2026-12-12), out of combat and outside boss fights.
  // Overworld regions come from regionAt(); other zones are matched by zone id.
  { id: "hearthfen", when: { modes: WORLD_MODES, boss: false, regions: ["hearthfen"] }, playlist: ["el_hearthfen_hearth"], gapSec: 25 },
  { id: "forest", when: { modes: WORLD_MODES, boss: false, zones: ["over"], regions: ["forest"] }, playlist: ["el_giant_forest"], gapSec: 25 },
  { id: "cookies_hill", when: { modes: WORLD_MODES, boss: false, regions: ["castle", "nursery"] }, playlist: ["el_cookies_hill"], gapSec: 20 },
  { id: "kingsbridge", when: { modes: WORLD_MODES, boss: false, regions: ["bridge", "gate"] }, playlist: ["el_kingsbridge_road"], gapSec: 25 },
  { id: "cookies_castle", when: { modes: WORLD_MODES, boss: false, regions: ["dungeon"] }, playlist: ["el_cookies_castle_depths"], gapSec: 15 },
  { id: "kingdom", when: { modes: WORLD_MODES, boss: false, zones: ["kingdom"] }, playlist: ["el_harrenvale_kingdom"], gapSec: 25 },
  { id: "hunt", when: { modes: WORLD_MODES, boss: false, zones: ["hunt"] }, playlist: ["el_blackwood_hunt"], gapSec: 25 },
  { id: "kennel", when: { modes: WORLD_MODES, boss: false, zones: ["kennel"] }, playlist: ["el_royal_kennels"], gapSec: 15 },
  { id: "mire", when: { modes: WORLD_MODES, boss: false, zones: ["mire"] }, playlist: ["el_dark_mire"], gapSec: 25 },
  { id: "keep", when: { modes: WORLD_MODES, boss: false, zones: ["keep"] }, playlist: ["el_black_keep"], gapSec: 15 },
  { id: "waste", when: { modes: WORLD_MODES, boss: false, zones: ["waste"] }, playlist: ["el_undead_wasteland"], gapSec: 25 },
  { id: "citadel", when: { modes: WORLD_MODES, boss: false, zones: ["citadel"] }, playlist: ["el_dead_citadel"], gapSec: 15 },
  { id: "mine", when: { modes: WORLD_MODES, boss: false, zones: ["mine"] }, playlist: ["el_lanternvein_mine"], gapSec: 15 },
  { id: "world", when: { modes: WORLD_MODES, indoor: false, boss: false }, playlist: ["the_forgotten_kingdom", "veyrmarch_chronicle"], gapSec: 20 },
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
    for (const t of c.playlist) if (!(t in tracks)) out.push(`cue ${c.id}: unknown track ${t}`);
    if (c.gapSec < 0) out.push(`cue ${c.id}: negative gap`);
    if (c.holdSec !== undefined && !(c.holdSec >= 0 && c.when.combatMin !== undefined)) out.push(`cue ${c.id}: holdSec needs combatMin`);
  }
  return out;
}
