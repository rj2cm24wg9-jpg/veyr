import type { MobKind } from "../play/mobs.ts";

/**
 * The watchfire: lit by its owner after dark, it calls raiders to the homestead in three waves. It only ever happens
 * because the player asked for it, never while they are away, and it breaks nothing they have built. Holding all three
 * pays once a night; falling or leaving puts the fire out and costs nothing more.
 */
export const RAID = {
  /** seconds between the horn and the raiders: the first wave, then the rest */
  first: 8, next: 6,
  /** how far out they appear */
  ring: 17,
  /** farther than this from the fire, for this long, is leaving it */
  leave: 40, patience: 6,
  /** seconds they will stand outside walls with no way through before giving it up */
  shut: 20,
  /** blows a shut gate takes before its bar gives */
  gate: 12,
} as const;

/** Who comes, by level. Never more than four at once. */
const BANDS: readonly { level: number; waves: readonly (readonly MobKind[])[] }[] = [
  { level: 1, waves: [["goblin", "goblin"], ["goblin", "goblin", "goblin"], ["goblin", "goblin", "bandit"]] },
  { level: 3, waves: [["goblin", "goblin", "goblin"], ["goblin", "goblin", "bandit"], ["bandit", "bandit", "goblin"]] },
  { level: 6, waves: [["goblin", "goblin", "bandit"], ["bandit", "bandit", "goblin"], ["bandit", "bandit", "redcap"]] },
  { level: 14, waves: [["bandit", "bandit", "goblin", "goblin"], ["bandit", "bandit", "deserter"], ["deserter", "deserter", "redcap", "bandit"]] },
];
export const wavesFor = (level: number) => BANDS.filter((b) => level >= b.level).at(-1)?.waves ?? BANDS[0].waves;
/** Crowns for each raider of a held raid (they carry nothing themselves): more for the ones that are harder to put down. */
const CROWNS: Partial<Record<MobKind, number>> = { goblin: 6, bandit: 7, deserter: 10, redcap: 10 };
export const raidPay = (waves: readonly (readonly MobKind[])[]) => waves.flat().reduce((n, k) => n + (CROWNS[k] ?? 6), 0);

export type Raid = { x: number; z: number; waves: readonly (readonly MobKind[])[]; wave: number; phase: "horn" | "fight"; t: number; away: number; shut: number; from: number };
/** `from` is the bearing the first wave comes on, in radians from +z towards +x. */
export const lightRaid = (x: number, z: number, level: number, from: number): Raid =>
  ({ x, z, waves: wavesFor(level), wave: 0, phase: "horn", t: RAID.first, away: 0, shut: 0, from });

export type RaidStep = "arrive" | "horn" | "held" | "lost";
/** Moves a raid on by `dt`. `left` is how many of this wave still stand; `far` is the defender's distance from the fire; `shut` that none of them can get to the defender. */
export function stepRaid(r: Raid, dt: number, left: number, far: number, dead: boolean, shut = false): RaidStep | null {
  r.away = far > RAID.leave ? r.away + dt : 0;
  r.shut = shut && r.phase === "fight" ? r.shut + dt : 0;
  if (dead || r.away > RAID.patience || r.shut > RAID.shut) return "lost";
  if (r.phase === "horn") {
    r.t -= dt;
    if (r.t > 0) return null;
    r.phase = "fight";
    return "arrive";
  }
  if (left > 0) return null;
  if (r.wave + 1 >= r.waves.length) return "held";
  r.wave++;
  r.phase = "horn";
  r.t = RAID.next;
  r.from += 2.4; // each wave tries another side
  return "horn";
}

/** Open ground for this wave, side by side on its bearing: nearer or further round where something is in the way. */
export function arrivals(r: Raid, open: (x: number, z: number) => boolean): { x: number; z: number }[] {
  const out: { x: number; z: number }[] = [];
  const free = (x: number, z: number) => open(x, z) && out.every((o) => Math.hypot(o.x - x, o.z - z) > 1.4);
  for (let n = 0; n < r.waves[r.wave].length; n++) {
    search: for (const out2 of [0, -3, 3, -6]) for (let turn = 0; turn < 32; turn++) {
      const a = r.from + (turn % 2 ? -1 : 1) * Math.ceil(turn / 2) * 0.2;
      const x = r.x + Math.sin(a) * (RAID.ring + out2), z = r.z + Math.cos(a) * (RAID.ring + out2);
      if (!free(x, z)) continue;
      out.push({ x, z });
      break search;
    }
  }
  return out;
}

/** The night a clock reading belongs to, so the hours after midnight are still the same night. */
export const nightOf = (day: number, hour: number) => hour < 12 ? day - 1 : day;

export function watchfireLabel(raid: Raid | null, left: number, night: boolean, held: boolean) {
  if (raid) return raid.phase === "horn" ? `Wave ${raid.wave + 1} of ${raid.waves.length} is coming` : `Wave ${raid.wave + 1} of ${raid.waves.length} · ${left} left`;
  return !night ? "Watchfire · light it after dark" : held ? "Watchfire · held tonight" : "Light the watchfire";
}
