export const RINDHOOK = {
  name: "Rindhook, the Cold-Store Butcher (PROPOSAL)",
  lore: "PROPOSAL: The cold-store butcher still chops wherever he remembers a trespasser standing.",
  arena: { name: "Off-Lane Prep Yard (PROPOSAL)", zone: "burger", x: 14, z: 27, radius: 8 },
  hp: 160,
  partyScale: 0.32,
  model: "/models/shared_mob_cleaverbutcher_a.glb",
  asset: { author: "Gobkit", licence: "CC0 1.0 Universal", source: "https://gobkit.com/freebies/human011/CleaverButcher.glb", costGbp: 0 },
  trophy: { id: "key_elite_rindhook_cleaver", name: "Rindhook's Cleaver" },
} as const;

export const RINDHOOK_VICTORY = "PROPOSAL defeated — proposed trophy: Rindhook's Cleaver (nothing awarded).";
export const RINDHOOK_POSE_BONE = "cj3rq2";
export const RINDHOOK_ATTACKS = {
  chop: { reach: 3.7, angle: 0.38, tell: 1.03, damage: 16, parry: 0.19, call: "Cleaver Chop — sidestep, block or parry." },
  sweep: { reach: 3.2, angle: 0.96, tell: 1.2, damage: 21, parry: 0, call: "Prep Sweep — dodge or block." },
} as const;

export const CLEAVER_REPLAY = {
  count: 3, radius: 1.2, sampleEvery: 0.8, firstStrike: 0.82, strikeEvery: 0.56, flare: 0.23, damage: 22,
} as const;

export type RindhookAttack = keyof typeof RINDHOOK_ATTACKS | "replay";
export type ReplaySpot = Readonly<{ x: number; z: number }>;
const ROTATION = [["chop", "replay", "sweep"], ["replay", "sweep", "replay", "chop"]] as const;

export function rindhookMaxHp(party: number) {
  if (!Number.isInteger(party) || party < 1 || party > 4) throw new RangeError("Rindhook party must be 1–4");
  return Math.round(RINDHOOK.hp * (1 + RINDHOOK.partyScale * (party - 1)));
}

export function rindhookOrders(hp: number, maxHp: number, seconds: number) {
  const phase = hp / maxHp <= 0.58 ? 2 : 1;
  const enraged = hp / maxHp <= 0.21 || seconds >= 54;
  return { phase, enraged, recovery: enraged ? 0.68 : 1.1, damageScale: enraged ? 1.2 : 1 } as const;
}

export function rindhookMove(phase: 1 | 2, turn: number) {
  const moves = ROTATION[phase - 1];
  return moves[turn % moves.length];
}

export function rindhookInArc(dx: number, dz: number, yaw: number, arc: { reach: number; angle: number }) {
  const distance = Math.hypot(dx, dz);
  return distance <= arc.reach && dx * Math.sin(yaw) + dz * Math.cos(yaw) >= distance * Math.cos(arc.angle);
}

export function stampCleaverReplay(spots: ReplaySpot[], player: ReplaySpot) {
  if (spots.length >= CLEAVER_REPLAY.count || !Number.isFinite(player.x) || !Number.isFinite(player.z)) return false;
  spots.push({ x: player.x, z: player.z });
  return true;
}

export function cleaverReplayImpact(spots: readonly ReplaySpot[], index: number, player: ReplaySpot) {
  if (spots.length !== CLEAVER_REPLAY.count || !Number.isInteger(index) || index < 0 || index >= CLEAVER_REPLAY.count) return null;
  const spot = spots[index];
  return { spot, hit: Math.hypot(spot.x - player.x, spot.z - player.z) <= CLEAVER_REPLAY.radius };
}

export function rindhookDefense(attack: RindhookAttack, dodging: boolean, guardAge: number | null) {
  if (dodging) return { result: "dodged", multiplier: 0 } as const;
  if (attack === "replay" || guardAge === null || !Number.isFinite(guardAge) || guardAge < 0) return { result: "hit", multiplier: 1 } as const;
  const parry = RINDHOOK_ATTACKS[attack].parry;
  if (parry > 0 && guardAge <= parry) return { result: "parried", multiplier: 0 } as const;
  return { result: "blocked", multiplier: 0.35 } as const;
}

export function rindhookPreviewAllowed(host: string, query: URLSearchParams) {
  return (host === "localhost" || host === "127.0.0.1" || host === "[::1]") && query.get("rindhookPreview") === "1";
}
