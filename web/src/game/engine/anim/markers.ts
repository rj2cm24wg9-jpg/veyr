/**
 * Animation timing contract (CB-00). The one place that says *when* inside a clip a blow lands,
 * the blade trail draws, a sound plays, a foot falls, and how fast a locomotion clip moves.
 *
 *   hitWindow(clip)  { at, from, to }  at: the moment the blow resolves today; from..to: the
 *                                      `active` window CB-01 sweeps (today from = to = at)
 *   trail(clip)      { from, to } | null  when the swing trail draws
 *   sfxAt(clip)      { at, id }[]          sounds keyed to the clip (ids name `engine/audio.ts` calls)
 *   steps(clip)      number[]              footfalls per loop of a locomotion clip
 *   speed(clip)      number | null         ground speed in m/s the clip matches at playback rate 1
 *
 * `clip` is a key of `CLIPS` below (the gameplay action, e.g. "light2" or "gather.mine"), or a
 * glTF clip name of the shared adventurer rig (`adv_knight.glb`). Every time is a fraction of the
 * gameplay action's duration (`P.at / P.dur` in `Game.ts`), not of the glTF clip; for loops
 * (steps) it is a fraction of one loop.
 *
 * Source of truth, in order:
 *   1. markers from a `<model>.clips.json` file (N-02) passed to `setClips`, converted from clip
 *      time to action time with the scrub mapping `poseAdventurer` uses (`engine/models.ts`);
 *   2. otherwise today's fixed fractions (`hitAt` and friends), so with no file nothing changes.
 * A missing or malformed file is ignored without an error (N-02 accept).
 *
 * Procedural bosses (BS-00) implement `MarkerSource` from `data/bossTables.ts`.
 * After CB-01 nothing outside this module and `systems/combat/` reads `hitAt`; the lint rule
 * that will enforce it (not enforced yet, the repository has no ESLint config):
 *   "no-restricted-syntax": ["error", { selector: "MemberExpression[property.name='hitAt']",
 *     message: "read timing through engine/anim/markers.ts" }]
 */
import { SPEEDS } from "../../content.ts";

export type HitWindow = { at: number; from: number; to: number };
export type Span = { from: number; to: number };
export type SfxCue = { at: number; id: string };

export interface MarkerSource {
  hitWindow(clip: string): HitWindow;
  trail(clip: string): Span | null;
  sfxAt(clip: string): SfxCue[];
  steps(clip: string): number[];
  speed(clip: string): number | null;
}

/** Markers as N-02 authors them in `<model>.clips.json`: fractions of the glTF clip's own length. */
export type ClipMarkers = {
  windup_end?: number;
  active?: [number, number];
  cancel_from?: number;
  trail?: [number, number];
  step?: number[];
  sfx?: SfxCue[];
  /** m/s at playback rate 1 (locomotion) */
  speed?: number;
};
export type ClipsFile = { version: 1; model: string; clips: Record<string, ClipMarkers> };

/**
 * Gameplay clips with today's timing. `glb`/`unarmed`: the adventurer clip `poseAdventurer` plays
 * (armed / bare-handed); `scrub`: action fraction `at` shows clip fraction `scrub[0] + at * scrub[1]`.
 * `hitAt` is today's fraction (`startAction` in `Game.ts`); a value above 1 never fires.
 */
type ClipDef = {
  hitAt?: number;
  /** the swing trail draws (`updateTrail`) */
  cuts?: boolean;
  /** `audio.swing` at the start (`attack`) */
  swing?: boolean;
  glb?: string;
  unarmed?: string;
  scrub?: [number, number];
  /** locomotion: one footfall each half loop; stride in metres per footfall */
  stride?: number;
  /** locomotion: the `move` value at which `poseAdventurer` plays the clip at rate 1 */
  rate1Move?: number;
};

export const CLIPS: Record<string, ClipDef> = {
  light1: { hitAt: 0.36, cuts: true, swing: true, glb: "1H_Melee_Attack_Slice_Diagonal", unarmed: "Unarmed_Melee_Attack_Punch_A", scrub: [0.12, 0.6] },
  light2: { hitAt: 0.36, cuts: true, swing: true, glb: "1H_Melee_Attack_Slice_Horizontal", unarmed: "Unarmed_Melee_Attack_Punch_B", scrub: [0.12, 0.6] },
  light3: { hitAt: 0.42, cuts: true, swing: true, glb: "1H_Melee_Attack_Stab", unarmed: "Unarmed_Melee_Attack_Punch_A", scrub: [0.1, 0.65] },
  heavy: { hitAt: 0.3, cuts: true, swing: true, glb: "2H_Melee_Attack_Chop", scrub: [0.2, 0.6] },
  cast: { hitAt: 0.3, glb: "Spellcast_Shoot", scrub: [0, 0.8] },
  /** mining or chopping a node */
  "gather.mine": { hitAt: 0.45 },
  /** pulling a fallen player up */
  "gather.revive": { hitAt: 0.85 },
  run: { stride: 1.15, glb: "Running_A", rate1Move: 1.45 },
  sprint: { stride: 1.6, glb: "Running_A", rate1Move: 1.45 },
  walk: { stride: 1.15, glb: "Walking_A", rate1Move: 0.8 },
};

