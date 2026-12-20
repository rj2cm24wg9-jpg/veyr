export const LAMPSNUFFER = {
  name: "Vesket, the Lampsnuffer (PROPOSAL)",
  lore: "A dead lantern tender still bars the Lantern Room, sweeping one side of the old haulage floor at a time.",
  arena: { zone: "mine", name: "The Lantern Room (PROPOSAL)", x: 0, z: 10, radius: 5 },
  hp: 160,
  scale: 0.33,
  model: "/models/skeleton_rogue.glb",
  trophy: { id: "key_elite_lampsnuffer_wick", name: "Lampsnuffer's Wick" },
} as const;

// Pending Charlie's approval: vm_item_defs(id,name,kind,stack,damage,tier,slot,moveset,heal,soulbound,defence,rarity,value,family):
// ('key_elite_lampsnuffer_wick','Lampsnuffer''s Wick','key',1,0,0,'none','',0,true,0,'unique',0,'').
// No vm_bosses row; a live elite and a one-time award path would need separate approval.
export const LAMPSNUFFER_VICTORY = "PROPOSAL defeated — proposed trophy: Lampsnuffer's Wick (nothing awarded).";

export const LAMPSNUFFER_ATTACKS = {
  slash: { reach: 3.4, half: 0.76, tell: 1.05, damage: 12, guard: "parry", parry: 0.17,
    clip: "1H_Melee_Attack_Slice_Diagonal", color: 0xffbd82, call: "Wick Slash — dodge, block or parry." },
  thrust: { reach: 4.7, half: 0.24, tell: 0.9, damage: 14, guard: "block", parry: 0,
    clip: "1H_Melee_Attack_Stab", color: 0xffdc9f, call: "Snuffer Thrust — sidestep or block." },
  shadow: { reach: LAMPSNUFFER.arena.radius, half: Math.PI / 2, tell: 1.6, damage: 19, guard: "none", parry: 0,
    clip: "2H_Melee_Attack_Chop", color: 0xba8aff, call: "Shadow Sweep — cross to the unmarked side." },
} as const;

export type LampsnufferAttack = keyof typeof LAMPSNUFFER_ATTACKS;
const ROTATION = [["slash", "thrust"], ["shadow", "slash", "thrust"]] as const;
export const LAMPSNUFFER_ERUPTION = 0.65;

export function lampsnufferMaxHp(party: number) {
  if (!Number.isInteger(party) || party < 1 || party > 4) throw new RangeError("Lampsnuffer party must be 1–4");
  return Math.round(LAMPSNUFFER.hp * (1 + LAMPSNUFFER.scale * (party - 1)));
}

export function lampsnufferOrders(hp: number, maxHp: number, seconds: number) {
  const ratio = hp / maxHp;
  const phase = ratio <= 0.58 ? 2 : 1;
  const enraged = ratio <= 0.20 || seconds >= 52;
  return { phase, enraged, recovery: enraged ? 0.68 : phase === 2 ? 1.02 : 1.27, damageScale: enraged ? 1.22 : 1 } as const;
}

export function lampsnufferAttack(phase: 1 | 2, index: number): LampsnufferAttack {
  const rotation = ROTATION[phase - 1];
  return rotation[index % rotation.length];
}

export function lampsnufferShadowYaw(dx: number) {
  return dx < 0 ? -Math.PI / 2 : Math.PI / 2;
}

export function lampsnufferHits(key: LampsnufferAttack, dx: number, dz: number, yaw: number) {
  const a = LAMPSNUFFER_ATTACKS[key];
  if (Math.hypot(dx, dz) > a.reach) return false;
  if (key === "shadow") return dx * Math.sign(yaw) >= 0;
  const forward = dx * Math.sin(yaw) + dz * Math.cos(yaw);
  const side = dx * Math.cos(yaw) - dz * Math.sin(yaw);
  return forward >= 0 && Math.abs(Math.atan2(side, forward)) <= a.half;
}

export function lampsnufferDefense(key: LampsnufferAttack, dodge: boolean, guardAge: number | null) {
  const a = LAMPSNUFFER_ATTACKS[key];
  if (dodge) return { result: "dodged", multiplier: 0 } as const;
  if (guardAge === null || guardAge < 0 || a.guard === "none") return { result: "hit", multiplier: 1 } as const;
  if (a.guard === "parry" && guardAge <= a.parry) return { result: "parried", multiplier: 0 } as const;
  return { result: "blocked", multiplier: 0.35 } as const;
}

export function lampsnufferPreviewAllowed(host: string, query: URLSearchParams) {
  return (host === "localhost" || host === "127.0.0.1" || host === "[::1]") && query.get("lampsnufferPreview") === "1";
}
