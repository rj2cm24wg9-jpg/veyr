/**
 * MESHY-CREATURES: the animals and the skeleton with skeletons and clips of their own (scripts/beasts/): boar, caiman, raider,
 * the four bandits and the warlord. Each has a light copy for Low, `<name>_lod1.glb`, with the same rig and clips. Their textures are KTX2.
 */
const body = (name: string) => `/models/shared_mob_${name}.glb`, bodies = (...names: string[]) => names.map(body);
export const ANIMAL_BODIES = bodies("boar_a", "caiman_a");
export const RAIDER_BODY = body("raider_a");
export const BANDIT_BODIES = bodies("pathfinder_a", "outlaw_ragged_a", "outlaw_cutthroat_a", "outlaw_packman_a");
export const WARLORD_BODY = "/models/shared_boss_warlord_ironclad.glb";

/**
 * FIGURES-01: foes and beasts with a living thing's own proportions, coats and bones (tools/asset-pipeline/figures/), by the kind that wears them;
 * a kind with several shares them out. What a sculpt holds is part of its body and that hand has no slot, so the game hangs nothing more in it.
 * Sculpts, suits and beasts CC0; the three corpses CC BY 4.0 (CREDITS.md and the Credits panel name their maker).
 */
export const FIGURES = {
  skeleton: bodies("skeleton_sword_a", "skeleton_hood_a"), undead_knight: bodies("undead_knight_a"), standard_bearer: bodies("standard_bearer_a"),
  skel_archer: bodies("skeleton_archer_a"), necromancer: bodies("necromancer_a"), grave_confessor: bodies("grave_confessor_a"), wraith: bodies("wraith_a"), ghost: bodies("ghost_monk_a", "ghost_woman_a"),
  goblin: bodies("goblin_a", "goblin_shaman_a"), redcap: bodies("redcap_a"), deserter: bodies("deserter_a"), kennelmaster: bodies("kennelmaster_a"),
  black_guard: bodies("black_guard_a"), keep_knight: bodies("keep_knight_a", "keep_knight_b"), witch: bodies("witch_a"),
};
export const BRAM_BODY = "/models/shared_boss_bram_a.glb", GRAVE_KING_BODY = "/models/shared_boss_graveking_a.glb", FINLAY_BODY = "/models/shared_boss_finlay_a.glb";
/** A thing without bones: on the captain's head until he throws it down, then on the ground where it fell. */
export const FINLAY_HELM = "/models/shared_prop_finlay_helm_a.glb";
export const FIGURE_BODIES = [...Object.values(FIGURES).flat(), BRAM_BODY, GRAVE_KING_BODY, FINLAY_BODY];
export const CORPSES = bodies("corpse_rotten_a", "corpse_woman_a", "corpse_brute_a");
export const WOLF_BODY = body("wolf_grey_a"), HOUND_BODY = body("hound_grey_a"), KENNEL_BODY = body("hound_kennel_a"), PACK_BODIES = [WOLF_BODY, HOUND_BODY, KENNEL_BODY];
export const DEER_BODIES = bodies("stag_a", "hind_a");
/** How many times its kind's height a body stands. A kind is measured to the top of its head: a stag measured to his antlers would be smaller than his hinds. */
export const REACH: Readonly<Record<string, number>> = { [DEER_BODIES[0]]: 1.55 };
export const BEAST_MODELS = [...ANIMAL_BODIES, RAIDER_BODY, ...BANDIT_BODIES, WARLORD_BODY, ...FIGURE_BODIES, ...CORPSES, ...PACK_BODIES, ...DEER_BODIES];

/** The clips play/mobs.ts asks an animal for. */
export const BEAST_CLIPS = ["Attack", "Death", "Eating", "Gallop", "Idle", "Idle_HitReact_Left", "Walk"];
/** The clips it asks a skeleton for: the raider carries the stock skeletons' own. */
export const RAIDER_CLIPS = ["1H_Melee_Attack_Chop", "1H_Melee_Attack_Slice_Diagonal", "1H_Melee_Attack_Stab", "Death_A", "Hit_A", "Idle", "Idle_Combat", "Running_A", "Walking_D_Skeletons"];
/** The bandits move by the Gobkit names (animateGob); Idle_Combat is their own. */
export const BANDIT_CLIPS = ["Attack", "Death", "Hit", "Idle", "Idle_Combat", "Run", "Walk"];
/** The warlord: his model's own four (CLIP_ALIAS) and the shared idle, stagger and death. */
export const WARLORD_CLIPS = ["Attack", "Axe_Spin_Attack", "Death_A", "Hit_A", "Idle", "Idle_Combat", "Running", "Walking"];
/** What a figure is asked for: the shared blows, with the walk of the living or of the dead. Who casts has no thrust; the two duellists guard, dodge and sweep. */
const BASE = ["1H_Melee_Attack_Slice_Diagonal", "2H_Melee_Attack_Chop", "Death_A", "Hit_A", "Idle", "Idle_Combat", "Running_A"], CHOP = "1H_Melee_Attack_Chop", STAB = "1H_Melee_Attack_Stab", CAST = ["Spellcast_Raise", "Spellcast_Shoot"];
const FIGHT = [...BASE, CHOP, STAB], SPELL = [...BASE, CHOP, ...CAST], DUEL = [...BASE, STAB, ...CAST, "1H_Melee_Attack_Slice_Horizontal", "Blocking", "Dodge_Forward"], LIVE = "Walking_A", SHAMBLE = "Walking_D_Skeletons";
export const CORPSE_CLIPS = ["Attack", "Bite", "Death", "Hit", "Idle", "Run", "Scream", "Walk"];
export const PACK_CLIPS = ["Bite", "Death", "Hit", "Howl", "Idle", "IdlePant", "Lunge", "Run", "Threat", "Walk"];
export const DEER_CLIPS = ["Alert", "Attack", "Death", "Graze", "Hit", "Idle", "Run", "Walk"];
const F = FIGURES, CLIPS = new Map(([
  [[RAIDER_BODY], RAIDER_CLIPS], [BANDIT_BODIES, BANDIT_CLIPS], [[WARLORD_BODY], WARLORD_CLIPS],
  [[...F.skeleton, ...F.undead_knight, ...F.standard_bearer], [...FIGHT, SHAMBLE]], [[...F.skel_archer, ...F.necromancer, ...F.grave_confessor, ...F.wraith, ...F.ghost], [...SPELL, SHAMBLE]],
  [[...F.goblin, ...F.redcap, ...F.deserter, ...F.kennelmaster, ...F.black_guard, ...F.keep_knight], [...FIGHT, LIVE]], [F.witch, [...SPELL, LIVE]],
  [[BRAM_BODY, FINLAY_BODY], [...DUEL, LIVE]], [[GRAVE_KING_BODY], [...DUEL, SHAMBLE]],
  [CORPSES, CORPSE_CLIPS], [PACK_BODIES, PACK_CLIPS], [DEER_BODIES, DEER_CLIPS],
] as [string[], string[]][]).flatMap(([urls, clips]) => urls.map((u): [string, string[]] => [u, [...clips].sort()])));
export const clipsOf = (url: string) => CLIPS.get(url) ?? BEAST_CLIPS;
export const beastLow = (url: string): string => url.replace(/\.glb$/, "_lod1.glb");
