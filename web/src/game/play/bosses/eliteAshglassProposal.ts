export const ASHGLASS = {
  name: "Ashglass, the Cinder Surveyor (PROPOSAL)",
  lore: "A dead surveyor still marks a lost spur off the Ash Road. A fractured lens bends each mark away from the next.",
  arena: { name: "The Lost Survey (PROPOSAL)", zone: "waste", x: -30, z: -48, radius: 9 },
  hp: 180,
  partyScale: 0.33,
  model: "/models/skeleton_mage.glb",
  asset: { author: "Kay Lousberg (KayKit)", licence: "CC0 1.0", source: "https://kaylousberg.itch.io/kaykit-skeletons", costGbp: 0 },
  trophy: { id: "key_elite_ashglass_lens", name: "Ashglass Lens" },
} as const;

// Pending approval: vm_item_defs(id,name,kind,stack,damage,tier,slot,moveset,heal,soulbound,defence,rarity,value,family):
// ('key_elite_ashglass_lens','Ashglass Lens','key',1,0,0,'none','',0,true,0,'unique',0,'').
// No vm_bosses row. Live placement and the one-time trophy award would need separate approval.
export const ASHGLASS_VICTORY = "PROPOSAL defeated — proposed trophy: Ashglass Lens (nothing awarded).";
export const ASHGLASS_CAST = { raise: "Spellcast_Raise", shoot: "Spellcast_Shoot" } as const;
export const ASHGLASS_CAST_BONE = "hand.r";
export const ASHGLASS_ERUPTION = 0.66;

type Beam = { offset: number; angle: number; width: number; length: number };
export const ASHGLASS_ATTACKS = {
  bolt: { beams: [{ offset: 0, angle: 0, width: 0.62, length: 6.7 }], tell: 1.08, damage: 16, guard: "parry", parry: 0.18,
    color: 0xffcd84, call: "Survey Bolt — sidestep, block or parry." },
  scour: { beams: [{ offset: 0, angle: 0, width: 1.24, length: 4.6 }], tell: 0.93, damage: 19, guard: "block", parry: 0,
    color: 0xffaf75, call: "Ash Scour — dodge or block." },
  sweep: { beams: [{ offset: -0.84, angle: -0.35, width: 0.7, length: 7.7 }, { offset: 0.84, angle: 0.35, width: 0.7, length: 7.7 }],
    tell: 1.38, damage: 23, guard: "none", parry: 0,
    color: 0xff965d, call: "Cinder Sweep — take the clear lane between the two beams." },
} as const;
export type AshglassAttack = keyof typeof ASHGLASS_ATTACKS;
const ROTATION = [["bolt", "scour"], ["sweep", "bolt", "scour"]] as const;

export function ashglassMaxHp(party: number) {
  if (!Number.isInteger(party) || party < 1 || party > 4) throw new RangeError("Ashglass party must be 1–4");
  return Math.round(ASHGLASS.hp * (1 + ASHGLASS.partyScale * (party - 1)));
}

export function ashglassOrders(hp: number, maxHp: number, seconds: number) {
  const phase = hp / maxHp <= 0.58 ? 2 : 1;
  const enraged = hp / maxHp <= 0.2 || seconds >= 55;
  return { phase, enraged, recovery: enraged ? 0.7 : phase === 2 ? 1.05 : 1.25, damageScale: enraged ? 1.22 : 1 } as const;
}

export function ashglassAttack(phase: 1 | 2, index: number): AshglassAttack {
  const rotation = ROTATION[phase - 1];
  return rotation[index % rotation.length];
}

export function ashglassBeamFrame(beam: Beam, yaw: number) {
  return { x: beam.offset * Math.cos(yaw), z: -beam.offset * Math.sin(yaw),
    fx: Math.sin(yaw + beam.angle), fz: Math.cos(yaw + beam.angle) };
}

export function ashglassHits(attack: AshglassAttack, dx: number, dz: number, yaw: number) {
  for (const beam of ASHGLASS_ATTACKS[attack].beams) {
    const { x, z, fx, fz } = ashglassBeamFrame(beam, yaw);
    const bx = dx - x, bz = dz - z;
    const forward = bx * fx + bz * fz;
    if (forward >= 0 && forward <= beam.length && Math.abs(bx * fz - bz * fx) <= beam.width) return true;
  }
  return false;
}

export function ashglassDefense(attack: AshglassAttack, dodging: boolean, guardAge: number | null) {
  const a = ASHGLASS_ATTACKS[attack];
  if (dodging) return { result: "dodged", multiplier: 0 } as const;
  if (a.guard === "none" || guardAge === null || guardAge < 0) return { result: "hit", multiplier: 1 } as const;
  if (a.guard === "parry" && guardAge <= a.parry) return { result: "parried", multiplier: 0 } as const;
  return { result: "blocked", multiplier: 0.35 } as const;
}

export function ashglassPreviewAllowed(host: string, query: URLSearchParams) {
  return (host === "localhost" || host === "127.0.0.1" || host === "[::1]") && query.get("ashglassPreview") === "1";
}
