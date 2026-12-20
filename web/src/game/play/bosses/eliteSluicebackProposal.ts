export const SLUICEBACK = {
  name: "Sluiceback, the Reedbreaker (PROPOSAL)",
  lore: "PROPOSAL: A drowned keeper of the old sluice still opens and shuts the flood with a hammer blow.",
  arena: { name: "Southern Causeway Shoulder (PROPOSAL)", zone: "mire", x: 5.15, z: -96, radius: 6.6 },
  footing: { x: -2.65, z: 0.6, radius: 1.18 },
  hp: 172, partyScale: 0.33,
  model: "/models/shared_mob_stitchedbrute_a.glb",
  asset: { author: "Gobkit", licence: "CC0 1.0 Universal", source: "https://gobkit.com/freebies/human011/StitchedBrute.glb", costGbp: 0 },
  trophy: { id: "key_elite_sluiceback_sluicekey", name: "Sluiceback's Sluice Key" },
} as const;

export const SLUICEBACK_VICTORY = "PROPOSAL defeated — proposed trophy: Sluiceback's Sluice Key (nothing awarded).";
export const SLUICEBACK_POSE_BONE = "cj3rq2";
export const SLUICEBACK_ATTACKS = {
  jab: { reach: 3.75, angle: 0.36, tell: 1.06, damage: 17, parry: 0.19, call: "Gatekeeper's Jab — sidestep, block or parry." },
  sweep: { reach: 3.25, angle: 0.92, tell: 1.21, damage: 22, parry: 0, call: "Reed Sweep — dodge or block." },
} as const;
export const REVERSING_CURRENT = {
  pull: { tell: 0.9, seconds: 0.72, speed: 1.9 },
  push: { tell: 0.68, seconds: 0.9, speed: 2.6 },
  opening: { seconds: 2.1, multiplier: 1.5 },
} as const;

export type CurrentBeat = "pull" | "push";
export type SluicebackAttack = keyof typeof SLUICEBACK_ATTACKS | "current";
const ROTATION = [["jab", "current", "sweep"], ["current", "sweep", "current", "jab"]] as const;

export function sluicebackMaxHp(party: number) {
  if (!Number.isInteger(party) || party < 1 || party > 4) throw new RangeError("Sluiceback party must be 1–4");
  return Math.round(SLUICEBACK.hp * (1 + SLUICEBACK.partyScale * (party - 1)));
}

export function sluicebackOrders(hp: number, maxHp: number, seconds: number) {
  const phase = hp / maxHp <= 0.58 ? 2 : 1;
  const enraged = hp / maxHp <= 0.21 || seconds >= 56;
  return { phase, enraged, recovery: enraged ? 0.7 : 1.16, damageScale: enraged ? 1.2 : 1 } as const;
}

export function sluicebackMove(phase: 1 | 2, turn: number) {
  const moves = ROTATION[phase - 1];
  return moves[turn % moves.length];
}

export function sluicebackInArc(dx: number, dz: number, yaw: number, arc: { reach: number; angle: number }) {
  const distance = Math.hypot(dx, dz);
  return distance <= arc.reach && dx * Math.sin(yaw) + dz * Math.cos(yaw) >= distance * Math.cos(arc.angle);
}

export function sluicebackDry(dx: number, dz: number) {
  const f = SLUICEBACK.footing;
  return Math.hypot(dx - f.x, dz - f.z) <= f.radius;
}

export function sluicebackDrift(dx: number, dz: number, beat: CurrentBeat | null, dt: number, out = { x: 0, z: 0 }) {
  out.x = out.z = 0;
  const distance = Math.hypot(dx, dz);
  if (!beat || !Number.isFinite(dt) || dt <= 0 || !Number.isFinite(distance) || distance === 0
    || distance > SLUICEBACK.arena.radius || sluicebackDry(dx, dz)) return out;
  const step = REVERSING_CURRENT[beat].speed * dt;
  const displacement = beat === "pull" ? -Math.min(step, distance)
    : Math.min(step, SLUICEBACK.arena.radius - distance);
  out.x = dx / distance * displacement;
  out.z = dz / distance * displacement;
  return out;
}

export function sluicebackDefense(attack: keyof typeof SLUICEBACK_ATTACKS, dodging: boolean, guardAge: number | null) {
  if (dodging) return { result: "dodged", multiplier: 0 } as const;
  if (guardAge === null || !Number.isFinite(guardAge) || guardAge < 0) return { result: "hit", multiplier: 1 } as const;
  const parry = SLUICEBACK_ATTACKS[attack].parry;
  if (parry > 0 && guardAge <= parry) return { result: "parried", multiplier: 0 } as const;
  return { result: "blocked", multiplier: 0.35 } as const;
}

export function sluicebackPreviewAllowed(host: string, query: URLSearchParams) {
  return (host === "localhost" || host === "127.0.0.1" || host === "[::1]") && query.get("sluicebackPreview") === "1";
}
