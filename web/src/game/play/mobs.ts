import { rng } from "../engine/rng";
import * as THREE from "three";
import { surface } from "../engine/surface";
import type { Decal, Shape } from "../engine/fx";
import {
  Poser, buildHuman, buildQuad, buildRockingHorse, characterMaterial, poseHorse, poseHuman, poseQuad, type HumanAction, type QuadAction, type Rig,
} from "../engine/rig";
import { ADV, ADV_ANIMS, ModelActor, loadModel, modelReady, type ModelTemplate } from "../engine/models";
import { lowTier, tierModelUrl } from "../engine/lowTier";
import { mergeSkinnedParts } from "../engine/partmerge";
import { MOB_LOOT } from "../content";
import { SILENT, type Env, type PlayerState } from "./env";
import type { ZoneId } from "../data/zones";
import { weaponModel } from "./weapons";
import { flatten, tint } from "../engine/kit";
import { selectDisposable, type DisposeLater } from "../engine/dispose";
import { poiseFor, poiseHit, poiseTick, type Poise } from "../systems/combat/poise";
import { reactDone, reactOffset, reactSide, type ReactSide } from "../systems/combat/react";
import { FLASH_TIME, flashLevel, matterOf, struckLook, type StruckLook } from "../systems/combat/struck";
import { StruckPaint } from "../engine/struckpaint";
import { ff } from "../../ui/flags";
import { CLEAVE_PIERCE, guardFactor } from "../systems/combat/axe";
import { shadeTint, wildlifeVariant } from "./wildlife";
import { GOB, GOB_MORE, groundActor, loadGobkit, gobkitReady } from "./gobkit";
import {
  approachDist, attackGate, canTransition, chaseIntent, flankSide, pickAttack, pickTarget, profileOf, retreatDecision, retreatTime, spacingPush, type Profile,
  backTurned, cooldownRate, firstStrikeDelay, moraleOnDeath, noticeRange, retreatHeading,
} from "./mobai";
import { StrikeMark } from "./strikemark";
import { addShove, drive, FALL_DECAY, heft, partFrom, reachOf, shove, SHOVE_DECAY, touch, travel, type Body, type Mark, type Reach } from "../systems/combat/body.ts";
import { ZONES } from "../data/zones";
import { HABITATS, PROFILES, WILD_LIMITS, cadence, isWild, type Species } from "../systems/wildlife/species";
import { bolt, danger, fight, isCalm, makeBrain, readWildSnap, settle, sightIn, think, wildSnap, type Brain, type Senses, type Threat } from "../systems/wildlife/brain";
import { place, respawnDelay, unseen, type Ground } from "../systems/wildlife/habitat";
import { HARVEST } from "../systems/wildlife/species";

/**
 * Enemies. Every attack has a tell (a pose, a ground shape and a sound), an active window,
 * and a recovery you can punish. Lethal tells are at least 0.4 s (architecture §combat).
 */

export type MobKind =
  | "wolf" | "goblin" | "redcap" | "soldier" | "mouse" | "horse" | "deer"
  | "bandit" | "deserter" | "hound" | "boar" | "blackwolf" | "kennel_hound" | "kennelmaster" | "warlord"
  | "drowned" | "croc" | "witch" | "black_guard" | "keep_knight" | "crypt_dead"
  | "skeleton" | "zombie" | "ghost" | "necromancer" | "undead_knight" | "standard_bearer" | "grave_confessor"
  | "rabbit"
  // NIGHT-01 creature overhaul: each has its own body, clips, behaviour and drops
  | "spider" | "spiderling" | "broodmother" | "warg" | "gravewolf" | "bear" | "bat" | "ooze" | "oozeling" | "skel_archer" | "wraith";

/**
 * NIGHT-01: the one thing that sets a kind apart from "walks up and swings".
 *  howl   - on noticing you it stops to howl: every hound-family foe within 20 m joins and runs hot for a while
 *  brood  - its Spawn attack lays spiderlings (at most four of its own alive at once)
 *  split  - dies into two smaller oozes
 *  flyer  - hangs in the air, keeps its distance and dives in
 *  blink  - fades out and comes back at your flank before it strikes
 *  volley - keeps its range and looses arrows at the spot you stand; steps back when you close
 *  web    - lies in wait, and spits web that pins you where you stand
 */
export type Trait = "howl" | "brood" | "split" | "flyer" | "blink" | "volley" | "web";

type Attack = {
  name: string;
  range: number;
  tell: number;
  active: number;
  recover: number;
  shape: Shape;
  size: number;
  width?: number;
  half?: number;
  dmg: number;
  lunge: number;
  knock: number;
  cooldown: number;
  tellPose: string;
  hitPose: string;
  ground?: boolean;
  /** centred on the spot the foe aimed at (locked early in the tell), not on the foe */
  target?: boolean;
  /** not used closer than this */
  min?: number;
  /** struck by touching the foe's body while it lunges (pounces, charges) */
  body?: boolean;
  /** tell colour on the ground */
  color?: number;
};

type Cfg = {
  hp: number;
  speed: number;
  run: number;
  aggro: number;
  leash: number;
  radius: number;
  height: number;
  attacks: Attack[];
  fireWeak: number;
  loot: [string, number, number][];
  flees?: boolean;
  strafe?: boolean;
  xp: string;
  /** hounds and wolves: a player who wears the Hound Bell (calm) is left be until they strike */
  family?: "hound";
  /** picks at random among the attacks in range instead of the first one listed */
  mix?: boolean;
  /** keeps about this far from its target (casters) */
  keep?: number;
  /** damage factor for blows from the front unless heavy or staggered (a shield) */
  front?: number;
  /** knockback taken, 1 = normal */
  mass?: number;
  /** stagger time factor (bigger foes reel for less) */
  reel?: number;
  /** heavy blows do not stagger it during these states */
  hyper?: "active" | "attack";
  /** fights bare-handed (pose) */
  unarmed?: boolean;
  /** holds its shield up while it walks */
  guard?: boolean;
  /** sound when it notices a player */
  cry?: "growl" | "shriek" | "wind" | "clack" | "bell" | "charge" | "chitter" | "howl" | "screech" | "gurgle" | "roar" | "wail";
  /** NIGHT-01: its special behaviour */
  trait?: Trait;
};

const QUADS: ReadonlySet<MobKind> = new Set<MobKind>([
  "wolf", "deer", "hound", "boar", "blackwolf", "kennel_hound", "croc",
  "spider", "spiderling", "broodmother", "warg", "gravewolf", "bear", "bat", "ooze", "oozeling",
]);

const A = (o: Partial<Attack> & Pick<Attack, "name" | "range" | "tell" | "dmg">): Attack => ({
  active: 0.25, recover: 0.6, shape: 1, size: 2.4, half: 0.6, lunge: 0, knock: 1.2, cooldown: 1.2, tellPose: "windup", hitPose: "light1", ...o,
});

