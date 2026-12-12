/**
 * Equip load (CB-12, gameplay design §13.1): armour weight costs roll timing, never defence ("armour is
 * the main survival lever", §13.3, so heavy armour must not be the only choice). Pure rules, read by
 * `Game.ts` only behind `veyrmarch.ff.cb12` (off by default; flag off rolls 0.46 s with 0.32 s i-frames).
 *
 * - Load is the body armour worn (head, chest, hands, legs, feet): its defence points stand in for
 *   weight, since items carry no weight field. Shields and trinkets do not count.
 * - Bands (§13.1): light is the roll as it is today, medium 0.52 s with 0.30 s i-frames, heavy 0.58 s
 *   with 0.28 s i-frames. Stamina cost, roll distance (3.0 m) and defence do not change.
 */
export type LoadBand = "light" | "medium" | "heavy";

/** Below `MEDIUM_FROM` is light; from `HEAVY_FROM` up is heavy. A hound set (29) rolls light, a Black Knight set (46) medium, a full grave-iron set (79) heavy. */
export const MEDIUM_FROM = 30;
export const HEAVY_FROM = 60;

export const BODY_SLOTS = ["head", "chest", "hands", "legs", "feet"];

export const ROLL: Record<LoadBand, { dur: number; iframe: number }> = {
  light: { dur: 0.46, iframe: 0.32 },
  medium: { dur: 0.52, iframe: 0.30 },
  heavy: { dur: 0.58, iframe: 0.28 },
};

type Worn = { kind: string; slot: string; defence: number };

/** Load points of what is worn: the defence of body armour only. */
export function equipLoad(worn: Worn[]): number {
  let n = 0;
  for (const it of worn) if (it.kind === "armour" && BODY_SLOTS.includes(it.slot)) n += Math.max(0, it.defence);
  return n;
}

export function loadBand(load: number): LoadBand {
  return load >= HEAVY_FROM ? "heavy" : load >= MEDIUM_FROM ? "medium" : "light";
}

export const rollFor = (worn: Worn[]) => ROLL[loadBand(equipLoad(worn))];

/** A longer roll keeps the same distance: its speed is scaled by the light roll's time over its own. */
export const rollSpeedMul = (dur: number) => ROLL.light.dur / dur;
