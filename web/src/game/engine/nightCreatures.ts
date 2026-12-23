/**
 * NIGHT-01: the night creatures' models. Their textures are embedded KTX2, so loadModel must send them through the
 * KTX2-capable loader; a file missing from this list fails to load and the foe keeps its stand-in body.
 */
export const NIGHT_CREATURE_MODELS = ["spider", "spiderling", "broodmother", "warg", "gravewolf", "bear", "bat", "ooze"].map((k) => `/models/shared_mob_${k}_a.glb`);
