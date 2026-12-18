import type * as THREE from "three";
import { BOSSES } from "../../data/bosses.ts";
import type { Boss, BossEnv } from "../bossapi";
import { Finlay } from "./finlay";
import { STEVIE_FALL, STEVIE_INTRO, STEVIE_RAGE } from "../../data/cutscenes.ts";

/**
 * Stevie, Lord of Burger Land (STEVIE-01). He ships as he was made: light blue henley, jeans,
 * trainers. He fights with the captain's three-phase duel, a grill flipper in place of the sword,
 * and his "order" is the rite: a ring under every player, then he is winded.
 *
 * The model is a Meshy scan rigged on the KayKit adventurer skeleton (scripts/stevie-rig.py) and
 * carries its own baked clips under the names the duel already plays.
 */
export const STEVIE_MODEL = "/models/shared_boss_stevie_a.glb";
/** He stands taller in his own land than the 1.90 m he was scanned at. */
export const STEVIE_TALL = 2.3;

export function createStevie(env: BossEnv, parent: THREE.Object3D): Boss {
  const b = new Finlay(env, parent, BOSSES.stevie, {
    weapon: "wpn_stevie_flipper",
    phases: ["", "The lunch rush", "Grease fire", "Apron's off"],
    greeting: "You want fries with that?",
    riteLine: "Order up!",
    riteDmg: 20, might: 0.6,
    // STEVIE-04: his own moves (patties, the grease wave, the flambé spin, his rage) and his voice
    kit: "griddle",
    introT: STEVIE_INTRO.length + 1,
    voice: { rage: STEVIE_RAGE, fall: STEVIE_FALL },
  });
  b.wear(STEVIE_MODEL, STEVIE_MODEL, STEVIE_TALL, 0xffffff, undefined, { native: 1.9, head: 1 });
  return b;
}
