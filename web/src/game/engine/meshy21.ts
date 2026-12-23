// MESHY-21 — the Meshy low-poly archer as the player hero (local + remote).
// Licence basis: library-plus-Terms POLICY (Charlie, 11 Dec 2026 14:38), NOT per-file proof.
// No file was matched to its own Meshy source page; see RIGHTS_MESHY_21.md.
//
// Data only. hero.ts dresses the local player and every other player in it, and realskin.ts moves it with the
// procedural rig. Nothing here adds item ids, stats, recipes, drops, AI, combat or save data. The shipped file is built
// from the untouched Meshy source by tools/asset-pipeline/hero/build.sh.

import { MESHY_CREDIT_LINE } from "./meshy19.ts";

/** Public URL prefix for shipped GLBs. */
export const MESHY21_MODEL_DIR = '/models/';

export interface Meshy21Asset {
  /** Registry key: the shipped filename without .glb. */
  readonly key: string;
  /** Shipped filename in web/public/models/. */
  readonly file: string;
  /** Source under meshy-1500/ (read-only; the importer prepares the shipped file). */
  readonly sourceFile: string;
  /** Gate class from Docs/art/ASSET_GATE.md. */
  readonly gateClass: 'hero_character';
  /** Triangles of the shipped file: the full body plus the Low-tier body beside it (one of the two is drawn). */
  readonly tris: number;
  readonly skins: number;
  readonly animations: number;
  /** 'meshy' = Meshy rig: own clips only; never KayKit clips or poseAdventurer. */
  readonly rig: 'meshy';
  readonly licence: 'CC-BY-4.0';
  readonly licenceBasis: 'library-plus-terms';
}

const LIC = { licence: 'CC-BY-4.0', licenceBasis: 'library-plus-terms' } as const;

export const MESHY21: readonly Meshy21Asset[] = [
  {
    key: 'shared_player_archer_a', file: 'shared_player_archer_a.glb', gateClass: 'hero_character', tris: 9644,
    sourceFile: '01-player-characters/browser-download-20261208T041734.772730437Z-11-Meshy_AI_Create_a_low_poly_archer_character_based_20260125_animate.glb',
    // 11 Mixamo clips: Idle_6, Idle_11, Walking, Running, Dead, dying_backwards,
    // Fall_Dead_from_Abdominal_Injury, Left_Slash, Right_Hand_Sword_Slash,
    // Double_Combo_Attack, Draw_and_Shoot_from_Back. realskin.ts plays the first idle, the walk and the run.
    skins: 1, animations: 11, rig: 'meshy', ...LIC,
  },
];

export function meshy21Url(file: string): string {
  return MESHY21_MODEL_DIR + file;
}

export function meshy21ByKey(key: string): Meshy21Asset | undefined {
  return MESHY21.find((a) => a.key === key);
}

/** Shipped GLB URLs whose embedded textures are KTX2. models.ts routes these
 * through the KTX2-capable loader (flag-off); same pattern as MESHY-19. */
export function meshy21Ktx2Urls(): string[] {
  return MESHY21.map((a) => meshy21Url(a.file));
}

export { MESHY_CREDIT_LINE };
