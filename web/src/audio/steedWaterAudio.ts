import type { At } from "./audio02/engineBridge.ts";

export const STEED_WATER_SFX = {
  sw_mount: 1,
  sw_dismount: 1,
  sw_hoof_soft: 1,
  sw_hoof_hard: 1,
  sw_snort: 1,
  sw_whinny: 1,
  sw_water_enter: 1,
  sw_water_exit: 1,
  sw_wade: 1,
  sw_stroke: 1,
} as const;
export type SteedWaterSfx = keyof typeof STEED_WATER_SFX;

export type SteedGait = "walk" | "trot" | "gallop";
type Surface = "grass" | "dirt" | "stone" | "wood";
export type SteedMotion = { type: "gait"; gait: SteedGait; surface: Surface; speed: number; dt: number; at?: Omit<At, "eventId"> };
type SteedBeat = { type: "mount" | "dismount" | "snort" | "whinny"; at?: At };
export type SteedAudioEvent = SteedBeat | SteedMotion | { type: "stop" };
export type WaterAudioEvent = { type: "enter" | "exit" | "wade" | "stroke"; intensity?: number; at?: At };

type Cue = { id: SteedWaterSfx; gain: number; rate?: number };
const STEED: Record<SteedBeat["type"], Cue> = {
  mount: { id: "sw_mount", gain: 0.47 },
  dismount: { id: "sw_dismount", gain: 0.49 },
  snort: { id: "sw_snort", gain: 0.54 },
  whinny: { id: "sw_whinny", gain: 0.53 },
};
const WATER: Record<WaterAudioEvent["type"], Cue> = {
  enter: { id: "sw_water_enter", gain: 0.60 },
  exit: { id: "sw_water_exit", gain: 0.43 },
  wade: { id: "sw_wade", gain: 0.38 },
  stroke: { id: "sw_stroke", gain: 0.46 },
};
const GAPS: Record<SteedGait, readonly number[]> = {
  walk: [0.72],
  trot: [1.8],
  gallop: [1.22, 1.45, 2.28],
};
export type HoofCadence = { contact: number; fraction: number };
export const RESTING_HOOVES: HoofCadence = { contact: 0, fraction: 0 };

export function advanceHooves(state: HoofCadence, { gait, dt, speed }: SteedMotion) {
  if (!Number.isFinite(speed) || speed <= 0.15) return { state: RESTING_HOOVES, hit: false };
  if (!Number.isFinite(dt) || dt <= 0) return { state, hit: false };
  const gaps = GAPS[gait];
  const contact = state.contact % gaps.length;
  const distance = state.fraction * gaps[contact] + speed * Math.min(dt, 0.1);
  if (distance < gaps[contact]) return { state: { contact, fraction: distance / gaps[contact] }, hit: false };
  const next = (contact + 1) % gaps.length;
  return { state: { contact: next, fraction: Math.min(0.999, (distance - gaps[contact]) / gaps[next]) }, hit: true };
}

export function steedCue(event: SteedBeat | SteedMotion): Cue {
  if (event.type !== "gait") return STEED[event.type];
  const { surface, gait } = event;
  const hard = surface === "stone" || surface === "wood";
  const gaitRate = gait === "walk" ? 0.92 : gait === "gallop" ? 1.10 : 1;
  return { id: hard ? "sw_hoof_hard" : "sw_hoof_soft", gain: gait === "gallop" ? 0.53 : 0.44,
    rate: gaitRate * (surface === "wood" ? 0.84 : surface === "grass" ? 0.94 : 1) };
}

export function waterCue({ type, intensity = 1 }: WaterAudioEvent): Cue {
  const cue = WATER[type];
  const amount = Number.isFinite(intensity) ? Math.max(0, Math.min(1, intensity)) : 1;
  return { ...cue, gain: cue.gain * amount };
}
