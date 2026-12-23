/**
 * SPRAY-01: what a body thrown back by a blow tears out of the ground while it slides, and the heavier kick where it
 * comes to rest. Dry earth gives dust, grass gives turf, stone grit; once rain has soaked in, it is mud, and it stays
 * mud for a while after the sky clears. STEP-01: so do feet at a run, a beast's and a boss's most of all, and everyone's
 * in the wet. Only a picture, made on each screen from slides it already sees
 * (engine/tracks.ts); drawn by ContactShadows (engine/dusk.ts) in the draw call it already has.
 *
 * Pure: no scene, no clock.
 */
import { CHARGE, HEAVY, type Slide } from "./tracks.ts";

/** Most thrown up at once by slides and by feet; the oldest of its own share gives way, so a pack on the run never hides a blow. */
export const SLID = 96;
export const STEPPED = 48;
export const SPRAY = SLID + STEPPED;
/** The numbers the shader knows these by, after the prints' own. */
export const PUFF = 7;
export const CLOD = 8;
export const TINT = { earth: 0, turf: 1, stone: 2, mud: 3, water: 4, wood: 5 } as const;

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
  if (s.under === "wood") return s.step || s.slam || s.fall ? [] : splinter(s, wet, roll);
  if (s.step) return tread(s, wet, roll);
  if (s.slam) return crash(s, wet, roll);
  if (s.fall) return thud(s, s.fall, wet, roll);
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
  const drop = s.under === "stone" ? 0.45 : 1;
  for (let i = 0; i < clods; i++) {
    // ahead of the heels and out to the sides, higher the harder it was thrown
    const side = (i % 2 ? 1 : -1) * (0.3 + 1.3 * roll());
    const on = s.end ? 0.4 + 1.8 * roll() : 0.2 + hard * 1.6 * roll();
    const vy = 1.5 + 1.6 * hard * roll() + (s.end ? 0.5 : 0);
    out.push({ mark: CLOD, tint: s.under === "stone" ? TINT.water : muddy ? TINT.mud : s.under === "grass" && i % 2 ? TINT.turf : TINT.earth, x: s.x + fz * Math.sign(side) * 0.2 * big, y: 0.06, z: s.z - fx * Math.sign(side) * 0.2 * big, vx: fx * on + fz * side, vy, vz: fz * on - fx * side, size: (muddy ? 0.12 : 0.075) * drop * big * (0.7 + 0.7 * roll()), grow: 0, lasts: (2 * vy) / GRAVITY + 0.03, seed: roll() });
  }
  return out;
}

/** Planks do not come up as dust: chips of them do, and what rain lay on them. */
function splinter(s: Slide, wet: number, roll: () => number): Bit[] {
  const big = Math.min(1.7, Math.max(0.7, s.r / 0.5));
  const fx = Math.sin(s.yaw);
  const fz = Math.cos(s.yaw);
  const out: Bit[] = [];
  const chips = s.end ? 7 : 1;
  for (let i = 0; i < chips + (wet >= MUDDY ? chips : 0); i++) {
    const water = i >= chips;
    const side = (i % 2 ? 1 : -1) * (0.3 + 1.2 * roll());
    const on = 0.3 + (s.end ? 1.9 : 0.9) * roll();
    const vy = 1.4 + 1.5 * roll();
    out.push({ mark: CLOD, tint: water ? TINT.water : TINT.wood, x: s.x + fz * Math.sign(side) * 0.2 * big, y: 0.06, z: s.z - fx * Math.sign(side) * 0.2 * big, vx: fx * on + fz * side, vy, vz: fz * on - fx * side, size: 0.05 * big * (0.7 + 0.7 * roll()), grow: 0, lasts: (2 * vy) / GRAVITY + 0.03, seed: roll() });
  }
  return out;
}

/** One foot coming down at a run: what it throws goes up behind it. */
function tread(s: Slide, wet: number, roll: () => number): Bit[] {
  const muddy = wet >= MUDDY;
  const heavy = s.r >= HEAVY;
  const charging = !s.light && s.speed > CHARGE;
  // people are too light to raise dust, but not to splash
  if (s.light && !muddy) return [];
  const big = Math.min(1.7, Math.max(0.7, s.r / 0.5));
  const fx = Math.sin(s.yaw);
  const fz = Math.cos(s.yaw);
  const stone = s.under === "stone";
  const out: Bit[] = [];
  // a charge leaves a plume behind it; a wet step is water before it is mud
  const puffs = charging && !muddy ? 2 : muddy || heavy || stone || s.under === "dirt" || roll() < 0.4 ? 1 : 0;
  for (let i = 0; i < puffs; i++) {
    const size = (charging ? 0.25 : heavy || muddy ? 0.19 : 0.13) * big * (0.8 + 0.4 * roll());
    out.push({ mark: PUFF, tint: muddy ? TINT.water : stone ? TINT.stone : TINT.earth, x: s.x - fx * i * 0.5, y: size * 0.7, z: s.z - fz * i * 0.5, vx: -fx * 0.5, vy: 0.3, vz: -fz * 0.5, size, grow: size * 1.1, lasts: muddy ? 0.3 : (charging ? 0.75 : 0.55) + 0.3 * roll(), seed: roll() });
  }
  if (stone && !muddy) return out;
  const clods = (muddy ? 4 : 1) + (heavy || charging ? 2 : 0);
  for (let i = 0; i < clods; i++) {
    const side = (roll() - 0.5) * (muddy ? 2.4 : 1.4);
    const back = muddy ? 0.9 * (roll() - 0.6) : -0.5 - 0.9 * roll();
    const vy = (heavy || charging ? 2 : 1.4) + 0.9 * roll();
    const water = muddy && (stone || i % 2 === 1);
    out.push({ mark: CLOD, tint: water ? TINT.water : muddy ? TINT.mud : s.under === "grass" && roll() < 0.6 ? TINT.turf : TINT.earth, x: s.x, y: 0.05, z: s.z, vx: fx * back + fz * side, vy, vz: fz * back - fx * side, size: (water ? 0.04 : charging ? 0.085 : 0.055) * big * (0.7 + 0.7 * roll()), grow: 0, lasts: (2 * vy) / GRAVITY + 0.03, seed: roll() });
  }
  return out;
}

