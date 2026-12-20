export const RATCHETUSK = {
  name: "Ratchetusk, the Chain Warden (PROPOSAL)",
  lore: "PROPOSAL: An abandoned ore hoist still turns under the hand of the warden who refuses to leave it.",
  arena: { name: "Blackwood Eastern Ore Outcrop (PROPOSAL)", zone: "hunt", x: 93, z: 65, radius: 7 },
  hp: 154,
  partyScale: 0.33,
  model: "/models/shared_mob_orcchainbrute_a.glb",
  asset: { author: "Gobkit", licence: "CC0 1.0 Universal", costGbp: 0 },
  trophy: { id: "key_elite_ratchetusk_ratchet", name: "Ratchetusk's Ratchet" },
} as const;

export const RATCHETUSK_VICTORY = `PROPOSAL defeated — proposed trophy: ${RATCHETUSK.trophy.name} (nothing awarded).`;
export const RATCHETUSK_POSE_BONE = "vzhesh";
export const RATCHET_RESET = { opening: 2.4, multiplier: 1.5 } as const;
export const RATCHETUSK_ATTACKS = {
  jab: { reach: 3.3, angle: 0.42, tell: 1.15, damage: 16, parry: 0.2, clip: "Attack", call: "Chain Jab — sidestep, block or parry!" },
  sweep: { reach: 3.8, angle: 0.98, tell: 1.24, damage: 20, parry: 0, clip: "Attack", call: "Low Sweep — dodge or block!" },
  chain1: { reach: 4.5, angle: 0.76, tell: 1.45, damage: 23, parry: 0, clip: "Special", call: "Ratchet Reset 1/2 — dodge or face the chain and block both beats!" },
  chain2: { reach: 4.5, angle: 0.86, tell: 1.04, damage: 25, parry: 0, clip: "Special", call: "Ratchet Reset 2/2 — block again to jam the ratchet!" },
} as const;
export type RatchetuskAttack = keyof typeof RATCHETUSK_ATTACKS;
const moves = { 1: ["jab", "chain1", "sweep"], 2: ["chain1", "sweep", "chain1", "jab"] } as const;

export function ratchetuskMaxHp(party: number) {
  if (!Number.isInteger(party) || party < 1 || party > 4) throw new RangeError("Ratchetusk requires 1–4 players.");
  return Math.round(RATCHETUSK.hp * (1 + (party - 1) * RATCHETUSK.partyScale));
}

export function ratchetuskOrders(hp: number, maxHp: number, seconds: number) {
  const ratio = hp / maxHp;
  const phase: 1 | 2 = ratio <= 0.58 ? 2 : 1;
  const enraged = ratio <= 0.22 || seconds >= 56;
  return { phase, enraged, recovery: enraged ? 0.69 : 1.17, damageScale: enraged ? 1.2 : 1 };
}

export function ratchetuskMove(phase: 1 | 2, turn: number) {
  const order = moves[phase];
  return order[turn % order.length]!;
}

export function ratchetuskInArc(dx: number, dz: number, yaw: number, attack: { reach: number; angle: number }) {
  const delta = Math.atan2(dx, dz) - yaw;
  return Math.hypot(dx, dz) <= attack.reach && Math.abs(Math.atan2(Math.sin(delta), Math.cos(delta))) <= attack.angle;
}

export function ratchetuskDefense(attack: RatchetuskAttack, dodging: boolean, guardTime: number | null) {
  if (dodging) return { result: "dodged", multiplier: 0 } as const;
  if (guardTime === null || !Number.isFinite(guardTime) || guardTime < 0) return { result: "hit", multiplier: 1 } as const;
  const window = RATCHETUSK_ATTACKS[attack].parry;
  if (window > 0 && guardTime <= window) return { result: "parried", multiplier: 0 } as const;
  return { result: "blocked", multiplier: 0.25 } as const;
}

export type RatchetuskResult = ReturnType<typeof ratchetuskDefense>["result"] | "miss";

export function ratchetuskJammed(first: RatchetuskResult | null, second: RatchetuskResult) {
  return first === "blocked" && second === "blocked";
}

export function ratchetuskDamage(damage: number, jammed: boolean) {
  if (!Number.isFinite(damage) || damage <= 0) return 0;
  return Math.max(1, Math.round(damage * (jammed ? RATCHET_RESET.multiplier : 1)));
}

export function ratchetuskPreviewAllowed(host: string, query: URLSearchParams) {
  return (host === "localhost" || host === "127.0.0.1" || host === "[::1]") && query.get("ratchetuskPreview") === "1";
}
