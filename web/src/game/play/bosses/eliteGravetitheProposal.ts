export const GRAVETITHE = {
  name: "Gravetithe, the Ash Collector (PROPOSAL)",
  lore: "PROPOSAL: The Unburied's old levy collector still comes for payment, though only ash is left to count.",
  arena: { name: "Southern Edge of the Village of the Unburied (PROPOSAL)", zone: "waste", x: -73, z: -60, radius: 9 },
  hp: 180,
  partyScale: 0.34,
  model: "/models/shared_mob_orclegionary_a.glb",
  asset: { author: "Gobkit", licence: "CC0 1.0 Universal", costGbp: 0 },
  trophy: { id: "key_elite_gravetithe_censer", name: "Gravetithe's Censer" },
} as const;

export const GRAVETITHE_VICTORY = `PROPOSAL defeated — proposed trophy: ${GRAVETITHE.trophy.name} (nothing awarded).`;
export const GRAVETITHE_POSE_BONE = "tth6s2";
export const RETURNED_TITHE = { reach: 9.5, radius: 0.62, speed: 6.5, returnSpeed: 11, opening: 3.4, multiplier: 1.5 } as const;
export const GRAVETITHE_ATTACKS = {
  jab: { reach: 3.5, angle: 0.42, tell: 1.13, damage: 18, parry: 0.18, clip: "Attack", call: "Censer Jab — sidestep, block or parry!" },
  sweep: { reach: 4, angle: 0.96, tell: 1.22, damage: 23, parry: 0, clip: "Attack", call: "Ash Sweep — dodge or block!" },
  tithe: { reach: RETURNED_TITHE.reach, angle: 0, tell: 1.34, damage: 27, parry: 0.22, clip: "Special", call: "Returned Tithe — parry the ash as it reaches you!" },
} as const;
export type GravetitheAttack = keyof typeof GRAVETITHE_ATTACKS;
const moves = { 1: ["jab", "tithe", "sweep"], 2: ["tithe", "sweep", "tithe", "jab"] } as const;

export function gravetitheMaxHp(party: number) {
  if (!Number.isInteger(party) || party < 1 || party > 4) throw new RangeError("Gravetithe requires 1–4 players.");
  return Math.round(GRAVETITHE.hp * (1 + (party - 1) * GRAVETITHE.partyScale));
}

export function gravetitheOrders(hp: number, maxHp: number, seconds: number) {
  const ratio = hp / maxHp;
  const phase: 1 | 2 = ratio <= 0.57 ? 2 : 1;
  const enraged = ratio <= 0.22 || seconds >= 58;
  return { phase, enraged, recovery: enraged ? 0.73 : 1.2, damageScale: enraged ? 1.18 : 1 };
}

export function gravetitheMove(phase: 1 | 2, turn: number) {
  const order = moves[phase];
  return order[turn % order.length]!;
}

export function gravetitheInArc(dx: number, dz: number, yaw: number, attack: { reach: number; angle: number }) {
  const delta = Math.atan2(dx, dz) - yaw;
  return Math.hypot(dx, dz) <= attack.reach && Math.abs(Math.atan2(Math.sin(delta), Math.cos(delta))) <= attack.angle;
}

export function gravetitheContact(dx: number, dz: number, yaw: number, from: number, to: number) {
  const along = dx * Math.sin(yaw) + dz * Math.cos(yaw);
  const across = dx * Math.cos(yaw) - dz * Math.sin(yaw);
  if (Math.abs(across) > RETURNED_TITHE.radius || to < from) return null;
  const half = Math.sqrt(Math.max(0, RETURNED_TITHE.radius ** 2 - across ** 2));
  const first = Math.max(from, along - half);
  return first <= to && first <= along + half ? first : null;
}

export function gravetitheDefense(attack: GravetitheAttack, dodging: boolean, guardTime: number | null) {
  if (dodging) return { result: "dodged", multiplier: 0 } as const;
  if (guardTime === null || !Number.isFinite(guardTime) || guardTime < 0) return { result: "hit", multiplier: 1 } as const;
  const window = GRAVETITHE_ATTACKS[attack].parry;
  if (window > 0 && guardTime <= window) return { result: attack === "tithe" ? "reflected" : "parried", multiplier: 0 } as const;
  return { result: "blocked", multiplier: 0.25 } as const;
}

export type GravetitheResult = ReturnType<typeof gravetitheDefense>["result"] | "miss";

export function gravetitheDamage(damage: number, staggered: boolean) {
  if (!Number.isFinite(damage) || damage <= 0) return 0;
  return Math.max(1, Math.round(damage * (staggered ? RETURNED_TITHE.multiplier : 1)));
}

export function gravetithePreviewAllowed(host: string, query: URLSearchParams) {
  return (host === "localhost" || host === "127.0.0.1" || host === "[::1]") && query.get("gravetithePreview") === "1";
}
