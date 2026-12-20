export const RAKEWIND = {
  name: "Rakewind, the Threshing Guard (PROPOSAL)",
  lore: "PROPOSAL: Millcross stopped paying for a threshing guard, but one still turns the harvest with a polearm.",
  arena: { name: "Millcross's Southeastern Field Margin (PROPOSAL)", zone: "kingdom", x: -81, z: -76, radius: 9 },
  hp: 158,
  partyScale: 0.31,
  model: "/models/shared_mob_bloodironhalberdier_a.glb",
  asset: { author: "Gobkit", licence: "CC0 1.0 Universal", costGbp: 0 },
  trophy: { id: "key_elite_rakewind_vane", name: "Rakewind's Vane" },
} as const;

export const RAKEWIND_VICTORY = `PROPOSAL defeated — proposed trophy: ${RAKEWIND.trophy.name} (nothing awarded).`;
export const RAKEWIND_POSE_BONE = "vzhesh";
export const WINDMILL_TURN = { lanes: 3, reach: 6.8, angle: 0.27, duration: 2.7, opening: 3.5, multiplier: 1.5 } as const;
export const RAKEWIND_ATTACKS = {
  thrust: { reach: 3.4, angle: 0.39, tell: 1.05, damage: 16, parry: 0.2, clip: "Attack", call: "Reap Thrust — sidestep, block or parry!" },
  hook: { reach: 3.9, angle: 0.86, tell: 1.15, damage: 21, parry: 0, clip: "Attack", call: "Low Hook — dodge or block!" },
  turn: { ...WINDMILL_TURN, tell: 1.35, damage: 26, parry: 0, clip: "Special", call: "Windmill Turn — move with a gap between the lanes!" },
} as const;
export type RakewindAttack = keyof typeof RAKEWIND_ATTACKS;
const moves = { 1: ["thrust", "turn", "hook"], 2: ["turn", "hook", "turn", "thrust"] } as const;

export function rakewindMaxHp(party: number) {
  if (!Number.isInteger(party) || party < 1 || party > 4) throw new RangeError("Rakewind requires 1–4 players.");
  return Math.round(RAKEWIND.hp * (1 + (party - 1) * RAKEWIND.partyScale));
}

export function rakewindOrders(hp: number, maxHp: number, seconds: number) {
  const phase: 1 | 2 = hp / maxHp <= 0.56 ? 2 : 1;
  const enraged = hp / maxHp <= 0.22 || seconds >= 56;
  return { phase, enraged, recovery: enraged ? 0.73 : 1.15, damageScale: enraged ? 1.2 : 1, turnSpeed: enraged ? 0.93 : phase === 2 ? 0.8 : 0.64 };
}

export function rakewindMove(phase: 1 | 2, turn: number) {
  const order = moves[phase];
  return order[turn % order.length]!;
}

export function rakewindInArc(dx: number, dz: number, yaw: number, attack: { reach: number; angle: number }) {
  const delta = Math.atan2(dx, dz) - yaw;
  return Math.hypot(dx, dz) <= attack.reach && Math.abs(Math.atan2(Math.sin(delta), Math.cos(delta))) <= attack.angle;
}

export function rakewindLaneYaw(yaw: number, lane: number) {
  return yaw + lane * Math.PI * 2 / WINDMILL_TURN.lanes;
}

export function rakewindTurnYaw(start: number, elapsed: number, speed: number) {
  return start + elapsed * speed;
}

export function rakewindInTurn(dx: number, dz: number, yaw: number) {
  const distance = Math.hypot(dx, dz);
  if (distance > WINDMILL_TURN.reach) return false;
  if (distance < 0.32) return true;
  for (let lane = 0; lane < WINDMILL_TURN.lanes; lane++) {
    if (rakewindInArc(dx, dz, rakewindLaneYaw(yaw, lane), WINDMILL_TURN)) return true;
  }
  return false;
}

export function rakewindDefense(attack: RakewindAttack, dodging: boolean, guardTime: number | null) {
  if (dodging) return { result: "dodged", multiplier: 0 } as const;
  if (guardTime === null || !Number.isFinite(guardTime) || guardTime < 0) return { result: "hit", multiplier: 1 } as const;
  const window = RAKEWIND_ATTACKS[attack].parry;
  if (window > 0 && guardTime <= window) return { result: "parried", multiplier: 0 } as const;
  return { result: "blocked", multiplier: 0.25 } as const;
}

export type RakewindResult = ReturnType<typeof rakewindDefense>["result"] | "miss" | "clear";

export function rakewindDamage(damage: number, opening: boolean) {
  if (!Number.isFinite(damage) || damage <= 0) return 0;
  return Math.max(1, Math.round(damage * (opening ? WINDMILL_TURN.multiplier : 1)));
}

export function rakewindPreviewAllowed(host: string, query: URLSearchParams) {
  return (host === "localhost" || host === "127.0.0.1" || host === "[::1]") && query.get("rakewindPreview") === "1";
}
