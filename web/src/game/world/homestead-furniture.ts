import { lowTier } from "../engine/lowTier.ts";
import { unpackMarket } from "./hearthfen-market.ts";
import { BENCH_MESH, CHEST_MESH } from "./homestead-furniture-meshes.ts";

/**
 * The homestead's chest and workbench as made furniture (Avramania, CC0: tools/asset-pipeline/homestead_furniture.py).
 * A chunk of their own, fetched after the game, so they cost its first load nothing.
 */
const MESHES = { chest: CHEST_MESH, bench: BENCH_MESH } as const;
export const FURNITURE = Object.keys(MESHES) as (keyof typeof MESHES)[];
export const furnitureGeometry = (kind: keyof typeof MESHES) => unpackMarket(MESHES[kind], lowTier());
