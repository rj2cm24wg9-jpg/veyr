import type { At } from "./audio02/engineBridge.ts";
import type { MobKind } from "../game/play/mobs.ts";
import { BOSS_AUDIO_PROFILES, type BossAudioEvent, type BossAudioId } from "./bossAudio.ts";

export const ELITE_KINDS = ["kennelmaster", "horse", "standard_bearer", "grave_confessor", "witch", "warlord"] as const satisfies readonly MobKind[];
type EliteKind = typeof ELITE_KINDS[number];
export function isElite(kind: MobKind): kind is EliteKind {
  return (ELITE_KINDS as readonly MobKind[]).includes(kind);
}

export type EliteBeat = "engage" | "defeat";
type EliteCue =
  | { elite: EliteKind | "waylay"; type: EliteBeat }
  | { elite: "tollbreaker"; type: EliteBeat | "phase" | "enrage" };
export type EliteAudioEvent = EliteCue & { at: At };
export const ELITE_SFX = {
  elite_engage: 1,
  elite_defeat: 1,
  elite_waylay_engage: 1,
  elite_waylay_defeat: 1,
  elite_tollbreaker_engage: 1,
  elite_tollbreaker_defeat: 1,
  elite_tollbreaker_phase: 1,
  elite_tollbreaker_enrage: 1,
  elite_kennelmaster_engage: 1,
  elite_kennelmaster_defeat: 1,
  elite_horse_engage: 1,
  elite_horse_defeat: 1,
  elite_standard_bearer_engage: 1,
  elite_standard_bearer_defeat: 1,
  elite_grave_confessor_engage: 1,
  elite_grave_confessor_defeat: 1,
  elite_witch_engage: 1,
  elite_witch_defeat: 1,
  elite_warlord_engage: 1,
  elite_warlord_defeat: 1,
} as const;
export type EliteSfxId = keyof typeof ELITE_SFX;

function isEliteSfx(id: string): id is EliteSfxId {
  return Object.hasOwn(ELITE_SFX, id);
}

const SHARED_CUES = { engage: "elite_engage", defeat: "elite_defeat" } as const;
const WAYLAY_CUES = { engage: "elite_waylay_engage", defeat: "elite_waylay_defeat" } as const;
const TOLLBREAKER_CUES = {
  engage: "elite_tollbreaker_engage",
  defeat: "elite_tollbreaker_defeat",
  phase: "elite_tollbreaker_phase",
  enrage: "elite_tollbreaker_enrage",
} as const;

export function eliteCue(event: EliteCue): EliteSfxId {
  if (event.elite === "tollbreaker") return TOLLBREAKER_CUES[event.type];
  if (event.elite === "waylay") return WAYLAY_CUES[event.type];
  const dedicated = `elite_${event.elite}_${event.type}`;
  return isEliteSfx(dedicated) ? dedicated : SHARED_CUES[event.type];
}

export function eliteTransition(wasEngaged: boolean, state: string): EliteBeat | undefined {
  if (state === "dead") return wasEngaged ? "defeat" : undefined;
  if (!wasEngaged && (state === "chase" || state === "tell" || state === "active")) return "engage";
}

export function bossAudioId(id: string): BossAudioId | undefined {
  if (Object.hasOwn(BOSS_AUDIO_PROFILES, id)) return id as BossAudioId;
}

type BossState = { st: string; phaseN: number };
export function bossTransition(boss: BossAudioId, before: BossState, after: BossState): BossAudioEvent | undefined {
  if (before.st !== after.st) {
    if (after.st === "dying") return { boss, type: "death" };
    if (after.st === "enrage") return { boss, type: "enrage" };
  }
  if (after.phaseN > before.phaseN && after.st !== "dead") return { boss, type: "phase", phase: after.phaseN };
  if (before.st !== after.st && (after.st.endsWith("tell") || (boss === "cookie" && after.st === "bow"))) {
    return { boss, type: "telegraph" };
  }
}
