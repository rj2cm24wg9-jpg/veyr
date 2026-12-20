export const BURRLOCK = {
  name: "Burrlock, the Briar Poacher (PROPOSAL)",
  lore: "PROPOSAL: A poacher in a boar helm lays bramble snares off the Giant Forest paths.",
  arena: { name: "Briar Spur (PROPOSAL)", zone: "over", x: 43, z: 109, radius: 7.5 },
  cover: { x: 1.35, z: -2.6, radius: 0.82, height: 1.2 },
  hp: 130,
  partyScale: 0.33,
  model: "/models/shared_mob_boarhelmspearman_a.glb",
  asset: { author: "Gobkit", licence: "CC0 1.0 Universal", source: "https://gobkit.com/freebies/human016/BoarHelmSpearman.glb", costGbp: 0 },
  trophy: { id: "key_elite_burrlock_snare", name: "Burrlock's Snare" },
} as const;

export const BURRLOCK_VICTORY = "PROPOSAL defeated — proposed trophy: Burrlock's Snare (nothing awarded).";
export const BURRLOCK_OPEN = { seconds: 1.75, multiplier: 1.4 } as const;
export const BURRLOCK_POSE_BONE = "rkb5a3";
export const BURRLOCK_ATTACKS = {
  jab: { reach: 3.8, angle: 0.36, tell: 1.04, damage: 14, parry: 0.18,
    clip: "Attack", call: "Briar Jab — sidestep, block or parry." },
  rake: { reach: 3.2, angle: 0.97, tell: 1.18, damage: 18, parry: 0,
    clip: "Special", call: "Thorn Rake — dodge or block." },
  hitch: { reach: 7.4, tell: 2.65, damage: 24, clip: "Special",
    call: "Bramble Hitch — get behind the marked stump to snap the tether!" },
} as const;

export type BurrlockAttack = keyof typeof BURRLOCK_ATTACKS;
export type BurrlockStrike = Exclude<BurrlockAttack, "hitch">;
const ROTATION = [["jab", "hitch", "rake"], ["hitch", "rake", "hitch", "jab"]] as const;

export function burrlockMaxHp(party: number) {
  if (!Number.isInteger(party) || party < 1 || party > 4) throw new RangeError("Burrlock party must be 1–4");
  return Math.round(BURRLOCK.hp * (1 + BURRLOCK.partyScale * (party - 1)));
}

export function burrlockOrders(hp: number, maxHp: number, seconds: number) {
  const phase = hp / maxHp <= 0.58 ? 2 : 1;
  const enraged = hp / maxHp <= 0.2 || seconds >= 55;
  return { phase, enraged, recovery: enraged ? 0.72 : 1.12, damageScale: enraged ? 1.2 : 1 } as const;
}

export function burrlockMove(phase: 1 | 2, turn: number) {
  const moves = ROTATION[phase - 1];
  return moves[turn % moves.length];
}

export function burrlockInArc(dx: number, dz: number, yaw: number, arc: { reach: number; angle: number }) {
  const distance = Math.hypot(dx, dz);
  return distance <= arc.reach && dx * Math.sin(yaw) + dz * Math.cos(yaw) >= distance * Math.cos(arc.angle);
}

export function burrlockHitch(dx: number, dz: number) {
  const { x, z, radius } = BURRLOCK.cover;
  const distance = Math.hypot(dx, dz);
  if (!Number.isFinite(distance) || distance > BURRLOCK_ATTACKS.hitch.reach) return "out-of-reach";
  const along = distance > 0 ? (x * dx + z * dz) / distance : 0;
  const side = distance > 0 ? Math.abs(x * dz - z * dx) / distance : Infinity;
  if (along > 0 && along < distance && side <= radius && Math.hypot(dx - x, dz - z) >= radius) return "snapped";
  return "connected";
}

export function burrlockDefense(attack: BurrlockAttack, dodging: boolean, guardAge: number | null) {
  if (dodging) return { result: "dodged", multiplier: 0 } as const;
  if (attack === "hitch" || guardAge === null || !Number.isFinite(guardAge) || guardAge < 0) return { result: "hit", multiplier: 1 } as const;
  const parry = BURRLOCK_ATTACKS[attack].parry;
  if (parry > 0 && guardAge <= parry) return { result: "parried", multiplier: 0 } as const;
  return { result: "blocked", multiplier: 0.35 } as const;
}

export function burrlockPreviewAllowed(host: string, query: URLSearchParams) {
  return (host === "localhost" || host === "127.0.0.1" || host === "[::1]") && query.get("burrlockPreview") === "1";
}
