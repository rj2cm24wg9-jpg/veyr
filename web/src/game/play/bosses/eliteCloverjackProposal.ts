export const CLOVERJACK = {
  name: "Cloverjack, the Meadow Runner (PROPOSAL)",
  lore: "PROPOSAL: The old meadow courier learned to leave false tracks so the watch would follow the wrong road.",
  arena: { name: "Western Edge of the North Meadows (PROPOSAL)", zone: "kingdom", x: -112, z: 100, radius: 8 },
  trophy: { id: "key_elite_cloverjack_spur", name: "Cloverjack's Spur" },
  model: "/models/shared_mob_bloodirongrunt_a.glb",
  hp: 156,
  partyScale: 0.32,
} as const;

export const CLOVERJACK_VICTORY = `PROPOSAL defeated — proposed trophy: ${CLOVERJACK.trophy.name} (nothing awarded).`;
export const CLOVERJACK_BONE = "s96bks";
export const CROSSWIND = {
  offsets: [-0.62, 0, 0.62], reach: 3.65, width: 0.7, travel: 3.15, tell: 1.35, dash: 0.24,
  opening: 2.6, multiplier: 1.5,
} as const;
export const MEADOW_CUT = { reach: 3.4, width: 0.84, tell: 1.05, damage: 16, parry: 0.2 } as const;

export function cloverjackMaxHp(party: number) {
  if (!Number.isInteger(party) || party < 1 || party > 4) throw new RangeError("Cloverjack party must be 1–4");
  return Math.round(CLOVERJACK.hp * (1 + (party - 1) * CLOVERJACK.partyScale));
}

export function cloverjackOrders(hp: number, maxHp: number, elapsed: number) {
  const phase: 1 | 2 = hp <= 0.55 * maxHp ? 2 : 1;
  const enraged = hp <= 0.2 * maxHp || elapsed >= 70;
  return { phase, enraged, speed: enraged ? 1.2 : 1, damage: enraged ? 1.3 : 1 };
}

export function cloverjackMove(phase: 1 | 2, turn: number) {
  return (phase === 1 ? turn % 3 === 1 : turn % 3 !== 1) ? "crosswind" : "cut";
}

export function inCloverjackLane(dx: number, dz: number, yaw: number, lane: { reach: number; width: number }) {
  const sx = Math.sin(yaw), cz = Math.cos(yaw);
  const along = dx * sx + dz * cz;
  return along >= 0 && along <= lane.reach && Math.abs(dx * cz - dz * sx) <= lane.width;
}

export function crosswindClear(previouslyInside: boolean, inside: boolean, dodging: boolean) {
  return previouslyInside && !inside && dodging;
}

export function crosswindOutcome(inside: boolean, clearedByDodge: boolean) {
  return inside ? "contact" : clearedByDodge ? "opening" : "miss";
}

export function cloverjackDefense(crosswind: boolean, dodging: boolean, guardTime: number | null) {
  if (dodging) return { result: "dodge", multiplier: 0 } as const;
  if (guardTime === null) return { result: "hit", multiplier: 1 } as const;
  if (!crosswind && guardTime >= 0 && guardTime <= MEADOW_CUT.parry) return { result: "parried", multiplier: 0 } as const;
  return { result: "blocked", multiplier: crosswind ? 0.5 : 0.3 } as const;
}

export function cloverjackDamage(damage: number, opening: boolean) {
  return Number.isFinite(damage) && damage > 0 ? Math.round(damage * (opening ? CROSSWIND.multiplier : 1)) : 0;
}

export function cloverjackPreviewAllowed(host: string, query: URLSearchParams) {
  return (host === "localhost" || host === "127.0.0.1" || host === "[::1]") && query.get("cloverjackPreview") === "1";
}
