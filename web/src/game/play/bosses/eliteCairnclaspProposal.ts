export const CAIRNCLASP = {
  name: "Cairnclasp, the Counterweight (PROPOSAL)",
  lore: "PROPOSAL: He hauled stone for the cairns until the winch was the only thing that still answered.",
  arena: { name: "Southeastern Undead Wasteland (PROPOSAL)", zone: "waste", x: 57, z: -126, radius: 8 },
  trophy: { id: "key_elite_cairnclasp_chock", name: "Cairnclasp's Chock" },
  model: "/models/shared_mob_bloodironjuggernaut_a.glb",
  hp: 172,
  partyScale: 0.32,
} as const;

export const CAIRNCLASP_VICTORY = `PROPOSAL defeated — proposed trophy: ${CAIRNCLASP.trophy.name} (nothing awarded).`;
export const CAIRNCLASP_BONE = "s96bks";
export const BRAKE_PLATE = { x: 0, z: -1.6, half: 0.57 } as const;
export const WINCH_PULL = { reach: 4.4, width: 0.93, tell: 1.62, damage: 24, opening: 2.5, multiplier: 1.5 } as const;
export const HAULER_CUT = { reach: 3.3, width: 0.85, tell: 1.08, damage: 16, parry: 0.21 } as const;

export function cairnclaspMaxHp(party: number) {
  if (!Number.isInteger(party) || party < 1 || party > 4) throw new RangeError("Cairnclasp party must be 1–4");
  return Math.round(CAIRNCLASP.hp * (1 + (party - 1) * CAIRNCLASP.partyScale));
}

export function cairnclaspOrders(hp: number, maxHp: number, elapsed: number) {
  const phase: 1 | 2 = hp <= 0.55 * maxHp ? 2 : 1;
  const enraged = hp <= 0.2 * maxHp || elapsed >= 75;
  return { phase, enraged, speed: enraged ? 1.22 : 1, damage: enraged ? 1.3 : 1 };
}

export function cairnclaspMove(phase: 1 | 2, turn: number) {
  return (phase === 1 ? turn % 3 === 1 : turn % 3 !== 1) ? "pull" : "cut";
}

export function cairnclaspInLane(dx: number, dz: number, yaw: number, lane: { reach: number; width: number }) {
  const sx = Math.sin(yaw), cz = Math.cos(yaw);
  const along = dx * sx + dz * cz;
  return along >= 0 && along <= lane.reach && Math.abs(dx * cz - dz * sx) <= lane.width;
}

export function cairnclaspOnPlate(dx: number, dz: number) {
  return Math.abs(dx - BRAKE_PLATE.x) <= BRAKE_PLATE.half && Math.abs(dz - BRAKE_PLATE.z) <= BRAKE_PLATE.half;
}

export function cairnclaspDefense(move: "pull" | "cut", inLane: boolean, dodging: boolean, guardTime: number | null, onPlate: boolean) {
  if (!inLane) return { result: "miss", multiplier: 0 } as const;
  if (dodging) return { result: "dodge", multiplier: 0 } as const;
  if (guardTime === null) return { result: "hit", multiplier: 1 } as const;
  if (move === "pull" && onPlate) return { result: "jammed", multiplier: 0 } as const;
  if (move === "cut" && guardTime >= 0 && guardTime <= HAULER_CUT.parry) return { result: "parried", multiplier: 0 } as const;
  return { result: "blocked", multiplier: move === "pull" ? 0.5 : 0.3 } as const;
}

export function cairnclaspDamage(damage: number, jammed: boolean) {
  return Number.isFinite(damage) && damage > 0 ? Math.round(damage * (jammed ? WINCH_PULL.multiplier : 1)) : 0;
}

export function cairnclaspPreviewAllowed(host: string, query: URLSearchParams) {
  return (host === "localhost" || host === "127.0.0.1" || host === "[::1]") && query.get("cairnclaspPreview") === "1";
}
