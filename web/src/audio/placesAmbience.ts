import { WORLD_MODES, type Scene } from "./manifest.ts";

export const PLACE_LOOPS = ["place_village", "place_hearth", "place_livestock", "place_water", "place_gate_wind"] as const;
export type PlaceLoop = (typeof PLACE_LOOPS)[number];

export const PLACE_AMBIENCE = {
  hearthfen: { place_village: 0.20, place_hearth: 0.12 },
  harrenvale: { place_village: 0.26 },
  market: { place_village: 0.36 },
  millcross: { place_livestock: 0.24, place_water: 0.17 },
  barley_arch: { place_gate_wind: 0.29 },
  wayfarers_rest: { place_hearth: 0.28, place_gate_wind: 0.12 },
  bun_gate: { place_gate_wind: 0.26, place_hearth: 0.09 },
  griddle: { place_hearth: 0.29 },
  stall: { place_hearth: 0.31, place_village: 0.08 },
  tavern: { place_hearth: 0.30 },
  shop: { place_hearth: 0.17 },
  forge: { place_hearth: 0.29 },
} as const satisfies Record<string, Partial<Record<PlaceLoop, number>>>;

export type AmbiencePlace = keyof typeof PLACE_AMBIENCE;
export type PlaceAmbienceEvent = { type: "enter"; place: AmbiencePlace; intensity?: number } | { type: "leave" };

export function inPlaceWorld(scene: Pick<Scene, "mode"> | null) {
  return !!scene && WORLD_MODES.includes(scene.mode);
}

export function scenePlace(scene: Pick<Scene, "mode" | "zone" | "region"> | null): AmbiencePlace | null {
  if (!scene || !inPlaceWorld(scene)) return null;
  const { zone, region } = scene;
  if (zone === "over" && region === "hearthfen") return "hearthfen";
  if (zone === "kingdom") {
    switch (region) {
      case "harrenvale": case "market": case "millcross": case "barley_arch": case "wayfarers_rest":
        return region;
    }
  }
  if (zone === "burger") {
    switch (region) {
      case "bun_gate": case "stall": case "griddle":
        return region;
    }
  }
  return null;
}
