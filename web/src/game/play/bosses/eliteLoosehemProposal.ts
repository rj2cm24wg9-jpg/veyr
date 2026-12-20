export const LOOSEHEM = {
  name: "Loosehem, the False Poppet (PROPOSAL)",
  lore: "PROPOSAL: A nursery sheet fled the sewing basket and learned to hide its crooked stitches among copies.",
  arena: { name: "Painted Entry Hall (PROPOSAL)", zone: "castle", x: 0, z: 9, radius: 5.5 },
  hp: 112,
  partyScale: 0.34,
  model: "/models/shared_mob_sheetghost_a.glb",
  asset: { author: "Gobkit", licence: "CC0 1.0 Universal", source: "https://gobkit.com/freebies/human011/SheetGhost.glb", costGbp: 0 },
  trophy: { id: "key_elite_loosehem_bobbin", name: "Loosehem's Bobbin" },
} as const;

export const LOOSEHEM_VICTORY = "PROPOSAL defeated — proposed trophy: Loosehem's Bobbin (nothing awarded).";
export const LOOSEHEM_POSE_BONE = "bamj5x";
export const LOOSEHEM_ATTACKS = {
  jab: { reach: 3.45, angle: 0.39, tell: 1.08, damage: 13, parry: 0.19, call: "Needle Jab — sidestep, block or parry." },
  sweep: { reach: 3.0, angle: 1.02, tell: 1.19, damage: 17, parry: 0, call: "Cloth Sweep — dodge or block." },
  hem: { reach: 4.4, angle: 0.92, tell: 4.4, damage: 24, parry: 0, call: "False Hem — strike the stitched one before the cast ends!" },
} as const;

export const FALSE_HEM = {
  slots: [{ x: -2.65, z: 0.15 }, { x: 0, z: -0.4 }, { x: 2.65, z: 0.15 }],
  opening: 2.35,
  multiplier: 1.5,
} as const;

type Slot = 0 | 1 | 2;
export type LoosehemAttack = keyof typeof LOOSEHEM_ATTACKS;
export type LoosehemTarget = { x: number; z: number; slot: Slot; real: boolean };
const ROTATION = [["jab", "hem", "sweep"], ["hem", "sweep", "hem", "jab"]] as const;
const REAL_SLOTS = [0, 2, 1] as const;

export function loosehemMaxHp(party: number) {
  if (!Number.isInteger(party) || party < 1 || party > 4) throw new RangeError("Loosehem party must be 1–4");
  return Math.round(LOOSEHEM.hp * (1 + LOOSEHEM.partyScale * (party - 1)));
}

export function loosehemOrders(hp: number, maxHp: number, seconds: number) {
  const phase = hp / maxHp <= 0.56 ? 2 : 1;
  const enraged = hp / maxHp <= 0.20 || seconds >= 54;
  return { phase, enraged, recovery: enraged ? 0.68 : 1.12, damageScale: enraged ? 1.2 : 1 } as const;
}

export function loosehemMove(phase: 1 | 2, turn: number) {
  const moves = ROTATION[phase - 1];
  return moves[turn % moves.length];
}

export function loosehemCastSlots(cast: number) {
  const real = REAL_SLOTS[cast % REAL_SLOTS.length];
  return { real, doubles: REAL_SLOTS.filter(slot => slot !== real) };
}

export function loosehemInArc(dx: number, dz: number, yaw: number, arc: { reach: number; angle: number }) {
  const distance = Math.hypot(dx, dz);
  return distance <= arc.reach && dx * Math.sin(yaw) + dz * Math.cos(yaw) >= distance * Math.cos(arc.angle);
}

export function loosehemMeleeTarget(targets: readonly LoosehemTarget[], x: number, z: number, yaw: number, reach: number, angle: number) {
  let next: LoosehemTarget | undefined;
  let nearest = Infinity;
  for (const target of targets) {
    const dx = target.x - x, dz = target.z - z;
    const distance = Math.hypot(dx, dz);
    if (distance < nearest && loosehemInArc(dx, dz, yaw, { reach, angle })) {
      next = target;
      nearest = distance;
    }
  }
  return next;
}

export function loosehemStrike(target: LoosehemTarget | undefined, stage: "cast" | "open" | "other", damage: number) {
  if (!target || !Number.isFinite(damage) || damage <= 0) return { result: "miss", damage: 0 } as const;
  if (!target.real) return { result: "fizzle", damage: 0 } as const;
  if (stage === "cast") return { result: "interrupt", damage: Math.round(damage) } as const;
  return { result: "hit", damage: Math.round(damage * (stage === "open" ? FALSE_HEM.multiplier : 1)) } as const;
}

export function loosehemDefense(attack: LoosehemAttack, dodging: boolean, guardAge: number | null) {
  if (dodging) return { result: "dodged", multiplier: 0 } as const;
  if (guardAge === null || !Number.isFinite(guardAge) || guardAge < 0) return { result: "hit", multiplier: 1 } as const;
  const parry = LOOSEHEM_ATTACKS[attack].parry;
  if (parry > 0 && guardAge <= parry) return { result: "parried", multiplier: 0 } as const;
  return { result: "blocked", multiplier: 0.35 } as const;
}

export function loosehemPreviewAllowed(host: string, query: URLSearchParams) {
  return (host === "localhost" || host === "127.0.0.1" || host === "[::1]") && query.get("loosehemPreview") === "1";
}
