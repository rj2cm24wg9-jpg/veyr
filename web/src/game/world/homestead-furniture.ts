import { lowTier } from "../engine/lowTier.ts";
import { unpackMarket } from "./hearthfen-market.ts";
import { BENCH_MESH, CHEST_MESH } from "./homestead-furniture-meshes.ts";

/**
 * The homestead's chest and workbench as made furniture (Avramania, CC0: tools/asset-pipeline/homestead_furniture.py).
 * They load with the homestead's chunk (vite.config.ts), apart from Game-*.js.
 */
const MESHES = { chest: CHEST_MESH, bench: BENCH_MESH } as const;
export type Furniture = keyof typeof MESHES;
export const FURNITURE = Object.keys(MESHES) as Furniture[];
export const isFurniture = (kind: string): kind is Furniture => kind in MESHES;
export const furnitureGeometry = (kind: Furniture) => unpackMarket(MESHES[kind], lowTier());
/** The most of one kind that Low draws in full: 16 benches are 15k triangles of its 250k. */
export const MADE_ON_LOW = 16;
