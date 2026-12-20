export const BRACKENHORN = {
  name: "Brackenhorn, the Broken Crown (PROPOSAL)",
  lore: "A stag with a splintered crown stands its ground in a deer clearing off the Hunters' Track.",
  arena: { zone: "hunt", name: "Bracken Clearing (PROPOSAL)", x: 80, z: -22, radius: 6.7 },
  hp: 170,
  partyScale: 0.34,
  model: "/models/animal_stag.glb",
  asset: { author: "Quaternius", licence: "QAL v1.0", terms: "https://quaternius.com/license", costGbp: 0 },
  trophy: { id: "key_elite_brackenhorn_tine", name: "Brackenhorn's Tine" },
} as const;

// Pending Charlie's approval: vm_item_defs(id,name,kind,stack,damage,tier,slot,moveset,heal,soulbound,defence,rarity,value,family):
// ('key_elite_brackenhorn_tine','Brackenhorn''s Tine','key',1,0,0,'none','',0,true,0,'unique',0,'').
// No vm_bosses row; live placement and a one-time trophy award would need separate approval.
export const BRACKENHORN_VICTORY = "PROPOSAL defeated — proposed trophy: Brackenhorn's Tine (nothing awarded).";
export const BRACKENHORN_ATTACK_CLIP = "Attack_Headbutt";
const BEAT_BOUNDARY = 2.8;
export const BRACKENHORN_ERUPTION = 0.55;

export const BRACKENHORN_ATTACKS = {
  rake: { shape: "cone", inner: 0, outer: 3.4, half: 0.84, tell: 1.05, damage: 13, guard: "parry", parry: 0.18,
    color: 0xffc686, call: "Antler Rake — dodge, block or parry." },
  jab: { shape: "cone", inner: 0, outer: 4.5, half: 0.28, tell: 0.86, damage: 15, guard: "block", parry: 0,
    color: 0xffe09b, call: "Tine Jab — sidestep or block." },
  inner: { shape: "ring", inner: 0, outer: BEAT_BOUNDARY, tell: 1.24, damage: 16, guard: "none", parry: 0,
    color: 0xff9959, call: "Antler Stomp · 1/2 — step out of the inner ring." },
  outer: { shape: "ring", inner: BEAT_BOUNDARY, outer: 5.8, tell: 1.15, damage: 19, guard: "none", parry: 0,
    color: 0xe695ff, call: "Antler Stomp · 2/2 — step back inside the outer ring." },
} as const;

export type BrackenhornAttack = keyof typeof BRACKENHORN_ATTACKS;
const ROTATION = [["rake", "jab"], ["inner", "rake", "jab"]] as const;

export function brackenhornMaxHp(party: number) {
  if (!Number.isInteger(party) || party < 1 || party > 4) throw new RangeError("Brackenhorn party must be 1–4");
  return Math.round(BRACKENHORN.hp * (1 + BRACKENHORN.partyScale * (party - 1)));
}

export function brackenhornOrders(hp: number, maxHp: number, seconds: number) {
  const phase = hp / maxHp <= 0.57 ? 2 : 1;
  const enraged = hp / maxHp <= 0.20 || seconds >= 54;
  return { phase, enraged, recovery: enraged ? 0.72 : phase === 2 ? 1.03 : 1.28, damageScale: enraged ? 1.22 : 1 } as const;
}

export function brackenhornAttack(phase: 1 | 2, index: number): BrackenhornAttack {
  const rotation = ROTATION[phase - 1];
  return rotation[index % rotation.length];
}

export function brackenhornFollowup(attack: BrackenhornAttack): BrackenhornAttack | null {
  return attack === "inner" ? "outer" : null;
}

export function brackenhornHits(attack: BrackenhornAttack, dx: number, dz: number, yaw: number) {
  const a = BRACKENHORN_ATTACKS[attack];
  const distance = Math.hypot(dx, dz);
  if (distance > a.outer) return false;
  if (a.shape === "ring") return attack === "inner" || distance > a.inner;
  const front = dx * Math.sin(yaw) + dz * Math.cos(yaw);
  const side = dx * Math.cos(yaw) - dz * Math.sin(yaw);
  return front >= 0 && Math.abs(Math.atan2(side, front)) <= a.half;
}

export function brackenhornDefense(attack: BrackenhornAttack, dodging: boolean, guardAge: number | null) {
  const a = BRACKENHORN_ATTACKS[attack];
  if (dodging) return { result: "dodged", multiplier: 0 } as const;
  if (a.guard === "none" || guardAge === null || guardAge < 0) return { result: "hit", multiplier: 1 } as const;
  if (a.guard === "parry" && guardAge <= a.parry) return { result: "parried", multiplier: 0 } as const;
  return { result: "blocked", multiplier: 0.35 } as const;
}

export function brackenhornPreviewAllowed(host: string, query: URLSearchParams) {
  return (host === "localhost" || host === "127.0.0.1" || host === "[::1]") && query.get("brackenhornPreview") === "1";
}
