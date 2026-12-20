import { BOSS_SFX, type BossSfxId } from "./bossAudio.ts";
import { ELITE_SFX, type EliteSfxId } from "./eliteAudio.ts";

import { LIFE_SFX, type LifeSfxId } from "./lifeAudio.ts";
import { TERRAIN_CAVE_LOOPS } from "./terrain.ts";
import { PLACE_LOOPS, type PlaceLoop } from "./placesAmbience.ts";
import { WEATHER_LOOPS, type WeatherLoop } from "./weatherAmbience.ts";

import { COMBAT_SFX, type CombatSfxId } from "./combat.ts";
import { CREATURE_SFX, type CreatureSfx } from "./creatureAudio.ts";
import { INTERACTION_SFX, PORTAL_BED, type InteractionSfx } from "./interactionAudio.ts";

import { WEAPON_COMBAT_SFX, type WeaponCombatSfx } from "./weaponCombatAudio.ts";

import { STEED_WATER_SFX, type SteedWaterSfx } from "./steedWaterAudio.ts";

import { PORTAL_QUEST_SFX, type PortalQuestSfx } from "./portalQuestAudio.ts";

import { playableLoopFile, playableSfxFiles } from "./delivery.ts";

import type { StorylineSfx } from "./storylineAudio.ts";

/**
 * Recorded sound effects and ambience beds: ElevenLabs Sound Effects (Docs/audio/SFX_MANIFEST.md) and
 * CC0 recordings (AUDIO_ASSET_CREDITS.md in the repository root). The delivery policy selects the
 * playable takes and beds from the repository inventory.
 *
 * Every cue in engine/audio.ts asks here first and falls back to its synthesised version when the
 * recording is not loaded yet (or failed to load), so the game never waits on a download and is
 * never silent. Files are small (a few KB each) and are fetched once, after the first gesture.
 */

/**
 * one-shot effects: name -> number of takes (files are /audio/sfx/<name>_<n>.<ext>, n from 1).
 * Takes 1-2 (hit_l 1-3, block 1, ui 1) are the ElevenLabs originals; the higher numbers are the CC0
 * takes listed in AUDIO_ASSET_CREDITS.md.
 */
export const SFX = {
  swing_l: 2,
  swing_h: 2,
  hit_l: 5,
  hit_h: 4,
  hurt: 2,
  block: 3,
  parry: 2,
  crit: 2,
  dodge: 2,
  death: 2,
  pickup: 2,
  reward: 2,
  quest: 2,
  gate: 2,
  craft: 2,
  chop: 5,
  mine: 5,
  fibre: 2,
  ember: 2,
  growl: 2,
  thud: 2,
  ui: 3,
  /** an action the game refuses (locked recipe, missing materials, pack full, the realm said no) */
  deny: 2,
  step_grass: 5,
  step_dirt: 5,
  step_stone: 5,
  step_wood: 5,
  terrain_soil: 1,
  terrain_stone: 1,
  terrain_ore: 1,
  terrain_rubble: 1,
  // AUDIO-02 Batch 5, nature one-shots. 0 takes until tools/audio02/nature.mjs imports CC0 recordings (it
  // rewrites these five lines); with 0 the engine plays the synthesised versions exactly as before.
  // nature:begin
  owl: 0,
  wolf: 2,
  crow: 0,
  thunder: 1,
  drip: 2,
  // nature:end
  ...BOSS_SFX,
  ...ELITE_SFX,
  ...LIFE_SFX,
  ...COMBAT_SFX,
  ...CREATURE_SFX,
  ...INTERACTION_SFX,
  ...WEAPON_COMBAT_SFX,
  ...STEED_WATER_SFX,
  ...PORTAL_QUEST_SFX,
} as const;
export type SfxId = keyof typeof SFX;

export function storylineFile(id: StorylineSfx): string {
  return `/audio/sfx/${id}_1`;
}

/** seamless ambience loops (files are /audio/amb/<name>.<ext>) */
const WORLD_LOOPS = ["amb_wind", "amb_rain", "amb_forest", "amb_night", "amb_crypt", "amb_water"] as const;
export const LOOPS = [...WORLD_LOOPS, ...PLACE_LOOPS, ...TERRAIN_CAVE_LOOPS, ...WEATHER_LOOPS, PORTAL_BED] as const;
export type LoopId = (typeof LOOPS)[number];

