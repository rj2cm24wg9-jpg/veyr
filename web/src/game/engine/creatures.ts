/**
 * PROG-02: the "Fantasy Creatures" bodies (built by scripts/build-creature-models.mjs). Their textures are embedded
 * KTX2, so the model loader must read them through its KTX2-capable loader; without that the load fails and the boss
 * or creature keeps its placeholder.
 */
export const CREATURE_MODEL_FILES = [
  "shared_boss_hollowbear_a.glb", "shared_boss_broodmother_a.glb", "shared_boss_tuskgrave_a.glb", "shared_boss_sumpmother_a.glb",
  "shared_boss_ashwyrm_a.glb", "shared_boss_hydra_a.glb", "shared_mob_cavespider_a.glb", "shared_mob_spiderling_a.glb",
  "shared_mob_cavebat_a.glb", "shared_mob_warg_a.glb", "shared_mob_rotwolf_a.glb",
] as const;
export const creatureUrl = (file: string) => `/models/${file}`;
export const creatureKtx2Urls = (): string[] => CREATURE_MODEL_FILES.map(creatureUrl);
