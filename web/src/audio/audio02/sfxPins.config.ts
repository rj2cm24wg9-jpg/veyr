/**
 * AUDIO-02 Batch 2 — EXACT stems per cue. EDIT LOCALLY after reading the
 * coverage report from `node tools/audio02/inventory.mjs`.
 *
 * A pinned cue ignores the name patterns in sfxCatalog.ts and uses exactly
 * these stems (paths under web/public/audio/, no extension). Use it when a
 * pattern picks the wrong file or misses one. Unknown stems are dropped and
 * reported by the coverage test, so a typo can't ship silently.
 *
 * Empty by default: everything resolves by pattern until you pin it.
 */
import type { Pins } from './sfxCatalog.ts';

export const SFX_PINS: Pins = {
  // 'footstep.grass': ['sfx/footstep_grass_01', 'sfx/footstep_grass_02', 'sfx/footstep_grass_03'],
};
