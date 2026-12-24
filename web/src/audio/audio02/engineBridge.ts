/**
 * AUDIO-02 Batch 3 — the small, testable pieces that engine/audio.ts uses to
 * take on master + ambience volume, positional sound and remote footsteps.
 *
 * Why here and not inside engine/audio.ts: that class needs a real
 * AudioContext, `window` and `document`. These functions need nothing, so
 * they run under `node --test`.
 */
import { distance, distanceGain } from './spatialAudio.ts';
import type { SfxId } from '../samples.ts';
import type { SurfaceId } from './sfxCatalog.ts';
import type { Vec3 } from './types.ts';

// ------------------------------------------------------------------ volume

export type VolumeKind = 'master' | 'music' | 'ambience' | 'sfx' | 'voice' | 'boss';
export type Volumes = Record<VolumeKind, number>;

/** The engine's mix as it was before Batch 3: master 0.9, ambience 0.62 × effects. Speech has two of its own (voice/speaker.ts). */
export const DEFAULT_VOLUMES: Volumes = { master: 1, music: 0.7, ambience: 0.8, sfx: 0.8, voice: 0.9, boss: 0.9 };

export interface VolumeState {
  vol: Volumes;
  /** Until the player moves the ambience slider, ambience follows effects, as it always has. */
  ambienceLinked: boolean;
}

const clamp01 = (v: number) => (Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0);

export function setVolumeState(s: VolumeState, kind: VolumeKind, v: number): VolumeState {
  const vol = { ...s.vol, [kind]: clamp01(v) };
  let ambienceLinked = s.ambienceLinked;
  if (kind === 'ambience') ambienceLinked = false;
  if (kind === 'sfx' && ambienceLinked) vol.ambience = vol.sfx;
  return { vol, ambienceLinked };
}

export interface MixFlags {
  muted: boolean;
  musicMuted: boolean;
  /** 0..1 ambience pull-down under a fight */
  duck: number;
}

/** Gain for each engine node. The constants are the engine's own, unchanged. */
export function mixLevels(vol: Volumes, f: MixFlags) {
  const music = f.musicMuted ? 0 : vol.music;
  return {
    master: f.muted ? 0 : 0.9 * vol.master,
    sfx: vol.sfx,
    amb: 0.62 * vol.ambience * (1 - Math.max(0, Math.min(1, f.duck))),
    /** synthesised music bus */
    mus: 0.46 * music,
    /** recorded soundtrack bus */
    rec: music,
  };
}

// ---------------------------------------------------------------- position

/** Where a sound happens. Omit it and a cue plays as before (centred, full level). */
export interface At {
  pos: Vec3;
  /** Replicated event id: the same id plays once, even if it arrives twice. */
  eventId?: string;
  /** Extra level, e.g. 0.4 for a sneaking footstep, 1.2 for a landing. */
  vol?: number;
}

export interface Listener {
  pos: Vec3;
  forward: Vec3;
  up: Vec3;
}

export const DEFAULT_LISTENER: Listener = {
  pos: { x: 0, y: 0, z: 0 },
  forward: { x: 0, y: 0, z: -1 },
  up: { x: 0, y: 1, z: 0 },
};

/** Same defaults as SpatialAudio, so recorded and synthesised sounds fade alike. */
export const SPATIAL = { refDistance: 2, maxDistance: 60, rolloff: 1.2, cullDistance: 80, cullGain: 0.02 } as const;

export interface SpatialPlan {
  /** too far or too quiet: play nothing */
  cull: boolean;
  /** distance gain × at.vol, for synthesised layers */
  gain: number;
  /** -1 left .. 1 right, for synthesised layers */
  pan: number;
}

const sub = (a: Vec3, b: Vec3): Vec3 => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const dot = (a: Vec3, b: Vec3) => a.x * b.x + a.y * b.y + a.z * b.z;
const cross = (a: Vec3, b: Vec3): Vec3 => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });
const norm = (a: Vec3): Vec3 => {
  const l = Math.hypot(a.x, a.y, a.z) || 1;
  return { x: a.x / l, y: a.y / l, z: a.z / l };
};

/**
 * How a sound at `at.pos` should sound to the listener: culled, or a level and
 * a stereo pan. Recorded takes get real 3D from a PannerNode; this plan is for
 * the synthesised fallback layers and for culling both.
 */
export function spatialPlan(l: Listener, at: At): SpatialPlan {
  const d = distance(at.pos, l.pos);
  const g = distanceGain(d, 'inverse', SPATIAL.refDistance, SPATIAL.maxDistance, SPATIAL.rolloff) * Math.max(0, at.vol ?? 1);
  if (d > SPATIAL.cullDistance || g < SPATIAL.cullGain) return { cull: true, gain: 0, pan: 0 };
  const right = norm(cross(l.forward, l.up));
  const rel = sub(at.pos, l.pos);
  // close sounds stay near the centre: full pan only beyond the reference distance
  const width = Math.min(1, d / SPATIAL.refDistance);
  const pan = d < 1e-6 ? 0 : Math.max(-1, Math.min(1, dot(norm(rel), right) * 0.85 * width));
  return { cull: false, gain: g, pan };
}

// --------------------------------------------------------------- footsteps

export type EngineSurface = 'grass' | 'dirt' | 'stone' | 'wood';

/**
 * FootstepDriver speaks in cues ('footstep.snow', 'land.stone'); the engine has
 * four recorded surfaces. Surfaces without recordings borrow the nearest one.
 */
export function footstepCue(cue: string): { surface: EngineSurface; land: boolean } | null {
  const m = /^(footstep|land)\.(\w+)$/.exec(cue);
  if (!m) return null;
  const s = m[2] as SurfaceId;
  const surface: EngineSurface = s === 'grass' || s === 'stone' || s === 'wood' ? s : 'dirt';
  return { surface, land: m[1] === 'land' };
}