export const MOBS: Record<MobKind, Cfg> = {
  wolf: {
    hp: 34, speed: 2.2, run: 6.2, aggro: 13, leash: 34, radius: 0.55, height: 1.1, fireWeak: 1.2, strafe: true, xp: "wolf", family: "hound",
    loot: MOB_LOOT.wolf,
    attacks: [
      A({ name: "pounce", range: 4.6, tell: 0.55, active: 0.38, recover: 0.75, shape: 2, size: 4.8, width: 0.8, dmg: 11, lunge: 11, knock: 1.6, cooldown: 2.2, tellPose: "crouch", hitPose: "pounce" }),
      A({ name: "bite", range: 1.7, tell: 0.42, active: 0.18, recover: 0.5, shape: 1, size: 2.0, half: 0.55, dmg: 8, lunge: 3, tellPose: "crouch", hitPose: "bite", cooldown: 1.0 }),
    ],
  },
  goblin: {
    hp: 30, speed: 2.4, run: 4.8, aggro: 12, leash: 30, radius: 0.45, height: 1.3, fireWeak: 1.25, xp: "goblin",
    loot: MOB_LOOT.goblin,
    attacks: [
      A({ name: "stab", range: 2.4, tell: 0.42, active: 0.2, recover: 0.6, shape: 2, size: 2.8, width: 0.7, dmg: 9, lunge: 6, tellPose: "windup", hitPose: "thrust" }),
      A({ name: "flurry", range: 1.8, tell: 0.5, active: 0.35, recover: 0.8, shape: 1, size: 2.1, half: 0.8, dmg: 7, lunge: 2, tellPose: "windup", hitPose: "light2", cooldown: 2 }),
    ],
  },
  redcap: {
    hp: 90, speed: 2.0, run: 3.8, aggro: 13, leash: 26, radius: 0.6, height: 1.7, fireWeak: 1.25, xp: "redcap",
    loot: MOB_LOOT.redcap,
    attacks: [
      A({ name: "slam", range: 3.0, tell: 0.85, active: 0.25, recover: 1.0, shape: 0, size: 2.4, dmg: 18, lunge: 2, knock: 2.4, tellPose: "charge", hitPose: "heavy", ground: true, cooldown: 2 }),
      A({ name: "sweep", range: 2.6, tell: 0.6, active: 0.25, recover: 0.8, shape: 1, size: 3.0, half: 1.1, dmg: 12, lunge: 1, tellPose: "windup", hitPose: "light1", cooldown: 1.6 }),
    ],
  },
  soldier: {
    hp: 30, speed: 1.9, run: 3.4, aggro: 14, leash: 40, radius: 0.45, height: 1.4, fireWeak: 1.5, xp: "soldier",
    loot: MOB_LOOT.soldier,
    attacks: [
      A({ name: "bayonet", range: 2.8, tell: 0.55, active: 0.22, recover: 0.9, shape: 2, size: 3.2, width: 0.6, dmg: 10, lunge: 7, tellPose: "windup", hitPose: "thrust" }),
    ],
  },
  mouse: {
    hp: 12, speed: 3, run: 6.8, aggro: 12, leash: 40, radius: 0.3, height: 0.4, fireWeak: 1.5, xp: "mouse",
    loot: MOB_LOOT.mouse,
    attacks: [A({ name: "nip", range: 1.3, tell: 0.4, active: 0.15, recover: 0.6, shape: 1, size: 1.4, half: 0.7, dmg: 5, lunge: 5, knock: 0.6, tellPose: "crouch", hitPose: "bite", cooldown: 0.9 })],
  },
  horse: {
    hp: 120, speed: 1.4, run: 2.0, aggro: 16, leash: 60, radius: 1.0, height: 2.2, fireWeak: 1.5, xp: "horse",
    loot: MOB_LOOT.horse,
    attacks: [
      A({ name: "charge", range: 14, tell: 1.0, active: 1.05, recover: 1.5, shape: 2, size: 13, width: 1.5, dmg: 18, lunge: 12.5, knock: 3, tellPose: "rock", hitPose: "charge", cooldown: 1.2 }),
      A({ name: "buck", range: 2.6, tell: 0.6, active: 0.25, recover: 0.9, shape: 0, size: 2.6, dmg: 12, lunge: 0, knock: 2.2, tellPose: "rock", hitPose: "rock", cooldown: 1.5 }),
    ],
  },
  deer: {
    hp: 20, speed: 1.4, run: 7.5, aggro: 12, leash: 60, radius: 0.5, height: 1.5, fireWeak: 1, flees: true, xp: "deer",
    loot: MOB_LOOT.deer,
    attacks: [],
  },
  rabbit: {
    hp: 6, speed: 1.6, run: 7.8, aggro: 10, leash: 40, radius: 0.25, height: 0.45, fireWeak: 1.5, flees: true, xp: "rabbit",
    loot: MOB_LOOT.rabbit,
    attacks: [],
  },

  // ---------------------------------------------------------------- the Kingdom (levels 4-7)
  bandit: {
    hp: 55, speed: 2.2, run: 4.6, aggro: 13, leash: 32, radius: 0.45, height: 1.8, fireWeak: 1.2, strafe: true, mix: true, cry: "shriek", xp: "bandit",
    loot: MOB_LOOT.bandit,
    attacks: [
      A({ name: "slash", range: 2.3, tell: 0.45, active: 0.22, recover: 0.6, shape: 1, size: 2.6, half: 0.75, dmg: 11, lunge: 2.5, tellPose: "windup", hitPose: "light1", cooldown: 1.3 }),
      A({ name: "lunge", range: 3.6, min: 1.6, tell: 0.55, active: 0.25, recover: 0.85, shape: 2, size: 3.6, width: 0.6, dmg: 13, lunge: 8, tellPose: "windup", hitPose: "thrust", cooldown: 1.8 }),
    ],
  },
  deserter: {
    hp: 110, speed: 1.9, run: 3.8, aggro: 14, leash: 34, radius: 0.5, height: 1.9, fireWeak: 1.1, mix: true, mass: 0.7, cry: "clack", xp: "deserter",
    loot: MOB_LOOT.deserter,
    attacks: [
      A({ name: "thrust", range: 3.4, tell: 0.6, active: 0.22, recover: 0.9, shape: 2, size: 3.6, width: 0.6, dmg: 13, lunge: 5, tellPose: "windup", hitPose: "thrust", cooldown: 1.5 }),
      A({ name: "overhand", range: 2.4, tell: 0.75, active: 0.25, recover: 1.0, shape: 1, size: 2.8, half: 0.6, dmg: 14, lunge: 2, knock: 2, tellPose: "charge", hitPose: "heavy", cooldown: 1.8 }),
    ],
  },
  hound: {
    hp: 50, speed: 2.4, run: 6.6, aggro: 14, leash: 36, radius: 0.5, height: 1.0, fireWeak: 1.2, strafe: true, family: "hound", cry: "growl", xp: "hound",
    loot: MOB_LOOT.hound,
    attacks: [
      A({ name: "pounce", range: 4.8, tell: 0.55, active: 0.38, recover: 0.75, shape: 2, size: 5.0, width: 0.8, dmg: 14, lunge: 11, knock: 1.6, cooldown: 2.2, tellPose: "crouch", hitPose: "pounce", body: true }),
      A({ name: "bite", range: 1.7, tell: 0.42, active: 0.18, recover: 0.5, shape: 1, size: 2.0, half: 0.55, dmg: 12, lunge: 3, tellPose: "crouch", hitPose: "bite", cooldown: 1.0 }),
    ],
  },
  boar: {
    hp: 70, speed: 1.8, run: 5.2, aggro: 11, leash: 30, radius: 0.6, height: 1.0, fireWeak: 1.2, mix: true, mass: 0.6, cry: "growl", xp: "boar",
    loot: MOB_LOOT.boar,
    attacks: [
      A({ name: "gore", range: 1.9, tell: 0.5, active: 0.2, recover: 0.7, shape: 1, size: 2.2, half: 0.6, dmg: 12, lunge: 3, knock: 1.8, tellPose: "crouch", hitPose: "bite", cooldown: 1.2 }),
      A({ name: "charge", range: 8, min: 3.5, tell: 0.8, active: 0.7, recover: 1.2, shape: 2, size: 8, width: 0.9, dmg: 14, lunge: 11, knock: 2.4, tellPose: "crouch", hitPose: "pounce", cooldown: 2.4, body: true }),
    ],
  },

  // ---------------------------------------------------------------- the hunting grounds and the kennels (7-10)
  blackwolf: {
    hp: 80, speed: 2.4, run: 6.8, aggro: 15, leash: 40, radius: 0.7, height: 1.4, fireWeak: 1.2, strafe: true, mix: true, family: "hound", mass: 0.8, cry: "growl", xp: "blackwolf",
    loot: MOB_LOOT.blackwolf,
    attacks: [
      A({ name: "pounce", range: 5.2, min: 2.4, tell: 0.55, active: 0.38, recover: 0.8, shape: 2, size: 5.4, width: 0.9, dmg: 17, lunge: 12, knock: 2, cooldown: 2.2, tellPose: "crouch", hitPose: "pounce", body: true }),
      A({ name: "bite", range: 1.9, tell: 0.42, active: 0.18, recover: 0.55, shape: 1, size: 2.2, half: 0.55, dmg: 15, lunge: 3, tellPose: "crouch", hitPose: "bite", cooldown: 1.0 }),
      A({ name: "rend", range: 2.2, tell: 0.6, active: 0.25, recover: 0.8, shape: 1, size: 2.6, half: 1.0, dmg: 18, lunge: 4, knock: 1.8, tellPose: "crouch", hitPose: "bite", cooldown: 1.6 }),
    ],
  },
  kennel_hound: {
    hp: 85, speed: 2.2, run: 6.4, aggro: 15, leash: 36, radius: 0.65, height: 1.3, fireWeak: 1.2, strafe: true, mix: true, family: "hound", mass: 0.8, cry: "growl", xp: "kennel_hound",
    loot: MOB_LOOT.kennel_hound,
    attacks: [
      A({ name: "pounce", range: 5.0, min: 2.2, tell: 0.55, active: 0.38, recover: 0.8, shape: 2, size: 5.2, width: 0.85, dmg: 17, lunge: 11.5, knock: 1.8, cooldown: 2.2, tellPose: "crouch", hitPose: "pounce", body: true }),
      A({ name: "bite", range: 1.9, tell: 0.45, active: 0.18, recover: 0.55, shape: 1, size: 2.2, half: 0.55, dmg: 16, lunge: 3, tellPose: "crouch", hitPose: "bite", cooldown: 1.0 }),
    ],
  },
  kennelmaster: {
    hp: 420, speed: 1.6, run: 3.0, aggro: 14, leash: 30, radius: 0.8, height: 2.3, fireWeak: 1.1, mix: true, mass: 0.3, reel: 0.5, hyper: "attack", cry: "growl", xp: "kennelmaster",
    loot: MOB_LOOT.kennelmaster,
    attacks: [
      A({ name: "whip", range: 4.2, tell: 0.75, active: 0.3, recover: 0.9, shape: 1, size: 4.8, half: 1.15, dmg: 18, lunge: 1, knock: 2, tellPose: "windup", hitPose: "light1", cooldown: 1.6 }),
      A({ name: "slam", range: 3.0, tell: 1.0, active: 0.3, recover: 1.3, shape: 0, size: 2.8, dmg: 22, lunge: 2, knock: 3, tellPose: "charge", hitPose: "heavy", ground: true, cooldown: 2.2 }),
    ],
  },

  warlord: {
    // Rare elite (WARLORD-01): the Meshy Ironclad Orc Warlord, standing with the
    // redcaps in the Giant Forest. Weaker than the Kennelmaster, far tougher than
    // a redcap — a fight to walk into on purpose, not a wall. Height 1.85 renders
    // ~2.2 m: the stock model is ~2.05 units tall (head joint at 1.99) and the
    // actor scales by height / 1.72.
    hp: 300, speed: 1.7, run: 3.2, aggro: 14, leash: 30, radius: 0.75, height: 1.85, fireWeak: 1.1, mix: true, mass: 0.4, reel: 0.6, hyper: "attack", cry: "growl", xp: "warlord",
    loot: MOB_LOOT.warlord,
    attacks: [
      A({ name: "chop", range: 3.2, tell: 0.7, active: 0.3, recover: 0.9, shape: 1, size: 4.2, half: 1.0, dmg: 20, lunge: 1, knock: 2, tellPose: "windup", hitPose: "light1", cooldown: 1.6 }),
      A({ name: "slam", range: 3.0, tell: 1.0, active: 0.3, recover: 1.3, shape: 0, size: 2.8, dmg: 26, lunge: 2, knock: 3, tellPose: "charge", hitPose: "heavy", ground: true, cooldown: 2.4 }),
    ],
  },

  // ---------------------------------------------------------------- the Mire (10-13)
  drowned: {
    hp: 120, speed: 0.9, run: 1.7, aggro: 11, leash: 26, radius: 0.5, height: 1.8, fireWeak: 0.8, mix: true, unarmed: true, mass: 0.8, cry: "bell", xp: "drowned",
    loot: MOB_LOOT.drowned,
    attacks: [
      A({ name: "grab", range: 2.4, tell: 0.7, active: 0.28, recover: 1.0, shape: 2, size: 2.8, width: 0.6, dmg: 20, lunge: 3.5, knock: 1.4, tellPose: "windup", hitPose: "thrust", cooldown: 1.6 }),
      A({ name: "slam", range: 2.2, tell: 0.95, active: 0.3, recover: 1.2, shape: 0, size: 2.2, dmg: 24, lunge: 1, knock: 2.4, tellPose: "charge", hitPose: "heavy", ground: true, cooldown: 2.0 }),
    ],
  },
  croc: {
    hp: 160, speed: 0.9, run: 2.4, aggro: 9, leash: 22, radius: 0.9, height: 0.7, fireWeak: 1, mix: true, mass: 0.4, cry: "growl", xp: "croc",
    loot: MOB_LOOT.croc,
    attacks: [
      A({ name: "bite", range: 2.8, tell: 0.95, active: 0.22, recover: 1.3, shape: 1, size: 3.2, half: 0.45, dmg: 24, lunge: 5, knock: 2.2, tellPose: "crouch", hitPose: "bite", cooldown: 1.8 }),
      A({ name: "tail", range: 2.6, tell: 0.7, active: 0.35, recover: 1.0, shape: 0, size: 2.6, dmg: 18, lunge: 0, knock: 2.6, tellPose: "crouch", hitPose: "tail", cooldown: 2.0 }),
    ],
  },
  witch: {
    hp: 140, speed: 1.6, run: 3.4, aggro: 15, leash: 30, radius: 0.45, height: 1.8, fireWeak: 1.3, mix: true, keep: 7, unarmed: true, cry: "shriek", xp: "witch",
    loot: MOB_LOOT.witch,
    attacks: [
      A({ name: "claw", range: 1.9, tell: 0.45, active: 0.2, recover: 0.6, shape: 1, size: 2.2, half: 0.7, dmg: 18, lunge: 2, tellPose: "windup", hitPose: "light2", cooldown: 1.2 }),
      A({ name: "hex", range: 11, min: 3, tell: 0.9, active: 0.3, recover: 0.9, shape: 0, size: 2.2, dmg: 22, lunge: 0, knock: 1.5, tellPose: "cast", hitPose: "cast", ground: true, target: true, color: 0x9a5ad8, cooldown: 2.6 }),
    ],
  },

  // ---------------------------------------------------------------- the Black Keep (13-16)
  black_guard: {
    hp: 170, speed: 1.7, run: 3.4, aggro: 14, leash: 32, radius: 0.55, height: 2.0, fireWeak: 1.1, mix: true, front: 0.5, guard: true, mass: 0.6, cry: "clack", xp: "black_guard",
    loot: MOB_LOOT.black_guard,
    attacks: [
      A({ name: "thrust", range: 3.0, tell: 0.55, active: 0.22, recover: 0.9, shape: 2, size: 3.2, width: 0.6, dmg: 24, lunge: 5, tellPose: "windup", hitPose: "thrust", cooldown: 1.5 }),
      A({ name: "bash", range: 1.9, tell: 0.5, active: 0.2, recover: 0.8, shape: 1, size: 2.1, half: 0.7, dmg: 22, lunge: 2.5, knock: 2.4, tellPose: "windup", hitPose: "light2", cooldown: 1.4 }),
      A({ name: "overhand", range: 2.5, tell: 0.8, active: 0.25, recover: 1.0, shape: 1, size: 2.9, half: 0.55, dmg: 28, lunge: 2, knock: 2.6, tellPose: "charge", hitPose: "heavy", cooldown: 2.0 }),
    ],
  },
  keep_knight: {
    hp: 260, speed: 1.5, run: 3.2, aggro: 14, leash: 32, radius: 0.65, height: 2.2, fireWeak: 1.1, mix: true, mass: 0.35, reel: 0.7, hyper: "active", cry: "clack", xp: "keep_knight",
    loot: MOB_LOOT.keep_knight,
    attacks: [
      A({ name: "cleave", range: 3.6, tell: 0.9, active: 0.3, recover: 1.2, shape: 2, size: 4.0, width: 0.8, dmg: 32, lunge: 4, knock: 3.2, tellPose: "charge", hitPose: "heavy", cooldown: 2.0 }),
      A({ name: "sweep", range: 3.2, tell: 0.75, active: 0.28, recover: 1.0, shape: 1, size: 3.6, half: 1.2, dmg: 26, lunge: 1.5, knock: 3, tellPose: "windup", hitPose: "light1", cooldown: 1.8 }),
    ],
  },
  crypt_dead: {
    hp: 130, speed: 1.5, run: 2.8, aggro: 13, leash: 30, radius: 0.45, height: 1.8, fireWeak: 1.4, mix: true, cry: "clack", xp: "crypt_dead",
    loot: MOB_LOOT.crypt_dead,
    attacks: [
      A({ name: "hack", range: 2.2, tell: 0.55, active: 0.22, recover: 0.7, shape: 1, size: 2.5, half: 0.7, dmg: 22, lunge: 2, tellPose: "windup", hitPose: "light1", cooldown: 1.3 }),
      A({ name: "lunge", range: 3.0, min: 1.4, tell: 0.65, active: 0.25, recover: 0.9, shape: 2, size: 3.2, width: 0.6, dmg: 24, lunge: 6, tellPose: "windup", hitPose: "thrust", cooldown: 1.7 }),
    ],
  },
  // ---------------------------------------------------------------- the Undead Wasteland (16-20)
  skeleton: {
    hp: 150, speed: 1.8, run: 3.6, aggro: 14, leash: 32, radius: 0.42, height: 1.8, fireWeak: 1.3, mix: true, mass: 0.9, cry: "clack", xp: "skeleton",
    loot: MOB_LOOT.skeleton,
    attacks: [
      A({ name: "slash", range: 2.3, tell: 0.5, active: 0.22, recover: 0.7, shape: 1, size: 2.6, half: 0.75, dmg: 26, lunge: 2.5, tellPose: "windup", hitPose: "light1", cooldown: 1.2 }),
      A({ name: "thrust", range: 3.0, min: 1.4, tell: 0.6, active: 0.22, recover: 0.8, shape: 2, size: 3.4, width: 0.6, dmg: 28, lunge: 6, tellPose: "windup", hitPose: "thrust", cooldown: 1.6 }),
    ],
  },
  zombie: {
    hp: 210, speed: 0.8, run: 1.8, aggro: 11, leash: 26, radius: 0.5, height: 1.8, fireWeak: 1.6, mix: true, unarmed: true, mass: 0.7, cry: "bell", xp: "zombie",
    loot: MOB_LOOT.zombie,
    attacks: [
      A({ name: "grab", range: 2.4, tell: 0.75, active: 0.3, recover: 1.0, shape: 2, size: 2.8, width: 0.7, dmg: 30, lunge: 3.5, knock: 1.4, tellPose: "windup", hitPose: "thrust", cooldown: 1.6 }),
      A({ name: "slam", range: 2.2, tell: 1.0, active: 0.3, recover: 1.2, shape: 0, size: 2.4, dmg: 34, lunge: 1, knock: 2.4, tellPose: "charge", hitPose: "heavy", ground: true, cooldown: 2.0 }),
    ],
  },
  ghost: {
    hp: 130, speed: 2.0, run: 4.2, aggro: 16, leash: 34, radius: 0.45, height: 1.9, fireWeak: 1.5, mix: true, keep: 6, unarmed: true, mass: 1.4, cry: "wind", xp: "ghost",
    loot: MOB_LOOT.ghost,
    attacks: [
      A({ name: "chill", range: 2.0, tell: 0.45, active: 0.2, recover: 0.6, shape: 1, size: 2.3, half: 0.8, dmg: 24, lunge: 3, tellPose: "windup", hitPose: "light2", cooldown: 1.2 }),
      A({ name: "wail", range: 10, min: 3, tell: 0.9, active: 0.3, recover: 0.9, shape: 0, size: 2.4, dmg: 30, lunge: 0, knock: 1.6, tellPose: "cast", hitPose: "cast", ground: true, target: true, color: 0x8ad8c8, cooldown: 2.4 }),
    ],
  },
  necromancer: {
    hp: 260, speed: 1.5, run: 3.2, aggro: 16, leash: 30, radius: 0.45, height: 1.85, fireWeak: 1.3, mix: true, keep: 8, unarmed: true, cry: "shriek", xp: "necromancer",
    loot: MOB_LOOT.necromancer,
    attacks: [
      A({ name: "claw", range: 1.9, tell: 0.45, active: 0.2, recover: 0.6, shape: 1, size: 2.2, half: 0.7, dmg: 26, lunge: 2, tellPose: "windup", hitPose: "light2", cooldown: 1.2 }),
      A({ name: "soulfire", range: 12, min: 3, tell: 0.85, active: 0.3, recover: 0.8, shape: 0, size: 2.8, dmg: 36, lunge: 0, knock: 1.8, tellPose: "cast", hitPose: "cast", ground: true, target: true, color: 0x6aff9a, cooldown: 2.2 }),
    ],
  },
  undead_knight: {
    hp: 380, speed: 1.4, run: 3.0, aggro: 14, leash: 32, radius: 0.65, height: 2.2, fireWeak: 1.2, mix: true, mass: 0.35, reel: 0.7, hyper: "active", front: 0.6, guard: true, cry: "clack", xp: "undead_knight",
    loot: MOB_LOOT.undead_knight,
    attacks: [
      A({ name: "cleave", range: 3.6, tell: 0.9, active: 0.3, recover: 1.2, shape: 2, size: 4.0, width: 0.8, dmg: 42, lunge: 4, knock: 3.2, tellPose: "charge", hitPose: "heavy", cooldown: 2.0 }),
      A({ name: "sweep", range: 3.2, tell: 0.75, active: 0.28, recover: 1.0, shape: 1, size: 3.6, half: 1.2, dmg: 34, lunge: 1.5, knock: 3, tellPose: "windup", hitPose: "light1", cooldown: 1.8 }),
    ],
  },
  standard_bearer: {
    hp: 900, speed: 1.4, run: 3.0, aggro: 15, leash: 30, radius: 0.75, height: 2.5, fireWeak: 1.1, mix: true, mass: 0.25, reel: 0.5, hyper: "attack", cry: "charge", xp: "standard_bearer",
    loot: MOB_LOOT.standard_bearer,
    attacks: [
      A({ name: "plant", range: 3.4, tell: 1.1, active: 0.3, recover: 1.3, shape: 0, size: 4.2, dmg: 48, lunge: 1, knock: 3.6, tellPose: "charge", hitPose: "heavy", ground: true, cooldown: 2.4 }),
      A({ name: "pike", range: 4.6, min: 1.6, tell: 0.8, active: 0.3, recover: 1.0, shape: 2, size: 5.0, width: 0.8, dmg: 40, lunge: 5, knock: 2.8, tellPose: "windup", hitPose: "thrust", cooldown: 1.8 }),
    ],
  },
  grave_confessor: {
    hp: 1100, speed: 1.3, run: 2.8, aggro: 18, leash: 28, radius: 0.6, height: 2.3, fireWeak: 1.2, mix: true, keep: 6, mass: 0.3, reel: 0.6, hyper: "attack", unarmed: true, cry: "bell", xp: "grave_confessor",
    loot: MOB_LOOT.grave_confessor,
    attacks: [
      A({ name: "censer", range: 3.0, tell: 0.7, active: 0.3, recover: 0.9, shape: 1, size: 3.4, half: 1.3, dmg: 38, lunge: 2, knock: 2.6, tellPose: "windup", hitPose: "light1", cooldown: 1.6 }),
      A({ name: "absolution", range: 13, min: 3, tell: 1.0, active: 0.35, recover: 1.0, shape: 0, size: 3.6, dmg: 46, lunge: 0, knock: 2.2, tellPose: "cast", hitPose: "cast", ground: true, target: true, color: 0xd8f0ff, cooldown: 2.6 }),
    ],
  },
  // ---------------------------------------------------------------- NIGHT-01 creatures
  spider: {
    hp: 70, speed: 2.6, run: 6.4, aggro: 11, leash: 26, radius: 0.7, height: 0.9, fireWeak: 1.6, mix: true, mass: 0.8, cry: "chitter", xp: "spider", trait: "web",
    loot: MOB_LOOT.spider,
    attacks: [
      A({ name: "bite", range: 2.2, tell: 0.45, active: 0.2, recover: 0.6, shape: 1, size: 2.4, half: 0.6, dmg: 12, lunge: 4, tellPose: "crouch", hitPose: "bite", cooldown: 1.1 }),
      A({ name: "strike", range: 4.2, tell: 0.6, active: 0.3, recover: 0.9, shape: 2, size: 4.4, width: 1.0, dmg: 15, lunge: 9, tellPose: "crouch", hitPose: "pounce", cooldown: 2.4, body: true }),
      A({ name: "web", range: 10, min: 4, tell: 0.7, active: 0.25, recover: 0.8, shape: 0, size: 1.8, dmg: 6, lunge: 0, knock: 0.2, tellPose: "cast", hitPose: "cast", ground: true, target: true, cooldown: 4.5, color: 0xd8d8e8 }),
    ],
  },
  spiderling: {
    hp: 16, speed: 3.0, run: 6.8, aggro: 14, leash: 30, radius: 0.35, height: 0.4, fireWeak: 2, mass: 1.6, cry: "chitter", xp: "spiderling", strafe: true,
    loot: MOB_LOOT.spiderling,
    attacks: [A({ name: "nip", range: 1.4, tell: 0.4, active: 0.15, recover: 0.45, shape: 1, size: 1.6, half: 0.6, dmg: 4, lunge: 3, tellPose: "crouch", hitPose: "bite", cooldown: 0.9 })],
  },
  broodmother: {
    hp: 520, speed: 1.6, run: 3.6, aggro: 14, leash: 24, radius: 1.5, height: 1.55, fireWeak: 1.5, mix: true, mass: 0.3, reel: 0.5, hyper: "attack", cry: "chitter", xp: "broodmother", trait: "brood",
    loot: MOB_LOOT.broodmother,
    attacks: [
      A({ name: "bite", range: 3.2, tell: 0.7, active: 0.25, recover: 0.9, shape: 1, size: 3.4, half: 0.8, dmg: 22, lunge: 3, knock: 2, tellPose: "crouch", hitPose: "bite", cooldown: 1.6 }),
      A({ name: "spawn", range: 14, min: 3, tell: 1.1, active: 0.4, recover: 1.2, shape: 0, size: 2.2, dmg: 0, lunge: 0, knock: 0, tellPose: "spawn", hitPose: "spawn", cooldown: 9, color: 0x9ad070 }),
    ],
  },
  warg: {
    hp: 140, speed: 2.4, run: 7.0, aggro: 16, leash: 40, radius: 0.75, height: 1.35, fireWeak: 1.2, strafe: true, mix: true, family: "hound", mass: 0.7, cry: "howl", xp: "warg", trait: "howl",
    loot: MOB_LOOT.warg,
    attacks: [
      A({ name: "lunge", range: 5.0, tell: 0.6, active: 0.38, recover: 0.8, shape: 2, size: 5.2, width: 0.9, dmg: 18, lunge: 12, knock: 2, cooldown: 2.4, tellPose: "crouch", hitPose: "pounce", body: true }),
      A({ name: "bite", range: 1.9, tell: 0.45, active: 0.2, recover: 0.55, shape: 1, size: 2.2, half: 0.6, dmg: 13, lunge: 3, tellPose: "crouch", hitPose: "bite", cooldown: 1.1 }),
    ],
  },
  gravewolf: {
    hp: 90, speed: 2.0, run: 6.0, aggro: 15, leash: 36, radius: 0.6, height: 1.05, fireWeak: 1.8, strafe: true, family: "hound", mass: 0.9, cry: "howl", xp: "gravewolf",
    loot: MOB_LOOT.gravewolf,
    attacks: [
      A({ name: "bite", range: 1.9, tell: 0.42, active: 0.2, recover: 0.5, shape: 1, size: 2.1, half: 0.6, dmg: 11, lunge: 3, tellPose: "crouch", hitPose: "bite", cooldown: 0.9 }),
      A({ name: "lunge", range: 4.4, tell: 0.55, active: 0.35, recover: 0.7, shape: 2, size: 4.6, width: 0.8, dmg: 13, lunge: 10, cooldown: 2.0, tellPose: "crouch", hitPose: "pounce", body: true }),
    ],
  },
  bear: {
    hp: 300, speed: 1.6, run: 5.0, aggro: 9, leash: 20, radius: 0.95, height: 1.55, fireWeak: 1.1, mix: true, mass: 0.3, reel: 0.55, hyper: "attack", cry: "roar", xp: "bear",
    loot: MOB_LOOT.bear,
    attacks: [
      A({ name: "swipe", range: 2.6, tell: 0.6, active: 0.25, recover: 0.8, shape: 1, size: 3.0, half: 1.0, dmg: 20, lunge: 2, knock: 2.2, tellPose: "windup", hitPose: "swipe", cooldown: 1.5 }),
      A({ name: "slam", range: 3.0, tell: 1.05, active: 0.25, recover: 1.3, shape: 0, size: 3.4, dmg: 32, lunge: 1.5, knock: 3.2, tellPose: "rear", hitPose: "slam", ground: true, cooldown: 3.2 }),
      A({ name: "charge", range: 9, min: 4.5, tell: 0.75, active: 0.5, recover: 1.1, shape: 2, size: 8.5, width: 1.4, dmg: 24, lunge: 16, knock: 3, tellPose: "roar", hitPose: "charge", cooldown: 5, body: true }),
    ],
  },
  bat: {
    hp: 28, speed: 3.2, run: 7.5, aggro: 16, leash: 34, radius: 0.5, height: 1.95, fireWeak: 1.6, mass: 1.8, keep: 5, cry: "screech", xp: "bat", trait: "flyer",
    loot: MOB_LOOT.bat,
    attacks: [A({ name: "dive", range: 6.5, min: 2, tell: 0.5, active: 0.35, recover: 0.6, shape: 2, size: 6.6, width: 0.9, dmg: 8, lunge: 13, knock: 0.8, tellPose: "crouch", hitPose: "dive", cooldown: 2.2, body: true })],
  },
  ooze: {
    hp: 130, speed: 0.9, run: 1.7, aggro: 10, leash: 22, radius: 0.9, height: 1.2, fireWeak: 2.2, mix: true, unarmed: true, mass: 0.6, cry: "gurgle", xp: "ooze", trait: "split",
    loot: MOB_LOOT.ooze,
    attacks: [
      A({ name: "lash", range: 2.8, tell: 0.6, active: 0.25, recover: 0.8, shape: 1, size: 3.0, half: 0.9, dmg: 14, lunge: 1, tellPose: "windup", hitPose: "lash", cooldown: 1.6 }),
      A({ name: "spit", range: 9, min: 3.5, tell: 0.8, active: 0.3, recover: 0.9, shape: 0, size: 2.0, dmg: 12, lunge: 0, knock: 0.5, tellPose: "cast", hitPose: "spit", ground: true, target: true, cooldown: 3.5, color: 0x9ad070 }),
    ],
  },
  oozeling: {
    hp: 34, speed: 1.4, run: 2.6, aggro: 12, leash: 24, radius: 0.5, height: 0.6, fireWeak: 2.2, unarmed: true, mass: 1.4, cry: "gurgle", xp: "oozeling",
    loot: MOB_LOOT.oozeling,
    attacks: [A({ name: "lash", range: 1.8, tell: 0.5, active: 0.2, recover: 0.6, shape: 1, size: 2.0, half: 0.8, dmg: 6, lunge: 1, tellPose: "windup", hitPose: "lash", cooldown: 1.3 })],
  },
  skel_archer: {
    hp: 80, speed: 1.8, run: 3.8, aggro: 18, leash: 34, radius: 0.42, height: 1.8, fireWeak: 1.3, mix: true, mass: 1.0, keep: 11, cry: "clack", xp: "skel_archer", trait: "volley",
    loot: MOB_LOOT.skel_archer,
    attacks: [
      A({ name: "arrow", range: 17, min: 4, tell: 0.75, active: 0.2, recover: 0.7, shape: 0, size: 1.3, dmg: 13, lunge: 0, knock: 0.6, tellPose: "cast", hitPose: "cast", ground: true, target: true, cooldown: 2.2, color: 0xffe0a0 }),
      A({ name: "bash", range: 1.8, tell: 0.45, active: 0.2, recover: 0.6, shape: 1, size: 2.0, half: 0.6, dmg: 8, lunge: 1, knock: 1.6, cooldown: 1.4 }),
    ],
  },
  wraith: {
    hp: 160, speed: 2.2, run: 4.6, aggro: 17, leash: 36, radius: 0.45, height: 1.95, fireWeak: 1.7, mix: true, unarmed: true, mass: 1.4, cry: "wail", xp: "wraith", trait: "blink",
    loot: MOB_LOOT.wraith,
    attacks: [
      A({ name: "rake", range: 2.4, tell: 0.5, active: 0.25, recover: 0.7, shape: 1, size: 2.8, half: 1.1, dmg: 16, lunge: 3, tellPose: "windup", hitPose: "light2", cooldown: 1.4 }),
      A({ name: "dread", range: 3.4, tell: 0.9, active: 0.3, recover: 1.0, shape: 0, size: 3.6, dmg: 20, lunge: 0, knock: 1.8, tellPose: "cast", hitPose: "cast", ground: true, cooldown: 4, color: 0x9fb8ff }),
    ],
  },
};

