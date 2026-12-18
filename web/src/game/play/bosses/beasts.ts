import type * as THREE from "three";
import { BOSSES } from "../../data/bosses.ts";
import type { Boss, BossEnv } from "../bossapi.ts";
import { Beast, type BeastSpec } from "./beast.ts";

/**
 * PROG-02: the six creature bosses. Each has its own body, its own clips and its own fight; the
 * shared loop in beast.ts runs them. Damage grows with the depth they live at (levels 7 to 50).
 */

const M = (name: string) => `/models/shared_boss_${name}_a.glb`;

/** The Hollow Bear (Hunting Grounds, level 7, optional): swipes, a bear hug, a charge, and a rearing slam. */
export const HOLLOW_BEAR: BeastSpec = {
  url: M("hollowbear"), height: 2.4, tint: 0xd8ccc0, body: 1.2, speed: [2.2, 6.2], color: 0xc89a4a,
  greeting: "A low breath, under the oak. Then it stands.",
  phases: ["", "Woken", "Wounded", "Cornered"], at: [0.6, 0.3], enrage: ["The bear roars!", "Cornered, it fights to the last!"],
  clips: { idle: "Idle", walk: "Walk", run: "Run", hit: "Hit", death: "Death", roar: "Roar", sleep: "Sleep", wake: "Wake" },
  glow: [0, 0x1a0c04, 0x2a1006],
  moves: [
    { kind: "cone", clip: "Swipe", max: 3.6, tell: 0.6, act: 0.35, recover: 0.6, r: 3.6, half: 1.0, dmg: 16, knock: 1.8, parry: true, weight: 3 },
    { kind: "cone", clip: "Bite", max: 3.2, tell: 0.5, act: 0.3, recover: 0.6, r: 3.2, half: 0.5, dmg: 20, knock: 1.4, parry: true, weight: 2 },
    { kind: "line", clip: "Run", tellClip: "Roar", min: 5, max: 14, tell: 0.8, act: 0.55, recover: 0.9, r: 10, w: 1.6, dmg: 22, knock: 3, weight: 2 },
    { kind: "ring", clip: "Slam", tellClip: "Rear", from: 2, max: 3.8, tell: 0.85, act: 0.35, recover: 0.9, r: 3.8, dmg: 26, knock: 3, weight: 2 },
    { kind: "cone", clip: "Hug", from: 3, max: 2.8, tell: 0.7, act: 0.5, recover: 1.0, r: 2.8, half: 0.7, dmg: 30, knock: 2.4, weight: 1, text: "It means to crush you." },
  ],
};

/** The Broodmother (Dark Mire, level 12, secret): bites, web spat under the party, and her brood. */
export const BROODMOTHER: BeastSpec = {
  url: M("broodmother"), height: 1.8, tint: 0xc8d0c0, body: 1.5, speed: [2.4, 5.6], color: 0xb8e070,
  greeting: "Silk shivers across the hollow. She was waiting.",
  phases: ["", "The nest stirs", "The brood wakes", "The queen alone"], at: [0.65, 0.3], enrage: ["The nest stirs!", "She tears the nest open!"],
  clips: { idle: "Idle", walk: "Walk", run: "Walk", hit: "Hit", death: "Death", roar: "Threat", wake: "GetUp" },
  maxAdds: 5, glow: [0, 0x0c1a04, 0x183006],
  moves: [
    { kind: "cone", clip: "Bite", max: 3.6, tell: 0.55, act: 0.3, recover: 0.6, r: 3.6, half: 0.7, dmg: 18, knock: 1.4, parry: true, weight: 3 },
    { kind: "spit", clip: "Threat", min: 3, max: 18, tell: 1.1, act: 0.5, recover: 0.6, r: 2.0, dmg: 20, n: 1, weight: 2 },
    { kind: "summon", clip: "Spawn", max: 30, tell: 0.9, act: 0.8, recover: 0.6, r: 3, dmg: 0, add: "spiderling", count: 2, weight: 1.5, text: "The eggs split." },
    { kind: "line", clip: "Walk", tellClip: "Threat", from: 2, min: 5, max: 13, tell: 0.7, act: 0.45, recover: 0.8, r: 9, w: 1.8, dmg: 22, knock: 2.6, weight: 1.5 },
    { kind: "summon", clip: "Spawn", from: 3, max: 30, tell: 0.9, act: 0.8, recover: 0.6, r: 3, dmg: 0, add: "cave_spider", count: 1, weight: 1 },
  ],
};

