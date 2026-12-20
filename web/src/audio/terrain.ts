import type { At } from "./audio02/engineBridge.ts";

export type TerrainMaterial = "soil" | "stone" | "ore";
export type TerrainAudioEvent =
  | { type: "impact"; material: TerrainMaterial; tier: number; at: At; item?: string }
  | { type: "rubble" | "collapse"; at: At };

export const TERRAIN_CAVE_LOOPS = ["terrain_drips", "terrain_deep"] as const;
const IMPACTS = { soil: "terrain_soil", stone: "terrain_stone", ore: "terrain_ore" } as const;

export function terrainMaterial(kind: string): TerrainMaterial | undefined {
  switch (kind) {
    case "flint":
    case "stone": return "stone";
    case "coal":
    case "copper":
    case "iron":
    case "blackiron":
    case "graveiron": return "ore";
  }
}

export function terrainVoice(event: TerrainAudioEvent) {
  if (event.type === "impact") {
    const tier = Number.isFinite(event.tier) ? Math.max(0, Math.min(7, event.tier)) : 0;
    return { id: IMPACTS[event.material], rate: 1.1 - tier * 0.045, gain: 0.48 + tier * 0.035 };
  }
  return { id: "terrain_rubble" as const, rate: event.type === "collapse" ? 0.69 : 1, gain: event.type === "collapse" ? 0.9 : 0.52 };
}

export function caveLevels(zone: string, region: string) {
  if (zone !== "mine") return { drips: 0, deep: 0 };
  switch (region) {
    case "mouth": return { drips: 0.18, deep: 0 };
    case "galleries": return { drips: 0.28, deep: 0.13 };
    case "lake": return { drips: 0.38, deep: 0.32 };
    case "hollow":
    case "deep": return { drips: 0.12, deep: 0.42 };
    default: return { drips: 0, deep: 0 };
  }
}
