/**
 * The boar, the mire crocodile, the feral hound's second body, the skeleton raider, the four road bandits and the orc warlord. Their textures are embedded KTX2,
 * so loadModel must send them through the KTX2-capable loader; until they were listed here they failed to load and the
 * stand-in bodies stayed. Each has a lighter `_lod1` for Low (lowTier.ts). Built by scripts/beasts/.
 */
const body = (k: string) => `/models/shared_mob_${k}_a.glb`;
export const ANIMAL_BODIES = ["boar", "caiman", "amberfang"].map(body);
export const RAIDER_BODY = body("raider");
export const BANDIT_BODIES = ["pathfinder", "outlaw_ragged", "outlaw_cutthroat", "outlaw_packman"].map(body);
export const WARLORD_BODY = "/models/shared_boss_warlord_ironclad.glb";
export const BEAST_MODELS = [...ANIMAL_BODIES, RAIDER_BODY, ...BANDIT_BODIES, WARLORD_BODY];
/** The clips play/mobs.ts asks an animal for. */
export const BEAST_CLIPS = ["Attack", "Death", "Eating", "Gallop", "Idle", "Idle_HitReact_Left", "Walk"];
/** The clips it asks a skeleton for: the raider carries the stock skeletons' own. */
export const RAIDER_CLIPS = ["1H_Melee_Attack_Chop", "1H_Melee_Attack_Slice_Diagonal", "1H_Melee_Attack_Stab", "Death_A", "Hit_A", "Idle", "Idle_Combat", "Running_A", "Walking_D_Skeletons"];
/** The bandits move by the Gobkit names (animateGob); Idle_Combat is their own. */
export const BANDIT_CLIPS = ["Attack", "Death", "Hit", "Idle", "Idle_Combat", "Run", "Walk"];
/** The warlord: his model's own four (CLIP_ALIAS) and the shared idle, stagger and death. */
export const WARLORD_CLIPS = ["Attack", "Axe_Spin_Attack", "Death_A", "Hit_A", "Idle", "Idle_Combat", "Running", "Walking"];
export const clipsOf = (url: string) => url === RAIDER_BODY ? RAIDER_CLIPS : BANDIT_BODIES.includes(url) ? BANDIT_CLIPS : url === WARLORD_BODY ? WARLORD_CLIPS : BEAST_CLIPS;
export const beastLow = (url: string): string => url.replace(/\.glb$/, "_lod1.glb");