/** A procedural body with no skeleton (the mouse, the rabbit), wrapped as a rig. */
function critterRig(g: THREE.Group, height: number): Rig {
  g.traverse((o) => ((o as THREE.Mesh).castShadow = true));
  const holder = new THREE.Group();
  holder.add(g);
  return { group: holder, mesh: null as unknown as THREE.SkinnedMesh, bones: {}, rest: {}, sockets: {}, height };
}

/** A wild rabbit: brown back, pale belly, long ears that stand up when it listens and lie flat when it hides. */
function rabbitBody(): THREE.Group {
  const v = 0.9 + rng() * 0.2;
  const fur = surface({ color: new THREE.Color(0x8a7258).multiplyScalar(v) });
  const pale = surface({ color: 0xd8ccb8 });
  const pink = surface({ color: 0xc89a8a });
  const dark = surface({ color: 0x1a1410 });
  const g = new THREE.Group();
  g.name = "rabbit";
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), fur);
  body.scale.set(0.95, 0.9, 1.35);
  body.position.set(0, 0.17, -0.03);
  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), pale);
  belly.scale.set(0.9, 0.7, 1.2);
  belly.position.set(0, 0.12, 0.0);
  const head = new THREE.Group();
  head.name = "head";
  head.position.set(0, 0.27, 0.16);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), fur);
  skull.scale.set(0.95, 0.95, 1.15);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.02, 6, 4), pink);
  nose.position.set(0, -0.01, 0.095);
  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.016, 6, 4), dark);
  eyeL.position.set(0.05, 0.025, 0.055);
  const eyeR = eyeL.clone();
  eyeR.position.x = -0.05;
  head.add(skull, nose, eyeL, eyeR);
  for (const sx of [1, -1]) {
    const ear = new THREE.Group();
    ear.name = sx > 0 ? "earL" : "earR";
    ear.position.set(0.035 * sx, 0.06, -0.02);
    const outer = new THREE.Mesh(new THREE.CapsuleGeometry(0.022, 0.13, 3, 6), fur);
    outer.scale.set(1, 1, 0.55);
    outer.position.y = 0.085;
    const inner = new THREE.Mesh(new THREE.CapsuleGeometry(0.013, 0.1, 3, 6), pink);
    inner.scale.set(1, 1, 0.4);
    inner.position.set(0, 0.085, 0.008);
    ear.add(outer, inner);
    head.add(ear);
  }
  const tail = new THREE.Mesh(new THREE.SphereGeometry(0.045, 6, 5), pale);
  tail.position.set(0, 0.2, -0.24);
  const legs: THREE.Mesh[] = [];
  for (const sx of [1, -1]) {
    const hind = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 5), fur);
    hind.scale.set(0.7, 0.8, 1.5);
    hind.position.set(0.09 * sx, 0.06, -0.1);
    const fore = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.02, 0.12, 5), fur);
    fore.position.set(0.05 * sx, 0.06, 0.1);
    legs.push(hind, fore);
  }
  g.add(body, belly, head, tail, ...legs);
  return g;
}

function makeRig(kind: MobKind, seed: number): { rig: Rig; mat: THREE.MeshStandardMaterial; mouse?: THREE.Group; rabbit?: boolean } {
  const mat = characterMaterial.clone() as THREE.MeshStandardMaterial;
  let rig: Rig;
  // Asset Upgrade 4: wildlife are seeded individuals — the wolf/deer coat shade and the deer's
  // antlers come from the mob id, so the same world always shows the same animals. Visuals
  // only: no stat, spawn or collision change.
  const variant = wildlifeVariant(kind, seed);
  if (kind === "wolf") rig = buildQuad({ kind: "wolf", fur: 0x55504a, belly: 0x9a9080, size: 1.25 * variant.size });
  else if (kind === "deer") rig = buildQuad({ kind: "deer", fur: 0x8a6a48, belly: 0xd8c8b0, antlers: variant.antlers, size: variant.size });
  else if (kind === "horse") rig = buildRockingHorse();
  else if (kind === "goblin")
    rig = buildHuman({ skin: 0x7a8456, hair: 0x2a2018, hairStyle: "bald", shirt: 0x5a4a3a, coat: 0x7a6650, trousers: 0x3e3428, boots: 0x2a2420, ears: "goblin", headScale: 1.4, height: 1.3, frame: 0.85 });
  else if (kind === "redcap")
    rig = buildHuman({ skin: 0x6e7a4e, hair: 0x2a2018, hairStyle: "bald", shirt: 0x4a3a30, coat: 0x5a4636, trousers: 0x3a3024, boots: 0x2a2420, ears: "goblin", headScale: 1.3, height: 1.85, frame: 1.25, hat: "redcap", belt: 0x2a1a10 });
  else if (kind === "soldier")
    rig = buildHuman({ skin: 0xe4d7c3, hair: 0x1c1916, hairStyle: "bald", shirt: 0xe4d7c3, coat: 0x8e2f2f, trousers: 0x2a2c3a, boots: 0x1c1916, face: "toy", hat: "bearskin", height: 1.35, frame: 0.95, belt: 0xe4d7c3 });
  else if (kind === "rabbit") return { rig: critterRig(rabbitBody(), 0.45), mat, mouse: undefined, rabbit: true };
  else if (kind !== "mouse") rig = buildNew(kind);
  else {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), surface({ color: 0x8a8580 }));
    body.scale.set(0.9, 0.75, 1.4);
    body.position.y = 0.2;
    const head = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.3, 8), surface({ color: 0x9a948e }));
    head.rotation.x = Math.PI / 2;
    head.position.set(0, 0.22, 0.38);
    const ear = new THREE.Mesh(new THREE.CircleGeometry(0.08, 10), surface({ color: 0xc8a8a0, side: THREE.DoubleSide }));
    ear.position.set(0.1, 0.38, 0.26);
    const ear2 = ear.clone();
    ear2.position.x = -0.1;
    const key = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.025, 5, 10), surface({ color: 0xd8a850, roughness: 0.4, metalness: 0.9 }));
    key.position.set(0, 0.42, -0.1);
    key.name = "key";
    const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.015, 0.5, 4), surface({ color: 0xc8a8a0 }));
    tail.rotation.x = Math.PI / 2 + 0.4;
    tail.position.set(0, 0.15, -0.5);
    g.add(body, head, ear, ear2, key, tail);
    g.traverse((o) => ((o as THREE.Mesh).castShadow = true));
    const holder = new THREE.Group();
    holder.add(g);
    return { rig: { group: holder, mesh: null as unknown as THREE.SkinnedMesh, bones: {}, rest: {}, sockets: {}, height: 0.4 }, mat, mouse: g };
  }
  rig.mesh.material = mat;
  if (kind === "goblin") rig.sockets.gripR.add(weaponModel(rng() < 0.5 ? "club" : "spear"));
  if (kind === "redcap") rig.sockets.gripR.add(weaponModel("bigclub"));
  if (kind === "soldier") {
    rig.sockets.gripR.add(weaponModel("musket"));
    const key = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.03, 5, 10), surface({ color: 0xd8a850, roughness: 0.34, metalness: 0.9 }));
    key.position.z = -0.08;
    key.name = "key";
    rig.sockets.back.add(key);
  }
  dress(kind, rig, mat);
  return { rig, mat };
}

// ------------------------------------------------------------------ new foes: bodies and gear

const pick = <T,>(a: T[]) => a[Math.floor(rng() * a.length)];
const shade = (c: number, k: number) => new THREE.Color(c).multiplyScalar(k).getHex();

/** Bodies of the foes beyond Hearthfen. */
function buildNew(kind: MobKind): Rig {
  const v = 0.9 + rng() * 0.2;
  switch (kind) {
    case "bandit":
      return buildHuman({
        skin: pick([0xd9b48f, 0xc49a74, 0xa87a58]), hair: pick([0x3e3a2c, 0x4a3e30, 0x34302a]), hairStyle: "hood",
        shirt: 0x6a5a44, coat: shade(0x5e4630, v), trousers: 0x3a3428, boots: 0x2a2218, belt: 0x241a12,
        armour: { chest: "leather", hands: "leather" }, height: 1.75 + rng() * 0.1, frame: 0.95,
      });
    case "deserter":
      return buildHuman({
        skin: pick([0xd9b48f, 0xc8a080, 0xb88c68]), hair: 0x3a3026, hairStyle: "short", beard: rng() < 0.6,
        shirt: 0x5a564e, coat: 0x3a4556, trousers: 0x3a3a3a, boots: 0x2a2420, belt: 0x2a1e14,
        armour: { head: "iron", chest: "iron", legs: "iron" }, height: 1.85, frame: 1.05,
      });
    case "hound": {
      const r = buildQuad({ kind: "dog", fur: shade(0x3a2a20, v), belly: 0x6a5038, size: 1.05 });
      r.group.scale.set(0.95, 1.05, 1.12);
      return r;
    }
    case "boar": {
      const r = buildQuad({ kind: "dog", fur: shade(0x4a3a2e, v), belly: 0x5e4c3c, size: 1 });
      r.group.scale.set(1.3, 0.85, 1.05);
      return r;
    }
    case "blackwolf":
      return buildQuad({ kind: "wolf", fur: 0x26242a, belly: 0x46424c, size: 1.55 });
    case "kennel_hound": {
      const r = buildQuad({ kind: "dog", fur: 0x18161a, belly: 0x2e2a28, size: 1.3, collar: 0x5a3a24 });
      r.group.scale.set(1.35, 1.3, 1.4);
      return r;
    }
    case "kennelmaster":
      return buildHuman({
        skin: 0xc8a080, hair: 0x2a2018, hairStyle: "bald", beard: true, shirt: 0x5a4a3a, coat: 0x3a2a20, trousers: 0x2e2620, boots: 0x1e1814,
        belt: 0x1a120c, apron: 0x4a3020, armour: { chest: "hound", hands: "leather" }, height: 2.15, frame: 1.35,
      });
    case "drowned":
      return buildHuman({
        skin: shade(0x6f7f68, v), hair: 0x26301f, hairStyle: "long", shirt: 0x4a5442, coat: 0x34402f, coatLong: true,
        trousers: 0x2e3628, boots: 0x222820, belt: 0x1e2418, height: 1.8, frame: 0.95,
        face: "dead", eyeGlow: 0xa8e8d8,
      });
    case "croc": {
      const r = buildQuad({ kind: "wolf", fur: 0x4a5640, belly: 0x8a8a68, size: 1 });
      r.group.scale.set(1.35, 0.5, 1.8);
      return r;
    }
    case "witch":
      return buildHuman({
        skin: 0xd8d2c8, hair: 0x241f26, hairStyle: "hood", shirt: 0x3a3040, coat: 0x221d24, coatLong: true,
        trousers: 0x221d24, boots: 0x161216, belt: 0x3a2a30, height: 1.75, frame: 0.88,
      });
    case "black_guard":
      return buildHuman({
        skin: 0xb89a80, hair: 0x18181c, hairStyle: "short", shirt: 0x202024, coat: 0x1c1c22, trousers: 0x18181c, boots: 0x101012, belt: 0x2a2018,
        armour: { head: "bk", chest: "bk", hands: "bk", legs: "bk", feet: "bk" }, height: 1.95, frame: 1.12,
      });
    case "keep_knight":
      return buildHuman({
        skin: 0xb89a80, hair: 0x18181c, hairStyle: "short", shirt: 0x202024, coat: 0x18181c, trousers: 0x141418, boots: 0x101012, belt: 0x3a2a18,
        cape: 0x2a1618, armour: { head: "bk", chest: "bk", hands: "bk", legs: "bk", feet: "bk" }, height: 2.15, frame: 1.25,
      });
    case "skeleton":
    case "undead_knight":
    case "standard_bearer":
      return buildHuman({
        skin: shade(0xe0d8c0, v), hair: 0x2a2620, hairStyle: "bald", shirt: 0x3a352c, coat: kind === "skeleton" ? 0x2e2a24 : 0x22242a, trousers: 0x2e2a24, boots: 0xd8d0b8,
        belt: 0x2a241c, cape: kind === "skeleton" ? undefined : 0x3a3a46,
        armour: kind === "skeleton" ? { head: "iron" } : { head: "bk", chest: "bk", hands: "bk", legs: "bk", feet: "bk" },
        height: kind === "standard_bearer" ? 2.45 : kind === "undead_knight" ? 2.15 : 1.8, frame: kind === "skeleton" ? 0.72 : 1.1,
        face: "skull", eyeGlow: kind === "skeleton" ? 0x7dffd0 : 0xff7a50,
      });
    case "zombie":
      return buildHuman({
        skin: shade(0x8a9478, v), hair: 0x2a2a22, hairStyle: pick(["long", "bald", "short"]), shirt: 0x5a5444, coat: 0x3e3a30,
        trousers: 0x3a362c, boots: 0x262420, belt: 0x22201a, height: 1.75 + rng() * 0.12, frame: 1.0,
        face: "dead", eyeGlow: 0xd8f0a0,
      });
    case "ghost":
      return buildHuman({
        skin: 0xc8f0e8, hair: 0xd0f0e8, hairStyle: "long", shirt: 0xa8d8d0, coat: 0x88c0b8, coatLong: true,
        trousers: 0x88c0b8, boots: 0x88c0b8, belt: 0x6aa8a0, height: 1.9, frame: 0.85,
        face: "dead", eyeGlow: 0xffffff,
      });
    case "necromancer":
    case "grave_confessor":
      return buildHuman({
        skin: 0xd8d0c4, hair: 0x101010, hairStyle: "hood", shirt: 0x1e2a22, coat: kind === "necromancer" ? 0x18221c : 0xd8d4c8, coatLong: true,
        trousers: 0x141a16, boots: 0x101210, belt: 0x6aff9a, height: kind === "grave_confessor" ? 2.3 : 1.85, frame: kind === "grave_confessor" ? 1.15 : 0.88,
        face: "dead", eyeGlow: 0x6aff9a,
      });
    // NIGHT-01: stand-in bodies while the creature's model streams in (or if it fails)
    case "spider":
    case "spiderling":
    case "broodmother": {
      const r = buildQuad({ kind: "wolf", fur: 0x2a2420, belly: 0x5a3a2a, size: 1 });
      const k = kind === "broodmother" ? 2.2 : kind === "spider" ? 1 : 0.45;
      r.group.scale.set(1.6 * k, 0.55 * k, 1.1 * k);
      return r;
    }
    case "warg":
    case "gravewolf": {
      const r = buildQuad({ kind: "wolf", fur: kind === "warg" ? 0x3a3430 : 0x6a7060, belly: kind === "warg" ? 0x6a6058 : 0x9aa088, size: kind === "warg" ? 1.5 : 1.15 });
      return r;
    }
    case "bear": {
      const r = buildQuad({ kind: "dog", fur: 0x4a3626, belly: 0x6a5038, size: 1.5 });
      r.group.scale.set(1.3, 1.1, 1.1);
      return r;
    }
    case "bat": {
      const r = buildQuad({ kind: "dog", fur: 0x2a2026, belly: 0x4a3a40, size: 0.5 });
      r.group.position.y = 1.4;
      return r;
    }
    case "ooze":
    case "oozeling": {
      const r = buildQuad({ kind: "dog", fur: 0x5a8a40, belly: 0x8ab060, size: kind === "ooze" ? 1.2 : 0.6 });
      r.group.scale.set(1.4, 0.6, 1.4);
      return r;
    }
    case "skel_archer":
      return buildHuman({
        skin: shade(0xe0d8c0, v), hair: 0x2a2620, hairStyle: "hood", shirt: 0x3a352c, coat: 0x2a2a22, trousers: 0x2e2a24, boots: 0xd8d0b8,
        belt: 0x2a241c, height: 1.8, frame: 0.7, face: "skull", eyeGlow: 0xffd070,
      });
    case "wraith":
      return buildHuman({
        skin: 0x9fb0d8, hair: 0x0a0c14, hairStyle: "hood", shirt: 0x1a1e2a, coat: 0x10131c, coatLong: true,
        trousers: 0x10131c, boots: 0x10131c, belt: 0x2a3040, height: 1.95, frame: 0.8, face: "dead", eyeGlow: 0x9fd0ff,
      });
    default:
      // crypt_dead
      return buildHuman({
        skin: shade(0xd8d2bc, v), hair: 0x3a3530, hairStyle: "bald", shirt: 0x5a5444, coat: 0x4a443a, trousers: 0x46403a, boots: 0xc8c0a8,
        belt: 0x2a241c, height: 1.8, frame: 0.78,
        face: "skull", eyeGlow: 0x9adfff,
      });
  }
}

type Part = [THREE.BufferGeometry, number];
const ZM = new THREE.MeshBasicMaterial();
const xf = (g: THREE.BufferGeometry, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => {
  if (rx || ry || rz) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)));
  return g.translate(x, y, z);
};
const B = (w: number, h: number, d: number, x: number, y: number, z: number, c: number, rx = 0, ry = 0, rz = 0): Part => [xf(new THREE.BoxGeometry(w, h, d), x, y, z, rx, ry, rz), c];
const C = (r0: number, r1: number, h: number, x: number, y: number, z: number, c: number, rx = 0, ry = 0, rz = 0, seg = 8): Part => [
  xf(new THREE.CylinderGeometry(r1, r0, h, seg), x, y, z, rx, ry, rz), c,
];
const K = (r: number, h: number, x: number, y: number, z: number, c: number, rx = 0, ry = 0, rz = 0, seg = 5): Part => [xf(new THREE.ConeGeometry(r, h, seg), x, y, z, rx, ry, rz), c];
const E = (rx: number, ry: number, rz: number, x: number, y: number, z: number, c: number): Part => {
  const g = new THREE.SphereGeometry(1, 8, 6);
  g.scale(rx, ry, rz);
  return [g.translate(x, y, z), c];
};

/** Merges small parts into one mesh (one draw call, the foe's own material so it flashes when hit) hung on a bone or socket. */
function attach(parent: THREE.Object3D | undefined, mat: THREE.Material, parts: Part[]) {
  if (!parent || !parts.length) return null;
  const g = new THREE.Group();
  for (const [geo, c] of parts) {
    tint(geo, c);
    g.add(new THREE.Mesh(geo, ZM));
  }
  const m = flatten(g, mat);
  for (const [geo] of parts) geo.dispose();
  m.castShadow = true;
  parent.add(m);
  return m;
}

/** A bullwhip in the hand: a short grip and a lash that curls forward and down. */
function whip(): Part[] {
  const out: Part[] = [C(0.028, 0.024, 0.32, 0, 0.06, 0, 0x2a1a10, 0, 0, 0, 6)];
  let x = 0;
  let y = 0.22;
  let a = 0.15;
  for (let i = 0; i < 8; i++) {
    const len = 0.26;
    const nx = x + Math.sin(a) * len;
    const ny = y + Math.cos(a) * len;
    const r = 0.018 - i * 0.0016;
    out.push(C(r, r * 0.9, len + 0.02, (x + nx) / 2, (y + ny) / 2, 0, 0x4a3020, 0, 0, -a, 5));
    x = nx;
    y = ny;
    a += 0.28;
  }
  return out;
}

