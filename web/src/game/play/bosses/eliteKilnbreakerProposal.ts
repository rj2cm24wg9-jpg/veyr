export const KILNBREAKER = {
  name: "Scree, the Kilnbreaker (PROPOSAL)",
  lore: "A quarry deserter guards a disused lime kiln, working its vents to drive scavengers off the Old Quarry Road.",
  arena: { name: "The Abandoned Kiln (PROPOSAL)", zone: "kingdom", x: 120, z: -78, radius: 9 },
  hp: 140,
  partyScale: 0.35,
  model: "/models/adv_knight.glb",
  trophy: { id: "key_elite_kilnbreaker_slag", name: "Kilnbreaker's Slag" },
} as const;

// Pending approval: vm_item_defs(id,name,kind,stack,damage,tier,slot,moveset,heal,soulbound,defence,rarity,value,family):
// ('key_elite_kilnbreaker_slag','Kilnbreaker''s Slag','key',1,0,0,'none','',0,true,0,'unique',0,'').
// No vm_bosses row. A real release needs a separately approved elite spawn and a one-time trophy award path.
export const KILNBREAKER_VICTORY = "PROPOSAL defeated — proposed trophy: Kilnbreaker's Slag (nothing awarded).";

export const KILNBREAKER_ATTACKS = {
  sweep: { shape: "cone", reach: 3.35, spread: 0.85, tell: 1.10, damage: 11, guard: "parry", parry: 0.18,
    clip: "1H_Melee_Attack_Slice_Diagonal", color: 0xffb36a, call: "Apron Sweep — dodge, block or parry." },
  jab: { shape: "lane", reach: 4.1, spread: 0.70, tell: 0.90, damage: 13, guard: "block", parry: 0,
    clip: "1H_Melee_Attack_Stab", color: 0xffcd78, call: "Poker Jab — sidestep or block." },
  vent: { shape: "pool", reach: 1.65, spread: 0, tell: 1.25, damage: 15, guard: "none", parry: 0,
    clip: "1H_Melee_Attack_Chop", color: 0xff693d, call: "Kiln Vent — leave the ring; cannot block." },
} as const;

export type KilnbreakerAttack = keyof typeof KILNBREAKER_ATTACKS;
const ROTATION = [["sweep", "jab"], ["vent", "sweep", "jab"]] as const;
export const KILNBREAKER_HOT_TIME = 0.8;

export function kilnbreakerMaxHp(party: number) {
  if (!Number.isInteger(party) || party < 1 || party > 4) throw new RangeError("Kilnbreaker party must be 1–4");
  return Math.round(KILNBREAKER.hp * (1 + KILNBREAKER.partyScale * (party - 1)));
}

export function kilnbreakerPhase(hp: number, max: number, seconds: number) {
  const ratio = hp / max;
  const phase = ratio <= 0.55 ? 2 : 1;
  const enraged = ratio <= 0.20 || seconds >= 55;
  return { phase, enraged, recovery: enraged ? 0.72 : phase === 2 ? 0.98 : 1.30, damageScale: enraged ? 1.2 : 1 } as const;
}

export function kilnbreakerAttack(phase: 1 | 2, index: number): KilnbreakerAttack {
  const rotation = ROTATION[phase - 1];
  return rotation[index % rotation.length];
}

export function kilnbreakerHits(key: KilnbreakerAttack, dx: number, dz: number, yaw: number) {
  const a = KILNBREAKER_ATTACKS[key];
  if (a.shape === "pool") return Math.hypot(dx, dz) <= a.reach;
  const forward = dx * Math.sin(yaw) + dz * Math.cos(yaw);
  const side = dx * Math.cos(yaw) - dz * Math.sin(yaw);
  if (forward < 0) return false;
  return a.shape === "lane"
    ? forward <= a.reach && Math.abs(side) <= a.spread
    : Math.hypot(dx, dz) <= a.reach && Math.abs(Math.atan2(side, forward)) <= a.spread;
}

export function kilnbreakerDefense(key: KilnbreakerAttack, dodge: boolean, guardAge: number | null) {
  const a = KILNBREAKER_ATTACKS[key];
  if (dodge) return { result: "dodged", multiplier: 0 } as const;
  if (guardAge === null || guardAge < 0 || a.guard === "none") return { result: "hit", multiplier: 1 } as const;
  if (a.guard === "parry" && guardAge <= a.parry) return { result: "parried", multiplier: 0 } as const;
  return { result: "blocked", multiplier: 0.35 } as const;
}

export function kilnbreakerPreviewAllowed(host: string, query: URLSearchParams) {
  return (host === "localhost" || host === "127.0.0.1" || host === "[::1]") && query.get("kilnbreakerPreview") === "1";
}
