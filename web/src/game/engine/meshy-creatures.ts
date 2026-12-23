// MESHY-CREATURES Batch A — six Meshy-library creature/mob models, recorded
// CC BY 4.0 (attribution required).
// Licence basis: library-plus-Terms POLICY (Charlie, 11 Dec 2026 14:38), NOT per-file proof.
// No file was matched to its own Meshy source page; see RIGHTS_MESHY_CREATURES.md.
//
// Data only. The wiring lives in play/mobs.ts (MODELS entries + CLIP_ALIAS for
// the raider). Nothing here adds mob kinds, stats, spawns, loot, AI or save data:
// boar/mouse/croc replace procedural bodies outright; amberfang/raider/pathfinder
// are extra variants on existing kinds (selected per spawn by id % urls.length).

export const MESHY_CREDIT_LINE = 'Model created with Meshy – CC BY 4.0 License';

export interface MeshyCreaturesAsset {
  /** Registry key: the shipped filename without .glb. */
  readonly key: string;
  /** Shipped filename in web/public/models/. */
  readonly file: string;
  /** Source under meshy-1500/ (read-only; the local agent prepares the shipped file). */
  readonly sourceFile: string;
  /** Gate class from Docs/art/ASSET_GATE.md. */
  readonly gateClass: 'creature';
  /** Triangles of the shipped file, from the batch sheet. */
  readonly tris: number;
  /** Mob kind the file is wired to. */
  readonly mobKind: string;
  /** 'replaces-procedural' or 'variant' (extra urls[] entry on an existing kind). */
  readonly wiring: 'replaces-procedural' | 'variant';
  /** Skins / animation clips the shipped file must keep. */
  readonly skins: number;
  readonly animations: number;
  /** 'meshy' = Meshy rig, 'veyrmarch' = rigged here (scripts/beasts/): own clips only; never KayKit clips. */
  readonly rig: 'none' | 'meshy' | 'veyrmarch';
  readonly licence: 'CC-BY-4.0';
  readonly licenceBasis: 'library-plus-terms';
}

const RIG = 'meshy' as const;
const LIC = { licence: 'CC-BY-4.0', licenceBasis: 'library-plus-terms' } as const;

export const MESHY_CREATURES: readonly MeshyCreaturesAsset[] = [
  {
    key: 'shared_mob_boar_a', file: 'shared_mob_boar_a.glb', gateClass: 'creature', tris: 3632,
    sourceFile: '05-mammals-wildlife/browser-download-20261208T151851.560200980Z-12-Meshy_AI_Boar_in_Profile_20261205_texture.glb',
    mobKind: 'boar', wiring: 'replaces-procedural',
    skins: 1, animations: 7, rig: 'veyrmarch', ...LIC, // rigged and animated by scripts/beasts/
  },
  {
    key: 'shared_mob_raider_a', file: 'shared_mob_raider_a.glb', gateClass: 'creature', tris: 11950,
    sourceFile: '03-humanoid-enemies/browser-download-20261208T004039.739417275Z-12-Meshy_AI_Skeleton_Raider_20261121_animate.glb',
    mobKind: 'skeleton', wiring: 'variant',
    skins: 1, animations: 9, rig: RIG, ...LIC, // its own bones; the stock skeletons' clips (scripts/beasts/foes.py)
  },
  {
    key: 'shared_mob_rat_a', file: 'shared_mob_rat_a.glb', gateClass: 'creature', tris: 11577,
    sourceFile: '05-mammals-wildlife/browser-download-20261208T051211.932326929Z-59-Meshy_AI_Low_Poly_Rat_20260603_animate.glb',
    mobKind: 'mouse', wiring: 'replaces-procedural',
    skins: 1, animations: 1, rig: RIG, ...LIC,
    // Optimiser lifts the rig +0.001 m (yOffset): the armature rotates -90 deg X,
    // so the POSITION-Y pivot leaves the evaluated base 1 mm low; fit() would
    // magnify that to a 10 cm sink at 0.4 m. Verified base y=0 in Blender.
  },
  {
    key: 'shared_mob_caiman_a', file: 'shared_mob_caiman_a.glb', gateClass: 'creature', tris: 11610,
    sourceFile: '00-unsorted/browser-download-20261208T162241.573039041Z-5-Meshy_AI_Amazon_Caiman_Lowpoly_20260913_animate.glb',
    mobKind: 'croc', wiring: 'replaces-procedural',
    skins: 1, animations: 7, rig: RIG, ...LIC, // its own bones; clips by scripts/beasts/
  },
  {
    key: 'shared_mob_amberfang_a', file: 'shared_mob_amberfang_a.glb', gateClass: 'creature', tris: 2496,
    sourceFile: '00-unsorted/browser-download-20261208T152135.203423395Z-13-Meshy_AI_Amber_Fang_20261202_animate.glb',
    mobKind: 'hound', wiring: 'variant',
    skins: 1, animations: 7, rig: RIG, ...LIC, // a fox reshaped into a hound (scripts/beasts/foes.py)
  },
  {
    key: 'shared_mob_pathfinder_a', file: 'shared_mob_pathfinder_a.glb', gateClass: 'creature', tris: 10215,
    sourceFile: '05-mammals-wildlife/browser-download-20261208T134612.325234608Z-32-Meshy_AI_Arctic_Pathfinder_20260925_animate.glb',
    mobKind: 'bandit', wiring: 'variant',
    skins: 1, animations: 7, rig: RIG, ...LIC, // clips and coat: scripts/beasts/men.py
  },
];