/** delivery formats, best first: Ogg Opus where the browser decodes it, AAC in MP4 everywhere else */
const FORMATS = [
  { ext: "opus", type: 'audio/ogg; codecs="opus"' },
  { ext: "m4a", type: 'audio/mp4; codecs="mp4a.40.2"' },
];

export function sfxFiles(id: SfxId): string[] {
  return Array.from({ length: SFX[id] }, (_, i) => `/audio/sfx/${id}_${i + 1}`);
}
export function loopFile(id: LoopId): string {
  return `/audio/amb/${id}`;
}

/**
 * Which of `n` takes to play: random, but never `last` again when there is a choice.
 * `r` is a number in [0, 1), Math.random() in the game.
 */
export function pickTake(n: number, last: number | undefined, r: number): number {
  if (n <= 1) return 0;
  if (last === undefined || last < 0 || last >= n) return Math.min(n - 1, Math.floor(r * n));
  // choose among the other n - 1 takes, evenly
  const i = Math.min(n - 2, Math.floor(r * (n - 1)));
  return i >= last ? i + 1 : i;
}

export type PlayOpts = { vol?: number; rate?: number; pan?: number; delay?: number; dest?: AudioNode };
type Loop = { gain: GainNode; source: AudioBufferSourceNode | null; fadeIn?: { target: number; time: number } };

export class Samples {
  private ctx: AudioContext;
  private bufs = new Map<string, AudioBuffer[]>();
  private last = new Map<string, number>();
  /** each take's loudness (see `level`), parallel to `bufs` */
  private levels = new Map<string, number[]>();
  private loops = new Map<LoopId, Loop>();
  private requestedPlaces = new Set<PlaceLoop>();
  private requestedLife = new Set<LifeSfxId>();
  private requestedLoops = new Set<LoopId>();
  private requestedWeather = new Set<WeatherLoop>();
  private requestedEncounter = new Set<BossSfxId | EliteSfxId>();
  private requestedCreature = new Set<CreatureSfx>();
  private requestedCombat = new Set<CombatSfxId>();
  private lazyRequested = new Set<InteractionSfx | typeof PORTAL_BED>();
  private requestedWeaponCombat = new Set<WeaponCombatSfx>();
  private requestedSteedWater = new Set<SteedWaterSfx>();
  private requestedPortalQuest = new Set<PortalQuestSfx>();
  private exts: string[];
  private storylineLoads = new Map<StorylineSfx, Promise<void>>();
  loaded = 0;
  failed: string[] = [];

  constructor(ctx: AudioContext) {
    this.ctx = ctx;
    const probe = typeof document !== "undefined" ? document.createElement("audio") : null;
    this.exts = FORMATS.filter((f) => !probe || probe.canPlayType(f.type) !== "").map((f) => f.ext);
    if (!this.exts.includes("m4a")) this.exts.push("m4a");
  }

  /** Fetch and decode eager effects and beds, small and frequent sounds first. Never rejects. */
  async load() {
    const jobs: [string, string][] = [];
    for (const id of Object.keys(SFX) as SfxId[]) {
      if (id in LIFE_SFX || id in BOSS_SFX || id in ELITE_SFX || Object.hasOwn(COMBAT_SFX, id) || Object.hasOwn(CREATURE_SFX, id) || Object.hasOwn(INTERACTION_SFX, id)
          || Object.hasOwn(WEAPON_COMBAT_SFX, id) || Object.hasOwn(STEED_WATER_SFX, id) || Object.hasOwn(PORTAL_QUEST_SFX, id)) continue;
      for (const f of playableSfxFiles(sfxFiles(id))) jobs.push([id, f]);
    }
    for (const id of WORLD_LOOPS) jobs.push([id, playableLoopFile(loopFile(id))]);
    // a few at a time, so the first fight does not queue behind the ambience beds
    let next = 0;
    const worker = async () => {
      while (next < jobs.length) {
        const [id, base] = jobs[next++];
        await this.loadFile(id, base);
      }
    };
    await Promise.all([worker(), worker(), worker(), worker()]);
  }