/** Weapons, shields, helmets' plumes, tusks, jaws, weed: everything worn beyond the body. */
function dress(kind: MobKind, rig: Rig, mat: THREE.Material) {
  const S = rig.sockets;
  const Bn = rig.bones;
  switch (kind) {
    case "bandit": {
      S.gripR?.add(weaponModel(pick(["wpn_iron_sword", "wpn_iron_axe", "wpn_stone_knife", "club"])));
      // a scarf over the face and leather patches
      attach(Bn.head, mat, [B(0.17, 0.07, 0.05, 0, 0.045, 0.1, 0x5a2a22)]);
      attach(Bn.chest, mat, [B(0.08, 0.07, 0.02, 0.08, -0.02, 0.15, 0x7a5a3a, 0, 0, 0.3), B(0.06, 0.09, 0.02, -0.1, 0.1, 0.148, 0x4a3422, 0, 0, -0.2)]);
      break;
    }
    case "deserter": {
      S.gripR?.add(weaponModel(pick(["wpn_iron_spear", "wpn_iron_mace", "wpn_iron_sword"])));
      // a faded Kingdom tabard: slate cloth, a gold band, torn short
      attach(Bn.chest, mat, [B(0.27, 0.36, 0.02, 0, -0.02, 0.165, 0x3a4556), B(0.05, 0.36, 0.022, 0, -0.02, 0.168, 0xb08a3e), B(0.27, 0.32, 0.02, 0, -0.04, -0.16, 0x3a4556)]);
      attach(Bn.hips, mat, [B(0.25, 0.34, 0.02, 0, -0.2, 0.25, 0x344050, -0.08), B(0.05, 0.3, 0.022, 0, -0.18, 0.255, 0xa0803a, -0.08)]);
      break;
    }
    case "hound":
      break;
    case "boar":
      // snout disc and tusks on the head, a bristle ridge on the back
      attach(Bn.head, mat, [
        C(0.065, 0.065, 0.04, 0, -0.02, 0.29, 0x6a4a40, Math.PI / 2, 0, 0, 10),
        K(0.022, 0.16, 0.06, -0.02, 0.22, 0xe8e0c8, 0.6, 0, -0.5),
        K(0.022, 0.16, -0.06, -0.02, 0.22, 0xe8e0c8, 0.6, 0, 0.5),
      ]);
      attach(Bn.body, mat, [B(0.05, 0.1, 0.62, 0, 0.19, 0.04, 0x221a14), B(0.05, 0.12, 0.2, 0, 0.21, 0.32, 0x221a14)]);
      break;
    case "blackwolf":
      attach(Bn.chest, mat, [E(0.2, 0.16, 0.14, 0, 0.12, 0.02, 0x1a181e)]); // a heavy ruff
      break;
    case "kennel_hound": {
      const spikes: Part[] = [];
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        spikes.push(K(0.018, 0.07, Math.sin(a) * 0.15, 0, 0.02 + Math.cos(a) * 0.15, 0x8a8a8e, 0, a - Math.PI / 2, -Math.PI / 2, 4));
      }
      attach(Bn.neck, mat, spikes);
      break;
    }
    case "kennelmaster":
      attach(S.gripR, mat, whip());
      S.gripL?.add(weaponModel("wpn_iron_mace"));
      // a hound-hide mantle and an iron muzzle-mask
      attach(Bn.chest, mat, [E(0.3, 0.1, 0.2, 0, 0.2, -0.02, 0x221e1b), B(0.16, 0.06, 0.04, 0, 0.21, 0.13, 0x8a2420)]);
      attach(Bn.head, mat, [B(0.15, 0.06, 0.04, 0, 0.05, 0.115, 0x45484d), B(0.02, 0.1, 0.045, 0, 0.08, 0.118, 0x45484d)]);
      break;
    case "drowned": {
      // weed hanging from the head and shoulders
      const weed: Part[] = [];
      for (let i = 0; i < 5; i++) weed.push(B(0.025, 0.22 + rng() * 0.12, 0.012, -0.1 + i * 0.05, 0.02, 0.1 + rng() * 0.04, 0x3e5a2a, 0.1, 0, (rng() - 0.5) * 0.4));
      attach(Bn.head, mat, weed);
      attach(Bn.chest, mat, [
        B(0.03, 0.34, 0.012, 0.16, 0.0, 0.12, 0x2e4a22, 0, 0, 0.15), B(0.03, 0.28, 0.012, -0.14, 0.04, 0.13, 0x3e5a2a, 0, 0, -0.1),
        B(0.03, 0.3, 0.012, 0.05, -0.05, -0.14, 0x2e4a22), E(0.05, 0.04, 0.05, -0.05, -0.12, 0.13, 0x6a7a4a),
      ]);
      break;
    }
    case "croc": {
      const teeth = (z0: number, y: number, up: number): Part[] => {
        const t: Part[] = [];
        for (let i = 0; i < 5; i++) for (const sx of [1, -1]) t.push(K(0.012, 0.04, sx * 0.07, y, z0 + i * 0.055, 0xe0dcc8, up > 0 ? 0 : Math.PI, 0, 0, 4));
        return t;
      };
      attach(Bn.head, mat, [
        B(0.17, 0.07, 0.36, 0, -0.01, 0.26, 0x3e4a36), E(0.035, 0.03, 0.035, 0.07, 0.07, 0.02, 0x8a8a40), E(0.035, 0.03, 0.035, -0.07, 0.07, 0.02, 0x8a8a40),
        ...teeth(0.14, -0.06, -1),
      ]);
      attach(Bn.jaw, mat, [B(0.15, 0.045, 0.34, 0, -0.035, 0.2, 0x8a8a68), ...teeth(0.1, 0.0, 1)]);
      const tail: Part[] = [K(0.1, 0.95, 0, -0.05, -0.5, 0x3e4a36, -Math.PI / 2, 0, 0, 6)];
      for (let i = 0; i < 4; i++) tail.push(B(0.03, 0.05, 0.08, 0, 0.02 - i * 0.012, -0.15 - i * 0.18, 0x2e3828));
      attach(Bn.tail2, mat, tail);
      const back: Part[] = [];
      for (let i = 0; i < 6; i++) for (const sx of [1, -1]) back.push(B(0.04, 0.06, 0.08, sx * 0.07, 0.19, -0.3 + i * 0.12, 0x2e3828));
      attach(Bn.body, mat, back);
      break;
    }
    case "witch": {
      attach(Bn.head, mat, [K(0.09, 0.26, 0, 0.22, -0.13, 0x241f26, -0.9, 0, 0, 7)]);
      for (const s of ["L", "R"]) {
        const claws: Part[] = [];
        for (let i = 0; i < 3; i++) claws.push(K(0.01, 0.09, (i - 1) * 0.022, -0.12, 0.02, 0x2a2420, Math.PI, 0, 0, 4));
        attach(Bn["hand" + s], mat, claws);
      }
      break;
    }
    case "black_guard": {
      S.gripR?.add(weaponModel("wpn_blackiron_sword"));
      const holder = new THREE.Group();
      holder.rotation.set(0, Math.PI / 2, 0);
      holder.position.set(0.06, 0.05, -0.1);
      Bn.foreL?.add(holder);
      const shield = attach(holder, mat, [
        C(0.38, 0.3, 0.06, 0, -0.02, 0, 0x1e1e24, Math.PI / 2, 0, 0, 6),
        C(0.07, 0.07, 0.06, 0, 0, 0.04, 0xa07e36, Math.PI / 2, 0, 0, 8),
        B(0.04, 0.6, 0.02, 0, -0.04, 0.035, 0x2e2e36),
      ]);
      if (shield) shield.scale.set(1, 1.25, 1);
      break;
    }
    case "keep_knight":
      S.gripR?.add(weaponModel("wpn_steel_greatsword"));
      attach(Bn.head, mat, [K(0.03, 0.16, 0, 0.36, -0.02, 0x6a1a1c, -0.3, 0, 0, 5)]);
      break;
    case "skeleton":
      S.gripR?.add(weaponModel(pick(["wpn_iron_sword", "wpn_iron_spear", "wpn_iron_axe"])));
      attach(Bn.chest, mat, [0, 1, 2, 3].map((i) => B(0.24 - i * 0.03, 0.02, 0.02, 0, 0.12 - i * 0.06, 0.13, 0xe8e0c8)));
      attach(Bn.head, mat, [E(0.024, 0.028, 0.01, 0.042, 0.125, 0.118, 0x1a3a22), E(0.024, 0.028, 0.01, -0.042, 0.125, 0.118, 0x1a3a22)]);
      break;
    case "undead_knight":
      S.gripR?.add(weaponModel("wpn_steel_greatsword"));
      attach(Bn.head, mat, [E(0.024, 0.02, 0.01, 0.04, 0.12, 0.13, 0x6aff9a), E(0.024, 0.02, 0.01, -0.04, 0.12, 0.13, 0x6aff9a)]);
      break;
    case "standard_bearer": {
      S.gripR?.add(weaponModel("wpn_iron_spear"));
      attach(Bn.back ?? Bn.chest, mat, [B(0.04, 2.2, 0.04, 0.1, 0.6, -0.16, 0x3a2a1a), B(0.6, 0.8, 0.02, 0.4, 1.3, -0.16, 0x5a1a1e), B(0.6, 0.06, 0.022, 0.4, 1.7, -0.16, 0xc8a040)]);
      break;
    }
    case "zombie":
      attach(Bn.chest, mat, [B(0.12, 0.1, 0.02, 0.06, 0.02, 0.15, 0x6a2a24, 0, 0, 0.3), B(0.05, 0.22, 0.012, -0.12, -0.08, 0.14, 0x4a4434)]);
      break;
    case "ghost": {
      const trail: Part[] = [];
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        trail.push(B(0.1, 0.4 + rng() * 0.2, 0.012, Math.sin(a) * 0.18, -0.5, Math.cos(a) * 0.18, 0xa8e0d8, 0, a, 0));
      }
      attach(Bn.hips, mat, trail);
      attach(Bn.head, mat, [E(0.026, 0.03, 0.01, 0.042, 0.125, 0.12, 0x0a1a18), E(0.026, 0.03, 0.01, -0.042, 0.125, 0.12, 0x0a1a18)]);
      break;
    }
    case "necromancer":
    case "grave_confessor": {
      attach(Bn.head, mat, [K(0.1, 0.3, 0, 0.24, -0.1, kind === "necromancer" ? 0x18221c : 0xd8d4c8, -0.7, 0, 0, 7)]);
      attach(S.gripR, mat, [C(0.018, 0.018, 1.5, 0, -0.3, 0, 0x2a2018), E(0.07, 0.07, 0.07, 0, 0.48, 0, 0x6aff9a)]);
      if (kind === "grave_confessor") attach(Bn.chest, mat, [B(0.3, 0.04, 0.02, 0, 0.14, 0.17, 0xc8a040), B(0.04, 0.3, 0.022, 0, 0.0, 0.172, 0xc8a040)]);
      break;
    }
    case "skel_archer":
      S.gripL?.add(weaponModel("wpn_oak_longbow"));
      attach(Bn.chest, mat, [0, 1, 2, 3].map((i) => B(0.22 - i * 0.03, 0.02, 0.02, 0, 0.12 - i * 0.06, 0.13, 0xe8e0c8)));
      attach(Bn.back ?? Bn.chest, mat, [C(0.07, 0.06, 0.5, 0.08, 0.05, -0.16, 0x4a3420, 0.25), ...[0, 1, 2].map((i) => C(0.006, 0.006, 0.22, 0.05 + i * 0.025, 0.36, -0.18, 0xd8c8a0, 0.25))]);
      break;
    case "wraith": {
      const trail: Part[] = [];
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        trail.push(B(0.12, 0.6 + rng() * 0.3, 0.012, Math.sin(a) * 0.2, -0.6, Math.cos(a) * 0.2, 0x141826, 0, a, 0));
      }
      attach(Bn.hips, mat, trail);
      attach(Bn.head, mat, [E(0.02, 0.012, 0.01, 0.04, 0.12, 0.12, 0x9fd0ff), E(0.02, 0.012, 0.01, -0.04, 0.12, 0.12, 0x9fd0ff)]);
      break;
    }
    case "crypt_dead": {
      S.gripR?.add(weaponModel(pick(["club", "wpn_iron_axe", "wpn_iron_sword"])));
      const rags: Part[] = [];
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        rags.push(B(0.09, 0.22 + rng() * 0.16, 0.015, Math.sin(a) * 0.2, -0.32, Math.cos(a) * 0.2, 0x3a352c, 0, a, 0));
      }
      attach(Bn.hips, mat, rags);
      attach(Bn.chest, mat, [0, 1, 2].map((i) => B(0.2 - i * 0.03, 0.018, 0.02, 0, 0.1 - i * 0.06, 0.135, 0xd8d2bc)));
      attach(Bn.head, mat, [E(0.022, 0.026, 0.01, 0.042, 0.125, 0.118, 0x0c0a0a), E(0.022, 0.026, 0.01, -0.042, 0.125, 0.118, 0x0c0a0a)]);
      break;
    }
  }
}

let nextId = 1;

/** Network order of Mob.state; snapshots send the index. */
/** Every foe built, so a pack can rouse its own and take turns. */
const PACK = new Set<Mob>();
/** Kinds that lose their nerve once when badly hurt. */
const COWARDS = new Set<string>(["goblin", "bandit", "wolf", "hound", "mouse"]);

/** How fast each player has been moving lately (wild animals hear a sprint long before a creep). */
const PACE = new WeakMap<PlayerState, { x: number; z: number; t: number; v: number }>();
function paceOf(q: PlayerState, now: number): number {
  const rec = PACE.get(q);
  if (!rec) {
    PACE.set(q, { x: q.x, z: q.z, t: now, v: 0 });
    return 0;
  }
  const dt = now - rec.t;
  if (dt >= 0.15 || dt < 0) {
    rec.v = dt > 0 && dt < 3 ? Math.hypot(q.x - rec.x, q.z - rec.z) / dt : 0;
    rec.x = q.x;
    rec.z = q.z;
    rec.t = now;
  }
  return rec.v;
}

/** Wild cries are rare: one of each kind every few seconds at most, however many animals there are. */
const CRIED = new Map<string, number>();
const CRY_GAP = 5;
function mayCry(kind: string, now: number): boolean {
  const last = CRIED.get(kind);
  if (last !== undefined && now - last < CRY_GAP && now >= last) return false;
  CRIED.set(kind, now);
  return true;
}

export const MOB_STATES = ["idle", "chase", "tell", "active", "recover", "stagger", "flee", "dead", "return"] as const;
/** Network order of kinds: append only, never reorder (snapshots send the index). */
export const MOB_KINDS: MobKind[] = [
  "wolf", "goblin", "redcap", "soldier", "mouse", "horse", "deer",
  "bandit", "deserter", "hound", "boar", "blackwolf", "kennel_hound", "kennelmaster", "drowned", "croc", "witch", "black_guard", "keep_knight", "crypt_dead",
  "skeleton", "zombie", "ghost", "necromancer", "undead_knight", "standard_bearer", "grave_confessor",
  "rabbit",
  // appended: the Warlord was missing, so its snapshots sent kind -1 (AI-02)
  "warlord",
  // appended: NIGHT-01's creatures
  "spider", "spiderling", "broodmother", "warg", "gravewolf", "bear", "bat", "ooze", "oozeling", "skel_archer", "wraith",
];
/**
 * ax, az: where an aimed attack (a witch's hex) lands; sent only while one is told or struck (null otherwise).
 * ws: a wild animal's calm state (WILD_STATES index: grazing, alert, resting...) so other players see it too;
 * lc: 1 while its carcass still lies there to be dressed.
 */
export type MobSnap = [key: string, x: number, z: number, yaw: number, st: number, hp: number, atk: number, t: number, kind: number, ax?: number | null, az?: number | null, ws?: number, lc?: number];

