import { BASE_STATIONS, BASE_STATION_REACH } from "../data/base-stations.ts";
import type { BaseRecipe } from "../data/items.ts";
import { recipeLevel } from "../rules.ts";
import { bossLock } from "../data/stages.ts";
import { type Homestead, pieceTier, piecesNear } from "./homestead.ts";

export const BASE_SOLO_ONLY = "Base stations: single-player only for now";

export function baseStationNeed(recipe: BaseRecipe): string {
  return `${BASE_STATIONS[recipe.station].name} · Tier ${recipe.stationTier}`;
}

export function baseCraftLock(
  recipe: BaseRecipe,
  plot: Homestead,
  actor: { zone: string; x: number; z: number; level: number; beaten?: (boss: string) => boolean },
  solo: boolean,
): string | null {
  if (!solo) return BASE_SOLO_ONLY;
  if (recipeLevel(recipe) > actor.level) return `Unlocks at level ${recipeLevel(recipe)}`;
  // PROG-02: a homestead recipe that waits on a boss (gold bars, ruby work) waits at home too
  const waits = bossLock(recipe.boss, actor.beaten ?? (() => false));
  if (waits) return waits;
  const near = actor.zone === "over" ? piecesNear(plot, BASE_STATIONS[recipe.station].kind, actor, BASE_STATION_REACH) : [];
  return near.some((piece) => pieceTier(piece) >= recipe.stationTier) ? null : `Requires ${baseStationNeed(recipe)}`;
}

export function storedCount(plot: Homestead, id: string): number {
  return Object.values(plot.chests).flat().reduce((n, stack) => n + (stack.id === id ? stack.n : 0), 0);
}