  requestEncounter(id: BossSfxId | EliteSfxId) {
    if (this.requestedEncounter.has(id)) return;
    this.requestedEncounter.add(id);
    const [base] = sfxFiles(id);
    void this.fetchOne(base).then((buffer) => {
      if (!buffer) {
        this.failed.push(base);
        return;
      }
      this.bufs.set(id, [buffer]);
      this.loaded++;
    });
  }

  requestLife(id: LifeSfxId) {
    if (this.requestedLife.has(id)) return;
    this.requestedLife.add(id);
    const [base] = sfxFiles(id);
    void this.fetchOne(base).then((buffer) => {
      if (!buffer) {
        this.failed.push(base);
        return;
      }
      this.bufs.set(id, [buffer]);
      this.loaded++;
    });
  }

  requestLoop(id: (typeof TERRAIN_CAVE_LOOPS)[number]) {
    if (this.requestedLoops.has(id)) return;
    this.requestedLoops.add(id);
    void this.loadFile(id, loopFile(id));
  }

  private async loadFile(id: string, base: string) {
    const buf = await this.fetchOne(base);
    if (!buf) {
      this.failed.push(base);
      return;
    }
    const list = this.bufs.get(id) ?? [];
    list.push(buf);
    this.bufs.set(id, list);
    // Levels only matter between takes; scanning a bed allocates an array the size of the loop.
    if (!(LOOPS as readonly string[]).includes(id)) {
      const lv = this.levels.get(id) ?? [];
      lv.push(level(buf));
      this.levels.set(id, lv);
    }
    this.loaded++;
    const l = this.loops.get(id as LoopId);
    if (l && !l.source) this.startLoop(id as LoopId, l);
  }

  requestCombat(id: CombatSfxId) {
    if (this.requestedCombat.has(id)) return;
    this.requestedCombat.add(id);
    const [base] = sfxFiles(id);
    void this.fetchOne(base).then((buf) => {
      if (!buf) {
        this.failed.push(base);
        return;
      }
      this.bufs.set(id, [buf]);
      this.loaded++;
    });
  }
  async loadCreature(id: CreatureSfx) {
    if (this.requestedCreature.has(id)) return;
    this.requestedCreature.add(id);
    const [base] = sfxFiles(id);
    const buf = await this.fetchOne(base);
    if (!buf) {
      this.failed.push(base);
      return;
    }
    this.bufs.set(id, [buf]);
    this.loaded++;
  }

  async loadInteraction(id: InteractionSfx | typeof PORTAL_BED) {
    if (this.lazyRequested.has(id)) return;
    this.lazyRequested.add(id);
    const base = id === PORTAL_BED ? loopFile(id) : sfxFiles(id)[0];
    const buf = await this.fetchOne(base);
    if (!buf) {
      this.failed.push(base);
      return;
    }
    this.bufs.set(id, [buf]);
    this.loaded++;
    if (id === PORTAL_BED) {
      const l = this.loops.get(id);
      if (l && !l.source) this.startLoop(id, l);
    }
  }

  async loadWeaponCombat(id: WeaponCombatSfx) {
    if (this.requestedWeaponCombat.has(id)) return;
    this.requestedWeaponCombat.add(id);
    const buffers = (await Promise.all(sfxFiles(id).map(async (base) => {
      const buffer = await this.fetchOne(base);
      if (!buffer) this.failed.push(base);
      return buffer;
    }))).filter((buffer): buffer is AudioBuffer => buffer !== null);
    if (!buffers.length) return;
    this.bufs.set(id, buffers);
    this.levels.set(id, buffers.map(level));
    this.loaded += buffers.length;
  }

  async loadSteedWater(id: SteedWaterSfx) {
    if (this.requestedSteedWater.has(id)) return;
    this.requestedSteedWater.add(id);
    const [base] = sfxFiles(id);
    const buf = await this.fetchOne(base);
    if (!buf) {
      this.failed.push(base);
      return;
    }
    this.bufs.set(id, [buf]);
    this.loaded++;
  }