// ------------------------------------------------------------- gathering (Batch 4)

export type GatherFamily = 'wood' | 'fibre' | 'rock';

export interface GatherVoice {
  /** recorded pool in samples.ts */
  id: 'chop' | 'fibre' | 'mine';
  family: GatherFamily;
  /** base playback rate: lower = heavier, higher = more brittle */
  rate: number;
  vol: number;
  /** a quiet synthesised layer that gives the material its own character */
  accent: null | { kind: 'ring'; freq: number } | { kind: 'crack' };
}

/**
 * One recorded pool per family, voiced per material, so iron, copper, stone and flint stop sounding
 * identical without any new files: iron is lower and rings, copper a little lighter, flint brittle
 * with a crack. Unknown materials (new ores) get the plain stone voice.
 */
export function gatherVoice(kind: string): GatherVoice {
  switch (kind) {
    case 'mat_wood':
      return { id: 'chop', family: 'wood', rate: 1, vol: 0.6, accent: null };
    case 'mat_fibre':
      return { id: 'fibre', family: 'fibre', rate: 1, vol: 0.6, accent: null };
    case 'mat_iron':
      return { id: 'mine', family: 'rock', rate: 0.86, vol: 0.62, accent: { kind: 'ring', freq: 980 } };
    case 'mat_copper':
      return { id: 'mine', family: 'rock', rate: 0.94, vol: 0.6, accent: { kind: 'ring', freq: 1320 } };
    case 'mat_flint':
      return { id: 'mine', family: 'rock', rate: 1.12, vol: 0.56, accent: { kind: 'crack' } };
    default:
      return { id: 'mine', family: 'rock', rate: 1, vol: 0.6, accent: null };
  }
}

/** The last blow on a node: the material's own sound lower and longer, and a settling thud under it. */
export function spentVoice(kind: string): { main: GatherVoice; thud: null | { rate: number; vol: number } } {
  const v = gatherVoice(kind);
  const main = { ...v, rate: Math.round(v.rate * 0.82 * 1000) / 1000, vol: v.vol * 0.95 };
  if (v.family === 'fibre') return { main, thud: null };
  // a falling trunk is a deep, full thud; settling rubble is a smaller, higher one
  return { main, thud: v.family === 'wood' ? { rate: 0.9, vol: 0.55 } : { rate: 1.25, vol: 0.35 } };
}

// ------------------------------------------------------------- nature (Batch 5)

export type NatureId = Extract<SfxId, 'owl' | 'wolf' | 'crow' | 'thunder' | 'drip'>;
export const NATURE_IDS: readonly NatureId[] = ['owl', 'wolf', 'crow', 'thunder', 'drip'];

/** Placed voices (owl, wolf, crow) are heard from 35-70 m away. */
export const FAR_MIN = 35;
export const FAR_MAX = 70;

export interface NatureVoice {
  /** true: played from a spot in the world (3D); false: panned left or right, not placed */
  placed: boolean;
  /** playback level; placed voices start well above 1 because distance takes ~-25 to -30 dB off them */
  vol: number;
  /** pitch spread, as in rec1 */
  spread: number;
  /** placed voices: height above the listener, metres [min, max] */
  height: readonly [number, number];
  /** panned voices: widest pan, 0..1 */
  pan: number;
}

/**
 * How each nature cue is voiced. Heights: the owl calls from the trees, the wolf from the ground, the crow
 * from the air. The levels are set by calculation (see natureGain), not yet by ear.
 */
export function natureVoice(id: NatureId): NatureVoice {
  switch (id) {
    case 'owl':
      return { placed: true, vol: 6, spread: 0.06, height: [6, 12], pan: 0 };
    case 'wolf':
      return { placed: true, vol: 8, spread: 0.06, height: [0, 0], pan: 0 };
    case 'crow':
      return { placed: true, vol: 6, spread: 0.08, height: [8, 20], pan: 0 };
    case 'thunder':
      return { placed: false, vol: 0.8, spread: 0.04, height: [0, 0], pan: 0.7 };
    case 'drip':
      return { placed: false, vol: 0.5, spread: 0.12, height: [0, 0], pan: 0.8 };
  }
}

/**
 * Where a placed voice sounds: 35-70 m from the listener (flat distance, uniform in the ring), in a
 * random direction, at the voice's height above the listener. `r` are three numbers in [0, 1).
 * Panned voices (thunder, drips) have no place; they return null.
 */
export function farSpot(listener: Vec3, id: NatureId, r: readonly [number, number, number]): Vec3 | null {
  const v = natureVoice(id);
  if (!v.placed) return null;
  const a = Math.min(0.999999, Math.max(0, r[0])) * Math.PI * 2;
  const d = FAR_MIN + Math.min(0.999999, Math.max(0, r[1])) * (FAR_MAX - FAR_MIN);
  const h = v.height[0] + Math.min(0.999999, Math.max(0, r[2])) * (v.height[1] - v.height[0]);
  return { x: listener.x + Math.sin(a) * d, y: listener.y + h, z: listener.z + Math.cos(a) * d };
}

/** Left/right pan of a panned voice from `r` in [0, 1): -max .. +max, the synthesised cue's range. */
export function sidePan(id: NatureId, r: number): number {
  const m = natureVoice(id).pan;
  return Math.max(-m, Math.min(m, (r * 2 - 1) * m));
}

/** distance gain x level of a placed voice at distance `d`, as spatialPlan and the panner compute it */
export function natureGain(id: NatureId, d: number): number {
  return distanceGain(d, 'inverse', SPATIAL.refDistance, SPATIAL.maxDistance, SPATIAL.rolloff) * natureVoice(id).vol;
}
