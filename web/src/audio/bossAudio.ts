import type { At } from "./audio02/engineBridge.ts";

export const BOSS_AUDIO_PROFILES = {
  cookie:     { gain: 0.46, rate: 1.10 },
  bram:       { gain: 0.54, rate: 1.05 },
  boe:        { gain: 0.62, rate: 1.00 },
  finlay:     { gain: 0.70, rate: 0.96 },
  grave_king: { gain: 0.78, rate: 0.92 },
  stevie:     { gain: 0.90, rate: 0.86 },
} as const;

export type BossAudioId = keyof typeof BOSS_AUDIO_PROFILES;

export type BossAudioEvent = { boss: BossAudioId } & (
  | { type: "telegraph" | "enrage" | "death"; at?: At }
  | { type: "phase"; phase: number; at?: At }
  | { type: "victory"; at?: never }
);

export const BOSS_SFX = {
  boss_telegraph: 1,
  boss_phase: 1,
  boss_enrage: 1,
  boss_death: 1,
  boss_victory: 1,
} as const;

export type BossSfxId = keyof typeof BOSS_SFX;
