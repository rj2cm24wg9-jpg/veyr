/**
 * Steeds. From the Kingsroad on (character level STEED_LEVEL) a whistle calls a horse, and the
 * open lands go by faster: from the homestead to a shrine, a road to the next quest.
 * A steed is for travel, not for fighting: any blow throws you, and swinging, rolling, blocking
 * or casting gets you down first. Indoors, in a fight and in shared (online) worlds it will not come.
 * Nothing here is saved: the steed comes from the level, which the save (or the realm) already holds.
 */
import { ZONES, type ZoneId } from "./zones.ts";

export const STEED_LEVEL = 5;

/** Ground speeds in m/s. Afoot the hero walks 4.2 and runs 6.4 (content.ts SPEEDS). */
export const STEED_SPEED = { trot: 7.6, gallop: 10.8 } as const;
/** How fast a mounted hero can turn, radians per second (afoot: 12). */
export const STEED_TURN = 5.5;
/** Seconds from the whistle to the saddle. */
export const STEED_CALL = 0.7;
/** Height of the saddle above the ground, metres, for a horse STEED_HEIGHT tall at the head. */
export const STEED_HEIGHT = 1.9;
export const SADDLE_Y = 1.34;
/** How far above its feet the sitting clip puts the rider's seat. */
export const RIDER_HIP = 0.2;
/** Where the reins end in the rider's fists: to each side, over the seat and before it. */
export const FISTS = { x: 0.045, y: 0.2, z: 0.42 };
/** Stamina per second a gallop costs while foes are about (out of a fight it is free). */
export const GALLOP_STAM = 6;

export type MountCtx = {
  level: number;
  online: boolean;
  zone: ZoneId;
  inCombat: boolean;
  dead: boolean;
  /** the hero is mid-swing, mid-roll or otherwise busy */
  busy: boolean;
};

/** Why the steed will not come now, or null if it will. */
export function mountRefusal(c: MountCtx): string | null {
  if (c.level < STEED_LEVEL) return `No steed answers yet. One is yours at level ${STEED_LEVEL}.`;
  if (c.online) return "Steeds are single-player only for now: the shared realm does not carry riders yet.";
  if (c.dead) return "";
  if (ZONES[c.zone]?.indoor !== false) return "No horse will come in here. Whistle under the open sky.";
  if (c.inCombat) return "Your steed will not come into a fight.";
  if (c.busy) return "";
  return null;
}

/** The speed to ride at for a stick (or keys) pushed `mag` of the way (0..1). */
export function rideSpeed(mag: number, gallop: boolean): number {
  if (mag <= 0.08) return 0;
  return gallop ? STEED_SPEED.gallop : STEED_SPEED.trot * Math.min(1, mag * 1.25);
}

/** Whether a gait is a gallop: a full stick (or Shift), as for a sprint afoot. */
export const galloping = (mag: number, shift: boolean) => shift || mag > 0.92;
