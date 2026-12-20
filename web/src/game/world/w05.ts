import { mineCenter, mineWidth, seamDamage } from "../data/mining.ts";
import { CHAMBERS } from "./mineLayout.ts";

export const W05_GATES = [
  { id: "upper", ore: "copper", tool: "Stone Pick", z: 6.5 },
  { id: "deep", ore: "coal", tool: "Copper Pick", z: CHAMBERS[1].z - 6.5 },
] as const;
export type CaveGate = typeof W05_GATES[number];
export type CaveDepths = Record<CaveGate["id"], number>;
export const GATE_HITS = 3;
export const HIDDEN_SEAMS = new Set(["seam_mine_coal_0"]);
export const gateX = (g: CaveGate) => mineCenter(g.z);
export const gateWidth = (g: CaveGate) => Math.max(mineWidth(g.z - 1), mineWidth(g.z), mineWidth(g.z + 1)) * 2 + 2;
export const atGate = (g: CaveGate, z: number) => Math.abs(z - g.z) <= 0.72;
export const beyondSealedGate = (z: number, depths: CaveDepths | undefined) =>
  W05_GATES.some((g) => !!depths?.[g.id] && (atGate(g, z) || z > g.z));
export const gateRefusal = (g: CaveGate, tier: number) =>
  seamDamage(g.ore, tier) ? null : `Rockfall · Equip a ${g.tool} or better`;
export const gateStrike = (g: CaveGate, left: number, tier: number) =>
  Math.max(0, left - seamDamage(g.ore, tier));

export function readCaveDepths(raw: unknown): CaveDepths {
  const hp = (id: CaveGate["id"]) => {
    const value = raw && typeof raw === "object" ? (raw as Partial<CaveDepths>)[id] : undefined;
    return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= GATE_HITS ? value : GATE_HITS;
  };
  const deep = hp("deep");
  return { upper: deep < GATE_HITS ? 0 : hp("upper"), deep };
}

export const seamRevealed = (id: string, depths?: CaveDepths) =>
  !depths || !HIDDEN_SEAMS.has(id) || depths.deep === 0;

export type CavePrep = {
  depths: () => CaveDepths | undefined;
  label: (gate: CaveGate) => string | null;
  mine: (gate: CaveGate) => void;
};