const files = new Map<string, Map<string, ClipMarkers>>();
/** glTF clip name → marker set from the shared adventurer rig's file */
let rig = new Map<string, ClipMarkers>();
const RIG_MODEL = "adv_knight";

const frac = (v: unknown) => typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= 1;
const pair = (v: unknown): v is [number, number] => Array.isArray(v) && v.length === 2 && frac(v[0]) && frac(v[1]) && v[0] <= v[1];

/** A clips file if `json` is a well-formed one, else null. Bad clips are dropped, not the file. */
export function parseClips(json: unknown): ClipsFile | null {
  if (!json || typeof json !== "object") return null;
  const j = json as Partial<ClipsFile>;
  if (j.version !== 1 || typeof j.model !== "string" || !j.clips || typeof j.clips !== "object") return null;
  const clips: Record<string, ClipMarkers> = {};
  for (const [name, m] of Object.entries(j.clips)) {
    if (!m || typeof m !== "object") continue;
    const ok =
      (m.windup_end === undefined || frac(m.windup_end)) &&
      (m.active === undefined || pair(m.active)) &&
      (m.cancel_from === undefined || frac(m.cancel_from)) &&
      (m.trail === undefined || pair(m.trail)) &&
      (m.step === undefined || (Array.isArray(m.step) && m.step.every(frac))) &&
      (m.sfx === undefined || (Array.isArray(m.sfx) && m.sfx.every((c) => c && frac(c.at) && typeof c.id === "string"))) &&
      (m.speed === undefined || (typeof m.speed === "number" && Number.isFinite(m.speed) && m.speed > 0));
    if (ok) clips[name] = m;
  }
  return { version: 1, model: j.model, clips };
}

/** Takes a model's markers (N-02). Returns false, changing nothing, if the file is not well formed. */
export function setClips(json: unknown): boolean {
  const f = parseClips(json);
  if (!f) return false;
  files.set(f.model, new Map(Object.entries(f.clips)));
  if (f.model === RIG_MODEL) rig = files.get(f.model)!;
  return true;
}

/** Fetches and takes `url`; any failure (404, not JSON, bad shape) leaves the fallback in place. */
export async function loadClips(url: string, get: (u: string) => Promise<{ ok: boolean; json(): Promise<unknown> }> = fetch): Promise<boolean> {
  try {
    const r = await get(url);
    return r.ok ? setClips(await r.json()) : false;
  } catch {
    return false;
  }
}

/** Forgets every loaded file (tests). */
export function resetClips() {
  files.clear();
  rig = new Map();
}

/** The marker set and the scrub mapping for a key, if a file gave markers for its clip. */
function authored(clip: string, armed: boolean): { m: ClipMarkers; scrub: [number, number] } | null {
  const d = CLIPS[clip];
  const name = d ? (armed ? d.glb : d.unarmed ?? d.glb) : clip;
  const m = name ? rig.get(name) : undefined;
  if (!m) return null;
  return { m, scrub: d?.scrub ?? [0, 1] };
}
const toAction = (f: number, s: [number, number]) => Math.min(1, Math.max(0, (f - s[0]) / s[1]));

export function hitWindow(clip: string, armed = true): HitWindow {
  const a = authored(clip, armed);
  if (a?.m.active) {
    const from = toAction(a.m.active[0], a.scrub);
    return { at: from, from, to: toAction(a.m.active[1], a.scrub) };
  }
  const h = CLIPS[clip]?.hitAt ?? Infinity;
  return { at: h, from: h, to: h };
}

export function trail(clip: string, armed = true): Span | null {
  const d = CLIPS[clip];
  const a = authored(clip, armed);
  if (a?.m.trail) return { from: toAction(a.m.trail[0], a.scrub), to: toAction(a.m.trail[1], a.scrub) };
  if (!d?.cuts || d.hitAt === undefined) return null;
  return { from: d.hitAt * 0.45, to: Math.min(0.95, d.hitAt + 0.3) };
}

export function sfxAt(clip: string, armed = true): SfxCue[] {
  const a = authored(clip, armed);
  if (a?.m.sfx) return a.m.sfx.map((c) => ({ at: toAction(c.at, a.scrub), id: c.id }));
  return CLIPS[clip]?.swing ? [{ at: 0, id: "swing" }] : [];
}

export function steps(clip: string): number[] {
  const a = authored(clip, true);
  if (a?.m.step) return a.m.step.slice();
  return CLIPS[clip]?.stride ? [0, 0.5] : [];
}

/** Ground speed (m/s) that matches the clip at rate 1; today from `poseAdventurer`'s rate rule. */
export function speed(clip: string): number | null {
  const a = authored(clip, true);
  if (a?.m.speed) return a.m.speed;
  const d = CLIPS[clip];
  return d?.rate1Move ? d.rate1Move * SPEEDS.walk : null;
}

/** Metres per footfall today (`Game.ts` footsteps); null for a non-locomotion key. */
export function stride(clip: string): number | null {
  return CLIPS[clip]?.stride ?? null;
}

export const markers: MarkerSource = { hitWindow: (c) => hitWindow(c), trail: (c) => trail(c), sfxAt: (c) => sfxAt(c), steps, speed };
