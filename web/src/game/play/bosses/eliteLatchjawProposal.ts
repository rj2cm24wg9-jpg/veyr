export const LATCHJAW = {
  name: "Latchjaw, the Iron Gaoler (PROPOSAL)",
  lore: "PROPOSAL: The Black Keep's dead gaoler still beats his iron cudgel against the bailey's drain cover.",
  arena: { name: "Gaoler's Side Court (PROPOSAL)", zone: "keep", x: 8.5, z: 24.6, radius: 5.7 },
  plate: { x: -2.9, z: -1.1, radius: 0.8 },
  hp: 165,
  partyScale: 0.34,
  model: "/models/shared_mob_tombmummy_a.glb",
  asset: { author: "Gobkit", licence: "CC0 1.0 Universal", source: "https://gobkit.com/freebies/human011/TombMummy.glb", costGbp: 0 },
  trophy: { id: "key_elite_latchjaw_shackle", name: "Latchjaw's Shackle" },
} as const;

export const LATCHJAW_VICTORY = "PROPOSAL defeated — proposed trophy: Latchjaw's Shackle (nothing awarded).";
export const LATCHJAW_OPEN = { seconds: 2.0, multiplier: 1.5 } as const;
export const LATCHJAW_POSE_BONE = "cj3rq2";
export const LATCHJAW_ATTACKS = {
  jab: { reach: 3.65, angle: 0.34, tell: 1.05, damage: 17, parry: 0.19,
    clip: "Attack", call: "Gaoler's Jab — sidestep, block or parry." },
  sweep: { reach: 3, angle: 0.92, tell: 1.18, damage: 21, parry: 0,
    clip: "Attack", call: "Chain Sweep — dodge or block." },
  slam: { reach: 4.7, radius: 1.22, aim: 0.6, tell: 1.72, damage: 27, clip: "Special",
    call: "Iron Plate Jam — bait the slam onto the marked plate, then dodge clear." },
} as const;

export type LatchjawAttack = keyof typeof LATCHJAW_ATTACKS;
const ROTATION = [["jab", "slam", "sweep"], ["slam", "sweep", "slam", "jab"]] as const;

export function latchjawMaxHp(party: number) {
  if (!Number.isInteger(party) || party < 1 || party > 4) throw new RangeError("Latchjaw party must be 1–4");
  return Math.round(LATCHJAW.hp * (1 + LATCHJAW.partyScale * (party - 1)));
}

export function latchjawOrders(hp: number, maxHp: number, seconds: number) {
  const phase = hp / maxHp <= 0.57 ? 2 : 1;
  const enraged = hp / maxHp <= 0.2 || seconds >= 55;
  return { phase, enraged, recovery: enraged ? 0.72 : 1.15, damageScale: enraged ? 1.2 : 1 } as const;
}

export function latchjawMove(phase: 1 | 2, turn: number) {
  const moves = ROTATION[phase - 1];
  return moves[turn % moves.length];
}

export function latchjawInArc(dx: number, dz: number, yaw: number, arc: { reach: number; angle: number }) {
  const distance = Math.hypot(dx, dz);
  return distance <= arc.reach && dx * Math.sin(yaw) + dz * Math.cos(yaw) >= distance * Math.cos(arc.angle);
}

type Point = { x: number; z: number };

export function latchjawSlamTarget(x: number, z: number): Point | null {
  const distance = Math.hypot(x, z);
  if (!Number.isFinite(distance)) return null;
  const scale = distance > LATCHJAW_ATTACKS.slam.reach ? LATCHJAW_ATTACKS.slam.reach / distance : 1;
  return { x: x * scale, z: z * scale };
}

export function latchjawSlamOnPlate(at: Point) {
  const plate = LATCHJAW.plate;
  return Math.hypot(at.x - plate.x, at.z - plate.z) <= plate.radius;
}

export function latchjawSlamResult(at: Point | null, player: Point) {
  if (!at || !Number.isFinite(Math.hypot(player.x, player.z))) return "miss";
  if (Math.hypot(at.x - player.x, at.z - player.z) <= LATCHJAW_ATTACKS.slam.radius) return "hit";
  return latchjawSlamOnPlate(at) ? "jammed" : "miss";
}

export function latchjawDefense(attack: LatchjawAttack, dodging: boolean, guardAge: number | null) {
  if (dodging) return { result: "dodged", multiplier: 0 } as const;
  if (attack === "slam" || guardAge === null || !Number.isFinite(guardAge) || guardAge < 0) return { result: "hit", multiplier: 1 } as const;
  const parry = LATCHJAW_ATTACKS[attack].parry;
  if (parry > 0 && guardAge <= parry) return { result: "parried", multiplier: 0 } as const;
  return { result: "blocked", multiplier: 0.35 } as const;
}

export function latchjawPreviewAllowed(host: string, query: URLSearchParams) {
  return (host === "localhost" || host === "127.0.0.1" || host === "[::1]") && query.get("latchjawPreview") === "1";
}
