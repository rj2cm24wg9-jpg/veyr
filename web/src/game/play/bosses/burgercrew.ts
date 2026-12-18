import type * as THREE from "three";
import { BOSSES } from "../../data/bosses.ts";
import { ADV, ADV_ANIMS } from "../../engine/models";
import type { Boss, BossEnv } from "../bossapi";
import { Finlay } from "./finlay";

/**
 * Stevie's lieutenants (STEVIE-03). Each holds a station on the road to the Griddle and fights the
 * captain's three-phase duel at a lighter hand than Stevie, so the player learns his rhythm on the
 * way in: telegraphed blows, a guard to break, a ring under your feet to step out of. Each one wakes
 * only once the one before has fallen (BossDef.needs), and pays out part of the Griddle set.
 *
 * Bodies are the KayKit adventurers already shipped (CC0), tinted for the kitchen.
 */
type Crew = { id: string; body: string; tint: number; tall: number; weapon: string; phases: string[]; greeting: string; riteLine: string; riteDmg: number; might: number };

const CREW: Record<string, Crew> = {
  gus: {
    id: "gus", body: ADV.barbarian, tint: 0xf2d6b0, tall: 2.0, weapon: "wpn_grease_sword",
    phases: ["", "Order in", "Hot oil", "Basket drop"], greeting: "Fries are up. So are you.", riteLine: "Basket's down!", riteDmg: 12, might: 0.42,
  },
  sal: {
    id: "sal", body: ADV.rogue, tint: 0xd8584a, tall: 1.9, weapon: "wpn_iron_mace",
    phases: ["", "A little dip", "Extra sauce", "Drowned"], greeting: "Red or yellow? You'll get both.", riteLine: "Sauce!", riteDmg: 14, might: 0.48,
  },
  pete: {
    id: "pete", body: ADV.knight, tint: 0x6a5446, tall: 2.15, weapon: "wpn_charsteel_sword",
    phases: ["", "Low and slow", "The bark", "Falling off the bone"], greeting: "Twelve hours I've waited. Sit down.", riteLine: "Smoke!", riteDmg: 16, might: 0.54,
  },
};

export const CREW_IDS = Object.keys(CREW);

function make(id: string) {
  return (env: BossEnv, parent: THREE.Object3D): Boss => {
    const c = CREW[id];
    const b = new Finlay(env, parent, BOSSES[id], { weapon: c.weapon, phases: c.phases, greeting: c.greeting, riteLine: c.riteLine, riteDmg: c.riteDmg, might: c.might });
    b.wear(c.body, ADV_ANIMS, c.tall, c.tint);
    return b;
  };
}

export const createGus = make("gus");
export const createSal = make("sal");
export const createPete = make("pete");