/** A slam: dust rolls out low all round it, or water and mud jump in a crown. From its rim: the mark and the scar are drawn over what is inside. */
function crash(s: Slide, wet: number, roll: () => number): Bit[] {
  const muddy = wet >= MUDDY;
  const stone = s.under === "stone";
  const out: Bit[] = [];
  const at = (i: number, n: number) => ((i + 0.7 * roll()) / n) * 6.283;
  for (let i = 0; i < 9; i++) {
    const a = at(i, 9);
    const size = (muddy ? 0.24 : 0.3) * (0.8 + 0.4 * roll());
    const v = muddy ? 1.2 : 2.6;
    out.push({ mark: PUFF, tint: muddy ? TINT.water : stone ? TINT.stone : TINT.earth, x: s.x + Math.sin(a) * s.r * 0.95, y: size * 0.7, z: s.z + Math.cos(a) * s.r * 0.95, vx: Math.sin(a) * v, vy: muddy ? 0.8 : 0.2, vz: Math.cos(a) * v, size, grow: size * 1.3, lasts: muddy ? 0.4 : 0.8 + 0.4 * roll(), seed: roll() });
  }
  for (let i = 0; muddy && i < 18; i++) {
    const a = at(i, 18);
    const v = 0.8 + 1.4 * roll();
    const vy = 3.6 + 2 * roll();
    const water = stone || i % 3 > 0;
    out.push({ mark: CLOD, tint: water ? TINT.water : TINT.mud, x: s.x + Math.sin(a) * s.r * 0.9, y: 0.05, z: s.z + Math.cos(a) * s.r * 0.9, vx: Math.sin(a) * v, vy, vz: Math.cos(a) * v, size: (water ? 0.085 : 0.12) * (0.7 + 0.7 * roll()), grow: 0, lasts: (2 * vy) / GRAVITY + 0.03, seed: roll() });
  }
  return out;
}

/** FALL-01: a dead body lands: dust rolls out low from under it all round, or water and mud jump along its length. */
function thud(s: Slide, body: { wide: number; long: number }, wet: number, roll: () => number): Bit[] {
  const muddy = wet >= MUDDY;
  const stone = s.under === "stone";
  const big = Math.min(1.8, Math.max(0.5, s.r / 0.5));
  const fx = Math.sin(s.yaw);
  const fz = Math.cos(s.yaw);
  const out: Bit[] = [];
  // from its outline, which is longer than it is wide, straight outward
  const throwOut = (i: number, n: number, v: number, bit: Pick<Bit, "mark" | "tint" | "y" | "vy" | "size" | "grow" | "lasts">) => {
    const a = ((i + 0.7 * roll()) / n) * 6.283;
    const across = Math.cos(a);
    const along = Math.sin(a);
    const dx = fz * across + fx * along;
    const dz = -fx * across + fz * along;
    out.push({ ...bit, x: s.x + fz * across * body.wide * 0.8 + fx * along * body.long * 0.85, z: s.z - fx * across * body.wide * 0.8 + fz * along * body.long * 0.85, vx: dx * v, vz: dz * v, seed: roll() });
  };
  const puffs = muddy ? 6 : 8;
  for (let i = 0; i < puffs; i++) {
    const size = (muddy ? 0.19 : 0.25) * big * (0.8 + 0.4 * roll());
    throwOut(i, puffs, (muddy ? 0.8 : 1.5) * Math.sqrt(big), { mark: PUFF, tint: muddy ? TINT.water : stone ? TINT.stone : TINT.earth, y: size * 0.7, vy: muddy ? 0.6 : 0.2, size, grow: size * 1.3, lasts: muddy ? 0.36 : 0.8 + 0.4 * roll() });
  }
  if (stone && !muddy) return out;
  const clods = muddy ? 14 : 5;
  for (let i = 0; i < clods; i++) {
    const water = muddy && (stone || i % 3 > 0);
    const vy = (muddy ? 2.4 : 1.4) + 1.3 * roll();
    throwOut(i, clods, 0.6 + 1.1 * roll(), { mark: CLOD, tint: water ? TINT.water : muddy ? TINT.mud : s.under === "grass" && i % 2 ? TINT.turf : TINT.earth, y: 0.06, vy, size: (water ? 0.065 : muddy ? 0.095 : 0.065) * big * (0.7 + 0.7 * roll()), grow: 0, lasts: (2 * vy) / GRAVITY + 0.03 });
  }
  return out;
}