/** Tuskgrave (Undead Wasteland, level 17, rare): tusks, stomps and charges that come in pairs. */
export const TUSKGRAVE: BeastSpec = {
  url: M("tuskgrave"), height: 4.2, tint: 0xd0c8c0, body: 2.0, speed: [2.2, 6.8], color: 0xd8c8a0,
  greeting: "Ash slides off its back as it rises. It remembers the herd.",
  phases: ["", "The old bull", "The herd's grief", "The last stand"], at: [0.6, 0.3], enrage: ["It trumpets for a herd that never comes!", "The ground cracks under it!"],
  clips: { idle: "Idle", walk: "Walk", run: "Run", hit: "Hit", death: "Death", roar: "Trumpet", sleep: "Graze", wake: "Wake" },
  glow: [0, 0x10100c, 0x201a10],
  moves: [
    { kind: "cone", clip: "TuskSwipe", max: 4.8, tell: 0.65, act: 0.4, recover: 0.7, r: 4.8, half: 1.1, dmg: 24, knock: 2.6, parry: true, weight: 3 },
    { kind: "ring", clip: "Stomp", max: 4.4, tell: 0.8, act: 0.35, recover: 0.8, r: 4.4, dmg: 28, knock: 3, weight: 2 },
    { kind: "line", clip: "Charge", tellClip: "Trumpet", min: 6, max: 22, tell: 0.95, act: 0.7, recover: 1.0, r: 16, w: 2.4, dmg: 30, knock: 4, weight: 2.5 },
    { kind: "line", clip: "Charge", tellClip: "Trumpet", from: 3, min: 6, max: 22, tell: 0.95, act: 0.7, recover: 1.2, r: 16, w: 2.4, dmg: 30, knock: 4, repeat: 1, weight: 2, text: "It wheels round for another pass." },
  ],
};

/** The Sump Mother (Drowned Forge, level 25): lashes and bile, sinks into the silt, splits off oozelings. */
export const SUMP_MOTHER: BeastSpec = {
  url: M("sumpmother"), height: 3.0, tint: 0xc0d8d0, body: 1.8, speed: [1.8, 4.2], color: 0x5ad0a0,
  greeting: "The black water humps, and rises, and keeps rising.",
  phases: ["", "The water rises", "The silt boils", "The deep remembers"], at: [0.65, 0.3], enrage: ["The silt boils!", "She splits and reforms!"],
  clips: { idle: "Idle", walk: "Crawl", run: "Crawl", hit: "Hit", death: "Death", roar: "Reform", sleep: "Puddle", wake: "Rise" },
  maxAdds: 4, glow: [0x041810, 0x082a1a, 0x0e3a24],
  moves: [
    { kind: "cone", clip: "Lash", max: 5.4, tell: 0.6, act: 0.35, recover: 0.6, r: 5.4, half: 0.45, dmg: 26, knock: 2, parry: true, weight: 3 },
    { kind: "ring", clip: "Engulf", max: 3.6, tell: 0.75, act: 0.45, recover: 0.8, r: 3.6, dmg: 32, knock: 2.6, weight: 2 },
    { kind: "spit", clip: "Spit", min: 4, max: 22, tell: 1.0, act: 0.5, recover: 0.6, r: 2.2, dmg: 26, n: 1, weight: 2 },
    { kind: "dive", clip: "Puddle", tellClip: "Puddle", air: "burrow", from: 2, min: 3, max: 30, tell: 0.9, act: 1.8, recover: 0.9, r: 3.0, dmg: 36, knock: 3.4, n: 1, weight: 1.5, text: "She sinks. The water goes still." },
    { kind: "summon", clip: "Split", from: 2, max: 30, tell: 0.9, act: 0.8, recover: 0.6, r: 3, dmg: 0, add: "oozeling", count: 2, weight: 1.2, text: "Pieces of her crawl away on their own." },
  ],
};

