import { DUN } from "../world/layout.ts";

/**
 * The way in to Cookie, and the way on from it. Curtains hang shut across the end of the nursery passage under Cookie's own face;
 * they part, and the lamps and button eyes light, as the player comes through the nursery door. Across the courtyard a
 * bear's paw is on the far gate, and two of Bram's lanterns stand cold beside it: they catch when Cookie falls.
 */
const A = DUN.arena;
/** where the theatre stands: just inside the end of the passage */
export const ARCH = { x: A.x, z: A.z - A.r - 0.7 };
/** the carpets: from the nursery door to Cookie's feet, and from the music box to the gate, clear of the letter block beside it */
export const CARPET = { in: { x: A.x, z: DUN.galleryZ1 + 0.6 }, out: { x: A.x - 0.35, z: A.z + 3.4 } };
export const GATE_POSTS = [{ x: A.x - 3.3, z: A.z + 12.6 }, { x: A.x + 3.3, z: A.z + 12.8 }];
/** the far gate's face, and how high the paw is on it */
export const PAW = { y: 2.8, z: -0.23 };

/** half the arch's opening, and how wide a curtain hangs shut and drawn back */
export const OPENING = 1.75;
export const SHUT = 1.9;
export const DRAWN = 0.52;
/** how long the curtains take, how long the lamps after them, and how far one gate lantern is behind the other */
export const PART = 1.15;
export const LAMPS = 0.8;
export const NEXT = 0.45;

const ease = (k: number) => { const c = Math.max(0, Math.min(1, k)); return c * c * (3 - 2 * c); };
/** They part for whoever is through the nursery door, and shut again behind a player who has gone back up the gallery. */
export const cued = (was: boolean, z: number, down: boolean) => down || z > DUN.galleryZ1 - 0.4 || (was && z > DUN.galleryZ1 - 14);
/** How wide each curtain is, this long after the cue. */
export const curtain = (since: number | null) => SHUT + (DRAWN - SHUT) * (since === null ? 0 : ease(since / PART));
/** The arch's lamps: a flicker first, then steady. */
export const lampsAt = (since: number | null) => (since === null ? 0 : since < LAMPS ? ease(since / LAMPS) * (0.75 + 0.25 * Math.sin(since * 38)) : 1);
/** A gate lantern, this long after they began to catch. */
export const gateAt = (since: number | null, i: number) => (since === null ? 0 : ease((since - i * NEXT) / 0.7));
/** All there is to see is over by then. */
export const DONE = Math.max(PART, LAMPS, NEXT + 0.7) + 0.05;
/** Where the middle of the nursery door is once it has turned by `yaw` on its left edge. Open, it lies along the passage wall. */
export const nurseryLeaf = (yaw: number) => ({ x: A.x - 2.2 + Math.cos(yaw) * 2.2 - Math.sin(yaw) * 0.3, z: DUN.galleryZ1 - Math.sin(yaw) * 2.2 });
