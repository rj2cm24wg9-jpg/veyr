/**
 * The first thing to discover (Docs/design/GAMEPLAY_EXPERIENCE_AND_CAMPAIGN_DESIGN.md, stage B, 6:30 to 8:00): a tin soldier
 * on the road sends a newcomer to the box by the creek. The box is the game's own find (data/explore.ts, c_over_mill); this is
 * only the way to it. Nothing is saved but a note on this device: "" not picked up, "read" looking, "done" found, "over".
 */
export const BOX = { x: -58, z: 34 } as const;
/** the box's own words when it is opened, which is how the lead hears of it */
export const BOX_TOAST = "A trapper's box, nailed shut against the damp.";
export const FOUND_MS = 12_000;
export const TOY_LEVEL = 4;
export type ToyState = "" | "read" | "done" | "over";

export type ToyCard = { title: string; sub: string; done: boolean };
export function toyCard(state: ToyState): ToyCard | null {
  if (state === "read") return { title: "A soldier, lost", sub: "Scratched underneath: \"by the creek\". West.", done: false };
  if (state === "done") return { title: "Found by the creek", sub: "Keep the copper for Mara.", done: true };
  return null;
}

/** The soldier lies on the road once Tanic has seen the knife, for a character still new. */
export const soldierLies = (state: ToyState, v: { ember: boolean; level: number }) => state === "" && v.ember && v.level <= TOY_LEVEL;

/** Opening the box ends the lead, with the good news only for someone who was looking. */
export const opened = (state: ToyState): ToyState => (state === "read" ? "done" : state === "done" ? "done" : "over");

/** The camera looks at a point this far above the player's feet, and (on a wide screen) this far to their right. */
export const AIM = { up: 1.55, side: 0.405 } as const;
export type Sight = { ground: (x: number, z: number) => number; side: number };

/**
 * Which way, from the camera of the last frame: metres from the player and the angle to turn, clockwise from straight ahead.
 * `eye` is the camera's world matrix. The player is where its line of sight comes down to the height it looks at, at any
 * zoom or pitch; `sight` is null in first person, where the camera is the player.
 */
export function wayTo(eye: ArrayLike<number>, to: { x: number; z: number }, sight: Sight | null) {
  const l = Math.hypot(eye[8], eye[10]) || 1, fx = -eye[8] / l, fz = -eye[10] / l;
  let px = eye[12], pz = eye[14];
  if (sight) {
    const down = eye[9]; // the matrix's third column points backwards, so this is how steeply the camera looks down
    let y = eye[13] - 3;
    for (let n = 0; n < 2; n++) {
      // nearly level, the line never comes down: assume the usual distance
      const t = down > 0.05 ? (eye[13] - y) / down : 5.8 / l;
      px = eye[12] - eye[8] * t - eye[0] * sight.side;
      pz = eye[14] - eye[10] * t - eye[2] * sight.side;
      y = sight.ground(px, pz) + AIM.up;
    }
  }
  const dx = to.x - px, dz = to.z - pz;
  return { dist: Math.hypot(dx, dz), turn: Math.atan2(fx * dz - fz * dx, fx * dx + fz * dz) };
}