  async loadPortalQuest(id: PortalQuestSfx) {
    if (this.requestedPortalQuest.has(id)) return;
    this.requestedPortalQuest.add(id);
    const [base] = sfxFiles(id);
    const buf = await this.fetchOne(base);
    if (!buf) {
      this.failed.push(base);
      return;
    }
    this.bufs.set(id, [buf]);
    this.loaded++;
  }

  duration(id: SfxId | StorylineSfx) {
    return this.bufs.get(id)?.[0]?.duration ?? 0;
  }

  private async fetchOne(base: string): Promise<AudioBuffer | null> {
    for (const ext of this.exts) {
      try {
        const r = await fetch(`${base}.${ext}`);
        if (!r.ok) continue;
        const data = await r.arrayBuffer();
        return await new Promise<AudioBuffer>((ok, bad) => this.ctx.decodeAudioData(data, ok, bad));
      } catch {
        // try the next format
      }
    }
    return null;
  }

  has(id: string) {
    return (this.bufs.get(id)?.length ?? 0) > 0;
  }

  loadStoryline(id: StorylineSfx): Promise<void> {
    const cached = this.storylineLoads.get(id);
    if (cached) return cached;
    const base = storylineFile(id);
    const loaded = this.fetchOne(base).then((buf) => {
      if (!buf) {
        this.failed.push(base);
        return;
      }
      this.bufs.set(id, [buf]);
      this.loaded++;
    });
    this.storylineLoads.set(id, loaded);
    return loaded;
  }

  /**
   * Choose the next take of a recorded effect, never the one that played last, with the gain that
   * matches it to its siblings; null when none is loaded. `play` uses this, and so does positional
   * playback (engine/audio.ts), so there is one variation system for every cue.
   */
  take(id: SfxId | StorylineSfx, r: number = Math.random()): { buffer: AudioBuffer; trim: number } | null {
    const list = this.bufs.get(id);
    if (!list?.length) return null;
    const i = pickTake(list.length, this.last.get(id), r);
    this.last.set(id, i);
    return { buffer: list[i], trim: this.trim(id, i) };
  }

