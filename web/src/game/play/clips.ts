/** Which clip a foe's body plays: for a blow, for a creature with clips of its own, and for a wild animal at peace. */
import type { WildState } from "../systems/wildlife/brain.ts";

/** The clip each kind of blow (Attack.hitPose) is struck with, so that what the body does matches the shape marked on the ground. */
const BLOWS: Record<string, string> = { thrust: "1H_Melee_Attack_Stab", light1: "1H_Melee_Attack_Slice_Diagonal", light2: "1H_Melee_Attack_Chop", heavy: "2H_Melee_Attack_Chop" };
/** `shield`: the other hand is taken (a shield, a spear held in both), so a heavy blow is a one-handed chop. */
export const blowClip = (hitPose: string | undefined, shield = false): string => (hitPose === "heavy" && shield ? BLOWS.light2 : BLOWS[hitPose ?? ""] ?? BLOWS.light2);

/** NIGHT-01: clip names of a creature model, per state; `atk` names a clip per attack (fallback `tell`/`hit`). */
export type BeastClips = {
  idle: string; walk: string; run: string; hurt: string; death: string;
  /** wind-up and strike when no per-attack clip is listed */
  tell: string; hit: string;
  atk?: Record<string, [tell: string, hit: string]>;
  /** idle while it has noticed you (a threat display), and a one-off on noticing (a howl, a roar). It stands still for the second (NOTICE_T in mobs.ts), which gives you the first blow: naming one changes the fight. */
  alert?: string; notice?: string;
  /** idle while it lies in wait */
  lurk?: string;
  /** a wild animal at peace: head down in the grass, and the still stare when it has heard you */
  graze?: string; stare?: string;
};
export const HOUND: BeastClips = {
  idle: "Idle", walk: "Walk", run: "Run", hurt: "Hit", death: "Death", tell: "Threat", hit: "Bite", alert: "IdlePant",
  atk: { lunge: ["Threat", "Lunge"], pounce: ["Threat", "Lunge"], rend: ["Threat", "Bite"], bite: ["Bite", "Bite"] },
};
/** The night's own wolves stop and howl first. */
export const FANG: BeastClips = { ...HOUND, notice: "Howl" };
/** A corpse claws at you, and bites what it reaches for. */
export const CORPSE: BeastClips = { idle: "Idle", walk: "Walk", run: "Run", hurt: "Hit", death: "Death", tell: "Attack", hit: "Attack", atk: { grab: ["Bite", "Bite"], lunge: ["Bite", "Bite"] } };
export const DEER: BeastClips = { idle: "Idle", walk: "Walk", run: "Run", hurt: "Hit", death: "Death", tell: "Attack", hit: "Attack", graze: "Graze", stare: "Alert" };
export const SPIDER: BeastClips = {
  idle: "Idle", walk: "Walk", run: "Run", hurt: "Hit", death: "Death", tell: "Threat", hit: "Bite", alert: "Threat", lurk: "Idle",
  atk: { bite: ["Bite", "Bite"], strike: ["Threat", "Strike"], web: ["WebSpit", "WebSpit"], nip: ["Bite", "Bite"] },
};

/** What a wild animal does while nothing troubles it: the clip and its speed. */
export function calmClip(c: BeastClips, state: WildState): [clip: string, rate: number] {
  if ((state === "graze" || state === "feed") && c.graze) return [c.graze, state === "feed" ? 1.3 : 1];
  if (state === "alert" && c.stare) return [c.stare, 1];
  return [c.idle, state === "rest" ? 0.45 : 1];
}

/** The howl or roar of having noticed you, with `left` seconds of it to go: only while it stands facing you, so that one cut short by a blow or a fright does not stick. */
export const noticeClip = (c: BeastClips, state: string, left: number): string | undefined => (state === "chase" && left > 0 ? c.notice : undefined);