/** Foes drawn from a modelled, clip-animated glTF instead of the procedural rig. `adv`: an adventurer body on the shared rig. */
type Worn = {
  /** the model's own scale, for a body whose height says nothing of its size (a bat in flight is all wing) */
  scale?: number;
  /** metres the body hangs above the ground (its clips are centred on its feet) */
  lift?: number;
  urls: string[]; tint?: number; adv?: boolean; fade?: number; ears?: number; eyes?: number; head?: number; quad?: boolean;
  gob?: boolean; size?: number; roughness?: number; metalness?: number; emissive?: number; emissiveIntensity?: number;
  /** NIGHT-01: a creature with its own named clips; the map says which clip plays for each state and attack */
  beast?: BeastClips;
};
/** NIGHT-01: clip names of a creature model, per state; `atk` names a clip per attack (fallback `tell`/`hit`). */
type BeastClips = {
  idle: string; walk: string; run: string; hurt: string; death: string;
  /** wind-up and strike when no per-attack clip is listed */
  tell: string; hit: string;
  atk?: Record<string, [tell: string, hit: string]>;
  /** idle while it has noticed you (a threat display), and a one-off on noticing (a howl, a roar) */
  alert?: string; notice?: string;
  /** idle while it lies in wait */
  lurk?: string;
};
const FANG: BeastClips = { idle: "Idle", walk: "Walk", run: "Run", hurt: "Hit", death: "Death", tell: "Threat", hit: "Bite", alert: "IdlePant", notice: "Howl", atk: { lunge: ["Threat", "Lunge"], bite: ["Bite", "Bite"] } };
const SPIDER: BeastClips = {
  idle: "Idle", walk: "Walk", run: "Run", hurt: "Hit", death: "Death", tell: "Threat", hit: "Bite", alert: "Threat", lurk: "Idle",
  atk: { bite: ["Bite", "Bite"], strike: ["Threat", "Strike"], web: ["WebSpit", "WebSpit"], nip: ["Bite", "Bite"] },
};
const SK = { minion: "/models/skeleton_minion.glb", warrior: "/models/skeleton_warrior.glb", rogue: "/models/skeleton_rogue.glb", mage: "/models/skeleton_mage.glb" };
const MODELS: Partial<Record<MobKind, Worn>> = {
  // Existing animal GLBs: keep one shared surface treatment per family and use colour/eyes for reads at distance.
  // MESHY-19: the wolf visual is the Meshy Low Poly Wolf (CC BY 4.0, library-plus-Terms);
  // its single clip was renamed to Walk in the shipped GLB. Blackwolf keeps animal_wolf.
  wolf: { urls: ["/models/shared_mob_wolf_a.glb"], quad: true, tint: 0xc8b6a0, roughness: 0.92 },
  blackwolf: { urls: ["/models/animal_wolf.glb"], quad: true, tint: 0x6a6878, eyes: 0xff4030, roughness: 0.94, emissive: 0x260408, emissiveIntensity: 0.22 },
  hound: { urls: ["/models/animal_husky.glb", "/models/shared_mob_amberfang_a.glb"], quad: true, tint: 0xb89878, roughness: 0.9 },
  kennel_hound: { urls: ["/models/animal_husky.glb"], quad: true, tint: 0x5a5058, eyes: 0xff7030, roughness: 0.94, emissive: 0x1e0804, emissiveIntensity: 0.18 },
  deer: { urls: ["/models/animal_stag.glb", "/models/animal_deer.glb"], quad: true, tint: 0xc8a878, roughness: 0.92 },
  horse: { urls: ["/models/animal_horse.glb"], quad: true, tint: 0xb89470, roughness: 0.9 },
  // MESHY-CREATURES Batch A: the Meshy rat, boar and caiman replace the procedural
  // bodies outright (CC BY 4.0, library-plus-Terms). The rat's single clip was
  // renamed to Walk in the shipped GLB (the MESHY-19 wolf precedent); the boar and
  // caiman carry no clips, so they hold their bind pose while moving — the caiman
  // reads as a lurking croc, the boar as a charging boar. The boar is unrigged, so
  // fit() is a no-op for it: the optimiser ships it already at the kind's 1.0 m.
  mouse: { urls: ["/models/shared_mob_rat_a.glb"], quad: true, tint: 0xffffff, roughness: 0.9 },
  boar: { urls: ["/models/shared_mob_boar_a.glb"], quad: true, tint: 0xffffff, roughness: 0.9 },
  croc: { urls: ["/models/shared_mob_caiman_a.glb"], quad: true, tint: 0xffffff, roughness: 0.9 },
  // MESHY-CREATURES Batch A: the Meshy Skeleton Raider joins the skeleton variants.
  // Its Meshy-named clips (Running, Walking, Crouch_and_Step_Back) are mapped in
  // CLIP_ALIAS below; Death/Hit/Idle/attacks hold the last pose (Warlord precedent).
  skeleton: { urls: [SK.minion, SK.warrior, SK.rogue, "/models/shared_mob_raider_a.glb"] },
  necromancer: { urls: [SK.mage] },
  undead_knight: { urls: [SK.warrior] },
  standard_bearer: { urls: [SK.warrior], tint: 0xc8b890 },
  grave_confessor: { urls: [SK.mage], tint: 0xc0a0a0 },
  // Artwork handover: the Gobkit bodies (CC0) with their own rig and clips. Their weapons are part of the model.
  crypt_dead: { urls: [GOB.mummy], gob: true, tint: 0xffffff },
  ghost: { urls: [GOB.ghost], gob: true, tint: 0xffffff, fade: 0.6 },
  zombie: { urls: [GOB.brute], gob: true, tint: 0xd8e8d0 },
  drowned: { urls: [ADV.rogue, ADV.hooded], adv: true, tint: 0x5a9a9c, eyes: 0xa0fff0, head: 0.72, roughness: 0.96, emissive: 0x173c38, emissiveIntensity: 0.16 },
  goblin: { urls: [GOB.minion, GOB_MORE.minionB, GOB_MORE.minionC, GOB_MORE.minionD], gob: true, tint: 0xffffff, size: 0.8 },
  redcap: { urls: [GOB.orc, GOB_MORE.legionary, GOB_MORE.ironguard, GOB_MORE.chainbrute], gob: true, tint: 0xffffff },
  soldier: { urls: [ADV.knight], adv: true, tint: 0xc8c0b8 },
  bandit: { urls: [GOB.boar, GOB.queen, "/models/shared_mob_pathfinder_a.glb", GOB_MORE.butcher], gob: true, tint: 0xffffff },
  deserter: { urls: [ADV.knight], adv: true, tint: 0xa88868 },
  kennelmaster: { urls: [GOB.werewolf], gob: true, tint: 0xffffff },
  // WARLORD-01: the Meshy Ironclad Orc Warlord as a rare elite. Its own colours
  // (tint 0xffffff) and its designed head proportions (head: 1 — no 0.58 shrink).
  // Its clips are Meshy-named, not the shared set; see CLIP_ALIAS below.
  warlord: { urls: ["/models/shared_boss_warlord_ironclad.glb"], tint: 0xffffff, head: 1 },
  witch: { urls: [ADV.mage], adv: true, tint: 0x8a70a0, head: 0.7, roughness: 0.96, emissive: 0x261033, emissiveIntensity: 0.12 },
  black_guard: { urls: [ADV.knight], adv: true, tint: 0x5a5a66 },
  keep_knight: { urls: [GOB.knight, GOB_MORE.grunt, GOB_MORE.halberdier, GOB_MORE.shieldwall, GOB_MORE.juggernaut], gob: true, tint: 0xffffff },
  // NIGHT-01: the creature pack from the Drive vault (CC0, Gruginski "Fantasy Creatures"), each with its own clip set
  spider: { urls: ["/models/shared_mob_spider_a.glb"], quad: true, tint: 0xffffff, roughness: 0.8, eyes: 0xff3020, beast: SPIDER },
  spiderling: { urls: ["/models/shared_mob_spiderling_a.glb"], quad: true, tint: 0xffffff, roughness: 0.8, beast: { ...SPIDER, atk: { nip: ["Bite", "Bite"] }, alert: "Idle" } },
  broodmother: {
    urls: ["/models/shared_mob_broodmother_a.glb"], quad: true, tint: 0xffffff, roughness: 0.8, emissive: 0x1a0a04, emissiveIntensity: 0.2,
    beast: { idle: "Idle", walk: "Walk", run: "Walk", hurt: "Hit", death: "Death", tell: "Threat", hit: "Bite", alert: "Threat", notice: "Threat", atk: { bite: ["Threat", "Bite"], spawn: ["Spawn", "Spawn"] } },
  },
  warg: { urls: ["/models/shared_mob_warg_a.glb"], quad: true, tint: 0xffffff, roughness: 0.92, emissive: 0x200404, emissiveIntensity: 0.15, beast: FANG },
  gravewolf: { urls: ["/models/shared_mob_gravewolf_a.glb"], quad: true, tint: 0xd8e0d0, roughness: 0.95, emissive: 0x0c1a10, emissiveIntensity: 0.35, beast: FANG },
  bear: {
    urls: ["/models/shared_mob_bear_a.glb"], quad: true, tint: 0xffffff, roughness: 0.92,
    beast: { idle: "Idle", walk: "Walk", run: "Run", hurt: "Hit", death: "Death", tell: "Rear", hit: "Swipe", alert: "Idle", notice: "Roar", lurk: "Sleep", atk: { swipe: ["Swipe", "Swipe"], slam: ["Rear", "Slam"], charge: ["Roar", "Run"] } },
  },
  bat: {
    urls: ["/models/shared_mob_bat_a.glb"], quad: true, scale: 0.8, lift: 1.3, tint: 0xffffff, roughness: 0.85, eyes: 0xffa040,
    beast: { idle: "Hover", walk: "Fly", run: "Fly", hurt: "Hit", death: "Death", tell: "Screech", hit: "Dive", alert: "Hover", notice: "Screech" },
  },
  ooze: {
    urls: ["/models/shared_mob_ooze_a.glb"], quad: true, tint: 0xffffff, roughness: 0.3, emissive: 0x142a08, emissiveIntensity: 0.4,
    beast: { idle: "Idle", walk: "Crawl", run: "Crawl", hurt: "Hit", death: "Split", tell: "Lash", hit: "Lash", lurk: "Puddle", notice: "Rise", atk: { lash: ["Lash", "Lash"], spit: ["Spit", "Spit"] } },
  },
  oozeling: {
    urls: ["/models/shared_mob_ooze_a.glb"], quad: true, tint: 0xc8ffb0, roughness: 0.3, emissive: 0x142a08, emissiveIntensity: 0.5,
    beast: { idle: "Idle", walk: "Crawl", run: "Crawl", hurt: "Hit", death: "Death", tell: "Lash", hit: "Lash", notice: "Reform" },
  },
  skel_archer: { urls: [SK.rogue], tint: 0xd8c8a8 },
  // a robed dead thing half there, not the friendly sheet the restless ghosts wear
  wraith: { urls: [SK.mage], tint: 0x8fa4d8, fade: 0.55, eyes: 0xbfe0ff, emissive: 0x1c2c58, emissiveIntensity: 0.5 },
};
/** Meshy-named clips: the Warlord's GLB carries its own clip names (Running, Walking,
 *  Attack, Axe_Spin_Attack), not the shared adventurer set — and the shared clips
 *  target a Blender rig the Warlord does not have, so `adv` cannot animate it.
 *  Death/Hit/Idle have no Warlord equivalent: those states hold the last pose
 *  (the corpse sinks after 3.5 s, as for every mob).
 *  MESHY-CREATURES Batch A: the Skeleton Raider is the same shape — Running and
 *  Walking map onto the shared names; its Crouch_and_Step_Back has no shared
 *  equivalent and is left unmapped. The KayKit skeleton files are unaffected:
 *  they take the `Walking_D_Skeletons` branch before `cn()` is consulted. */
const CLIP_ALIAS: Partial<Record<MobKind, Partial<Record<string, string>>>> = {
  warlord: {
    Walking_A: "Walking",
    Running_A: "Running",
    "1H_Melee_Attack_Chop": "Attack",
    "1H_Melee_Attack_Slice_Diagonal": "Attack",
    "1H_Melee_Attack_Stab": "Attack",
    "2H_Melee_Attack_Chop": "Axe_Spin_Attack",
  },
  skeleton: {
    Walking_A: "Walking",
    Running_A: "Running",
  },
};
// height of the stock model once its head is shrunk to the game's proportions
const MODEL_HEIGHT = 1.72;

/** NIGHT-01: seconds a creature spends on its notice display (a howl, a roar, rising from a puddle). */
const NOTICE_T = 1.1;
/** NIGHT-01: most spiderlings one broodmother keeps alive at once. */
const BROOD_MAX = 4;
/** NIGHT-01: how far a warg's howl carries, and how long the frenzy it starts lasts. */
const HOWL_RANGE = 20;
const FRENZY_T = 8;
/** NIGHT-01: kinds that lie still and unseen until you are close. */
const LURKERS: ReadonlySet<MobKind> = new Set<MobKind>(["spider", "broodmother", "ooze", "bear"]);

/**
 * NIGHT-01: how foes ask the world for more foes (a broodmother's young, an ooze's halves). The game sets
 * it; summoned foes never respawn and are not saved. Null: nothing is spawned (tests, puppets).
 */
export const summoner: { spawn: ((kind: MobKind, x: number, z: number, zone: ZoneId, by: Mob) => Mob | null) | null } = { spawn: null };

export class Mob {
  actor: ModelActor | null = null;
  private beast = false;
  /** NIGHT-01: the creature's clip map (null: the shared rules for its family) */
  private clips: BeastClips | null = null;
  /** NIGHT-01: seconds left of the notice display */
  noticeT = 0;
  /** NIGHT-01: an ambusher lying in wait (spiders, the sleeping bear, an ooze in a puddle) */
  lurking = false;
  /** NIGHT-01: a howl's frenzy: faster, shorter cooldowns */
  frenzyT = 0;
  /** NIGHT-01: the young of this broodmother */
  brood: Mob[] = [];
  /** NIGHT-01: spawned by the night director (despawns when no one is near, or at dawn) */
  roamer = false;
  private gob = false;
  private swing = "1H_Melee_Attack_Chop";
  id = nextId++;
  cfg: Cfg;
  rig: Rig;
  poser: Poser | null;
  mat: THREE.MeshStandardMaterial;
  mouse?: THREE.Group;
  x: number;
  z: number;
  y = 0;
  yaw: number;
  hp: number;
  alive = true;
  state: "idle" | "chase" | "tell" | "active" | "recover" | "stagger" | "flee" | "dead" | "return" = "idle";
  t = 0;
  cd = 0;
  atk: Attack | null = null;
  decal: Decal | null = null;
  hitDone = false;
  phase = rng() * 6;
  speed = 0;
  /** BODY-01: its own walking velocity, and the ground its current blow is landing on */
  private v = { x: 0, z: 0 };
  private live: StrikeMark;
  kx = 0;
  kz = 0;
  flash = 0;
  /** CB-02: how the last blow looked, and the paint of a foe built here rather than loaded */
  look: StruckLook | null = null;
  private paint: StruckPaint | null = null;
  deadT = 0;
  respawnT = 0;
  aggro = false;
  /** circling while others take their turn */
  private waitT = 0;
  /** AI-01: how this kind behaves (decisions only), and the attack it used last */
  private ai: Profile;
  /** CB-03 poise bar (null for kinds with none: they keep the old heavy-blow rule). Used only with veyrmarch.ff.poise on. */
  private poise: Poise | null = null;
  /** CB-05 directional flinch (veyrmarch.ff.reacts): side of the last blow, seconds since, and whether it was heavy */
  private react: { side: ReactSide; t: number; heavy: boolean } | null = null;
  private lastAtk = "";
  /** has already broken and run once this life */
  private cowed = false;
  strafeDir = rng() < 0.5 ? 1 : -1;
  aimX = 0;
  aimZ = 0;
  wander = 0;
  wx: number;
  wz: number;
  summoned = false;
  idleT = rng() * 5;
  /** stable network key: a spawn key ("w1") or a toy key ("t3") */
  key = "";
  /** WILDLIFE-01: a wild animal's calm-side brain (deer, rabbits, wolves); null for every other foe */
  wild: Brain | null = null;
  /** procedural rabbit body (no skeleton) */
  private bunny: THREE.Group | null = null;
  private thinkT = rng() * WILD_LIMITS.think;
  private lodT = 0;
  private wildStruck = false;
  /** the carcass was dressed (or spoiled): it sinks away */
  stripped = false;
  private sinkT = 0;
  /** the player this foe is after (multiplayer: the nearest one, re-picked now and then) */
  target: PlayerState | null = null;
  private retargetT = 0;
  private hitSet = new Set<PlayerState>();
  /** players who struck this foe (hounds forget a Hound Bell wearer's peace once struck) */
  private struck = new Set<PlayerState>();
  /** true on clients that do not run the world: positions and states come from snapshots */
  puppet = false;
  private net: { x: number; z: number; yaw: number } | null = null;
  private disposed = false;

  /** The local player is near enough to hear this foe and feel its blows land. */
  get heard() {
    return this.env.heard(this.x, this.z, this.zone);
  }

  private get sfx() {
    return this.heard ? this.env.audio : SILENT;
  }

  constructor(public kind: MobKind, public homeX: number, public homeZ: number, public zone: ZoneId, private env: Env, public respawns = true) {
    PACK.add(this);
    this.cfg = MOBS[kind];
    this.live = new StrikeMark(env.decals);
    this.ai = profileOf(kind);
    this.poise = poiseFor(kind);
    const made = makeRig(kind, this.id);
    this.rig = made.rig;
    this.mat = made.mat;
    this.mouse = made.mouse;
    if (made.rabbit) this.bunny = this.rig.group.children[0] as THREE.Group;
    this.poser = made.mouse || made.rabbit ? null : new Poser(this.rig);
    if (isWild(kind) && HABITATS[kind].zones.includes(zone)) {
      this.wild = makeBrain(kind, rng);
      // a new animal stands where its kind may live: never in water, a wall, a building or under a roof
      const at = place(kind, homeX, homeZ, this.ground(), this.cfg.radius, rng);
      if (at) {
        this.homeX = homeX = at.x;
        this.homeZ = homeZ = at.z;
      }
    }
    this.x = this.wx = homeX;
    this.z = this.wz = homeZ;
    this.yaw = rng() * Math.PI * 2;
    this.hp = this.cfg.hp;
    env.parent(zone).add(this.rig.group);
    this.y = env.groundAt(this.x, this.z);
    this.rig.group.position.set(this.x, this.y, this.z);
    const worn = MODELS[kind];
    if (worn) {
      const url = tierModelUrl(worn.urls[this.id % worn.urls.length]);
      if (worn.gob) {
        const body = gobkitReady(url);
        if (body) this.wear(worn, body, body);
        else loadGobkit(url).then((b) => this.wear(worn, b, b), () => {});
      } else {
        const anim = worn.adv ? ADV_ANIMS : url;
        const body = modelReady(url);
        const clips = modelReady(anim);
        if (body && clips) this.wear(worn, body, clips);
        else Promise.all([loadModel(url), loadModel(anim)]).then(([b, c]) => this.wear(worn, b, c), (e) => console.warn(`[mob] ${kind} keeps its stand-in body:`, e));
      }
    }
  }

  /** Swap the procedural body for the loaded model; the foe's weapon moves to the model's hand. */
  private wear(worn: Worn, tpl: ModelTemplate, clips: ModelTemplate) {
    if (this.disposed) return;
    const g = this.rig.group;
    const held = this.rig.sockets.gripR?.children[0];
    for (const c of g.children) c.visible = false;
    // Asset Upgrade 4: the loaded GLB takes the same seeded coat shade as the rig fallback,
    // so a wolf/deer/horse keeps its individual colour once its model loads. Tint only —
    // the model's scale (and the mob's collision radius) never changes.
    const actor = new ModelActor(tpl, this.cfg.height / MODEL_HEIGHT, worn.quad ? 1 : (worn.head ?? 0.58), shadeTint(worn.tint ?? 0xb8b0a0, wildlifeVariant(this.kind, this.id).shade), clips);
    if (worn.scale) actor.root.scale.setScalar(worn.scale);
    else if (worn.quad) actor.fit(this.cfg.height);
    if (worn.lift) actor.root.position.y = worn.lift;
    if (worn.gob) groundActor(actor, this.cfg.height * (worn.size ?? 1));
    this.beast = !!worn.quad;
    this.clips = worn.beast ?? null;
    this.gob = !!worn.gob;
    if (worn.adv) actor.emptyHands();
    if (worn.ears !== undefined || worn.eyes !== undefined) actor.monster(worn.ears, worn.eyes);
    if (worn.fade) actor.fade(worn.fade);
    actor.finish(worn);
    if (lowTier()) mergeSkinnedParts(actor); // PERF-03 (all model-path mobs; skips multi-material/morph meshes)
    if (held && actor.handR) {
      held.scale.multiplyScalar(MODEL_HEIGHT / this.cfg.height);
      actor.handR.add(held);
      actor.ownGeometry(held);
    }
    g.add(actor.root);
    this.actor = actor;
  }

  /** NIGHT-01: a creature's own clips, picked per state and per attack. */
  private animateBeast(a: ModelActor, c: BeastClips, dt: number, k: number) {
    const has = (n: string | undefined) => !!n && a.has(n);
    const per = this.atk ? c.atk?.[this.atk.name] : undefined;
    if (this.state === "dead") return a.pose(c.death, dt, Math.min(1, this.deadT / a.duration(c.death)), 1, 20);
    if (this.state === "stagger") return a.pose(c.hurt, dt, Math.min(1, 1 - this.t / 0.7), 1, 20);
    if (this.state === "tell") {
      const tell = per?.[0] ?? c.tell;
      // the wind-up plays the first part of its clip, held to the tell's length so the read matches the danger
      return a.pose(tell, dt, (tell === (per?.[1] ?? c.hit) ? 0.45 : 0.9) * k, 1, 14);
    }
    if (this.state === "active") {
      const hit = per?.[1] ?? c.hit;
      const from = hit === (per?.[0] ?? c.tell) ? 0.45 : 0.15;
      return a.pose(hit, dt, from + k * (1 - from) * 0.85, 1, 30);
    }
    if (this.noticeT > 0 && has(c.notice)) return a.pose(c.notice!, dt, 1 - this.noticeT / NOTICE_T, 1, 10);
    if (this.speed > this.cfg.run * 0.6) return a.pose(c.run, dt, undefined, Math.max(0.7, this.speed / (this.cfg.run * 0.85)));
    if (this.speed > 0.2) return a.pose(c.walk, dt, undefined, Math.max(0.6, this.speed / Math.max(0.8, this.cfg.speed)));
    if (this.lurking && has(c.lurk)) return a.pose(c.lurk!, dt, undefined, 0.6, 4);
    if (this.aggro && has(c.alert)) return a.pose(c.alert!, dt, undefined, 1, 6);
    a.pose(c.idle, dt, undefined, 1, 5);
  }

  private animateModel(a: ModelActor, dt: number, k: number) {
    a.flash(flashLevel(this.flash), this.look?.tint, this.look?.gain);
    if (this.clips) return this.animateBeast(a, this.clips, dt, k);
    if (this.gob) return this.animateGob(a, dt, k);
    if (this.beast) {
      const bite = a.has("Attack") ? "Attack" : "Attack_Headbutt";
      if (this.state === "dead") a.pose("Death", dt, Math.min(1, this.deadT / a.duration("Death")), 1, 20);
      else if (this.state === "stagger") a.pose("Idle_HitReact_Left", dt, Math.min(1, 1 - this.t / 0.7), 1, 20);
      else if (this.state === "tell") a.pose(bite, dt, k * 0.35, 1, 14);
      else if (this.state === "active") a.pose(bite, dt, 0.35 + k * 0.45, 1, 30);
      else if (this.speed > this.cfg.run * 0.75) a.pose("Gallop", dt, undefined, Math.max(0.6, this.speed / 5.5));
      else if (this.speed > 0.2) a.pose("Walk", dt, undefined, Math.max(0.6, this.speed / 1.4));
      else if (this.wild && this.state !== "flee") {
        // grazing heads down, an alert stare held still, a slow idle at rest
        const ws = this.wild.state;
        if (ws === "graze" && a.has("Eating")) a.pose("Eating", dt, undefined, 1, 5);
        else if (ws === "alert") a.pose("Idle", dt, 0.15, 0, 6);
        else if (ws === "feed" && a.has("Eating")) a.pose("Eating", dt, undefined, 1.3, 5);
        else a.pose("Idle", dt, undefined, ws === "rest" ? 0.45 : 1, 5);
      } else a.pose(this.aggro || this.id % 3 ? "Idle" : "Eating", dt, undefined, 1, 5);
      return;
    }
    // Shared pose name first; a Meshy-named clip (the Warlord) when the shared
    // name is absent — the animateGob `clip()` precedent. Unmapped names pass
    // through unchanged, so every other kind poses exactly as before.
    const cn = (name: string) => (a.has(name) ? name : CLIP_ALIAS[this.kind]?.[name] ?? name);
    if (this.state === "dead") a.pose(cn("Death_A"), dt, Math.min(1, this.deadT / a.duration(cn("Death_A"))), 1, 20);
    else if (this.state === "stagger") a.pose(cn("Hit_A"), dt, Math.min(1, 1 - this.t / 0.7), 1, 20);
    else if (this.state === "tell" && this.atk?.tellPose === "cast") a.pose(a.has("Spellcast_Raise") ? "Spellcast_Raise" : "Spellcast_Shoot", dt, k * (a.has("Spellcast_Raise") ? 0.9 : 0.15), 1, 14);
    else if (this.state === "active" && this.atk?.tellPose === "cast") a.pose("Spellcast_Shoot", dt, 0.15 + k * 0.5, 1, 30);
    else if (this.state === "tell") a.pose(cn(this.swing), dt, k * 0.42, 1, 14);
    else if (this.state === "active") a.pose(cn(this.swing), dt, 0.42 + k * 0.38, 1, 30);
    else {
      if (this.state === "recover") this.swing = this.cfg.unarmed && a.has("Unarmed_Melee_Attack_Punch_A") ? (rng() < 0.5 ? "Unarmed_Melee_Attack_Punch_A" : "Unarmed_Melee_Attack_Punch_B") : this.kind === "undead_knight" || this.kind === "kennelmaster" ? "2H_Melee_Attack_Chop" : this.id % 2 ? "1H_Melee_Attack_Slice_Diagonal" : rng() < 0.5 ? "1H_Melee_Attack_Chop" : "1H_Melee_Attack_Stab";
      if (this.speed > this.cfg.run * 0.75) a.pose(cn("Running_A"), dt, undefined, this.speed / 4.2);
      else if (this.speed > 0.25) a.pose(a.has("Walking_D_Skeletons") ? "Walking_D_Skeletons" : cn("Walking_A"), dt, undefined, this.speed / 1.5);
      else a.pose(this.aggro && a.has("Idle_Combat") ? "Idle_Combat" : cn("Idle"), dt, undefined, 1, 5);
    }
  }