/** The Ash Wyrm (Wyrmgate Halls, level 36): bites and claws, a tail behind, fire in a wedge, and a flight that rains it. */
export const ASH_WYRM: BeastSpec = {
  url: M("ashwyrm"), height: 4.6, tint: 0xd8c8c0, body: 2.4, speed: [2.4, 6.4], color: 0xff7a2a,
  greeting: "Heat rolls out of the gate before it does.",
  phases: ["", "The gate opens", "The sky of the hall", "Ash and ruin"], at: [0.66, 0.33], enrage: ["It takes to the air!", "The hall burns!"],
  clips: { idle: "Idle", walk: "Walk", run: "Run", hit: "Hit", death: "Death", roar: "Roar", fly: "Fly" },
  maxAdds: 3, glow: [0x1a0802, 0x2a0e04, 0x401406],
  moves: [
    { kind: "cone", clip: "Bite", max: 5.0, tell: 0.6, act: 0.35, recover: 0.6, r: 5.0, half: 0.55, dmg: 34, knock: 2, parry: true, weight: 3 },
    { kind: "cone", clip: "Claw", max: 4.6, tell: 0.55, act: 0.35, recover: 0.6, r: 4.6, half: 1.0, dmg: 30, knock: 2.2, parry: true, weight: 2 },
    { kind: "ring", clip: "TailSweep", max: 5.4, tell: 0.75, act: 0.45, recover: 0.8, r: 5.4, dmg: 36, knock: 3.2, weight: 2 },
    { kind: "breath", clip: "Fire", min: 3, max: 12, tell: 1.0, act: 1.4, recover: 0.9, r: 12, half: 0.38, dmg: 40, knock: 1.6, weight: 2, text: "Fire!" },
    { kind: "dive", clip: "Land", tellClip: "Takeoff", air: "fly", from: 2, max: 40, tell: 1.0, act: 2.2, recover: 1.0, r: 3.4, dmg: 42, knock: 3.6, n: 1, weight: 1.6 },
    { kind: "summon", clip: "Roar", from: 3, max: 40, tell: 0.8, act: 0.8, recover: 0.6, r: 3, dmg: 0, add: "ember_bat", count: 2, weight: 1, text: "Embers take wing." },
  ],
};

/** The Veyr Hydra (Heart of Veyr, level 50): one bite, then three; the tail; acid from more heads every phase. */
export const HYDRA: BeastSpec = {
  url: M("hydra"), height: 5.0, tint: 0xd0d8c8, body: 2.6, speed: [2.2, 5.6], color: 0xa0ff5a,
  greeting: "The lode's light gutters. Heads rise out of it, one after another.",
  phases: ["", "One head", "Many heads", "Every head"], at: [0.66, 0.33], enrage: ["Another head wakes!", "Every head turns on you!"],
  clips: { idle: "Idle", walk: "Walk", run: "Run", hit: "Hit", death: "Death", roar: "Roar" },
  glow: [0x081a04, 0x102a06, 0x1a400a],
  moves: [
    { kind: "cone", clip: "Bite", max: 5.6, tell: 0.55, act: 0.35, recover: 0.55, r: 5.6, half: 0.6, dmg: 40, knock: 2, parry: true, weight: 3 },
    { kind: "cone", clip: "TripleBite", from: 2, max: 5.6, tell: 0.6, act: 0.45, recover: 0.8, r: 5.6, half: 0.9, dmg: 34, knock: 1.6, repeat: 2, weight: 2 },
    { kind: "ring", clip: "TailSweep", max: 6, tell: 0.75, act: 0.45, recover: 0.8, r: 6, dmg: 44, knock: 3.4, weight: 2 },
    { kind: "spit", clip: "Roar", min: 4, max: 26, tell: 1.0, act: 0.5, recover: 0.7, r: 2.4, dmg: 38, n: 1, weight: 2, text: "Acid wells in its throats." },
    { kind: "breath", clip: "Roar", from: 3, min: 3, max: 13, tell: 1.0, act: 1.3, recover: 0.9, r: 13, half: 0.5, dmg: 46, knock: 1.8, weight: 1.5 },
  ],
};

const make = (spec: BeastSpec, id: keyof typeof BOSSES) => (env: BossEnv, parent: THREE.Object3D): Boss => new Beast(env, parent, BOSSES[id], spec);

export const createHollowBear = make(HOLLOW_BEAR, "hollow_bear");
export const createBroodmother = make(BROODMOTHER, "broodmother");
export const createTuskgrave = make(TUSKGRAVE, "tuskgrave");
export const createSumpMother = make(SUMP_MOTHER, "sump_mother");
export const createAshWyrm = make(ASH_WYRM, "ash_wyrm");
export const createHydra = make(HYDRA, "hydra");

/** The clips each beast's moves and states name, for a test against the shipped models. */
export const BEAST_SPECS: Record<string, BeastSpec> = {
  hollow_bear: HOLLOW_BEAR, broodmother: BROODMOTHER, tuskgrave: TUSKGRAVE, sump_mother: SUMP_MOTHER, ash_wyrm: ASH_WYRM, hydra: HYDRA,
};
