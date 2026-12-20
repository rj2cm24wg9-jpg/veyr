import type { At } from "./audio02/engineBridge.ts";
import type { MobKind } from "../game/play/mobs.ts";

export const CREATURE_SFX = {
  wild_wolf_howl: 1,
  wild_boar_grunt: 1,
  wild_deer_call: 1,
  wild_mouse_attack: 1,
  wild_mouse_hurt: 1,
  wild_mouse_death: 1,
  wild_zombie_aggro: 1,
  wild_zombie_attack: 1,
  wild_bird_takeoff: 1,
} as const;
export type CreatureSfx = keyof typeof CREATURE_SFX;
type CreatureBeat = "idle" | "aggro" | "attack" | "hurt" | "death";
type CreatureCue = { id: CreatureSfx; gain: number; rate?: number };
type CueTable = Partial<Record<CreatureBeat, CreatureCue>>;

const wolf: CueTable = {
  idle: { id: "wild_wolf_howl", gain: 0.36 },
  aggro: { id: "wild_wolf_howl", gain: 0.56, rate: 1.12 },
};
const CUES: Partial<Record<MobKind | "bird", CueTable>> = {
  wolf, blackwolf: wolf,
  boar: {
    idle: { id: "wild_boar_grunt", gain: 0.32 },
    aggro: { id: "wild_boar_grunt", gain: 0.52, rate: 0.86 },
    attack: { id: "wild_boar_grunt", gain: 0.60, rate: 1.16 },
  },
  deer: { idle: { id: "wild_deer_call", gain: 0.30 } },
  mouse: {
    attack: { id: "wild_mouse_attack", gain: 0.50 },
    hurt: { id: "wild_mouse_hurt", gain: 0.51 },
    death: { id: "wild_mouse_death", gain: 0.57 },
  },
  zombie: {
    aggro: { id: "wild_zombie_aggro", gain: 0.56 },
    attack: { id: "wild_zombie_attack", gain: 0.54 },
  },
  bird: { idle: { id: "wild_bird_takeoff", gain: 0.28 } },
};

export type CreatureAudioEvent = { kind: MobKind | "bird"; type: CreatureBeat; at?: At };
export const CREATURE_IDLE_SECONDS = 8;

export function creatureCue({ kind, type }: CreatureAudioEvent) {
  return CUES[kind]?.[type];
}
