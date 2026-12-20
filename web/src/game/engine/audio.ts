import type { Music, ThemeId } from "./music";
import { Soundtrack, type SoundtrackState } from "../../audio/player";
import type { Scene } from "../../audio/manifest";
import { STORYLINE_STINGERS, type StorylineEvent } from "../../audio/storylineAudio";
import { Samples, type SfxId, type PlayOpts } from "../../audio/samples";
import { BOSS_AUDIO_PROFILES, BOSS_SFX, type BossAudioEvent, type BossSfxId } from "../../audio/bossAudio";
import { eliteCue, type EliteAudioEvent } from "../../audio/eliteAudio";
import type { CraftAudioEvent, GatherAudioEvent, LifeSfxId, UiAudioEvent } from "../../audio/lifeAudio";
import { caveLevels, terrainVoice, type TerrainAudioEvent } from "../../audio/terrain";
import { PLACE_AMBIENCE, PLACE_LOOPS, inPlaceWorld, scenePlace, type PlaceAmbienceEvent, type PlaceLoop } from "../../audio/placesAmbience";
import { inWeatherWorld, weatherBedGain, weatherLevel, WEATHER_LOOPS, type AudioSeason, type WeatherAmbience, type WeatherLoop } from "../../audio/weatherAmbience";
import type { CombatAudioEvent, CombatSfxId } from "../../audio/combat";
import { CREATURE_IDLE_SECONDS, creatureCue, type CreatureAudioEvent, type CreatureSfx } from "../../audio/creatureAudio";
import { interactionCue, PORTAL_BED, type InteractionAudioEvent, type InteractionOneShot } from "../../audio/interactionAudio";
import { weaponCue, type WeaponHitEvent } from "../../audio/weaponCombatAudio";
import { advanceHooves, RESTING_HOOVES, steedCue, waterCue, type SteedAudioEvent, type WaterAudioEvent } from "../../audio/steedWaterAudio";
import { enteredZone, QUEST_STINGERS, REALM_CUES, questStingerKey, type QuestStingerEvent, type RealmAudioEvent } from "../../audio/portalQuestAudio";
import { SpatialAudio } from "../../audio/audio02/spatialAudio";
import { FootstepDriver, type FootstepInput } from "../../audio/audio02/footsteps";
import type { Vec3 } from "../../audio/audio02/types";
import {
  DEFAULT_LISTENER,
  DEFAULT_VOLUMES,
  farSpot,
  footstepCue,
  gatherVoice,
  natureVoice,
  mixLevels,
  setVolumeState,
  sidePan,
  spatialPlan,
  spentVoice,
  type At,
  type GatherVoice,
  type Listener,
  type NatureId,
  type SpatialPlan,
  type VolumeKind,
  type VolumeState,
} from "../../audio/audio02/engineBridge";

export type { At } from "../../audio/audio02/engineBridge";

/**
 * Sound effects and ambience. Recorded effects and beds (ElevenLabs and CC0, audio/samples.ts) load after
 * the first gesture; until they arrive, or if they fail, every cue is built from oscillators and
 * filtered noise, so sound starts instantly on a phone and is never missing. iOS only allows audio
 * after a touch, so `unlock` is called from the Start button.
 *
 * AUDIO-02: four levels (master, music, ambience, effects), and positional sound. Combat, gathering
 * and creature cues take an optional last argument `at` ({ pos, eventId?, vol? }): with it, the
 * recorded take plays through a PannerNode from that place (distance fade, direction, culled when
 * too far), the synthesised layers are panned and faded to match, and a replicated `eventId` plays
 * once. Without it a cue sounds exactly as before. `setListener` places the ears; `stepFor` steps
 * characters the game does not step itself (remote players).
 */

const LULLABY = [
  // Caller Cookie, button and bow, count the toys and don't be slow.
  76, 79, 76, 72, 74, 76, 74, 71, 72, 74, 76, 79, 81, 79, 76, 74, 72, 71, 72, 74, 72, 67, 69, 71, 72,
];

const midi = (n: number) => 440 * Math.pow(2, (n - 69) / 12);

export class Audio {
  ctx: AudioContext | null = null;
  private master!: GainNode;
  private sfx!: GainNode;
  private amb!: GainNode;
  private mus!: GainNode;
  private stinger!: GainNode;
  private stingerUntil = 0;
  private noise!: AudioBuffer;
  private windGain!: GainNode;
  private waterGain!: GainNode;
  private nightGain!: GainNode;
  private boxGain!: GainNode;
  private boxStep = 0;
  private boxNext = 0;
  private boxRate = 1;
  private birdNext = 0;
  private forgeNext = 0;
  private music: Music | null = null;
  private musicLoading: Promise<void> | null = null;
  private rainGain!: GainNode;
  private leafGain!: GainNode;
  private moanGain!: GainNode;
  private wet!: GainNode;
  private farNext = 0;
  private dripNext = 0;
  private thunderNext = 0;
  private gust = 0;
  /** how far the ambience is pulled down under a fight, 0..1 */
  private duck = 0;
  private eliteUntil = 0;
  /** levels 0..1; ambience follows effects until it is set on its own (AUDIO-02) */
  private volState: VolumeState = { vol: { ...DEFAULT_VOLUMES }, ambienceLinked: true };
  private get vol() {
    return this.volState.vol;
  }
  /** positional playback for recorded takes; null until the first gesture */
  private spatial: SpatialAudio | null = null;
  /** placed nature voices (owl, wolf, crow) go into the ambience bus, so the ambience slider and ducking reach them */
  private spatialAmb: SpatialAudio | null = null;
  private listener: Listener = { ...DEFAULT_LISTENER };
  /** while a positional cue runs: where it is, and the level and pan for its synthesised layers */
  private scope: (SpatialPlan & { at: At }) | null = null;
  /** replicated event ids already sounded, oldest first (a multiplayer echo plays once) */
  private seen: string[] = [];
  private seenSet = new Set<string>();
  private creatureIdleNext = new Map<CreatureSfx, number>();
  /** footsteps for characters the game does not step itself, driven by distance travelled */
  readonly footsteps = new FootstepDriver({
    play: (cue, o = {}) => {
      const f = footstepCue(cue);
      if (!f) return "silent-cue";
      this.step(f.surface, o.pos ? { pos: o.pos, vol: (o.volume ?? 1) * (f.land ? 1.4 : 1) } : undefined);
      return "played";
    },
  });
  enabled = true;
  muted = false;
  /** music alone switched off; effects and ambience carry on */
  musicMuted = false;
  /** recorded music: straight to the master, past the room and the compressor it was not mixed for */
  private rec!: GainNode;
  private soundtrack: Soundtrack | null = null;
  /** recorded effects and ambience beds; null until the first gesture */
  private samples: Samples | null = null;
  private pendingStoryline: StorylineEvent | null = null;
  private bed!: Record<"wind" | "rain" | "forest" | "night" | "crypt" | "water", GainNode>;
  private cave!: { drips: GainNode; deep: GainNode };
  private terrainLast: { event: TerrainAudioEvent["type"]; cue: SfxId; rate: number; recorded: boolean } | null = null;
  private terrainCave = caveLevels("", "");
  private terrainCount = 0;
  private portalZone: string | null = null;
  /** the scene of the last frame, so that a gesture can start its music at once */
  private scene: Scene | null = null;
  private placeOverride: { zone: string; region: string; event: Extract<PlaceAmbienceEvent, { type: "enter" }> } | null = null;
  private placeGains = new Map<PlaceLoop, number>();
  private weatherOverride: { zone: string; sky: WeatherAmbience } | null = null;
  private audioSeason: AudioSeason | null = null;
  private weatherGains = new Map<WeatherLoop, number>();
  private hoofCadence = RESTING_HOOVES;
  /** ambience sits under the effects at a fixed share of the effects level */
  private get ambLevel() {
    return 0.62 * this.vol.ambience;
  }
  private levels() {
    const l = mixLevels(this.vol, { muted: this.muted, musicMuted: this.musicMuted, duck: this.duck });
    const stinger = this.stingerUntil && this.musicOn;
    if (stinger || this.eliteUntil) {
      const gain = stinger ? 0.42 : 0.55;
      l.mus *= gain;
      l.rec *= gain;
    }
    if (stinger) l.amb *= 0.67;
    if (this.eliteUntil) l.amb = Math.min(l.amb, this.ambLevel * 0.65);
    return l;
  }
  private get musicOn() {
    return this.enabled && !this.muted && !this.musicMuted && this.vol.music > 0;
  }

