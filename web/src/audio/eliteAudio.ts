import type { At } from "./audio02/engineBridge.ts";
import type { MobKind } from "../game/play/mobs.ts";
import { BOSS_AUDIO_PROFILES, type BossAudioEvent, type BossAudioId } from "./bossAudio.ts";

export const ELITE_KINDS = ["kennelmaster", "horse", "standard_bearer", "grave_confessor", "witch", "warlord"] as const satisfies readonly MobKind[];
type EliteKind = typeof ELITE_KINDS[number];
export function isElite(kind: MobKind): kind is EliteKind {
  return (ELITE_KINDS as readonly MobKind[]).includes(kind);
}

export type EliteBeat = "engage" | "defeat";
export type EliteAudioEvent = { elite: EliteKind; type: EliteBeat; at: At };
export const ELITE_SFX = { elite_engage: 1, elite_defeat: 1 } as const;
export type EliteSfxId = keyof typeof ELITE_SFX;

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
