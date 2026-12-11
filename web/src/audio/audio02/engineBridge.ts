/**
 * AUDIO-02 Batch 3 — the small, testable pieces that engine/audio.ts uses to
 * take on master + ambience volume, positional sound and remote footsteps.
 *
 * Why here and not inside engine/audio.ts: that class needs a real
 * AudioContext, `window` and `document`. These functions need nothing, so
 * they run under `node --test`.
 */
import { distance, distanceGain } from './spatialAudio.ts';
import type { SurfaceId } from './sfxCatalog.ts';
import type { Vec3 } from './types.ts';

// ------------------------------------------------------------------ volume

export type VolumeKind = 'master' | 'music' | 'ambience' | 'sfx';
export type Volumes = Record<VolumeKind, number>;

/** The engine's mix as it was before Batch 3: master 0.9, ambience 0.62 × effects. */
export const DEFAULT_VOLUMES: Volumes = { master: 1, music: 0.7, ambience: 0.8, sfx: 0.8 };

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
