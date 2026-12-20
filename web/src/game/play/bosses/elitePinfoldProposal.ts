export const PINFOLD = {
  name: "Pinfold, the Bailey Warder (PROPOSAL)",
  lore: "PROPOSAL: He bolted the gate against his own retreat. Now he stands guard over the rain in the Outer Bailey.",
  arena: { name: "Black Keep's Eastern Outer Bailey (PROPOSAL)", zone: "keep", x: 6, z: 22, radius: 7.25 },
  trophy: { id: "key_elite_pinfold_buckler", name: "Pinfold's Buckler" },
  model: "/models/shared_mob_bloodironshieldwall_a.glb",
  hp: 188,
  partyScale: 0.32,
} as const;

export const PINFOLD_VICTORY = `PROPOSAL defeated — proposed trophy: ${PINFOLD.trophy.name} (nothing awarded).`;
export const PINFOLD_BONE = "vzhesh";
export const FIXED_GUARD = { front: 0.95, rear: 0.65, challenge: 4, stagger: 1.35, multiplier: 1.5 } as const;
export const PINFOLD_ATTACKS = {
  jab: { reach: 3.5, angle: 0.43, tell: 1.05, damage: 18, parry: 0.2, clip: "Attack", call: "Gate Jab — sidestep, block or parry!" },
  bash: { reach: 4.1, angle: 0.86, tell: 1.1, damage: 25, parry: 0, clip: "Special", call: "Shield Bash — dodge or block!" },
} as const;
export type PinfoldAttack = keyof typeof PINFOLD_ATTACKS;
export type PinfoldDefense = "dodge" | "blocked" | "parried" | "hit";

export function pinfoldMaxHp(party: number) {
  if (!Number.isInteger(party) || party < 1 || party > 4) throw new RangeError("Pinfold party must be 1–4");
  return Math.round(PINFOLD.hp * (1 + (party - 1) * PINFOLD.partyScale));
}

export function pinfoldOrders(hp: number, maxHp: number, seconds: number) {
  const phase: 1 | 2 = hp <= maxHp * 0.55 ? 2 : 1;
  const enraged = hp <= maxHp * 0.2 || seconds >= 75;
  return { phase, enraged, lock: enraged ? 3.3 : phase === 2 ? 3.9 : 4.5,
    damageScale: enraged ? 1.35 : 1, recovery: enraged ? 0.45 : phase === 2 ? 0.62 : 0.85 };
}

const orders = { 1: ["jab", "guard", "bash"], 2: ["guard", "bash", "guard", "jab"] } as const;
export function pinfoldMove(phase: 1 | 2, turn: number) {
  return orders[phase][turn % orders[phase].length];
}

export function pinfoldInArc(dx: number, dz: number, yaw: number, arc: { reach: number; angle: number }) {
  const distance = Math.hypot(dx, dz);
  return distance <= arc.reach && (distance === 0 || (Math.sin(yaw) * dx + Math.cos(yaw) * dz) / distance >= Math.cos(arc.angle));
}

export function pinfoldGuardContact(dx: number, dz: number, yaw: number, locked: boolean) {
  if (!dx && !dz) return "blocked";
  if (locked) return pinfoldInArc(dx, dz, yaw + Math.PI, { reach: Infinity, angle: FIXED_GUARD.rear }) ? "break" : "blocked";
  return pinfoldInArc(dx, dz, yaw, { reach: Infinity, angle: FIXED_GUARD.front }) ? "lock" : "blocked";
}

export function pinfoldDefense(attack: PinfoldAttack, dodging: boolean, guardTime: number | null):
  { result: PinfoldDefense; multiplier: number } {
  if (dodging) return { result: "dodge", multiplier: 0 };
  if (guardTime === null) return { result: "hit", multiplier: 1 };
  const { parry } = PINFOLD_ATTACKS[attack];
  if (parry > 0 && guardTime >= 0 && guardTime <= parry) return { result: "parried", multiplier: 0 };
  return { result: "blocked", multiplier: attack === "bash" ? 0.45 : 0.3 };
}

export function pinfoldDamage(damage: number, breakingGuard: boolean) {
  return Number.isFinite(damage) && damage > 0 ? Math.round(damage * (breakingGuard ? FIXED_GUARD.multiplier : 1)) : 0;
}

export function pinfoldPreviewAllowed(host: string, query: URLSearchParams) {
  return (host === "localhost" || host === "127.0.0.1" || host === "[::1]") && query.get("pinfoldPreview") === "1";
}
