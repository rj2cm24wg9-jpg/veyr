import { BEAST_MODELS, beastLow, FINLAY_HELM } from "./beasts.ts";
import { meshy19Url } from "./meshy19.ts";

/** PERF-02: Low-tier stand-ins: same rig, clips and KTX2 texture as the base model, fewer triangles. */
export const LOW_TIER_MODELS: Readonly<Record<string, string>> = {
  [meshy19Url("shared_mob_wolf_a.glb")]: meshy19Url("shared_mob_wolf_a_lod1.glb"),
  ...Object.fromEntries(BEAST_MODELS.map((u) => [u, beastLow(u)])),
};

/** Still props with a lighter model on Low: no rig or clips. loadModel swaps these wherever they are placed. */
export const LOW_TIER_PROPS: Readonly<Record<string, string>> = {
  [meshy19Url("over_tree_birch_a.glb")]: meshy19Url("over_tree_birch_a_lod1.glb"),
  [FINLAY_HELM]: beastLow(FINLAY_HELM),
};

let isLow: () => boolean = () => false;
/** The game hands over its quality (Game.ts init); read when each model is chosen, so a later switch to Low applies to new spawns. */
export const setLowTierModels = (low: () => boolean) => { isLow = low; };
/** PERF-03: true on the Low tier (the getter the game hands over in Game.ts). */
export const lowTier = (): boolean => isLow();
export const starterScatter = (quality: string, excavation: boolean) => quality === "low" && excavation
  ? { forest: 52, clutter: 32, fern: 36, near: 40 }
  : null;
/** The same choice for a still prop. */
export const tierPropUrl = (url: string): string => (isLow() && LOW_TIER_PROPS[url]) || url;
/** The URL to load for a model: its Low stand-in on the Low tier, otherwise the URL itself. */
export const tierModelUrl = (url: string): string => (isLow() && LOW_TIER_MODELS[url]) || url;