  constructor() {
    // browsers only allow sound after a gesture: the first touch, click or key anywhere wakes it
    if (typeof window === "undefined") return;
    // it stays for the page's life: a later piece may also need its play() to come from a gesture
    const wake = () => this.unlock();
    for (const e of ["pointerdown", "keydown", "touchend"]) window.addEventListener(e, wake, true);
  }

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      const c = this.ctx;
      this.master = c.createGain();
      this.master.gain.value = this.levels().master;
      this.master.connect(c.destination);
      // the mix bus: glue compression, then a little weight below and air above
      const low = c.createBiquadFilter();
      low.type = "lowshelf";
      low.frequency.value = 110;
      low.gain.value = 3;
      const air = c.createBiquadFilter();
      air.type = "highshelf";
      air.frequency.value = 6500;
      // only a touch of air: more made birdsong and bright effects shrill on small speakers
      air.gain.value = 1;
      const comp = c.createDynamicsCompressor();
      comp.threshold.value = -16;
      comp.knee.value = 12;
      comp.ratio.value = 3.5;
      comp.attack.value = 0.006;
      comp.release.value = 0.22;
      comp.connect(low).connect(air).connect(this.master);
      // one shared room: a generated impulse, darker and longer in the tail
      const verb = c.createConvolver();
      verb.buffer = this.impulse(2.8);
      this.wet = c.createGain();
      this.wet.gain.value = 0.2;
      const pre = c.createDelay(0.1);
      pre.delayTime.value = 0.022;
      pre.connect(verb).connect(this.wet).connect(comp);
      const send = (from: GainNode, amt: number) => {
        const g = c.createGain();
        g.gain.value = amt;
        from.connect(g).connect(pre);
      };
      this.sfx = c.createGain();
      this.sfx.gain.value = this.vol.sfx;
      this.sfx.connect(comp);
      send(this.sfx, 0.55);
      this.amb = c.createGain();
      this.amb.gain.value = this.ambLevel;
      this.amb.connect(comp);
      send(this.amb, 0.35);
      this.mus = c.createGain();
      this.mus.gain.value = this.musicMuted ? 0 : 0.46 * this.vol.music;
      this.mus.connect(comp);
      send(this.mus, 0.8);
      this.stinger = c.createGain();
      this.stinger.gain.value = this.musicMuted ? 0 : this.vol.music;
      this.stinger.connect(comp);
      this.noise = c.createBuffer(1, c.sampleRate * 4, c.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      this.rainGain = this.loopNoise(this.amb, "highpass", 2600, 0);
      this.leafGain = this.loopNoise(this.amb, "bandpass", 5200, 0);
      this.moanGain = this.loopNoise(this.amb, "bandpass", 210, 0, 9);
      this.windGain = this.loopNoise(this.amb, "lowpass", 380, 0.6);
      this.waterGain = this.loopNoise(this.amb, "bandpass", 1600, 0);
      this.nightGain = c.createGain();
      this.nightGain.gain.value = 0;
      this.nightGain.connect(this.amb);
      this.boxGain = c.createGain();
      this.boxGain.gain.value = 0;
      this.boxGain.connect(this.mus);
      this.loadMusic();
      this.rec = c.createGain();
      this.rec.gain.value = this.musicMuted ? 0 : this.vol.music;
      this.rec.connect(this.master);
      this.soundtrack = new Soundtrack(c, this.rec);
      this.samples = new Samples(c);
      // positional takes go into the effects bus, so they share its room and compressor
      this.spatial = new SpatialAudio(c, this.sfx);
      this.spatialAmb = new SpatialAudio(c, this.amb);
      this.applyListener();
      const sm = this.samples;
      this.bed = {
        wind: sm.loop("amb_wind", this.amb),
        rain: sm.loop("amb_rain", this.amb),
        forest: sm.loop("amb_forest", this.birdChain()),
        night: sm.loop("amb_night", this.amb),
        crypt: sm.loop("amb_crypt", this.amb),
        water: sm.loop("amb_water", this.amb),
      };
      this.cave = { drips: sm.loop("terrain_drips", this.amb), deep: sm.loop("terrain_deep", this.amb) };
      void sm.load();
    }
    if (this.ctx.state === "suspended") void this.ctx.resume();
    this.loadMusic();
    this.soundtrack?.unlock(this.scene ?? undefined, this.musicOn);
  }

  private loadMusic() {
    if (this.music || this.musicLoading || !this.ctx) return;
    const c = this.ctx;
    this.musicLoading = import("./music")
      .then(({ Music }) => {
        if (this.ctx === c && !this.music) this.music = new Music(c, this.mus, this.noise);
      })
      .catch(() => {})
      .finally(() => {
        this.musicLoading = null;
      });
  }

  setMuted(m: boolean) {
    this.muted = m;
    if (this.ctx) {
      this.master.gain.setTargetAtTime(this.levels().master, this.ctx.currentTime, 0.05);
      if (this.stingerUntil) this.musicLevel();
    }
  }

  /**
   * Levels, 0..1 each. "music" and "sfx" behave as they always have; "master" and "ambience" are
   * new (AUDIO-02). Until "ambience" is set on its own it follows "sfx", so an old settings panel
   * that only knows two sliders still moves the ambience with the effects.
   */
  setVolume(kind: VolumeKind, v: number) {
    this.volState = setVolumeState(this.volState, kind, v);
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const l = this.levels();
    if (kind === "music") this.musicLevel();
    else if (kind === "master") this.master.gain.setTargetAtTime(l.master, t, 0.05);
    else {
      if (kind === "sfx") this.sfx.gain.setTargetAtTime(l.sfx, t, 0.05);
      this.amb.gain.setTargetAtTime(l.amb, t, 0.05);
    }
  }
  setMusicMuted(m: boolean) {
    this.musicMuted = m;
    this.musicLevel();
  }
  private musicLevel() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const l = this.levels();
    this.mus.gain.setTargetAtTime(l.mus, t, 0.05);
    this.rec.gain.setTargetAtTime(l.rec, t, 0.05);
    this.stinger.gain.setTargetAtTime(this.musicMuted ? 0 : this.vol.music, t, 0.05);
    this.amb.gain.setTargetAtTime(l.amb, t, 0.07);
  }
  /** the recorded soundtrack's state (for the settings panel, tests and the debug overlay) */
  get soundtrackState(): SoundtrackState | null {
    return this.soundtrack?.state ?? null;
  }
  get volume() {
    return this.vol;
  }

  /**
   * The recorded forest bed carries its songbirds close-mic'd and bright, peaking some 20 dB over
   * its own average. Before it reaches the ambience bus it is darkened above 3.5 kHz, the piercing
   * chirp band around 5 kHz is notched down, and a fast compressor flattens the peaks, so the birds
   * sit back in the trees instead of in the player's ear.
   */
  private birdChain(): AudioNode {
    const c = this.ctx!;
    const shelf = c.createBiquadFilter();
    shelf.type = "highshelf";
    shelf.frequency.value = 3500;
    shelf.gain.value = -7;
    const notch = c.createBiquadFilter();
    notch.type = "peaking";
    notch.frequency.value = 5200;
    notch.Q.value = 0.9;
    notch.gain.value = -5;
    const tame = c.createDynamicsCompressor();
    tame.threshold.value = -30;
    tame.knee.value = 6;
    tame.ratio.value = 6;
    tame.attack.value = 0.002;
    tame.release.value = 0.12;
    const lift = c.createGain();
    lift.gain.value = 1.4; // make up a little of what the compressor took from the leaves
    shelf.connect(notch).connect(tame).connect(lift).connect(this.amb);
    return shelf;
  }

  /** A stereo room impulse: decaying noise with early taps, the top end dying first. */
  private impulse(secs: number) {
    const c = this.ctx!;
    const n = Math.floor(c.sampleRate * secs);
    const buf = c.createBuffer(2, n, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < n; i++) {
        const k = i / n;
        const cut = 0.55 - k * 0.45;
        lp += (Math.random() * 2 - 1 - lp) * cut;
        d[i] = lp * Math.pow(1 - k, 2.6) * 1.6;
      }
      for (const [ms, a] of [[11, 0.5], [19, 0.38], [31, 0.3], [47, 0.22], [71, 0.16]] as const) {
        const i = Math.floor((ms + ch * 3.7) * 0.001 * c.sampleRate);
        d[i] += a * (ch ? -1 : 1);
      }
    }
    return buf;
  }

  private out(g: GainNode, dest: AudioNode, pan?: number) {
    const c = this.ctx!;
    if (pan && c.createStereoPanner) {
      const p = c.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, pan));
      g.connect(p).connect(dest);
    } else g.connect(dest);
  }

  private loopNoise(dest: AudioNode, type: BiquadFilterType, freq: number, gain: number, q?: number) {
    const c = this.ctx!;
    const src = c.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const f = c.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q ?? (type === "bandpass" ? 0.6 : 0.7);
    const g = c.createGain();
    g.gain.value = gain;
    src.connect(f).connect(g).connect(dest);
    src.start(0, Math.random() * 3);
    return g;
  }

  private env(g: GainNode, t: number, a: number, peak: number, dur: number) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  }

  tone(freq: number, dur: number, type: OscillatorType = "sine", vol = 0.2, opts: { to?: number; delay?: number; dest?: AudioNode; attack?: number; pan?: number; detune?: number } = {}) {
    const c = this.ctx;
    if (!c || !this.enabled) return;
    const t = c.currentTime + (opts.delay ?? 0);
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (opts.to) o.frequency.exponentialRampToValueAtTime(opts.to, t + dur);
    if (opts.detune) o.detune.value = opts.detune;
    this.env(g, t, opts.attack ?? 0.005, vol * this.scopeGain(), dur);
    o.connect(g);
    this.out(g, opts.dest ?? this.sfx, this.scopePan(opts.pan));
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  hiss(dur: number, freq: number, vol: number, opts: { type?: BiquadFilterType; to?: number; delay?: number; q?: number; dest?: AudioNode; pan?: number } = {}) {
    const c = this.ctx;
    if (!c || !this.enabled) return;
    const t = c.currentTime + (opts.delay ?? 0);
    const src = c.createBufferSource();
    src.buffer = this.noise;
    src.playbackRate.value = 0.8 + Math.random() * 0.4;
    const f = c.createBiquadFilter();
    f.type = opts.type ?? "bandpass";
    f.frequency.setValueAtTime(freq, t);
    if (opts.to) f.frequency.exponentialRampToValueAtTime(opts.to, t + dur);
    f.Q.value = opts.q ?? 1.2;
    const g = c.createGain();
    this.env(g, t, 0.004, vol * this.scopeGain(), dur);
    src.connect(f).connect(g);
    this.out(g, opts.dest ?? this.sfx, this.scopePan(opts.pan));
    src.start(t, Math.random() * 3);
    src.stop(t + dur + 0.05);
  }

  /**
   * A recorded effect, slightly varied in pitch so repeats never sound identical; false when not
   * loaded. Inside a positional cue the take plays through a PannerNode from the cue's place.
   */
  private rec1(id: SfxId, vol: number, o: PlayOpts & { spread?: number } = {}) {
    if (!this.ctx || !this.enabled || !this.samples) return false;
    const spread = o.spread ?? 0.06;
    const rate = (o.rate ?? 1) * (1 - spread / 2 + Math.random() * spread);
    const sc = this.scope;
    if (sc && this.spatial) {
      const take = this.samples.take(id);
      if (!take) return false;
      // the panner does distance and direction, so no extra distance gain here
      this.spatial.play(take.buffer, sc.at.pos, { key: id, volume: vol * take.trim * (sc.at.vol ?? 1), playbackRate: rate });
      return true;
    }
    return this.samples.play(id, this.sfx, { ...o, vol, rate });
  }

  /**
   * AUDIO-02 Batch 5: a recorded nature one-shot. Owl, wolf and crow play from a random spot 35-70 m away
   * through spatial audio; thunder and citadel drips are panned left or right. False when no take is loaded
   * (every pool is empty until tools/audio02/nature.mjs imports some), and the caller synthesises as before.
   */
  private nature(id: NatureId): boolean {
    const sm = this.samples;
    if (!this.ctx || !this.enabled || !sm || !sm.has(id)) return false;
    const v = natureVoice(id);
    const rate = 1 - v.spread / 2 + Math.random() * v.spread;
    if (v.placed) {
      const sp = this.spatialAmb;
      const pos = farSpot(this.listener.pos, id, [Math.random(), Math.random(), Math.random()]);
      // no spatial audio: synthesise rather than play a faraway call centred at full level
      if (!sp || !pos) return false;
      const take = sm.take(id);
      if (!take) return false;
      sp.play(take.buffer, pos, { key: id, volume: v.vol * take.trim, playbackRate: rate });
      return true;
    }
    return sm.play(id, this.amb, { vol: v.vol, rate, pan: sidePan(id, Math.random()) });
  }

  // ------------------------------------------------------------ position (AUDIO-02)
  /** where the player hears from: the camera, each frame. Until called, the origin facing -z. */
  setListener(pos: Vec3, forward: Vec3 = this.listener.forward, up: Vec3 = this.listener.up) {
    this.listener = { pos: { ...pos }, forward: { ...forward }, up: { ...up } };
    this.applyListener();
  }
  private applyListener() {
    this.spatial?.setListener(this.listener.pos, this.listener.forward, this.listener.up);
    this.spatialAmb?.setListener(this.listener.pos, this.listener.forward, this.listener.up);
  }
  /** steps for a character the game does not step itself (a remote player, an NPC); call each frame */
  stepFor(id: string, input: FootstepInput) {
    this.footsteps.update(id, input);
  }
  /** that character has gone */
  forgetSteps(id: string) {
    this.footsteps.forget(id);
  }
  private newAudioEvent(id: string) {
    if (this.seenSet.has(id)) return false;
    this.seen.push(id);
    this.seenSet.add(id);
    if (this.seen.length > 256) this.seenSet.delete(this.seen.shift()!);
    return true;
  }
  /** Run a cue from a place: culled when too far, played once per eventId, faded and panned. */
  private at(at: At | undefined, cue: () => void) {
    if (!at) return cue();
    if (at.eventId !== undefined && !this.newAudioEvent(at.eventId)) return;
    const plan = spatialPlan(this.listener, at);
    if (plan.cull) return;
    const outer = this.scope;
    this.scope = { ...plan, at };
    try {
      cue();
    } finally {
      this.scope = outer;
    }
  }
  private scopeGain() {
    return this.scope?.gain ?? 1;
  }
  private scopePan(pan?: number) {
    const s = this.scope;
    return s ? Math.max(-1, Math.min(1, s.pan + (pan ?? 0) * 0.3)) : pan;
  }
  /** what positional sound is doing (for tests and the debug overlay) */
  get spatialState() {
    return this.spatial
      ? { voices: this.spatial.activeVoiceCount(), ...this.spatial.stats, listener: this.listener, tracked: this.footsteps.trackedCount() }
      : null;
  }
  /** what the recorded sounds are doing (for tests and the debug overlay) */
  get samplesState() {
    return this.samples ? { loaded: this.samples.loaded, failed: [...this.samples.failed] } : null;
  }
  get terrainState() {
    return { count: this.terrainCount, last: this.terrainLast, cave: this.terrainCave,
      dripsReady: this.samples?.looping("terrain_drips") ?? false, deepReady: this.samples?.looping("terrain_deep") ?? false };
  }

  // ------------------------------------------------------------ cues
  prepareBossAudio() {
    if (!this.enabled || !this.samples) return;
    for (const id of Object.keys(BOSS_SFX) as BossSfxId[]) this.samples.requestEncounter(id);
  }

  boss(event: BossAudioEvent) {
    const { gain, rate } = BOSS_AUDIO_PROFILES[event.boss];
    this.at(event.at, () => {
      const play = (id: BossSfxId, pitch: number = rate) => {
        if (!this.enabled || !this.samples) return false;
        this.samples.requestEncounter(id);
        return this.rec1(id, gain, { rate: pitch, spread: 0 });
      };
      switch (event.type) {
        case "telegraph":
          if (!play("boss_telegraph")) this.tone(160 * rate, 0.26, "triangle", 0.24 * gain, { to: 440 * rate });
          break;
        case "phase": {
          const pitch = rate * (event.phase >= 3 ? 0.9 : 1);
          if (!play("boss_phase", pitch)) this.ring(405 * pitch, 0.65, 0.17 * gain);
          break;
        }
        case "enrage":
          if (!play("boss_enrage")) this.tone(120 * rate, 0.55, "sawtooth", 0.18 * gain, { to: 68 * rate });
          break;
        case "death":
          if (!play("boss_death")) this.tone(125 * rate, 0.45, "sine", 0.6 * gain, { to: 40 * rate });
          break;
        case "victory":
          if (!play("boss_victory")) {
            this.tone(330 * rate, 0.24, "triangle", 0.25 * gain);
            this.tone(495 * rate, 0.52, "triangle", 0.25 * gain, { delay: 0.16 });
          }
          break;
      }
    });
  }

  elite(event: EliteAudioEvent) {
    if (!this.ctx || !this.enabled || this.muted || this.vol.sfx <= 0 || !this.samples) return;
    const id = eliteCue(event);
    const [duck, low, high] = {
      engage: [2.25, 147, 220],
      defeat: [3, 220, 294],
      phase: [1.65, 196, 247],
      enrage: [2, 110, 156],
    }[event.type];
    this.at(event.at, () => {
      this.eliteUntil = Math.max(this.eliteUntil, this.ctx!.currentTime + duck);
      this.musicLevel();
      this.amb.gain.setTargetAtTime(this.levels().amb, this.ctx!.currentTime, 0.08);
      this.samples!.requestEncounter(id);
      if (!this.rec1(id, 0.5, { spread: 0 })) {
        this.tone(low, 0.22, "triangle", 0.2);
        this.tone(high, 0.42, "triangle", 0.15, { delay: 0.14 });
      }
    });
  }

  private combatTake(id: CombatSfxId, vol: number, o?: PlayOpts) {
    if (!this.enabled || !this.samples) return false;
    this.samples.requestCombat(id);
    return this.rec1(id, vol, o);
  }

  combat(event: CombatAudioEvent) {
    this.at("at" in event ? event.at : undefined, () => {
      switch (event.type) {
        case "bow-release":
          if (!this.combatTake("combat_bow_release", 0.5)) this.hiss(0.1, 2300, 0.24, { to: 700 });
          break;
        case "bow-impact":
          if (!this.combatTake("combat_bow_impact", 0.6)) this.hiss(0.08, 1250, 0.32, { to: 300 });
          break;
        case "armour-impact": {
          const rate = event.material === "plate" ? 0.85 : 1.08;
          if (!this.combatTake("combat_armour_impact", 0.68, { rate })) this.ring(650 * rate, 0.25, 0.12);
          break;
        }
        case "low-health":
          if (!this.combatTake("combat_low_health", 0.32)) this.tone(96, 0.28, "sine", 0.32, { to: 63 });
          break;
      }
    });
  }

  /** struck metal: a few inharmonic partials that ring out */
  private ring(base: number, dur: number, vol: number, delay = 0) {
    for (const [m, v] of [[1, 1], [2.32, 0.6], [3.87, 0.4], [5.19, 0.25], [6.71, 0.15]] as const)
      this.tone(base * m * (0.99 + Math.random() * 0.02), dur * (1 - m * 0.08), "sine", vol * v, { delay, attack: 0.002, pan: (Math.random() - 0.5) * 0.5 });
  }
  weaponHit(event: WeaponHitEvent) {
    const samples = this.samples;
    if (!this.ctx || !this.enabled || this.muted || this.vol.sfx <= 0 || !samples) return;
    const { id, gain, rate } = weaponCue(event);
    this.at(event.at, () => {
      void samples.loadWeaponCombat(id);
      if (this.rec1(id, gain * (0.94 + Math.random() * 0.12), { rate, spread: 0.10 })) return;
      switch (event.type) {
        case "swing": this.swing(!!event.heavy); break;
        case "hit": this.hit(!!event.heavy, event.surface === undefined || event.surface === "flesh"); break;
        case "crit": this.crit(); break;
        case "block": this.block(); break;
      }
    });
  }
  swing(heavy: boolean, at?: At) {
    this.at(at, () => {
      const pan = (Math.random() - 0.5) * 0.4;
      if (this.combatTake("combat_swing", heavy ? 0.6 : 0.45, { pan, rate: heavy ? 0.8 : 1 })) return;
      if (this.rec1(heavy ? "swing_h" : "swing_l", heavy ? 0.6 : 0.45, { pan })) return;
      this.hiss(heavy ? 0.34 : 0.18, heavy ? 700 : 1300, heavy ? 0.4 : 0.28, { to: heavy ? 2600 : 3400, q: 2.4, pan: -pan });
      this.hiss(heavy ? 0.3 : 0.15, heavy ? 2200 : 3800, heavy ? 0.22 : 0.16, { to: heavy ? 500 : 900, q: 1.2, delay: heavy ? 0.08 : 0.04, pan });
      if (heavy) this.tone(120, 0.3, "sine", 0.18, { to: 60 });
    });
  }
  hit(heavy: boolean, soft = false, at?: At) {
    this.at(at, () => {
      const r = 0.92 + Math.random() * 0.16;
      const vol = heavy ? 0.85 : 0.7;
      const opts = { rate: soft ? 0.85 : 1, spread: 0.12 };
      if (this.combatTake(heavy ? "combat_heavy_hit" : "combat_light_hit", vol, opts) ||
          this.rec1(heavy ? "hit_h" : "hit_l", vol, opts)) {
        // a little synthesised weight under the recording, so every blow lands in the chest
        this.tone((heavy ? 90 : 140) * r, heavy ? 0.22 : 0.14, "sine", heavy ? 0.45 : 0.3, { to: 42 });
        return;
      }
      this.tone((heavy ? 95 : 150) * r, heavy ? 0.26 : 0.17, "sine", heavy ? 0.75 : 0.55, { to: 42 });
      this.tone((heavy ? 190 : 260) * r, 0.09, "triangle", 0.32, { to: 80 });
      this.hiss(0.05, soft ? 1400 : 3400, 0.5, { type: "bandpass", q: 0.7 });
      this.hiss(heavy ? 0.22 : 0.13, soft ? 600 : 1500, soft ? 0.4 : 0.36, { type: "lowpass", to: 300 });
      if (!soft) this.ring((heavy ? 620 : 880) * r, heavy ? 0.5 : 0.3, heavy ? 0.07 : 0.05);
      if (heavy) this.hiss(0.4, 180, 0.35, { type: "lowpass", delay: 0.02 });
    });
  }
  hurt() {
    if (this.combatTake("combat_hurt", 0.6) || this.rec1("hurt", 0.6, { spread: 0.1 })) {
      this.tone(84, 0.25, "sine", 0.3, { to: 40 });
      return;
    }
    this.tone(170, 0.26, "sawtooth", 0.16, { to: 62 });
    this.tone(84, 0.3, "sine", 0.5, { to: 40 });
    this.hiss(0.16, 800, 0.36, { type: "lowpass", to: 250 });
    this.hiss(0.05, 2600, 0.3);
  }
  block(at?: At) {
    this.at(at, () => {
      if (this.combatTake("combat_block", 0.7) || this.rec1("block", 0.7)) return;
      this.tone(210, 0.14, "triangle", 0.35, { to: 110 });
      this.hiss(0.07, 2600, 0.4, { q: 0.8 });
      this.ring(540 + Math.random() * 80, 0.35, 0.07);
    });
  }
  crit(at?: At) {
    this.at(at, () => {
      if (this.combatTake("combat_crit", 0.8) || this.rec1("crit", 0.8)) {
        this.tone(70, 0.22, "sine", 0.35, { to: 38 });
        return;
      }
      this.hiss(0.04, 5200, 0.3, { type: "highpass" });
      this.ring(1560, 0.45, 0.08);
      this.tone(70, 0.22, "sine", 0.5, { to: 38 });
    });
  }
  parry(at?: At) {
    this.at(at, () => {
      if (this.combatTake("combat_parry", 0.75) || this.rec1("parry", 0.75, { spread: 0.04 })) return;
      this.hiss(0.05, 6000, 0.4, { type: "highpass" });
      this.ring(1320, 0.9, 0.11);
      this.ring(1976, 0.7, 0.06, 0.03);
      this.tone(2640, 0.6, "sine", 0.06, { delay: 0.05, to: 2700 });
      this.tone(90, 0.2, "sine", 0.4, { to: 50 });
    });
  }
  dodge(at?: At) {
    this.at(at, () => {
      if (this.combatTake("combat_dodge", 0.5) || this.rec1("dodge", 0.5)) return;
      this.hiss(0.26, 420, 0.3, { to: 1900, type: "bandpass", q: 0.9, pan: -0.3 });
      this.hiss(0.2, 1800, 0.14, { to: 500, type: "bandpass", q: 0.9, delay: 0.1, pan: 0.3 });
      this.hiss(0.09, 700, 0.2, { type: "lowpass", delay: 0.24 });
    });
  }
  steed(event: SteedAudioEvent) {
    if (event.type === "stop" || event.type === "mount" || event.type === "dismount") this.hoofCadence = RESTING_HOOVES;
    const samples = this.samples;
    if (event.type === "stop" || !this.ctx || !this.enabled || !samples) return;
    if (event.type === "gait") {
      if (this.scene && this.scene.mode !== "play") return;
      const beat = advanceHooves(this.hoofCadence, event);
      this.hoofCadence = beat.state;
      if (!beat.hit) return;
    }
    const { id, gain, rate } = steedCue(event);
    this.at(event.at, () => {
      void samples.loadSteedWater(id);
      if (this.rec1(id, gain, { rate, spread: 0.12 })) return;
      if (event.type === "snort" || event.type === "whinny") {
        this.hiss(0.14, 580, 0.08, { to: 340 });
      } else {
        this.tone(event.type === "gait" && event.surface === "stone" ? 370 : 260, 0.08, "triangle", 0.10, { to: 180 });
      }
    });
  }
  water(event: WaterAudioEvent) {
    const samples = this.samples;
    const { id, gain } = waterCue(event);
    if (!this.ctx || !this.enabled || !samples || gain === 0) return;
    this.at(event.at, () => {
      void samples.loadSteedWater(id);
      if (this.rec1(id, gain, { spread: 0.1 })) return;
      this.hiss(event.type === "enter" ? 0.32 : 0.16, 1950, gain * 0.28, { to: 550, q: 0.8 });
    });
  }
  step(surface: "grass" | "dirt" | "stone" | "wood", at?: At) {
    this.at(at, () => {
      const r = 0.85 + Math.random() * 0.3;
      const pan = (Math.random() - 0.5) * 0.24;
      if (this.rec1(`step_${surface}`, surface === "grass" ? 0.22 : 0.28, { pan, spread: 0.16 })) return;
      if (surface === "grass") {
        this.hiss(0.09, 2600 * r, 0.07, { q: 0.7, pan });
        this.hiss(0.05, 500, 0.08, { type: "lowpass", pan });
      } else if (surface === "dirt") {
        this.hiss(0.07, 1100 * r, 0.1, { q: 1.1, pan });
        this.tone(95 * r, 0.06, "sine", 0.1, { to: 60, pan });
      } else if (surface === "stone") {
        this.hiss(0.035, 3200 * r, 0.11, { q: 1.6, pan });
        this.tone(210 * r, 0.05, "triangle", 0.07, { to: 130, pan });
        this.hiss(0.05, 900, 0.05, { type: "lowpass", delay: 0.03, pan });
      } else {
        this.hiss(0.05, 800 * r, 0.1, { type: "lowpass", pan });
        this.tone(150 * r, 0.09, "sine", 0.13, { to: 105, pan });
        this.tone(305 * r, 0.05, "triangle", 0.04, { pan });
      }
    });
  }
  terrain(event: TerrainAudioEvent) {
    this.at(event.at, () => {
      const { id, gain, rate } = terrainVoice(event);
      const recorded = this.rec1(id, gain, { rate, spread: 0.04 });
      this.terrainLast = { event: event.type, cue: id, rate, recorded };
      this.terrainCount++;
      if (event.type === "impact") {
        const v = event.item && gatherVoice(event.item);
        if (recorded) {
          if (v) this.accent(v);
        } else {
          this.tone(240 * rate, 0.12, "triangle", 0.4 * gain, { to: 130 * rate });
          this.hiss(0.09, event.material === "soil" ? 850 : 4200, 0.42 * gain);
          if (v) this.accent(v);
        }
      } else if (!recorded || event.type === "collapse") {
        this.tone(72 * rate, 0.32 / rate, "sine", gain * 0.3, { to: 34 });
        if (!recorded) this.hiss(0.24 / rate, 320, gain * 0.25, { type: "lowpass", to: 90 });
      }
    });
  }

  /** one strike on a resource node; each material has its own voice (gatherVoice) over the shared takes */
  gather(kind: string | GatherAudioEvent, at?: At) {
    if (typeof kind !== "string") {
      this.at(kind.at, () => {
        switch (kind.type) {
          case "wood-chop":
            if (!this.lifeTake("life_gather_chop", 0.64)) this.tone(180, 0.11, "triangle", 0.27, { to: 120 });
            break;
          case "tree-fall":
            if (!this.lifeTake("life_gather_fall", 0.7)) this.hiss(0.44, 450, 0.28, { type: "lowpass", to: 90 });
            break;
          case "herb-pick":
            if (!this.lifeTake("life_gather_herb", 0.53)) this.hiss(0.17, 3200, 0.22, { to: 1800 });
            break;
          case "fish-catch":
            if (!this.lifeTake("life_gather_fish", 0.6)) this.hiss(0.23, 1500, 0.22, { type: "bandpass", to: 550 });
            break;
          case "skin":
            if (!this.lifeTake("life_gather_skin", 0.55)) this.hiss(0.21, 2200, 0.22, { to: 750 });
            break;
        }
      });
      return;
    }
    this.at(at, () => {
      const v = gatherVoice(kind);
      if (v.family === "wood" && this.lifeTake("life_gather_chop", v.vol)) return;
      if (this.rec1(v.id, v.vol, { rate: v.rate, spread: 0.1 })) {
        this.accent(v);
        return;
      }
      if (v.family === "wood") {
        this.tone(180, 0.1, "triangle", 0.3, { to: 120 });
        this.hiss(0.1, 1100, 0.3);
      } else if (v.family === "fibre") {
        this.hiss(0.18, 3200, 0.22, { to: 1800 });
      } else {
        this.ring((1400 + Math.random() * 300) * v.rate, 0.25, 0.06);
        this.tone(260 * v.rate, 0.12, "triangle", 0.25, { to: 160 * v.rate });
        this.hiss(0.08, 4200, 0.3);
      }
    });
  }
  /** a material's own character on top of the recorded strike: a faint ring for ore, a crack for flint */
  private accent(v: GatherVoice) {
    if (!v.accent) return;
    if (v.accent.kind === "ring") this.ring(v.accent.freq * (0.97 + Math.random() * 0.06), 0.22, 0.022);
    else this.hiss(0.03, 5200, 0.12, { type: "highpass" });
  }
  /** the last blow: the node gives way (a tree comes down, rock or ore breaks off and settles) */
  spent(kind: string, at?: At) {
    this.at(at, () => {
      const { main, thud } = spentVoice(kind);
      if (main.family === "wood" && this.lifeTake("life_gather_fall", 0.7)) return;
      if (!this.rec1(main.id, main.vol, { rate: main.rate, spread: 0.06 })) {
        if (main.family === "fibre") this.hiss(0.4, 2200, 0.2, { to: 900 });
        else this.tone(main.family === "wood" ? 150 : 230, 0.18, "triangle", 0.25, { to: 80 });
      } else this.accent(main);
      if (thud && !this.rec1("thud", thud.vol, { rate: thud.rate, spread: 0.08 })) {
        this.tone(thud.rate < 1 ? 58 : 80, 0.45, "sine", 0.3 * thud.vol, { to: 32 });
        this.hiss(0.35, 300, 0.25 * thud.vol, { type: "lowpass", to: 90 });
      }
    });
  }
  pickup() {
    if (this.lifeTake("life_ui_loot", 0.48)) return;
    if (this.rec1("pickup", 0.45)) return;
    this.tone(660, 0.14, "triangle", 0.14);
    this.tone(990, 0.2, "triangle", 0.11, { delay: 0.07 });
    this.tone(1980, 0.3, "sine", 0.04, { delay: 0.07 });
    this.hiss(0.05, 5000, 0.08);
  }
  craft(event?: CraftAudioEvent) {
    if (event) {
      this.at(event.at, () => {
        if (event.type === "fail") {
          this.ui({ type: "error" });
          return;
        }
        if (event.type === "success") {
          if (!this.lifeTake("life_craft_success", 0.55)) this.uiRise(523);
          return;
        }
        const cue = {
          workbench: "life_craft_workbench", forge: "life_craft_forge", anvil: "life_craft_forge",
          alchemy: "life_craft_alchemy", tanning: "life_gather_skin", cooking: "life_craft_cooking",
        } as const;
        if (!this.lifeTake(cue[event.station], 0.62)) {
          if (event.station === "forge" || event.station === "anvil") this.ring(650, 0.3, 0.08);
          else if (event.station === "workbench") this.tone(200, 0.12, "triangle", 0.2, { to: 135 });
          else this.hiss(0.19, 1450, 0.16, { to: 740 });
        }
      });
      return;
    }
    if (this.lifeTake("life_craft_success", 0.55)) return;
    if (this.rec1("craft", 0.55, { spread: 0.03 })) return;
    for (let i = 0; i < 3; i++) this.ring(800 + i * 150, 0.3, 0.05, i * 0.12);
    this.tone(523, 0.4, "triangle", 0.15, { delay: 0.38 });
    this.tone(784, 0.5, "triangle", 0.12, { delay: 0.45 });
  }
  ui(event?: UiAudioEvent) {
    const type = event?.type ?? "click";
    const cue = {
      click: "life_ui_click", hover: "life_ui_hover", hotbar: "life_ui_hover",
      open: "life_ui_open", "bag-open": "life_ui_open", close: "life_ui_close", "bag-close": "life_ui_close",
      equip: "life_ui_equip", loot: "life_ui_loot", coin: "life_ui_trade", buy: "life_ui_trade", sell: "life_ui_trade",
      "quest-accept": "life_ui_quest", "quest-complete": "life_ui_quest_complete",
      "level-up": "life_ui_level", "mark-earned": "life_ui_level",
      "codex-discovery": "life_ui_codex", error: "life_ui_error", notification: "life_ui_notify",
    } as const;
    const quiet = type === "hover" || type === "hotbar";
    const rate = type === "bag-open" || type === "bag-close" || type === "sell" ? 0.9 : 1;
    if (this.lifeTake(cue[type], quiet ? 0.3 : 0.46, rate)) return;
    if (!event && this.rec1("ui", 0.35, { spread: 0.1 })) return;
    if (type === "error" || type === "close" || type === "bag-close") {
      this.tone(320, 0.1, "triangle", 0.12, { to: 210 });
    } else if (quiet || type === "click") {
      this.tone(quiet ? 690 : 880, 0.05, "triangle", quiet ? 0.05 : 0.08);
    } else this.uiRise(type === "level-up" || type === "mark-earned" ? 590 : 440);
  }

  private uiRise(freq: number) {
    this.tone(freq, 0.1, "triangle", 0.1);
    this.tone(freq * 1.5, 0.16, "triangle", 0.09, { delay: 0.07 });
  }

  private lifeTake(id: LifeSfxId, gain: number, rate = 1) {
    if (!this.enabled || !this.samples) return false;
    this.samples.requestLife(id);
    return this.rec1(id, gain, { rate, spread: 0 });
  }
  /** the game refuses an action (locked recipe, missing materials, pack full, the realm said no) */
  deny() {
    if (this.rec1("deny", 0.4, { spread: 0.05 })) return;
    // a dull falling pair, so a refusal never sounds like a blow landing on a shield
    this.tone(330, 0.09, "triangle", 0.14, { to: 250 });
    this.tone(247, 0.14, "triangle", 0.12, { delay: 0.09, to: 185 });
  }
  ember() {
    if (this.combatTake("combat_ember", 0.65) || this.rec1("ember", 0.65, { spread: 0.03 })) return;
    this.hiss(0.6, 350, 0.45, { to: 2800, type: "bandpass", q: 0.7 });
    this.hiss(0.9, 2400, 0.16, { to: 700, type: "bandpass", q: 0.6, delay: 0.3 });
    this.tone(220, 0.45, "sawtooth", 0.08, { to: 440 });
    this.tone(70, 0.5, "sine", 0.4, { to: 45, delay: 0.25 });
  }
  burn() {
    if (this.combatTake("combat_burn", 0.5)) return;
    this.hiss(0.35, 1800, 0.3, { to: 600 });
  }
  creature(event: CreatureAudioEvent) {
    const cue = creatureCue(event);
    const { ctx, samples } = this;
    if (!cue || !ctx || !this.enabled || !samples) return;
    this.at(event.at, () => {
      if (event.type === "idle") {
        const now = ctx.currentTime;
        if (now < (this.creatureIdleNext.get(cue.id) ?? 0)) return;
        this.creatureIdleNext.set(cue.id, now + CREATURE_IDLE_SECONDS);
      }
      void samples.loadCreature(cue.id);
      if (this.rec1(cue.id, cue.gain, { rate: cue.rate })) return;
      if (event.kind === "mouse") this.squeak();
      else if (event.kind === "deer") this.hiss(0.16, 620, 0.06, { type: "lowpass", to: 380 });
      else if (event.kind === "bird") this.hiss(0.12, 1600, 0.05, { to: 850, type: "bandpass" });
      else this.tone(95, 0.2, "triangle", 0.08, { to: 65 });
    });
  }
  growl(at?: At) {
    this.at(at, () => {
      if (this.combatTake("combat_growl", 0.55) || this.rec1("growl", 0.55, { spread: 0.12 })) return;
      this.tone(85, 0.55, "sawtooth", 0.12, { to: 68, attack: 0.08 });
      this.tone(88, 0.55, "sawtooth", 0.09, { to: 73, attack: 0.08, detune: 35 });
      this.hiss(0.5, 300, 0.15, { type: "lowpass" });
    });
  }
  yelp(at?: At) {
    this.at(at, () => {
      if (this.combatTake("combat_yelp", 0.4)) return;
      this.tone(900, 0.18, "triangle", 0.12, { to: 500, attack: 0.01 });
      this.hiss(0.1, 1200, 0.06, { to: 700 });
    });
  }
  shriek(at?: At) {
    this.at(at, () => {
      if (this.combatTake("combat_shriek", 0.4)) return;
      this.tone(700, 0.25, "triangle", 0.1, { to: 1100, attack: 0.02 });
      this.tone(706, 0.25, "sawtooth", 0.03, { to: 1110, attack: 0.02 });
    });
  }
  wind() {
    for (const [f, d] of [[1800, 0], [2100, 0.08], [1900, 0.16]] as const) this.tone(f, 0.07, "triangle", 0.05, { delay: d, attack: 0.004 });
  }
  /** a wooden knock: a short body and a click, not a buzz */
  clack() {
    const f = 420 + Math.random() * 160;
    this.tone(f, 0.08, "triangle", 0.14, { to: f * 0.62 });
    this.hiss(0.025, 2400, 0.12, { q: 1.4 });
  }
  squeak() {
    this.tone(1100, 0.15, "sine", 0.12, { to: 1600, attack: 0.01 });
  }
  bell(vol = 0.25, base = 392) {
    for (const [m, v] of [[1, 1], [2.76, 0.4], [5.4, 0.2], [0.5, 0.5]] as const) this.tone(base * m, 2.4, "sine", vol * v, { attack: 0.002 });
  }
  thud(at?: At) {
    this.at(at, () => {
      if (this.rec1("thud", 0.75, { spread: 0.1 })) {
        this.tone(60, 0.5, "sine", 0.35, { to: 30 });
        return;
      }
      this.tone(64, 0.75, "sine", 0.7, { to: 30 });
      this.tone(128, 0.18, "triangle", 0.3, { to: 50 });
      this.hiss(0.5, 260, 0.45, { type: "lowpass", to: 90 });
      this.hiss(0.9, 1400, 0.1, { type: "bandpass", q: 0.5, delay: 0.05, to: 400 });
    });
  }
  charge() {
    if (this.combatTake("combat_charge", 0.38)) return;
    this.tone(300, 0.6, "sawtooth", 0.07, { to: 1200, attack: 0.3 });
  }
  beam() {
    if (this.combatTake("combat_beam", 0.46)) return;
    this.tone(1400, 0.5, "triangle", 0.07, { to: 1300 });
    this.tone(700, 0.5, "sawtooth", 0.025, { to: 650 });
    this.hiss(0.5, 4200, 0.08);
  }
  death(at?: At) {
    this.at(at, () => {
      if (this.combatTake("combat_death", 0.8) || this.rec1("death", 0.8, { spread: 0 })) return;
      this.tone(220, 1.6, "triangle", 0.2, { to: 55 });
      this.tone(110, 2.2, "sine", 0.3, { to: 41, attack: 0.05 });
      this.bell(0.14, 98);
      this.hiss(1.4, 900, 0.14, { type: "lowpass", to: 120 });
    });
  }
  reward() {
    if (this.rec1("reward", 0.55, { spread: 0 })) return;
    const notes = [62, 66, 69, 74, 78, 81];
    notes.forEach((n, i) => this.tone(midi(n), 0.9, "triangle", 0.14, { delay: i * 0.11 }));
    this.bell(0.2, midi(74));
  }
  private recordedInteraction(event: InteractionOneShot) {
    const { id, gain, rate } = interactionCue(event);
    void this.samples?.loadInteraction(id);
    return this.rec1(id, gain, { rate });
  }
  interact(event: InteractionAudioEvent) {
    const { ctx, samples } = this;
    if (!ctx || !samples || !this.enabled) return;
    if (event.type === "ambience-leave") {
      this.portalZone = null;
      samples.stopPortalLoop(0.25);
      return;
    }
    if (event.type === "ambience-enter") {
      if (this.scene?.mode !== "play" || this.portalZone !== null) return;
      this.portalZone = this.scene.zone;
      samples.loop(PORTAL_BED, this.amb, { target: 0.36, time: 0.12 });
      void samples.loadInteraction(PORTAL_BED);
      return;
    }
    this.at(event.at, () => {
      if (this.recordedInteraction(event)) return;
      if (event.object === "portal") {
        this.tone(196, 0.46, "sine", 0.10, { to: event.type === "travel" ? 392 : 262, attack: 0.05 });
      } else {
        this.clack();
      }
    });
  }
  gate() {
    if ((this.ctx && this.enabled && this.recordedInteraction({ object: "gate", type: "open" })) ||
        this.rec1("gate", 0.6, { spread: 0.02 })) {
      this.bell(0.16, 196);
      return;
    }
    this.bell(0.3, 196);
    this.bell(0.22, 247);
    for (let i = 0; i < 6; i++) this.tone(midi(62 + i * 5), 2.5, "sine", 0.05, { delay: 0.4 + i * 0.25, attack: 0.3 });
  }
  quest() {
    if (this.rec1("quest", 0.45, { spread: 0 })) return;
    this.tone(midi(69), 0.25, "triangle", 0.12);
    this.tone(midi(74), 0.4, "triangle", 0.12, { delay: 0.12 });
  }
  realm(event: RealmAudioEvent) {
    const samples = this.samples;
    if (!this.ctx || !this.enabled || this.muted || this.vol.sfx <= 0 || !samples) return;
    if (event.eventId !== undefined && !this.newAudioEvent(JSON.stringify(["realm", event.type, event.eventId]))) return;
    const { id, gain } = REALM_CUES[event.type];
    void samples.loadPortalQuest(id);
    if (!this.rec1(id, gain, { spread: 0 })) {
      const arriving = event.type === "arrive";
      this.hiss(0.38, arriving ? 1800 : 450, 0.14, { to: arriving ? 450 : 1800 });
    }
  }
  prepareQuestStinger(type: QuestStingerEvent["type"]) {
    if (this.musicOn) return this.samples?.loadPortalQuest(QUEST_STINGERS[type].id);
  }
  questStinger(event: QuestStingerEvent) {
    const samples = this.samples;
    if (!this.ctx || !samples || !this.musicOn || !this.newAudioEvent(questStingerKey(event))) return;
    const { id, gain, notes } = QUEST_STINGERS[event.type];
    void samples.loadPortalQuest(id);
    this.playQuestStinger(id, gain, notes);
  }

  private playQuestStinger(id: Parameters<Samples["play"]>[0], gain: number, notes: readonly number[]) {
    const samples = this.samples!;
    const duration = samples.play(id, this.stinger, { vol: gain })
      ? samples.duration(id) : 0;
    this.stingerUntil = Math.max(this.stingerUntil, this.ctx!.currentTime + (duration || 0.48 + 0.12 * (notes.length - 1)));
    this.musicLevel();
    if (!duration) notes.forEach((note, i) => {
      this.tone(midi(note), 0.42, "triangle", 0.13 * gain, { delay: i * 0.12, dest: this.stinger });
    });
  }

  storyline(event: StorylineEvent) {
    const samples = this.samples;
    if (!samples || !this.musicOn) return;
    const pending = this.pendingStoryline;
    if (pending?.type === event.type && pending.chapter === event.chapter) return;
    this.pendingStoryline = event;
    const { id, gain, notes } = STORYLINE_STINGERS[event.type];
    void samples.loadStoryline(id).then(() => {
      if (this.pendingStoryline !== event) return;
      this.pendingStoryline = null;
      if (!this.musicOn || !this.scene || ["title", "select", "create", "loading"].includes(this.scene.mode)) return;
      this.playQuestStinger(id, gain, notes);
    });
  }

  /** Music box: the rhyme on a bell-like pluck. `rate` < 1 winds it down. */
  private boxNote(n: number) {
    const c = this.ctx!;
    const t = c.currentTime;
    for (const [m, v] of [[1, 1], [4.1, 0.25], [2, 0.3]] as const) {
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = "sine";
      o.frequency.value = midi(n) * m * this.boxRate;
      this.env(g, t, 0.002, 0.22 * v, 1.2);
      o.connect(g).connect(this.boxGain);
      o.start(t);
      o.stop(t + 1.3);
    }
  }

  /** the theme playing now (for tests and the debug overlay) */
  get theme(): ThemeId {
    return this.music?.playing ?? "none";
  }

  /** One clap of thunder, somewhere off to a side: the recorded take if one is loaded, else synthesised. */
  thunder() {
    if (!this.ctx || !this.enabled) return;
    if (!this.nature("thunder")) {
      const pan = Math.random() * 1.4 - 0.7;
      this.hiss(3.2, 140, 0.5, { type: "lowpass", to: 50, dest: this.amb, pan });
      this.tone(52, 2.6, "sine", 0.3, { to: 30, dest: this.amb, attack: 0.1, pan });
      this.hiss(0.5, 900, 0.14, { type: "lowpass", to: 200, dest: this.amb, pan });
    }
  }

  place(event: PlaceAmbienceEvent) {
    if (!this.scene || !inPlaceWorld(this.scene)) return;
    const { zone, region } = this.scene;
    this.placeOverride = event.type === "enter" ? { zone, region, event } : null;
    this.mixPlace();
  }

  private mixPlace() {
    const sm = this.samples;
    if (!sm || !this.ctx) return;
    const local = this.placeOverride?.event;
    const place = local?.place ?? scenePlace(this.scene);
    const strength = local?.intensity ?? 1;
    const intensity = Number.isFinite(strength) ? Math.max(0, Math.min(1, strength)) : 1;
    const layers: Partial<Record<PlaceLoop, number>> = place ? PLACE_AMBIENCE[place] : {};
    for (const id of PLACE_LOOPS) {
      const gain = (layers[id] ?? 0) * intensity;
      if (gain === (this.placeGains.get(id) ?? 0)) continue;
      if (gain > 0) {
        sm.placeLoop(id, this.amb).gain.setTargetAtTime(gain, this.ctx.currentTime, 0.23);
        this.placeGains.set(id, gain);
      } else {
        sm.releasePlaceLoop(id);
        this.placeGains.delete(id);
      }
    }
  }

  weather(sky: WeatherAmbience | null) {
    this.weatherOverride = sky && this.scene && inWeatherWorld(this.scene.mode) ? { zone: this.scene.zone, sky } : null;
  }

  season(season: AudioSeason | null) {
    this.audioSeason = inWeatherWorld(this.scene?.mode) ? season : null;
  }

  private mixWeather(weather: WeatherAmbience | undefined, indoor: boolean, daylight: number, t: number) {
    const sm = this.samples;
    const world = inWeatherWorld(this.scene?.mode);
    if (!world) this.audioSeason = null;
    if (!world || this.weatherOverride?.zone !== this.scene?.zone) this.weatherOverride = null;
    const override = world ? this.weatherOverride?.sky ?? weather : undefined;
    const precipitation = override?.precipitation ?? "rain";
    const wet = precipitation === "none" ? 0 : weatherLevel(override?.intensity ?? (override ? 1 : 0));
    const wind = weatherLevel(override?.wind ?? 0);
    for (const id of WEATHER_LOOPS) {
      const raw = world ? weatherBedGain(id, precipitation, wet, wind, indoor, daylight, this.audioSeason) : 0;
      const gain = raw >= 0.005 ? Math.round(raw * 200) / 200 : 0;
      if (gain === (this.weatherGains.get(id) ?? 0)) continue;
      if (gain > 0) {
        sm?.weatherLoop(id, this.amb).gain.setTargetAtTime(gain, t, 0.4);
        this.weatherGains.set(id, gain);
      } else {
        sm?.releaseWeatherLoop(id);
        this.weatherGains.delete(id);
      }
    }
    const recordedRain = this.weatherGains.has(indoor ? "wx_roof" : "wx_rain") && sm?.looping(indoor ? "wx_roof" : "wx_rain");
    const recordedGust = this.weatherGains.has("wx_gust") && sm?.looping("wx_gust");
    const recordedInsects = this.weatherGains.has("wx_insects") && sm?.looping("wx_insects");
    return { override, wet, wind, recordedRain, recordedGust, recordedInsects };
  }

  /**
   * Per-frame ambience: wind, water, birds by day, crickets by night, the smith's hammer
   * near the forge, Cookie's music box near the castle, and the music for the place or fight.
   */
  tick(o: { day: number; forest: number; water: number; forge: number; box: number; boxRate: number; indoor: boolean; theme: ThemeId; intensity: number; scene?: Omit<Scene, "combat">; /** WEATHER-01: when given, lightning (Game) calls thunder() itself */ weather?: WeatherAmbience }) {
    if (!this.enabled || o.scene?.mode !== "play" || this.scene?.zone !== o.scene.zone) this.hoofCadence = RESTING_HOOVES;
    const arrival = enteredZone(this.scene, o.scene);
    this.scene = o.scene ? { ...o.scene, combat: o.intensity } : null;
    if (this.placeOverride && (!this.scene || !inPlaceWorld(this.scene) ||
      this.placeOverride.zone !== this.scene.zone || this.placeOverride.region !== this.scene.region)) {
      this.placeOverride = null;
    }
    if (this.portalZone !== null && (!this.enabled || this.scene?.mode !== "play" || this.scene.zone !== this.portalZone)) {
      this.portalZone = null;
      this.samples?.stopPortalLoop(0.25);
    }
    const c = this.ctx;
    if (!c) return;
    const t = c.currentTime;
    const eliteEnded = this.eliteUntil > 0 && t >= this.eliteUntil;
    if (eliteEnded) {
      this.eliteUntil = 0;
      this.musicLevel();
    }
    this.mixPlace();
    const stingerEnded = this.stingerUntil > 0 && (t >= this.stingerUntil || o.scene?.mode === "title" || o.scene?.mode === "select" || o.scene?.mode === "create");
    if (stingerEnded) {
      this.stingerUntil = 0;
      this.musicLevel();
    }
    if (arrival) this.realm({ type: "arrive" });
    // wind comes in gusts; leaves answer it in the forest
    this.gust = 0.55 + 0.3 * Math.sin(t * 0.21) + 0.15 * Math.sin(t * 0.53 + 1.3);
    const grave = o.theme === "waste" || o.theme === "citadel" || o.theme === "grave_king";
    const storm = o.theme === "keep" || o.theme === "finlay";
    // recorded beds take over from the filtered noise as soon as they have loaded
    const sm = this.samples;
    this.terrainCave = caveLevels(o.scene?.zone ?? "", o.scene?.region ?? "");
    if (this.terrainCave.drips) sm?.requestLoop("terrain_drips");
    if (this.terrainCave.deep) sm?.requestLoop("terrain_deep");
    this.cave.drips.gain.setTargetAtTime(this.terrainCave.drips, t, 0.7);
    this.cave.deep.gain.setTargetAtTime(this.terrainCave.deep, t, 0.7);
    const has = (id: Parameters<Samples["looping"]>[0]) => (sm?.looping(id) ? 1 : 0);
    const recWind = has("amb_wind"), recRain = has("amb_rain"), recForest = has("amb_forest");
    const recNight = has("amb_night"), recCrypt = has("amb_crypt"), recWater = has("amb_water");
    const daylight = Math.max(0, Math.min(1, (o.day - 0.3) / 0.2));
    const wx = this.mixWeather(o.weather, o.indoor, daylight, t);
    // the sky's own rain and wind; a roof takes most of both away
    const skyRain = (wx.override?.precipitation === "snow" ? 0 : wx.wet) * (o.indoor ? 0.3 : 1);
    const skyWind = wx.wind * (o.indoor ? 0.25 : 1);
    const rain = wx.recordedRain ? 0 : Math.max(storm && !wx.override ? 1 : 0, skyRain);
    const wind = (o.indoor && !storm ? 0.05 : (0.2 + o.forest * 0.2 + (grave ? 0.2 : 0)) * (0.5 + this.gust)) + skyWind * 0.3 * (0.6 + this.gust);
    this.windGain.gain.setTargetAtTime(wind * (recWind ? 0.25 : 1), t, 0.8);
    this.bed.wind.gain.setTargetAtTime(wx.recordedGust ? 0 : wind * 0.9 * recWind, t, 0.8);
    this.leafGain.gain.setTargetAtTime(!o.indoor && o.forest > 0.5 && !recForest ? 0.035 * Math.max(0, this.gust - 0.3) * 2 : 0, t, 0.6);
    this.moanGain.gain.setTargetAtTime(grave ? 0.5 * this.gust * (recCrypt ? 0.3 : 1) : 0, t, 1.2);
    this.bed.crypt.gain.setTargetAtTime(grave || o.theme === "kennel" ? 0.55 * recCrypt : 0, t, 1.5);
    this.rainGain.gain.setTargetAtTime(0.16 * rain * (recRain ? 0 : 1), t, 1.5);
    this.bed.rain.gain.setTargetAtTime(0.6 * rain * recRain, t, 1.5);
    // birdsong comes and goes in long, uneven swells (periods near 40 s and 70 s), so the 15 s loop
    // never sounds like one flock that never pauses for breath
    const chorus = Math.max(0.3, Math.min(1, 0.62 + 0.28 * Math.sin(t * 0.157 + 0.7) + 0.16 * Math.sin(t * 0.09 + 2.1)));
    this.bed.forest.gain.setTargetAtTime(!o.indoor && !grave ? (0.07 + 0.2 * o.forest) * chorus * daylight * recForest * (1 - 0.85 * skyRain) : 0, t, 1.5);
    this.bed.night.gain.setTargetAtTime(!o.indoor && !grave && !wx.recordedInsects ? 0.3 * (1 - daylight) * recNight * (1 - 0.7 * skyRain) : 0, t, 1.2);
    // the world steps back while there is fighting, so the blows read clearly
    const rec = this.scene && this.soundtrack ? this.soundtrack.update(this.scene, this.musicOn) : null;
    const stinger = rec?.track && (rec.cue === "victory" || rec.cue === "defeat");
    const duck = Math.max(Math.min(1, Math.max(0, o.intensity)) * 0.4, stinger ? 0.3 : 0);
    if (eliteEnded || stingerEnded || Math.abs(duck - this.duck) > 0.01) {
      this.duck = duck;
      this.amb.gain.setTargetAtTime(this.levels().amb, t, 0.8);
    }
    const hall = o.theme === "citadel" || o.theme === "grave_king" || o.theme === "kennel" || o.theme === "boe" ? 0.5 : o.indoor ? 0.38 : o.forest > 0.5 ? 0.2 : 0.14;
    this.wet.gain.setTargetAtTime(hall, t, 0.8);
    if (storm && !wx.override && t > this.thunderNext) {
      this.thunderNext = t + 14 + Math.random() * 22;
      this.thunder();
    }
    if (o.theme === "citadel" && t > this.dripNext) {
      this.dripNext = t + 1.5 + Math.random() * 5;
      const f = 1500 + Math.random() * 1400;
      if (!this.nature("drip")) this.tone(f, 0.09, "sine", 0.05, { to: f * 1.7, dest: this.amb, pan: Math.random() * 1.6 - 0.8 });
    }
    // far-off voices: an owl or a wolf at night, a crow over the ash by day
    if (!o.indoor && t > this.farNext) {
      this.farNext = t + 9 + Math.random() * 16;
      const pan = Math.random() * 1.6 - 0.8;
      // each branch is one species: the crow over the ash, then the owl and the wolf at night (the
      // synthesised voices are the fallback until a recording exists, see nature())
      if (grave) {
        if (!this.nature("crow"))
          for (let i = 0; i < 2 + Math.floor(Math.random() * 2); i++) this.tone(620, 0.2, "sawtooth", 0.012, { to: 480, delay: i * 0.3, dest: this.amb, pan });
      } else if (o.day < 0.3 && Math.random() < 0.5) {
        if (!this.nature("owl")) {
          this.tone(330, 1.8, "sine", 0.03, { to: 440, attack: 0.5, dest: this.amb, pan });
          this.tone(440, 1.4, "sine", 0.025, { to: 300, attack: 0.2, delay: 1.5, dest: this.amb, pan });
        }
      } else if (o.day < 0.3) {
        if (!this.nature("wolf"))
          for (const [d, l] of [[0, 0.22], [0.42, 0.12], [0.62, 0.4]] as const) this.tone(392, l, "sine", 0.03, { to: 340, attack: 0.04, delay: d, dest: this.amb, pan });
      }
    }
    this.waterGain.gain.setTargetAtTime(o.water * 0.35 * (recWater ? 0 : 1), t, 0.3);
    this.bed.water.gain.setTargetAtTime(o.water * 0.8 * recWater, t, 0.3);
    this.boxGain.gain.setTargetAtTime(o.box, t, 0.4);
    this.boxRate = o.boxRate;
    // stand-in birdsong until the forest bed loads: an occasional short phrase from somewhere off to
    // one side, soft and set back, never a constant twitter
    if (!o.indoor && o.day > 0.4 && !recForest && t > this.birdNext) {
      this.birdNext = t + 2.5 + Math.random() * (o.forest > 0.5 ? 5 : 9);
      const base = 1700 + Math.random() * 1300;
      const n = 2 + Math.floor(Math.random() * 3);
      const pan = Math.random() * 1.6 - 0.8;
      const vol = 0.008 + 0.006 * o.forest;
      for (let i = 0; i < n; i++) {
        const f = base * (0.94 + Math.random() * 0.12);
        this.tone(f, 0.1, "sine", vol * (1 - i * 0.15), { to: f * (Math.random() < 0.5 ? 1.18 : 0.85), attack: 0.015, delay: i * 0.14, dest: this.amb, pan });
      }
    }
    if (!o.indoor && o.day < 0.3 && !recNight && t > this.birdNext) {
      this.birdNext = t + 0.5 + Math.random() * 0.9;
      const pan = Math.random() * 1.2 - 0.6;
      for (let i = 0; i < 3; i++) this.tone(4100, 0.035, "sine", 0.006, { delay: i * 0.055, dest: this.amb, pan });
    }
    if (o.forge > 0.02 && t > this.forgeNext) {
      this.forgeNext = t + 0.62 + Math.random() * 0.1;
      const f = 1150 + Math.random() * 60;
      for (const [m, v] of [[1, 1], [2.4, 0.5], [4.1, 0.22]] as const) this.tone(f * m, 0.32 - m * 0.04, "sine", 0.05 * v * o.forge, { attack: 0.002, dest: this.amb });
      this.hiss(0.03, 3000, 0.05 * o.forge, { dest: this.amb });
    }
    if (o.box > 0.01 && t > this.boxNext) {
      this.boxNext = t + 0.42 / Math.max(0.2, this.boxRate);
      this.boxNote(LULLABY[this.boxStep % LULLABY.length]);
      this.boxStep++;
    }
    // a scene the recorded soundtrack claims is silent on the synthesised side
    this.music?.tick(rec && !rec.synth ? "none" : o.theme, o.intensity, this.enabled);
  }
}
