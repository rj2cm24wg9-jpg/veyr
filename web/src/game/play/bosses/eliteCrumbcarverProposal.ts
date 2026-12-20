export const CRUMBCARVER = {
  name: "Crumbcarver, the Picnic Menace (PROPOSAL)",
  lore: "PROPOSAL: This bun-hill scavenger took over the picnic when the last guests fled. He still sets the board.",
  arena: { name: "Western Bun Hills (PROPOSAL)", zone: "burger", x: -11, z: 42, radius: 8 },
  trophy: { id: "key_elite_crumbcarver_toothpick", name: "Crumbcarver's Toothpick" },
  model: "/models/shared_mob_minion_c_a.glb",
  hp: 136,
  partyScale: 0.31,
} as const;

export const CRUMBCARVER_VICTORY = `PROPOSAL defeated — proposed trophy: ${CRUMBCARVER.trophy.name} (nothing awarded).`;
export const CRUMBCARVER_BONE = "RightArm";
export const BREADBOARD = { dx: 0, dz: -2.7, halfWidth: 0.95, halfDepth: 0.7, opening: 3.8, multiplier: 1.5 } as const;
export const CRUMBCARVER_ATTACKS = {
  jab: { reach: 3.3, angle: 0.43, tell: 1.08, damage: 15, parry: 0.2, call: "Picnic Jab — sidestep, block or parry!" },
  swat: { reach: 3.5, angle: 0.88, tell: 1.16, damage: 20, parry: 0, call: "Crumb Swat — dodge or block!" },
  slam: { reach: 4.4, radius: 1.3, tell: 1.65, damage: 27, parry: 0, call: "Board Flip — bait the slam onto the breadboard, then sidestep!" },
} as const;

export type CrumbcarverAttack = keyof typeof CRUMBCARVER_ATTACKS;
export type CrumbcarverResult = "miss" | "flipped" | "dodge" | "blocked" | "parried" | "hit";

export function crumbcarverMaxHp(party: number) {
  if (!Number.isInteger(party) || party < 1 || party > 4) throw new RangeError("Crumbcarver party must be 1–4");
  return Math.round(CRUMBCARVER.hp * (1 + (party - 1) * CRUMBCARVER.partyScale));
}

export function crumbcarverOrders(hp: number, maxHp: number, seconds: number) {
  const phase: 1 | 2 = hp <= maxHp * 0.55 ? 2 : 1;
  const enraged = hp <= maxHp * 0.2 || seconds >= 75;
  return { phase, enraged, damageScale: enraged ? 1.35 : 1, recovery: enraged ? 0.45 : phase === 2 ? 0.66 : 0.9 };
}

const moves: Record<1 | 2, readonly CrumbcarverAttack[]> = { 1: ["jab", "slam", "swat"], 2: ["slam", "swat", "slam", "jab"] };
export function crumbcarverMove(phase: 1 | 2, turn: number) {
  return moves[phase][turn % moves[phase].length];
}

export function crumbcarverInArc(dx: number, dz: number, yaw: number, arc: { reach: number; angle: number }) {
  const distance = Math.hypot(dx, dz);
  return distance <= arc.reach && (distance === 0 || (Math.sin(yaw) * dx + Math.cos(yaw) * dz) / distance >= Math.cos(arc.angle));
}

export function crumbcarverSlamTarget(dx: number, dz: number) {
  const scale = Math.min(1, CRUMBCARVER_ATTACKS.slam.reach / Math.hypot(dx, dz));
  return { dx: dx * scale, dz: dz * scale };
}

export function crumbcarverSlamOutcome(targetX: number, targetZ: number, playerX: number, playerZ: number) {
  if (Math.hypot(playerX - targetX, playerZ - targetZ) <= CRUMBCARVER_ATTACKS.slam.radius) return "contact";
  return Math.abs(targetX - BREADBOARD.dx) <= BREADBOARD.halfWidth && Math.abs(targetZ - BREADBOARD.dz) <= BREADBOARD.halfDepth
    ? "flipped" : "miss";
}

export function crumbcarverDefense(attack: CrumbcarverAttack, dodging: boolean, guardTime: number | null):
  { result: CrumbcarverResult; multiplier: number } {
  if (dodging) return { result: "dodge", multiplier: 0 };
  if (guardTime === null) return { result: "hit", multiplier: 1 };
  const { parry } = CRUMBCARVER_ATTACKS[attack];
  if (parry > 0 && guardTime >= 0 && guardTime <= parry) return { result: "parried", multiplier: 0 };
  return { result: "blocked", multiplier: attack === "slam" ? 0.45 : 0.3 };
}

export function crumbcarverDamage(damage: number, opening: boolean) {
  return Number.isFinite(damage) && damage > 0 ? Math.round(damage * (opening ? BREADBOARD.multiplier : 1)) : 0;
}

export function crumbcarverPreviewAllowed(host: string, query: URLSearchParams) {
  return (host === "localhost" || host === "127.0.0.1" || host === "[::1]") && query.get("crumbcarverPreview") === "1";
}