  /** A Gobkit body: Idle, Walk, Run, Attack, Hit, Death and Special (the minion: idle, attack, dead only). */
  private animateGob(a: ModelActor, dt: number, k: number) {
    const clip = (...names: string[]) => names.find((n) => a.has(n)) ?? names[0];
    const hit = clip("Attack", "attack");
    if (this.state === "dead") {
      const d = clip("Death", "dead");
      a.pose(d, dt, Math.min(1, this.deadT / a.duration(d)), 1, 20);
    } else if (this.state === "stagger" && a.has("Hit")) a.pose("Hit", dt, Math.min(1, 1 - this.t / 0.7), 1, 20);
    else if (this.state === "tell") a.pose(this.atk?.tellPose === "cast" && a.has("Special") ? "Special" : hit, dt, k * 0.35, 1, 14);
    else if (this.state === "active") a.pose(this.atk?.tellPose === "cast" && a.has("Special") ? "Special" : hit, dt, 0.35 + k * 0.45, 1, 30);
    else if (this.speed > this.cfg.run * 0.75) a.pose(clip("Run", "Walk", "idle"), dt, undefined, Math.max(0.7, this.speed / 4.2));
    else if (this.speed > 0.25) a.pose(clip("Walk", "idle"), dt, undefined, Math.max(0.7, this.speed / 1.4));
    else a.pose(clip("Idle", "idle"), dt, undefined, 1, 5);
  }

  get max() {
    return this.cfg.hp;
  }

  get species(): Species | null {
    return this.wild ? this.wild.species : null;
  }

  /** Whether its body (alive, or a carcass not yet dressed) should be drawn when someone is near. */
  get bodyShown() {
    if (this.state !== "dead") return true;
    return this.wild ? !this.stripped || this.sinkT < 1.5 : this.deadT < 5;
  }

  /** A carcass that can still be dressed. */
  get carcass() {
    return !!this.wild && this.state === "dead" && !this.stripped;
  }

  /** The ground as the habitat rules see it. */
  private ground(): Ground {
    const env = this.env;
    const zone = this.zone;
    return {
      indoor: ZONES[zone].indoor,
      groundAt: env.groundAt,
      blocked: env.blocked,
      solid: (x, z, r) => {
        if (!env.col) return false;
        const o = env.col.resolve(x, z, r);
        return Math.abs(o.x - x) + Math.abs(o.z - z) > 0.01;
      },
      sheltered: env.sheltered ? (x, z) => env.sheltered!(x, z, zone) : undefined,
    };
  }

  /** The carcass was dressed or spoiled: it sinks into the grass and a new animal can come sooner. */
  strip() {
    if (!this.wild || this.stripped) return;
    this.stripped = true;
    this.sinkT = 0;
    if (!this.puppet && this.respawns) this.respawnT = Math.min(this.respawnT, respawnDelay(this.wild.species));
  }

  distTo(x: number, z: number) {
    return Math.hypot(this.x - x, this.z - z);
  }

  remove() {
    this.rig.group.parent?.remove(this.rig.group);
    this.live.clear();
    this.env.decals.release(this.decal);
    this.decal = null;
  }

