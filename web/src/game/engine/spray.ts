/**
 * SPRAY-01: what a body thrown back by a blow tears out of the ground while it slides, and the heavier kick where it
 * comes to rest. Dry earth gives dust, grass gives turf, stone grit; once rain has soaked in, it is mud, and it stays
 * mud for a while after the sky clears. Only a picture, made on each screen from slides it already sees
 * (engine/tracks.ts); drawn by ContactShadows (engine/dusk.ts) in the draw call it already has.
 *
 * Pure: no scene, no clock.
 */
import type { Slide } from "./tracks.ts";

/** Most thrown up at once; the oldest gives way. */
export const SPRAY = 96;
/** The numbers the shader knows these by, after the prints' own. */
export const PUFF = 7;
export const CLOD = 8;
export const TINT = { earth: 0, turf: 1, stone: 2, mud: 3, water: 4 } as const;

export type Bit = { mark: number; tint: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; size: number; grow: number; lasts: number; seed: number };

/** Seconds of the hardest rain that turn dry ground to mud, and that mud takes to dry. */
const SOAKS = 6;
const DRIES = 75;
/** How soaked is mud. */
export const MUDDY = 0.4;

/** How wet the ground is, 0..1, `dt` seconds on. */
export const damp = (wet: number, rain: number, dt: number) => Math.min(1, Math.max(0, wet + (rain > 0.02 ? (rain * dt) / SOAKS : -dt / DRIES)));

export const GRAVITY = 9.8;

/** What one stretch of slide, or the end of one, throws up. `roll` gives 0..1. */
export function kick(s: Slide, wet: number, roll: () => number): Bit[] {
  if (s.under === "wood") return [];
  const muddy = wet >= MUDDY;
  const hard = Math.min(1, s.speed / 7);
  const big = Math.min(1.7, Math.max(0.7, s.r / 0.5));
  const fx = Math.sin(s.yaw);
  const fz = Math.cos(s.yaw);
  const out: Bit[] = [];
  const puffs = s.end ? 5 : muddy ? 1 : 2;
  for (let i = 0; i < puffs; i++) {
    // at rest it rolls out all round; on the way it hangs where the heels were
    const a = s.end ? s.yaw + (i / puffs) * 6.283 + roll() : s.yaw + (roll() - 0.5) * 2.4;
    const v = s.end ? 1.5 + roll() * 0.9 : 0.5 + roll() * 0.6;
    // mud goes up in a low sheet and falls straight back
    const size = (s.end ? 0.32 : 0.27) * big * (0.8 + 0.4 * roll()) * (muddy ? 0.75 : 1);
    out.push({ mark: PUFF, tint: s.under === "stone" ? (muddy ? TINT.water : TINT.stone) : muddy ? TINT.mud : TINT.earth, x: s.x + Math.sin(a) * 0.15 * big, y: size * 0.7, z: s.z + Math.cos(a) * 0.15 * big, vx: Math.sin(a) * v, vy: muddy ? 0.25 : 0.35 + 0.5 * roll(), vz: Math.cos(a) * v, size, grow: size * (1.1 + hard), lasts: muddy ? 0.32 + 0.16 * roll() : 0.8 + 0.5 * roll(), seed: roll() });
  }
  if (s.under === "stone" && !muddy) return out;
  const clods = (s.end ? 5 : 1) + (muddy ? 3 : 0);
  for (let i = 0; i < clods; i++) {
    // ahead of the heels and out to the sides, higher the harder it was thrown
    const side = (i % 2 ? 1 : -1) * (0.3 + 1.3 * roll());
    const on = s.end ? 0.4 + 1.8 * roll() : 0.2 + hard * 1.6 * roll();
    const vy = 1.5 + 1.6 * hard * roll() + (s.end ? 0.5 : 0);
    out.push({ mark: CLOD, tint: s.under === "stone" ? TINT.water : muddy ? TINT.mud : s.under === "grass" && i % 2 ? TINT.turf : TINT.earth, x: s.x + fz * Math.sign(side) * 0.2 * big, y: 0.06, z: s.z - fx * Math.sign(side) * 0.2 * big, vx: fx * on + fz * side, vy, vz: fz * on - fx * side, size: (muddy ? 0.12 : 0.075) * big * (0.7 + 0.7 * roll()), grow: 0, lasts: (2 * vy) / GRAVITY + 0.03, seed: roll() });
  }
  return out;
}