  /** Play one take of a recorded effect; false when it is not available (the caller synthesises instead). */
  play(id: SfxId | StorylineSfx, dest: AudioNode, o: PlayOpts = {}): boolean {
    // never the same take twice running when there is a choice
    const take = this.take(id);
    if (!take) return false;
    const c = this.ctx;
    const t = c.currentTime + (o.delay ?? 0);
    const src = c.createBufferSource();
    src.buffer = take.buffer;
    src.playbackRate.value = o.rate ?? 1;
    const g = c.createGain();
    g.gain.value = (o.vol ?? 1) * take.trim;
    src.connect(g);
    if (o.pan && c.createStereoPanner) {
      const p = c.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, o.pan));
      g.connect(p).connect(o.dest ?? dest);
    } else g.connect(o.dest ?? dest);
    src.start(t);
    src.onended = () => g.disconnect();
    return true;
  }

  /**
   * Gain that brings take `i` to the loudness of its siblings (their geometric mean), so that one
   * take of a cue is never a jump louder or quieter than the other; at most +-6 dB.
   */
  private trim(id: string, i: number) {
    const lv = this.levels.get(id);
    if (!lv || lv.length < 2 || !(lv[i] > 0)) return 1;
    const mean = Math.exp(lv.reduce((a, v) => a + Math.log(Math.max(v, 1e-6)), 0) / lv.length);
    return Math.max(0.5, Math.min(2, mean / lv[i]));
  }

  /** A looping bed on `dest`, silent until its level is set; it starts as soon as its file arrives. */
  loop(id: LoopId, dest: AudioNode, fadeIn?: Loop["fadeIn"]): GainNode {
    const have = this.loops.get(id);
    if (have) return have.gain;
    const gain = this.ctx.createGain();
    gain.gain.value = 0;
    gain.connect(dest);
    const l: Loop = { gain, source: null, fadeIn };
    this.loops.set(id, l);
    if (this.has(id)) this.startLoop(id, l);
    return gain;
  }

  placeLoop(id: PlaceLoop, dest: AudioNode) {
    const gain = this.loop(id, dest);
    if (!this.requestedPlaces.has(id)) {
      this.requestedPlaces.add(id);
      const base = loopFile(id);
      void this.fetchOne(base).then((buffer) => {
        if (!buffer) {
          this.failed.push(base);
          return;
        }
        this.bufs.set(id, [buffer]);
        this.loaded++;
        const active = this.loops.get(id);
        if (active && !active.source) this.startLoop(id, active);
      });
    }
    return gain;
  }

  /** whether a bed is actually sounding (so the synthesised stand-in can step back) */
  looping(id: LoopId) {
    return !!this.loops.get(id)?.source;
  }

  weatherLoop(id: WeatherLoop, dest: AudioNode) {
    const gain = this.loop(id, dest);
    if (!this.requestedWeather.has(id)) {
      this.requestedWeather.add(id);
      const base = loopFile(id);
      void this.fetchOne(base).then((buffer) => {
        if (!buffer) {
          this.failed.push(base);
          return;
        }
        this.bufs.set(id, [buffer]);
        this.loaded++;
        const active = this.loops.get(id);
        if (active && !active.source) this.startLoop(id, active);
      });
    }
    return gain;
  }

  releasePlaceLoop(id: PlaceLoop) {
    const active = this.loops.get(id);
    if (!active) return;
    this.loops.delete(id);
    if (!active.source) {
      active.gain.disconnect();
      return;
    }
    const now = this.ctx.currentTime;
    active.gain.gain.setTargetAtTime(0, now, 0.23);
    active.source.onended = () => active.gain.disconnect();
    active.source.stop(now + 1.4);
  }

  releaseWeatherLoop(id: WeatherLoop) {
    const active = this.loops.get(id);
    if (!active) return;
    this.loops.delete(id);
    if (!active.source) {
      active.gain.disconnect();
      return;
    }
    const t = this.ctx.currentTime;
    active.gain.gain.setTargetAtTime(0, t, 0.4);
    active.source.onended = () => {
      active.source?.disconnect();
      active.gain.disconnect();
    };
    active.source.stop(t + 2.4);
  }

  stopPortalLoop(fade: number) {
    const l = this.loops.get(PORTAL_BED);
    if (!l) return;
    this.loops.delete(PORTAL_BED);
    if (!l.source) {
      l.gain.disconnect();
      return;
    }
    const now = this.ctx.currentTime;
    l.gain.gain.cancelScheduledValues(now);
    l.gain.gain.setValueAtTime(l.gain.gain.value, now);
    l.gain.gain.linearRampToValueAtTime(0, now + fade);
    l.source.onended = () => l.gain.disconnect();
    l.source.stop(now + fade);
  }

  private startLoop(id: LoopId, l: Loop) {
    const buf = this.bufs.get(id)?.[0];
    if (!buf) return;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    src.connect(l.gain);
    // a random start point, so two visits never begin on the same bird
    src.start(0, Math.random() * buf.duration);
    if (l.fadeIn) l.gain.gain.setTargetAtTime(l.fadeIn.target, this.ctx.currentTime, l.fadeIn.time);
    l.source = src;
  }
}

/**
 * How loud a take sounds: the RMS of its loudest 50 ms window, which follows the impact a player
 * hears rather than the silence around it (whole-file averages call a short footstep near-silent).
 */
export function level(buf: { numberOfChannels: number; sampleRate: number; length: number; getChannelData(ch: number): Float32Array }) {
  const win = Math.max(1, Math.floor(buf.sampleRate * 0.05));
  const sq = new Float64Array(buf.length);
  for (let ch = 0; ch < buf.numberOfChannels; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < d.length; i++) sq[i] += d[i] * d[i];
  }
  let sum = 0;
  let best = 0;
  for (let i = 0; i < sq.length; i++) {
    sum += sq[i];
    if (i >= win) sum -= sq[i - win];
    if (sum > best) best = sum;
  }
  return Math.sqrt(best / (Math.min(win, sq.length) * buf.numberOfChannels));
}