  dispose(defer?: DisposeLater) {
    if (this.disposed) return;
    this.disposed = true;
    this.remove();
    PACK.delete(this);
    const dispose = (resource: { dispose: () => void }) => defer ? defer(resource) : resource.dispose();
    const actor = this.actor;
    actor?.dispose(defer);
    this.actor = null;
    const actorObjects = new Set<THREE.Object3D>();
    actor?.root.traverse((o) => actorObjects.add(o));
    const mouseObjects = new Set<THREE.Object3D>();
    this.mouse?.traverse((o) => mouseObjects.add(o));
    const geometries = new Set<THREE.BufferGeometry>();
    const materials = new Set<THREE.Material>([this.mat]);
    this.rig.group.traverse((o) => {
      if (actorObjects.has(o)) return;
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      geometries.add(mesh.geometry);
      if (mouseObjects.has(o)) {
        for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) materials.add(material);
      }
    });
    for (const resource of selectDisposable(geometries, new Set())) dispose(resource);
    for (const resource of selectDisposable(materials, new Set())) dispose(resource);
    if (this.rig.mesh?.skeleton) dispose(this.rig.mesh.skeleton);
  }

  reset() {
    this.hp = this.cfg.hp;
    this.alive = true;
    this.state = "idle";
    this.target = null;
    if (this.wild) {
      // a new animal, not the old one stood up again: a fresh mind, a spot near the old home
      this.wild = makeBrain(this.wild.species, rng);
      this.stripped = false;
      this.sinkT = 0;
      this.wildStruck = false;
      this.rig.group.rotation.z = 0;
      const at = place(this.wild.species, this.homeX, this.homeZ, this.ground(), this.cfg.radius, rng, false);
      if (at) {
        this.x = at.x;
        this.z = at.z;
      } else {
        this.x = this.homeX;
        this.z = this.homeZ;
      }
      this.wx = this.x;
      this.wz = this.z;
      this.y = this.env.groundAt(this.x, this.z);
    } else {
      this.x = this.homeX;
      this.z = this.homeZ;
    }
    this.aggro = false;
    this.cowed = false;
    this.shaken = false;
    this.struck.clear();
    this.live.clear();
    this.v.x = this.v.z = this.kx = this.kz = 0;
    this.rig.group.visible = true;
    this.deadT = 0;
    this.env.decals.release(this.decal);
    this.decal = null;
  }

  /** Rouse idle packmates close by. */
  private rally() {
    for (const o of PACK) {
      if (o === this || o.env !== this.env || !o.alive || o.zone !== this.zone || o.state !== "idle" || o.cfg.flees || o.puppet) continue;
      if (Math.hypot(o.x - this.x, o.z - this.z) > 8) continue;
      o.state = "chase";
      o.aggro = true;
      o.cd = 0.7 + rng() * 0.9;
    }
  }

  /** AI-02: this foe fell; those who followed it lose heart (goblins and bandits run) or their footing (the raised dead reel). */
  private dishearten() {
    for (const o of PACK) {
      if (o === this || o.env !== this.env || !o.alive || o.puppet || o.zone !== this.zone) continue;
      const m = moraleOnDeath({ profile: o.ai, fallen: this.kind, d: Math.hypot(o.x - this.x, o.z - this.z), state: o.state, used: o.shaken, roll: rng() });
      if (m.kind === "none") continue;
      o.shaken = true;
      if (m.kind === "falter") o.stagger(m.t);
      else {
        o.state = "flee";
        o.t = m.t;
        o.env.floater("…", o.x, o.y + o.cfg.height + 0.6, o.z, "info");
      }
    }
  }
  /** AI-02: has already lost heart once this life */
  private shaken = false;

  /** How many other melee foes are mid-attack on this target. */
  private busyOn(p: PlayerState) {
    let n = 0;
    for (const o of PACK) {
      if (o === this || !o.alive || o.zone !== this.zone || o.cfg.keep || (o.state !== "tell" && o.state !== "active")) continue;
      if (Math.hypot(o.x - p.x, o.z - p.z) < 7) n++;
    }
    return n;
  }

  /** Living packmates of this world and zone within 10 m (AI-01: spacing, flanking, morale). */
  private allyPoints() {
    const out: { x: number; z: number; r: number }[] = [];
    for (const o of PACK) {
      if (o === this || o.env !== this.env || !o.alive || o.puppet || o.zone !== this.zone) continue;
      if (Math.hypot(o.x - this.x, o.z - this.z) > 10) continue;
      out.push({ x: o.x, z: o.z, r: o.cfg.radius });
    }
    return out;
  }

  /** Players within 10 m that could fight this foe. */
  private foesNear() {
    let n = 0;
    for (const q of this.env.players()) if (!q.dead && q.zone === this.zone && this.distTo(q.x, q.z) < 10) n++;
    return n;
  }

  stagger(t: number) {
    if (!this.alive) return;
    this.state = "stagger";
    this.t = t * (this.cfg.reel ?? 1);
    this.live.clear();
    this.env.decals.release(this.decal);
    this.decal = null;
  }

  /**
   * CB-02: everything a blow shows on this foe, and nothing it does: the light on it, the lean away, and
   * what flies off where it was struck. A foe another client runs shows it too (its health is theirs).
   */
  showBlow(fromX: number, fromZ: number, heavy: boolean, fire = false, guarded = false) {
    const env = this.env;
    const look = (this.look = struckLook({ matter: matterOf(this.kind), heavy, guarded, fire }));
    this.flash = FLASH_TIME;
    if (ff("reacts")) this.react = { side: reactSide(this, { x: fromX, z: fromZ }), t: 0, heavy };
    if (this.zone !== env.player.zone) return;
    const dx = this.x - fromX;
    const dz = this.z - fromZ;
    const l = Math.hypot(dx, dz) || 1;
    const r = Math.min(l * 0.5, this.cfg.radius * 0.8);
    const x = this.x - (dx / l) * r;
    const y = this.y + Math.min(1.7, this.cfg.height * 0.8);
    const z = this.z - (dz / l) * r;
    const side = Math.random() < 0.5 ? -1 : 1;
    if (look.cut) env.flashes.cut(x, y, z, look.cut, heavy ? side * 1.25 : side * 0.5, look.cutColor);
    // off a guard the sparks come back at the striker; otherwise what is knocked loose goes on with the blow
    const away = (guarded ? -1.6 : heavy ? 3.2 : 2) / l;
    if (look.sparks[0]) env.sparks.burst(look.sparks[0], x, y, z, heavy ? 3.6 : 2.6, look.sparks[1], 0.32, 0.07, { up: 1.2, grav: 9, vx: dx * away, vz: dz * away });
    if (look.chips[0]) env.dust.burst(look.chips[0], x, y, z, heavy ? 2.2 : 1.4, look.chips[1], 0.5, 0.065, { up: 1.3, grav: 9, vx: dx * away, vz: dz * away });
  }

  /** Returns damage dealt. */
  takeHit(dmg: number, fromX: number, fromZ: number, heavy: boolean, fire = false, by?: PlayerState, family?: string, hard = false) {
    if (!this.alive) return 0;
    const env = this.env;
    const cfg = this.cfg;
    let d = dmg;
    if (fire) d = Math.round(d * cfg.fireWeak);
    if (this.kind === "horse" && this.state === "recover") d = Math.round(d * 1.35);
    // remember who struck (the hitter stands at fromX, fromZ when the caller does not say)
    const who = by ?? this.nearestTo(fromX, fromZ);
    if (who) {
      this.struck.add(who);
      if (cfg.family === "hound" && (!this.target || this.ignores(this.target))) this.target = who;
    }
    let guarded = false;
    // a shield: half from the front unless the blow is heavy or the foe reels
    if (cfg.front != null && !heavy && this.state !== "stagger") {
      const fx = fromX - this.x;
      const fz = fromZ - this.z;
      const l = Math.hypot(fx, fz) || 1;
      if ((fx * Math.sin(this.yaw) + fz * Math.cos(this.yaw)) / l > 0.3) {
        // CB-10: an axe's cleave ignores 40% of the frontal guard (veyrmarch.ff.cb10)
        d = Math.max(1, Math.round(d * (family === "axe" && ff("cb10") ? guardFactor(cfg.front, CLEAVE_PIERCE) : cfg.front)));
        guarded = true;
        this.sfx.block();
      }
    }
    this.hp -= d;
    this.showBlow(fromX, fromZ, heavy, fire, guarded);
    // BODY-01: a shove by weight and weapon; the blow that kills carries the body
    const k = addShove({ x: this.kx, z: this.kz }, { x: fromX, z: fromZ }, this, shove({ heavy, takes: this.takes, family, fire, kills: this.hp <= 0 }));
    this.kx = k.x;
    this.kz = k.z;
    this.aggro = true;
    this.wildStruck = true;
    if (this.cfg.flees) {
      this.state = "flee";
      this.t = 4;
      if (this.wild) bolt(this.wild, 4 + rng() * 2, "struck");
    } else if (
      this.poise && ff("poise")
        // CB-03: a foe reels when its poise breaks, not on any heavy blow; hyper-armour drains the bar but cannot break it
        ? poiseHit(this.poise, { heavy: heavy || hard, family, armoured: (cfg.hyper === "active" && this.state === "active") || (cfg.hyper === "attack" && (this.state === "active" || this.state === "tell")) })
        : heavy && this.kind !== "horse" && (this.kind !== "redcap" || this.state !== "active") &&
          !(cfg.hyper === "active" && this.state === "active") && !(cfg.hyper === "attack" && (this.state === "active" || this.state === "tell"))
    ) {
      this.stagger(this.kind === "redcap" ? 0.5 : 0.7);
    } else if (this.state === "idle" || this.state === "chase") {
      this.state = "chase";
    }
    if (this.hp <= 0) this.die();
    else {
      if (!this.cowed && COWARDS.has(this.kind) && this.hp < this.max * 0.3 && this.state !== "tell" && this.state !== "active") {
        // badly hurt: it breaks off for a breath, then comes back
        this.cowed = true;
        this.state = "flee";
        this.t = 1.3;
        env.floater("…", this.x, this.y + cfg.height + 0.6, this.z, "info");
      }
      this.rally();
    }
    return d;
  }

  /** longer than it is wide */
  get fourLegged() {
    return !!this.wild || this.kind === "horse" || this.cfg.family === "hound";
  }

  /** the share of a shove this body takes (body.ts): light 1, heavy 0.3 */
  get takes() {
    return this.kind === "horse" || this.kind === "redcap" ? 0.3 : this.cfg.mass ?? 1;
  }

  /** Moves the body over the ground: never through a wall, along an edge rather than stuck on it. */
  private go(dx: number, dz: number) {
    const env = this.env;
    const o = travel(this, dx, dz, this.cfg.radius, { blocked: env.blocked, resolve: (x, z, r) => env.col.resolve(x, z, r) });
    this.x = o.x;
    this.z = o.z;
    return o.struck * Math.hypot(dx, dz);
  }

  /** Keeps it out of its packmates and off the player's toes. */
  private stepClear(dt: number) {
    const near: Body[] = [];
    const r = this.cfg.radius;
    for (const o of PACK) {
      if (o === this || o.env !== this.env || !o.alive || o.zone !== this.zone) continue;
      const reach = r + o.cfg.radius;
      if (Math.abs(o.x - this.x) < reach && Math.abs(o.z - this.z) < reach) near.push({ x: o.x, z: o.z, r: o.cfg.radius, takes: o.takes, id: o.id });
    }
    // a rolling player passes through; a standing one is not walked into
    for (const q of this.env.players()) if (!q.dead && q.zone === this.zone && q.iframe <= 0 && Math.abs(q.x - this.x) < r + 0.5 && Math.abs(q.z - this.z) < r + 0.5) near.push({ x: q.x, z: q.z, r: 0.38, takes: 0, solid: true });
    if (!near.length) return;
    const p = partFrom({ x: this.x, z: this.z, r: r * 0.9, takes: this.takes, id: this.id }, near, dt);
    if (p.x || p.z) this.go(p.x, p.z);
  }

  die() {
    // what it was doing carries on into the fall
    if (!this.puppet) {
      this.kx += this.v.x * 0.6;
      this.kz += this.v.z * 0.6;
    }
    this.v.x = this.v.z = 0;
    this.live.clear();
    this.alive = false;
    this.hp = 0;
    this.state = "dead";
    this.deadT = 0;
    this.respawnT = this.respawns && !this.puppet ? (this.wild ? HARVEST[this.wild.species].keeps + respawnDelay(this.wild.species) : 150) : Infinity;
    this.env.decals.release(this.decal);
    this.decal = null;
    if (this.wild) {
      this.stripped = false;
      this.sinkT = 0;
    }
    if (this.kind === "rabbit") this.sfx.squeak();
    if (this.cfg.family === "hound") this.sfx.yelp();
    this.lurking = false;
    this.noticeT = 0;
    if (this.cfg.trait === "split" && !this.puppet) {
      // the ooze bursts into two smaller ones that crawl apart
      for (const side of [-1, 1]) {
        const a = this.yaw + side * 1.3;
        const m = summoner.spawn?.("oozeling", this.x + Math.sin(a) * 1.2, this.z + Math.cos(a) * 1.2, this.zone, this);
        if (m) {
          m.state = "chase";
          m.aggro = true;
          m.cd = 0.8;
        }
      }
      this.env.dust.burst(22, this.x, this.y + 0.4, this.z, 3, 0x7ab050, 0.9, 0.2, { up: 2, grav: 6 });
    }
    if (!this.puppet && !this.wild) this.dishearten();
    if (this.kind === "soldier" || this.kind === "mouse" || this.kind === "horse" || this.kind === "crypt_dead") {
      this.env.dust.burst(26, this.x, this.y + 0.8, this.z, 4, 0xd8c8a8, 1.0, 0.18, { up: 2, grav: 7 });
      this.sfx.clack();
    } else this.env.dust.burst(14, this.x, this.y + 0.5, this.z, 2.5, 0x6a5a48, 0.8, 0.22, { up: 1.5 });
  }

  /** NIGHT-01: the moment it notices you: a howl that rouses the pack, a bear's roar, an ooze rising from its puddle. */
  private onNotice() {
    const cfg = this.cfg;
    if (this.clips?.notice || cfg.trait === "howl") this.noticeT = NOTICE_T;
    if (cfg.cry === "howl" || cfg.cry === "roar" || cfg.cry === "chitter" || cfg.cry === "screech" || cfg.cry === "gurgle" || cfg.cry === "wail") {
      if (this.heard) this.sfx[cfg.cry]();
    }
    if (cfg.trait !== "howl") return;
    // every hound-family foe within earshot answers: it joins the hunt and runs hot
    for (const o of PACK) {
      if (o === this || !o.alive || o.zone !== this.zone || o.env !== this.env || o.cfg.family !== "hound") continue;
      if (Math.hypot(o.x - this.x, o.z - this.z) > HOWL_RANGE) continue;
      o.frenzyT = FRENZY_T;
      if (o.state === "idle" || o.state === "return") {
        o.state = "chase";
        o.aggro = true;
        o.cd = 0.6 + rng() * 0.8;
        if (o.wild) fight(o.wild, false);
      }
    }
    this.frenzyT = FRENZY_T;
    this.env.floater("Howl", this.x, this.y + cfg.height + 0.8, this.z, "info");
  }

  /** NIGHT-01: fade out and come back at the target's flank (the tell still runs in full after it). */
  private blink(p: PlayerState) {
    const env = this.env;
    env.dust.burst(18, this.x, this.y + 1, this.z, 2, 0x5a6890, 0.9, 0.25, { up: 1 });
    const side = rng() < 0.5 ? -1 : 1;
    const a = Math.atan2(this.x - p.x, this.z - p.z) + side * (1.2 + rng() * 0.6);
    const nx = p.x + Math.sin(a) * 2.6;
    const nz = p.z + Math.cos(a) * 2.6;
    if (env.blocked(nx, nz)) return;
    this.x = nx;
    this.z = nz;
    this.y = env.groundAt(nx, nz);
    this.yaw = Math.atan2(p.x - nx, p.z - nz);
    env.dust.burst(18, nx, this.y + 1, nz, 2, 0x9fb8ff, 0.9, 0.25, { up: 1 });
    if (this.heard) this.sfx.wail();
  }

  /** NIGHT-01: the sound of a creature's wind-up. */
  private creatureTell(atk: Attack) {
    if (!this.heard) return;
    if (this.kind === "bear" && atk.name !== "swipe") this.sfx.roar();
    else if (this.cfg.cry === "chitter") this.sfx.chitter();
    else if (this.kind === "bat") this.sfx.screech();
    else if (this.cfg.cry === "gurgle") this.sfx.gurgle();
    else if (this.kind === "skel_archer" && atk.name === "arrow") this.sfx.draw();
  }

  /** NIGHT-01: what happens as a creature's blow lands: an arrow flies, a web is spat, the brood is laid. */
  private creatureStrike(atk: Attack) {
    const env = this.env;
    if (atk.name === "arrow" || atk.name === "web" || atk.name === "spit") {
      const from = new THREE.Vector3(this.x, this.y + this.cfg.height * 0.7, this.z);
      const to = new THREE.Vector3(this.aimX, env.groundAt(this.aimX, this.aimZ) + 0.3, this.aimZ);
      env.beam.show(from, to, atk.name === "arrow" ? 0.03 : 0.08, 0.9);
      if (atk.name === "arrow" && this.heard) this.sfx.twang();
      if (atk.name !== "arrow") env.dust.burst(10, this.aimX, to.y, this.aimZ, 1.4, atk.name === "web" ? 0xe8e8f0 : 0x8ac060, 0.8, 0.2, { up: 1 });
    }
    if (this.cfg.trait === "brood" && atk.name === "spawn" && !this.puppet) {
      this.brood = this.brood.filter((m) => m.alive);
      const room = BROOD_MAX - this.brood.length;
      for (let i = 0; i < Math.min(2, room); i++) {
        const a = this.yaw + Math.PI + (i - 0.5) * 1.4;
        const m = summoner.spawn?.("spiderling", this.x + Math.sin(a) * 2, this.z + Math.cos(a) * 2, this.zone, this);
        if (!m) continue;
        m.state = "chase";
        m.aggro = true;
        m.cd = 0.5 + rng() * 0.5;
        this.brood.push(m);
      }
      env.dust.burst(20, this.x, this.y + 0.6, this.z, 2.4, 0xd8d0b0, 0.8, 0.25, { up: 1.5 });
    }
  }

  /** The nearest player in this foe's zone; sticky, so it does not flip between two people. */
  private choose(dt: number): PlayerState {
    const env = this.env;
    const all = env.players();
    const ok = (q: PlayerState) => !q.dead && q.zone === this.zone && !this.ignores(q);
    if (this.target && (!ok(this.target) || !all.includes(this.target))) this.target = null;
    this.retargetT -= dt;
    if (!this.target || this.retargetT <= 0) {
      this.retargetT = 0.8;
      this.target = pickTarget(this.target, all.filter(ok), this, 3);
    }
    return this.target ?? env.player;
  }

  /** Hounds and wolves leave a Hound Bell wearer be until that player strikes them. */
  private ignores(q: PlayerState) {
    return this.cfg.family === "hound" && !!q.calm && !this.struck.has(q);
  }

  /** The player standing nearest a point in this foe's zone (who struck it, when the caller only gives where from). */
  private nearestTo(x: number, z: number): PlayerState | null {
    let best: PlayerState | null = null;
    let bd = 4;
    for (const q of this.env.players()) {
      if (q.zone !== this.zone) continue;
      const d = Math.hypot(q.x - x, q.z - z);
      if (d < bd) {
        bd = d;
        best = q;
      }
    }
    return best;
  }

  /** Where an attack is centred: an aimed spot, a step ahead (ground blows) or the foe itself. */
  private origin(atk: Attack): [number, number] {
    if (atk.target) return [this.aimX, this.aimZ];
    if (atk.ground) return [this.x + Math.sin(this.yaw) * 1.4, this.z + Math.cos(this.yaw) * 1.4];
    return [this.x, this.z];
  }

  /** A charge or a pounce strikes whatever the body touches on its way. */
  private byTouch(atk: Attack) {
    return atk.shape === 2 && (this.kind === "horse" || this.kind === "wolf" || !!atk.body);
  }

  /** What the attack covers, as drawn and as judged (body.ts). */
  private reach(atk: Attack): Reach {
    return reachOf(atk, this.cfg.radius, this.byTouch(atk));
  }

  /** Draws the wind-up's mark: exactly the ground the blow will strike. */
  private drawTell(atk: Attack, k: number) {
    const [cx, cz] = this.origin(atk);
    const r = this.reach(atk);
    this.decal?.show(r.shape, cx, this.env.groundAt(cx, cz), cz, this.yaw, r.size, k, { half: r.half, w: r.width, color: atk.color ?? 0xd9663a });
  }

  /** The wind-up is over: the ground it was aimed at is fixed. */
  private strikeHere(atk: Attack) {
    // another client sets it where the runner says the foe stands, not where its own copy has got to
    const at = this.puppet && this.net ? this.net : this;
    const ahead = atk.ground ? 1.4 : 0;
    const x = atk.target ? this.aimX : at.x + Math.sin(at.yaw) * ahead;
    const z = atk.target ? this.aimZ : at.z + Math.cos(at.yaw) * ahead;
    const mark: Mark = { ...this.reach(atk), x, z, yaw: at.yaw };
    // a ground blow lands halfway through; the rest are live for the whole of it
    this.live.set(mark, this.env.groundAt(x, z), atk.color ?? 0xd9663a, atk.ground ? atk.active * 0.5 : atk.active, this);
  }

  /** Whether the blow has reached someone: they stand on its mark, and the lunging body is near enough by now. */
  private landsOn(atk: Attack, q: PlayerState) {
    if (!this.live.has(q)) return false;
    if (atk.ground || atk.target || atk.shape === 0) return true;
    const d = this.distTo(q.x, q.z);
    if (this.byTouch(atk)) return d < touch(this.cfg.radius);
    if (atk.shape === 1) return d < atk.size * 0.85 + 0.3;
    return (q.x - this.x) * Math.sin(this.yaw) + (q.z - this.z) * Math.cos(this.yaw) < atk.size * 0.9;
  }

  /** Snapshot for the network. */
  snap(): MobSnap {
    const r = (v: number) => Math.round(v * 100) / 100;
    const sn: MobSnap = [this.key, r(this.x), r(this.z), r(this.yaw), MOB_STATES.indexOf(this.state), Math.round(this.hp), this.atk ? this.cfg.attacks.indexOf(this.atk) : -1, r(Math.max(0, this.t)), MOB_KINDS.indexOf(this.kind)];
    const aimed = this.atk?.target && (this.state === "tell" || this.state === "active");
    if (aimed) sn.push(r(this.aimX), r(this.aimZ));
    if (this.wild) {
      if (!aimed) sn.push(null, null);
      sn.push(...wildSnap(this.wild, this.carcass));
    }
    return sn;
  }

  /** Applies a snapshot from the client that runs the world. */
  applySnap(sn: MobSnap) {
    const [, x, z, yaw, st, hp, atk, t, , ax, az, ws, lc] = sn;
    const wildIn = readWildSnap(ws, lc);
    if (this.wild && wildIn.state) this.wild.state = wildIn.state;
    if (typeof ax === "number" && typeof az === "number") {
      this.aimX = ax;
      this.aimZ = az;
    }
    const state = MOB_STATES[st] ?? "idle";
    if (!this.net || Math.hypot(x - this.x, z - this.z) > 10) {
      this.x = x;
      this.z = z;
      this.yaw = yaw;
    }
    this.net = { x, z, yaw };
    this.hp = hp;
    if (state === "dead" && this.alive) {
      this.die();
      this.respawnT = Infinity;
      // joined late: the runner says this carcass was already dressed, so it is not drawn at all
      if (this.wild && wildIn.stripped) {
        this.strip();
        this.sinkT = 1.5;
      }
    } else if (state === "dead" && this.wild && wildIn.stripped && !this.stripped) {
      // dressed elsewhere and the word was missed: the runner's snapshot still says so
      this.strip();
    } else if (state !== "dead" && !this.alive) {
      this.reset();
      this.x = x;
      this.z = z;
    }
    if (state !== this.state) {
      if (this.state === "tell") {
        this.env.decals.release(this.decal);
        this.decal = null;
      }
      this.state = state;
      this.t = t;
      if (state === "tell") this.decal = this.env.decals.get();
      if (state === "active") {
        this.sfx.swing((this.atk?.dmg ?? 0) > 14);
        // BODY-01: the mark the runner judges by, set down where this client last saw the wind-up
        const a = atk >= 0 ? this.cfg.attacks[atk] : null;
        if (a) this.strikeHere(a);
      } else this.live.clear();
    } else if (Math.abs(this.t - t) > 0.2) this.t = t;
    this.atk = atk >= 0 ? this.cfg.attacks[atk] ?? null : null;
  }

  /** Becomes the real thing (this client now runs the world) or a puppet. */
  setPuppet(on: boolean) {
    if (this.puppet === on) return;
    this.puppet = on;
    this.net = null;
    this.target = null;
    if (!on && this.alive && (this.state === "tell" || this.state === "active")) {
      this.env.decals.release(this.decal);
      this.decal = null;
      this.live.clear();
      this.state = "chase";
      this.cd = 0.6;
    }
    if (!on && !this.alive) this.respawnT = !this.respawns ? Infinity : this.wild ? respawnDelay(this.wild.species) + (this.stripped ? 0 : HARVEST[this.wild.species].keeps) : 150;
  }

  private puppetUpdate(dt: number) {
    const env = this.env;
    if (this.flash > 0) this.flash -= dt;
    if (!this.actor && (this.look || this.paint)) (this.paint ??= new StruckPaint([this.mat])).set(flashLevel(this.flash), this.look?.tint, this.look?.gain);
    this.live.update(dt);
    if (this.state === "dead") {
      if (this.net && this.deadT < 1.5) {
        // the body slides to where the runner's came to rest
        const k = Math.min(1, dt * 9);
        this.x += (this.net.x - this.x) * k;
        this.z += (this.net.z - this.z) * k;
        this.y = env.groundAt(this.x, this.z);
      }
      this.lie(dt);
      this.animate(dt);
      return;
    }
    this.t -= dt;
    const ox = this.x;
    const oz = this.z;
    if (this.net) {
      const k = Math.min(1, dt * 9);
      this.x += (this.net.x - this.x) * k;
      this.z += (this.net.z - this.z) * k;
      const dy = Math.atan2(Math.sin(this.net.yaw - this.yaw), Math.cos(this.net.yaw - this.yaw));
      this.yaw += dy * Math.min(1, dt * 10);
    }
    const sp = Math.hypot(this.x - ox, this.z - oz) / Math.max(dt, 1e-3);
    this.speed += (Math.min(sp, 12) - this.speed) * Math.min(1, dt * 6);
    if (this.state === "tell" && this.atk) this.drawTell(this.atk, 1 - Math.max(0, this.t) / this.atk.tell);
    this.y = env.groundAt(this.x, this.z);
    this.animate(dt);
  }

  /** Distance to the nearest player in this land (any player: the runner simulates for all of them). */
  private nearest(): number {
    let best = Infinity;
    for (const q of this.env.players()) if (q.zone === this.zone) best = Math.min(best, this.distTo(q.x, q.z));
    return best;
  }

  /** What a wild animal notices: the nearest player it could see, and what its kin are doing. */
  private senses(): Senses {
    const b = this.wild!;
    const prof = PROFILES[b.species];
    const env = this.env;
    // LIVING-02: night and weather shorten what an animal notices
    const hunter = b.species === "wolf";
    const sky = env.sky;
    const sight = sightIn(prof.sight, hunter, sky?.dark, sky?.foul);
    let threat: Threat | null = null;
    for (const q of env.players()) {
      if (q.dead || q.zone !== this.zone || this.ignores(q)) continue;
      const d = this.distTo(q.x, q.z);
      if (d > sight || (threat && d >= threat.d)) continue;
      threat = { d, x: q.x, z: q.z, speed: paceOf(q, env.time), hp: q.maxHp > 0 ? q.hp / q.maxHp : 1 };
    }
    let pack = 0;
    let kinFleeing = false;
    let kinHunting: { x: number; z: number } | null = null;
    // LIVING-01: prey fear a wolf as they fear a player; a wolf marks the nearest prey animal
    let predator: Threat | null = null;
    let quarry: { x: number; z: number; d: number } | null = null;
    this.quarry = null;
    for (const o of PACK) {
      if (o === this || !o.wild || !o.alive || o.zone !== this.zone || o.env !== env) continue;
      if (o.kind !== this.kind) {
        if (hunter === (o.wild.species === "wolf")) continue;
        const d = Math.hypot(o.x - this.x, o.z - this.z);
        if (d > sight) continue;
        if (hunter) {
          if (!quarry || d < quarry.d) {
            quarry = { x: o.x, z: o.z, d };
            this.quarry = o;
          }
        } else if (!predator || d < predator.d) predator = { d, x: o.x, z: o.z, speed: o.speed, hp: 1 };
        continue;
      }
      if (Math.hypot(o.x - this.x, o.z - this.z) > prof.kin) continue;
      pack++;
      if (o.wild.state === "flee" && o.cfg.flees) kinFleeing = true;
      if (o.state === "chase" || o.state === "tell" || o.state === "active" || o.state === "recover") kinHunting = { x: o.x, z: o.z };
    }
    const struck = this.wildStruck;
    this.wildStruck = false;
    return { x: this.x, z: this.z, homeX: this.homeX, homeZ: this.homeZ, threat, struck, kinFleeing, kinHunting, pack, hp: this.hp / this.max, predator, quarry, dark: sky?.dark, foul: sky?.foul };
  }

  /** LIVING-01: the prey animal a wolf has marked (set by its senses). */
  private quarry: Mob | null = null;

  /** LIVING-01: a wolf pulled this animal down. Nobody is credited; its carcass lies where it fell. */
  private taken() {
    if (!this.alive) return;
    this.die();
  }

  private threatAt: { x: number; z: number } | null = null;

  /**
   * One frame of a wild animal's calm life (grazing, wandering, alert, shadowing, resting, a prey's
   * flight). Returns how it wants to move; a wolf that decides to hunt hands over to the foe's own chase.
   */
  private wildStep(dt: number, face: (x: number, z: number, rate: number) => void): [number, number, number] {
    const b = this.wild!;
    const cfg = this.cfg;
    const env = this.env;
    this.thinkT += dt;
    const was = b.state;
    if (this.thinkT >= WILD_LIMITS.think || this.wildStruck) {
      const s = this.senses();
      const th = b.species === "wolf" ? s.threat : danger(s);
      this.threatAt = th ? { x: th.x, z: th.z } : null;
      think(b, s, this.thinkT, rng);
      this.thinkT = 0;
      if (b.caught && this.quarry) {
        this.quarry.taken();
        if (this.heard && mayCry("wolf", env.time)) this.sfx.growl();
      }
    }
    if (b.state !== was) this.onWildChange(was);
    if (b.state === "hunt") return [0, 0, 0];
    // prey: the foe's own state follows the brain's flight
    if (cfg.flees) {
      if (b.state === "flee" && this.state !== "flee") {
        this.state = "flee";
        this.t = b.t;
      } else if (b.state !== "flee" && this.state === "flee") {
        this.state = "idle";
        this.aggro = false;
      }
    }
    const th = this.threatAt;
    let want = 0;
    let wx = 0;
    let wz = 0;
    if (b.move === "goal") {
      wx = b.goalX - this.x;
      wz = b.goalZ - this.z;
    } else if (b.move === "away" && th) {
      wx = this.x - th.x;
      wz = this.z - th.z;
      if (b.species === "rabbit") {
        // a rabbit jinks: each dash veers off to one side of straight away
        const a = b.zig * 0.7;
        const c = Math.cos(a);
        const sn = Math.sin(a);
        [wx, wz] = [wx * c - wz * sn, wx * sn + wz * c];
      }
    }
    if (b.move !== "stay" && Math.hypot(wx, wz) > 0.01) {
      want = (b.run ? cfg.run : cfg.speed) * b.pace;
      face(this.x + wx, this.z + wz, b.run ? 7 : 3);
    } else if (th && (b.state === "alert" || b.state === "investigate")) face(th.x, th.z, 4);
    void env;
    return [want, wx, wz];
  }

  /** What a change of mind sounds and looks like; a wolf that decides to hunt becomes a foe that chases. */
  private onWildChange(was: string) {
    const b = this.wild!;
    const env = this.env;
    const now = env.time;
    if (b.state === "alert" && was !== "alert" && b.why === "noticed") {
      // a deer snorts, a wolf growls low; a rabbit only freezes
      if (b.species === "deer" && this.heard && mayCry("deer", now)) this.sfx.hiss(0.16, 620, 0.06, { type: "lowpass", to: 380 });
      if (b.species === "wolf" && this.heard && mayCry("wolf", now)) this.sfx.growl();
    }
    if (b.state === "hunt" && !this.cfg.flees) {
      this.state = "chase";
      this.aggro = true;
      this.cd = 0.4 + rng() * 0.6;
      if (was !== "alert" && this.heard && mayCry(this.kind, now)) this.sfx.growl();
      env.floater("!", this.x, this.y + this.cfg.height + 0.6, this.z, "info");
      this.rally();
    }
  }

  /** Keeps the brain in step with the foe's own combat states. */
  private syncWild() {
    const b = this.wild!;
    switch (this.state) {
      case "chase":
        if (b.state !== "hunt") fight(b, false);
        break;
      case "tell":
      case "active":
      case "recover":
        if (b.state !== "attack") fight(b, true);
        break;
      case "flee":
        if (b.state !== "flee") bolt(b, Math.max(1, this.t));
        break;
      case "idle":
        if (b.state === "hunt" || b.state === "attack" || (b.state === "flee" && !this.cfg.flees)) settle(b);
        break;
    }
  }

  /** A body on the ground: foes sink away after a few seconds; a wild carcass lies until it is dressed or spoils. */
  private lie(dt: number) {
    this.deadT += dt;
    const g = this.rig.group;
    if (!this.wild) {
      if (this.deadT > 3.5) g.position.y = this.y - (this.deadT - 3.5) * 0.6;
      if (this.deadT > 5) g.visible = false;
      return;
    }
    if (!this.stripped) {
      g.position.y = this.y;
      return;
    }
    this.sinkT += dt;
    g.position.y = this.y - this.sinkT * 0.5;
    if (this.sinkT > 1.5) g.visible = false;
  }

  update(dt: number) {
    if (this.puppet) return this.puppetUpdate(dt);
    if (this.frenzyT > 0) this.frenzyT -= dt;
    if (this.poise) poiseTick(this.poise, dt);
    const env = this.env;
    const p = this.choose(dt);
    if (this.flash > 0) this.flash -= dt;
    if (!this.actor && (this.look || this.paint)) (this.paint ??= new StruckPaint([this.mat])).set(flashLevel(this.flash), this.look?.tint, this.look?.gain);
    this.live.update(dt);
    if (this.state === "dead") {
      if (Math.abs(this.kx) + Math.abs(this.kz) > 0.05) {
        this.go(this.kx * dt, this.kz * dt);
        this.kx *= Math.exp(-dt * FALL_DECAY);
        this.kz *= Math.exp(-dt * FALL_DECAY);
        this.y = env.groundAt(this.x, this.z);
      }
      this.lie(dt);
      this.respawnT -= dt;
      const hidden = this.wild ? unseen(this.wild.species, this, env.players()) : env.players().every((q) => this.distTo(q.x, q.z) > 45 || q.zone !== this.zone);
      if (this.respawnT <= 0 && hidden) this.reset();
      this.animate(dt);
      return;
    }
    if (this.wild) {
      // calm animals far from everyone think and move less often (WILD_LIMITS)
      const step = cadence(this.nearest(), this.state === "idle" && isCalm(this.wild.state));
      if (step > 0) {
        this.lodT += dt;
        if (this.lodT < step) return;
        dt = Math.min(this.lodT, 0.5);
      }
      this.lodT = 0;
    }
    const sameZone = p.zone === this.zone && !p.dead && !this.ignores(p);
    const d = this.distTo(p.x, p.z);
    const cfg = this.cfg;
    this.cd -= dt;
    this.t -= dt;
    let want = 0;
    let wantX = 0;
    let wantZ = 0;
    // BODY-01: a heavy body comes round slowly
    const turn = this.wild ? 1 : heft(this.takes).turn;
    const face = (tx: number, tz: number, rate: number) => {
      const ty = Math.atan2(tx - this.x, tz - this.z);
      const diff = Math.atan2(Math.sin(ty - this.yaw), Math.cos(ty - this.yaw));
      this.yaw += Math.sign(diff) * Math.min(Math.abs(diff), rate * turn * dt);
    };
    switch (this.state) {
      case "idle": {
        if (this.wild) {
          [want, wantX, wantZ] = this.wildStep(dt, face);
          break;
        }
        this.idleT -= dt;
        // NIGHT-01: ambushers lie still where they are; nothing about them moves until you are close
        this.lurking = LURKERS.has(this.kind) && !this.aggro;
        if (this.lurking) {
          if (sameZone && d < noticeRange(this.ai, cfg.aggro)) {
            this.lurking = false;
          } else break;
        }
        if (this.idleT <= 0) {
          this.idleT = 3 + rng() * 5;
          const a = rng() * Math.PI * 2;
          const r = rng() * (this.kind === "deer" ? 8 : 4);
          this.wx = this.homeX + Math.cos(a) * r;
          this.wz = this.homeZ + Math.sin(a) * r;
        }
        if (Math.hypot(this.wx - this.x, this.wz - this.z) > 0.6 && this.idleT < 2.5) {
          want = cfg.speed * 0.6;
          wantX = this.wx - this.x;
          wantZ = this.wz - this.z;
          face(this.wx, this.wz, 3);
        }
        if (sameZone && d < noticeRange(this.ai, cfg.aggro)) {
          if (cfg.flees) {
            this.state = "flee";
            this.t = 5;
          } else {
            this.state = "chase";
            this.aggro = true;
            // AI-01: it watches its target for a moment before it commits to a first attack
            // AI-02: an ambusher springs the moment its prey is close
            this.cd = firstStrikeDelay(this.ai, rng());
            this.lurking = false;
            this.onNotice();
            if (this.kind === "wolf") this.sfx.growl();
            else if (this.kind === "goblin" || this.kind === "redcap") this.sfx.shriek();
            else if (this.kind === "soldier" || this.kind === "mouse") this.sfx.wind();
            else if (cfg.cry === "bell") this.sfx.bell(0.14, 196);
            else if (cfg.cry) this.sfx[cfg.cry]();
            env.floater("!", this.x, this.y + cfg.height + 0.6, this.z, "info");
            this.rally();
          }
        }
        break;
      }
      case "flee": {
        if (this.wild && cfg.flees) {
          [want, wantX, wantZ] = this.wildStep(dt, face);
          break;
        }
        want = cfg.run;
        // AI-02: kinds that regroup fall back toward their own side
        const away = retreatHeading(this, p, this.ai.regroup ? this.allyPoints() : [], this.ai.regroup);
        wantX = away.x;
        wantZ = away.z;
        face(this.x + wantX, this.z + wantZ, 6);
        if (this.t <= 0 && !cfg.flees) this.state = "chase";
        else if (this.t <= 0 && d > cfg.aggro) this.state = "idle";
        break;
      }
      case "return": {
        want = cfg.run;
        wantX = this.homeX - this.x;
        wantZ = this.homeZ - this.z;
        face(this.homeX, this.homeZ, 6);
        this.hp = Math.min(this.max, this.hp + this.max * 0.3 * dt);
        if (Math.hypot(wantX, wantZ) < 1.5) {
          this.state = "idle";
          this.aggro = false;
          this.struck.clear();
        }
        break;
      }
      case "chase": {
        if (!sameZone || Math.hypot(this.x - this.homeX, this.z - this.homeZ) > cfg.leash) {
          this.state = "return";
          break;
        }
        if (p === env.player) env.combat(true);
        face(p.x, p.z, 7);
        // NIGHT-01: a howl or a roar is stood still for; it is the moment to strike first
        if (this.noticeT > 0) {
          this.noticeT -= dt;
          break;
        }
        if (this.frenzyT > 0) this.cd -= dt * 0.35;
        // AI-02: an opportunist comes in sooner on a target that has turned its back
        if (this.cd > 0 && this.ai.opportunist > 0 && backTurned(p, this)) this.cd -= dt * (cooldownRate(this.ai, true) - 1);
        // AI-01: a foe that is hurt, or outnumbered where its kind allows, breaks off before it commits
        if (!this.cowed && retreatDecision({ state: this.state, hpFrac: this.hp / this.max, profile: this.ai, foesNear: this.foesNear(), alliesNear: this.allyPoints().length }) === "retreat") {
          this.cowed = true;
          this.state = "flee";
          this.t = retreatTime(rng());
          env.floater("…", this.x, this.y + cfg.height + 0.6, this.z, "info");
          break;
        }
        const eligible = cfg.attacks.filter((a) => d <= a.range && d >= (a.min ?? 0) && (this.kind !== "horse" || a.name !== "charge" || d > 4));
        let atk: Attack | null = pickAttack(eligible, !!cfg.mix, this.lastAtk, rng);
        this.waitT -= dt;
        // melee foes take turns: the profile says how many may wind up on one target at a time
        const gate = attackGate({ state: this.state, hasTarget: sameZone, cd: this.cd, busy: cfg.keep ? 0 : this.busyOn(p), keeper: !!cfg.keep, maxAttackers: this.ai.maxAttackers, roll: rng() });
        if (atk && gate.reason === "turn") {
          atk = null;
          this.cd = gate.retry;
          this.waitT = 1;
        }
        if (atk && gate.ok && canTransition(this.state, "tell")) {
          this.atk = atk;
          this.lastAtk = atk.name;
          this.state = "tell";
          this.t = atk.tell;
          this.hitDone = false;
          this.hitSet.clear();
          this.aimX = p.x;
          this.aimZ = p.z;
          if (cfg.trait === "blink" && d > 2.5 && rng() < 0.6) this.blink(p);
          this.decal = env.decals.get();
          this.creatureTell(atk);
          if (cfg.family === "hound" || (this.kind === "croc" && atk.name === "bite")) this.sfx.growl();
          if (this.kind === "horse" && atk.name === "charge") this.sfx.charge();
          if ((this.kind === "boar" && atk.name === "charge") || (this.kind === "kennelmaster" && atk.name === "slam")) this.sfx.charge();
          break;
        }
        if (cfg.keep) {
          // casters keep their distance: back off when pressed, close in when far, circle between
          if (d < cfg.keep * 0.6) {
            want = cfg.run * 0.8;
            wantX = this.x - p.x;
            wantZ = this.z - p.z;
          } else if (d > cfg.keep) {
            want = d > 12 ? cfg.run : cfg.speed * 1.2;
            wantX = p.x - this.x;
            wantZ = p.z - this.z;
          } else {
            want = cfg.speed * 0.7;
            wantX = -(p.z - this.z) * this.strafeDir;
            wantZ = (p.x - this.x) * this.strafeDir;
            if (rng() < dt * 0.3) this.strafeDir *= -1;
          }
          break;
        }
        const close = approachDist(this.ai, cfg.attacks);
        const intent = chaseIntent({ d, close, cd: this.cd, waitT: this.waitT, strafe: !!cfg.strafe, circle: this.ai.circle, backoff: this.ai.backoff });
        if (intent === "circle") {
          want = cfg.speed * 1.3;
          const tx = -(p.z - this.z) * this.strafeDir;
          const tz = (p.x - this.x) * this.strafeDir;
          wantX = tx + (d < 3.2 ? this.x - p.x : p.x - this.x) * 0.6;
          wantZ = tz + (d < 3.2 ? this.z - p.z : p.z - this.z) * 0.6;
          // now and then it picks the side of the target with fewer packmates, so a group fans out
          if (rng() < dt * 0.3) this.strafeDir = flankSide(this, p, this.allyPoints()) || -this.strafeDir;
        } else if (intent === "back") {
          // a deliberate foe steps back out of reach while its attack recovers
          want = cfg.speed * 0.8;
          wantX = this.x - p.x;
          wantZ = this.z - p.z;
        } else if (intent === "close") {
          want = d > 6 ? cfg.run : cfg.run * 0.7;
          wantX = p.x - this.x;
          wantZ = p.z - this.z;
        }
        break;
      }
      case "tell": {
        const atk = this.atk!;
        const k = 1 - Math.max(0, this.t) / atk.tell;
        if (k < (atk.target ? 0.3 : 0.7)) {
          face(p.x, p.z, 5);
          this.aimX = p.x;
          this.aimZ = p.z;
          if (atk.target) {
            // an aimed spot never lands beyond the attack's reach
            const ax = this.aimX - this.x;
            const az = this.aimZ - this.z;
            const al = Math.hypot(ax, az);
            if (al > atk.range) {
              this.aimX = this.x + (ax / al) * atk.range;
              this.aimZ = this.z + (az / al) * atk.range;
            }
          }
        }
        this.drawTell(atk, k);
        if (this.t <= 0) {
          this.state = "active";
          this.t = atk.active;
          env.decals.release(this.decal);
          this.decal = null;
          this.strikeHere(atk);
          this.sfx.swing(atk.dmg > 14);
          this.creatureStrike(atk);
        }
        break;
      }
      case "active": {
        const atk = this.atk!;
        want = 0;
        if (!this.hitDone || !this.byTouch(atk)) {
          this.kx += Math.sin(this.yaw) * atk.lunge * dt * 8;
          this.kz += Math.cos(this.yaw) * atk.lunge * dt * 8;
        }
        const lim = atk.lunge;
        const kl = Math.hypot(this.kx, this.kz);
        if (kl > lim && lim > 0) {
          this.kx *= lim / kl;
          this.kz *= lim / kl;
        }
        if (!this.hitDone) {
          const { x: ox, z: oz } = this.live.at ?? this;
          // each player is struck at most once per attack
          for (const q of env.players()) {
            if (q.dead || q.zone !== this.zone || this.hitSet.has(q) || this.ignores(q)) continue;
            if (!this.landsOn(atk, q)) continue;
            this.hitSet.add(q);
            env.hurt(q, atk.dmg, this.x, this.z, { knock: atk.knock, source: this, parryable: true, src: this.key });
            if (this.byTouch(atk)) {
              // it runs into you: a light body is stopped by it, a heavy one ploughs on
              const keep = 1 - 0.7 * Math.min(1, this.takes);
              this.kx *= keep;
              this.kz *= keep;
            }
            if (!atk.ground && q === p) this.hitDone = true;
          }
          if (atk.ground && this.t < atk.active * 0.5 && !this.hitDone) {
            this.hitDone = true;
            env.flashes.ring(ox, env.groundAt(ox, oz), oz, atk.size, atk.target ? 0xc8a0ff : 0xffcf90, 0.4);
            env.dust.burst(12, ox, env.groundAt(ox, oz) + 0.2, oz, 3, atk.target ? 0x4a3a5a : 0x7a6a58, 0.6, 0.3, { up: 1 });
            if (this.heard) env.shake(0.25);
            this.sfx.thud();
          }
        }
        if (this.t <= 0) {
          this.state = "recover";
          this.t = atk.recover;
          this.cd = atk.cooldown + rng() * 0.6;
        }
        break;
      }
      case "recover":
        if (this.t <= 0) this.state = "chase";
        break;
      case "stagger":
        if (this.t <= 0) this.state = "chase";
        break;
    }
    // AI-01: waiting foes spread out instead of stacking on one spot
    if (this.state === "chase") {
      const push = spacingPush(this, this.allyPoints(), cfg.radius, this.ai.personal);
      if (push.x || push.z) {
        const l = Math.hypot(wantX, wantZ) || 1;
        wantX = (want > 0 ? (wantX / l) * want : 0) + push.x * cfg.speed;
        wantZ = (want > 0 ? (wantZ / l) * want : 0) + push.z * cfg.speed;
        want = Math.hypot(wantX, wantZ);
      }
    }
    if (this.wild) this.syncWild();
    // NIGHT-01: a howl's frenzy runs a pack a quarter faster
    if (this.frenzyT > 0 && this.state === "chase") want *= 1.25;
    // movement (BODY-01): its legs gain and shed speed by its weight; a shove rides on top and dies away
    const l = Math.hypot(wantX, wantZ) || 1;
    drive(this.v, want > 0 ? (wantX / l) * want : 0, want > 0 ? (wantZ / l) * want : 0, this.takes, dt);
    this.speed += (Math.hypot(this.v.x, this.v.z) - this.speed) * Math.min(1, dt * 12);
    const lost = this.go((this.v.x + this.kx) * dt, (this.v.z + this.kz) * dt);
    const decay = Math.exp(-dt * (this.state === "active" ? 2 : SHOVE_DECAY));
    const hard = Math.hypot(this.kx, this.kz);
    this.kx *= decay;
    this.kz *= decay;
    if (this.kind === "horse" && this.state === "active" && lost > 0.05) {
      this.state = "recover";
      this.t = (this.atk?.recover ?? 1) + 0.5;
      this.kx = this.kz = 0;
      this.live.clear();
      this.sfx.thud();
      if (this.heard) env.shake(0.2);
    } else if (lost > 0.4 * hard * dt && hard > 2.5) {
      // driven into a wall or a trunk: the shove ends there, with a knock and a puff of dust
      env.dust.burst(8, this.x, this.y + this.cfg.height * 0.4, this.z, 2.2, 0x8a7a64, 0.5, 0.2, { up: 1, grav: 5 });
      this.sfx.thud();
      this.kx *= 0.15;
      this.kz *= 0.15;
    }
    if (d < 45) this.stepClear(dt);
    this.y = env.groundAt(this.x, this.z);
    this.animate(dt);
  }

  /** The rabbit's body: hops while it moves, ears up to listen, flat to hide, a nibble while it grazes. */
  private animateRabbit(g: THREE.Group, dt: number, t: number) {
    const ws = this.wild?.state ?? "idle";
    const head = g.getObjectByName("head");
    const ears = [g.getObjectByName("earL"), g.getObjectByName("earR")];
    if (this.state === "dead") {
      g.rotation.set(0, 0, Math.PI / 2);
      g.position.y = 0.12;
      return;
    }
    g.rotation.z = 0;
    const moving = this.speed > 0.3;
    const k = Math.abs(Math.sin(this.phase * 1.2));
    g.position.y = moving ? k * (this.speed > 3 ? 0.17 : 0.07) : 0;
    g.rotation.x = moving ? -Math.cos(this.phase * 1.2) * 0.22 : 0;
    const flat = ws === "rest" || (ws === "flee" && !moving);
    g.scale.y += ((flat ? 0.8 : 1) - g.scale.y) * Math.min(1, dt * 8);
    const earAim = flat ? -1.35 : ws === "alert" ? -0.05 : -0.45 + Math.sin(t * 1.7 + this.homeX) * 0.12;
    for (const e of ears) if (e) e.rotation.x += (earAim - e.rotation.x) * Math.min(1, dt * 10);
    if (head) head.rotation.x = ws === "graze" && !moving ? 0.55 + Math.sin(t * 11 + this.homeZ) * 0.06 : ws === "alert" ? -0.15 : 0;
  }

  animate(dt: number) {
    const g = this.rig.group;
    g.position.set(this.x, this.state === "dead" && this.deadT > 3.5 ? g.position.y : this.y, this.z);
    g.rotation.y = this.yaw;
    // CB-05: lean away from the blow, over whatever pose the foe is in (cleared the moment it ends)
    if (this.react) {
      this.react.t += dt;
      const staggered = this.state === "stagger";
      if (this.state === "dead" || reactDone(this.react.t, staggered)) {
        this.react = null;
        g.rotation.x = 0;
        g.rotation.z = 0;
      } else {
        const o = reactOffset(this.react.side, this.react.t, { heavy: this.react.heavy, staggered });
        g.rotation.order = "YXZ";
        g.rotation.x = o.pitch;
        g.rotation.z = o.roll;
      }
    }
    const t = this.env.time;
    const stride =
      this.kind === "wolf" || this.kind === "deer" || this.kind === "hound" || this.kind === "blackwolf" || this.kind === "kennel_hound" ? 1.6
      : this.kind === "mouse" || this.kind === "rabbit" ? 0.5 : this.kind === "croc" || this.kind === "boar" ? 0.9 : 1.1;
    this.phase += (this.speed / stride) * dt * Math.PI;
    if (this.bunny) return this.animateRabbit(this.bunny, dt, t);
    // The procedural mouse bob runs only while no GLB actor has loaded: once
    // the Meshy rat (MODELS.mouse) wears in, animateModel drives it instead,
    // and this early return would freeze the rat in its bind pose.
    if (this.mouse && !this.actor) {
      this.mouse.position.y = Math.abs(Math.sin(this.phase * 2)) * 0.05;
      this.mouse.rotation.x = this.state === "tell" ? -0.3 : 0;
      this.mouse.rotation.z = this.state === "dead" ? Math.PI / 2 : 0;
      const key = this.mouse.getObjectByName("key");
      if (key) key.rotation.z += dt * (this.state === "dead" ? 0 : 6);
      return;
    }
    const poser = this.poser!;
    const k = this.atk && this.state === "tell" ? 1 - Math.max(0, this.t) / this.atk.tell : this.atk && this.state === "active" ? 1 - Math.max(0, this.t) / this.atk.active : 0;
    if (this.actor) return this.animateModel(this.actor, dt, k);
    if (QUADS.has(this.kind)) {
      let action: QuadAction = "none";
      let at = 0;
      const tailSwipe = this.kind === "croc" && this.atk?.hitPose === "tail";
      if (this.state === "tell") {
        action = "crouch";
        at = k;
        // a croc coils before its tail swipe: the body bends away from the target
        if (tailSwipe) g.rotation.y = this.yaw - 0.5 * Math.sin(k * Math.PI * 0.5);
      } else if (this.state === "active") {
        if (tailSwipe) {
          // the tail swipe: one full turn on the spot, the tail sweeping the circle
          action = "none";
          g.rotation.y = this.yaw - 0.5 + (Math.PI * 2 + 0.5) * Math.min(1, k);
        } else action = this.atk?.hitPose === "pounce" ? "pounce" : "bite";
        at = k;
      } else if (this.state === "stagger") {
        action = "hurt";
        at = Math.min(1, 1 - this.t / 0.7);
      } else if (this.state === "dead") {
        action = "dead";
        at = this.deadT;
      } else if (this.wild && this.speed < 0.3 && this.state === "idle") action = this.wild.state === "graze" ? "graze" : "none";
      else if (this.kind === "deer" && this.speed < 0.3 && Math.sin(t * 0.3 + this.homeX) > 0.2) action = "graze";
      else if (this.kind === "boar" && this.speed < 0.3 && Math.sin(t * 0.4 + this.homeZ) > 0.3) action = "graze";
      else if (this.cfg.family === "hound" && this.state === "idle" && this.speed < 0.3 && Math.sin(t * 0.21 + this.homeX * 1.7) > 0.93) action = "howl";
      const gait = this.kind === "deer" ? 2.4 : this.kind === "croc" ? 1.6 : this.kind === "boar" ? 2.2 : 2.8;
      poseQuad(poser, { t, move: this.speed / gait, phase: this.phase, action, at }, dt);
    } else if (this.kind === "horse") {
      const rock = this.state === "tell" ? 1 : this.state === "recover" ? 0.15 : this.speed > 0.2 ? 0.4 : 0.2;
      poseHorse(poser, { t: t * (this.state === "tell" ? 2 : 1), rock, charge: this.state === "active", dead: this.state === "dead" ? Math.min(1, this.deadT) : 0 }, dt);
    } else {
      let action: HumanAction = "none";
      let at = 0;
      if (this.state === "tell") {
        action = (this.atk?.tellPose as HumanAction) ?? "windup";
        at = k;
      } else if (this.state === "active") {
        action = (this.atk?.hitPose as HumanAction) ?? "light1";
        at = k;
      } else if (this.state === "stagger") {
        action = "hurt";
        at = Math.min(1, 1 - this.t / 0.7);
      } else if (this.state === "dead") {
        action = "dead";
        at = this.deadT;
      } else if (this.kind === "soldier") action = "march";
      const cfg = this.cfg;
      // shield bearers keep the guard up while they close in or wait out a cooldown
      const block = !!cfg.guard && (this.state === "chase" || this.state === "idle" && this.aggro);
      poseHuman(poser, { t, move: this.speed / (this.kind === "drowned" ? 1.6 : 2.2), phase: this.phase, action, at, block, armed: !cfg.unarmed }, dt);
      // the drowned shamble: a slow side-to-side lurch of the whole body (set absolutely each frame)
      if (this.kind === "drowned") g.rotation.z = this.state === "dead" ? 0 : Math.sin(this.phase * 0.5 + t * 0.9 + this.homeX) * 0.09 + (this.react ? g.rotation.z : 0);
      const key = this.rig.sockets.back?.getObjectByName("key");
      if (key) key.rotation.z += dt * (this.state === "dead" ? 0 : this.state === "recover" ? 1 : 5);
    }
  }
}
