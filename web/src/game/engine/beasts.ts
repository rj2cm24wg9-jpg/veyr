/**
 * The boar and the mire crocodile. Their textures are embedded KTX2, so loadModel must send them through the
 * KTX2-capable loader; until they were listed here they failed to load and the stand-in bodies stayed.
 * Each has a lighter `_lod1` for Low (lowTier.ts). Built by scripts/beasts/.
 */
export const BEAST_MODELS = ["boar", "caiman"].map((k) => `/models/shared_mob_${k}_a.glb`);
/** The clips play/mobs.ts asks an animal for. */
export const BEAST_CLIPS = ["Attack", "Death", "Eating", "Gallop", "Idle", "Idle_HitReact_Left", "Walk"];
export const beastLow = (url: string): string => url.replace(/\.glb$/, "_lod1.glb");
