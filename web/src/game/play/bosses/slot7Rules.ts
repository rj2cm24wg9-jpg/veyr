import { bossHp } from "../../data/bosses.ts";
import { SLOT7_PREVIEW } from "./slot7Identity.ts";

export const SLOT7_THRUST = { length: 6, halfWidth: 0.95, tell: 1.08, damage: 26 } as const;
export const SLOT7_POOL = { radius: 2.8, tell: 1.7, damage: 28 } as const;

export function slot7Orders(hp: number, max: number, fighters: number) {
  const party = Number.isFinite(fighters) ? Math.min(4, Math.max(1, Math.round(fighters))) : 1;
  const ratio = max > 0 ? hp / max : 1;
  const phase = ratio <= 0.36 ? 3 : ratio <= 0.7 ? 2 : 1;
  const enrage = ratio > 0 && ratio <= 0.15;
  return {
    phase, enrage, maxHp: bossHp(SLOT7_PREVIEW, party), adds: party >= 3 ? 2 : 1,
    rest: enrage ? 0.64 : phase >= 2 ? 0.95 : 1.2,
    poolInterval: enrage ? 3.8 : 5.6,
  };
}

export function slot7ThrustHits(dx: number, dz: number, yaw: number) {
  const sin = Math.sin(yaw), cos = Math.cos(yaw);
  const forward = dx * sin + dz * cos;
  return forward >= 0 && forward <= SLOT7_THRUST.length &&
    Math.abs(dx * cos - dz * sin) <= SLOT7_THRUST.halfWidth;
}

export function slot7PoolHits(dx: number, dz: number) {
  return Math.hypot(dx, dz) <= SLOT7_POOL.radius;
}
