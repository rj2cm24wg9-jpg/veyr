export const TOLLBREAKER = {
  name: "Switchback, the Tollbreaker (PROPOSAL)",
  lore: "A Harrenvale deserter still collects toll on a footpath his old company abandoned.",
  arena: { name: "The Disused Toll (PROPOSAL)", zone: "kingdom", x: 58, z: 24, radius: 9 },
  hp: 150,
  partyScale: 0.32,
  body: "/models/adv_rogue_hooded.glb",
  asset: { author: "Kay Lousberg (KayKit)", licence: "CC0 1.0", source: "https://kaylousberg.itch.io/kaykit-adventurers", costGbp: 0 },
  trophy: { id: "key_elite_tollbreaker_badge", name: "Tollbreaker's Badge" },
} as const;

export const TOLLBREAKER_VICTORY = "PROPOSAL defeated — proposed trophy: Tollbreaker's Badge (nothing awarded).";
export const TOLLBREAKER_GUARD = { reach: 2.7, angle: 1.02, hold: 2.3, punish: 1.55, clip: "Blocking" } as const;
export const TOLLBREAKER_ATTACKS = {
  cut: { reach: 3.2, angle: 0.92, tell: 1.05, damage: 15, parry: 0.17,
    clip: "1H_Melee_Attack_Slice_Diagonal", call: "Roadside Cut — dodge, block or parry." },
  thrust: { reach: 3.9, angle: 0.35, tell: 0.92, damage: 19, parry: 0,
    clip: "1H_Melee_Attack_Stab", call: "Toll Thrust — sidestep or block." },
  riposte: { reach: 3.5, angle: 0.59, tell: 1.15, damage: 23, parry: 0.18,
    clip: "1H_Melee_Attack_Stab", call: "Riposte — the guard caught your strike. Dodge, block or parry." },
} as const;

export type TollbreakerAttack = keyof typeof TOLLBREAKER_ATTACKS;
const ROTATION = [["cut", "guard", "thrust"], ["guard", "thrust", "guard", "cut"]] as const;

export function tollbreakerMaxHp(party: number) {
  if (!Number.isInteger(party) || party < 1 || party > 4) throw new RangeError("Tollbreaker party must be 1–4");
  return Math.round(TOLLBREAKER.hp * (1 + TOLLBREAKER.partyScale * (party - 1)));
}

export function tollbreakerOrders(hp: number, maxHp: number, seconds: number) {
  const phase = hp / maxHp <= 0.56 ? 2 : 1;
  const enraged = hp / maxHp <= 0.2 || seconds >= 55;
  return { phase, enraged, recovery: enraged ? 0.75 : 1.12, damageScale: enraged ? 1.2 : 1 } as const;
}

export function tollbreakerMove(phase: 1 | 2, turn: number) {
  const moves = ROTATION[phase - 1];
  return moves[turn % moves.length];
}

export function tollbreakerInArc(dx: number, dz: number, yaw: number, arc: { reach: number; angle: number }) {
  const distance = Math.hypot(dx, dz);
  return distance <= arc.reach && dx * Math.sin(yaw) + dz * Math.cos(yaw) >= distance * Math.cos(arc.angle);
}

export function tollbreakerStrike(guarding: boolean, dx: number, dz: number, yaw: number) {
  if (!guarding) return "hit";
  return tollbreakerInArc(dx, dz, yaw, { reach: Infinity, angle: TOLLBREAKER_GUARD.angle }) ? "riposte" : "punish";
}

export function tollbreakerDefense(attack: TollbreakerAttack, dodging: boolean, guardAge: number | null) {
  const parry = TOLLBREAKER_ATTACKS[attack].parry;
  if (dodging) return { result: "dodged", multiplier: 0 } as const;
  if (guardAge === null || !Number.isFinite(guardAge) || guardAge < 0) return { result: "hit", multiplier: 1 } as const;
  if (parry > 0 && guardAge <= parry) return { result: "parried", multiplier: 0 } as const;
  return { result: "blocked", multiplier: 0.35 } as const;
}

export function tollbreakerPreviewAllowed(host: string, query: URLSearchParams) {
  return (host === "localhost" || host === "127.0.0.1" || host === "[::1]") && query.get("tollbreakerPreview") === "1";
}
