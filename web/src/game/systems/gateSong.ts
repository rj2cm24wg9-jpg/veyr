import { BOSSES } from "../data/bosses.ts";
import { GATE, HILL, PATH_MAIN } from "../world/layout.ts";

/**
 * The gate's three notes. Once Cookie is down, the Green Gate over the river sounds the first three notes of the lullaby, and
 * toy pines on the castle hill lean to hear it. Seen from the hill, the gate lies straight past Bram's stones, so they lean his
 * way. When he falls it is quiet and they stand up again. Read from the world's own flags: nothing is saved, asked or gated.
 */
export type Pine = { x: number; z: number; /** which of the two trees */ kind: 0 | 1; size: number; yaw: number; /** the way it leans */ to: number };

/** the lullaby's first three, an octave down */
export const NOTES = [329.63, 392, 329.63] as const;
/** seconds from one note to the next; how long the pines hold after the last; and from one singing to the next */
export const BEAT = 0.75, HOLD = 2.6, AGAIN = 15;
/** how far over they stand between singings, and at each note: 1 is as far as they go */
export const REST = 0.42;
const PUSH = [0.62, 0.82, 1];
/** how long the first singing waits after the lanterns have caught, so that each is told by itself */
export const AFTER = 2.5;

/** how far off the middle of the road: beyond the lanterns, and before the forest closes in */
export const OFF = 5;
/** Where the pines would stand: a pair before the castle's front, then down the open edges of the hill road, by turns. */
const WANTED: readonly (readonly [number, number])[] = [[11, 157], [-11, 157], ...[151, 146.5, 142, 137.5, 133, 128.5].map((z, i): [number, number] => {
  const at = PATH_MAIN.reduce((p, q) => (Math.abs(q[1] - z) < Math.abs(p[1] - z) ? q : p));
  return [at[0] + (i % 2 ? -1 : 1) * (OFF + 0.8), z];
})];
const nearRoad = (x: number, z: number) => Math.min(...PATH_MAIN.map(([a, b]) => Math.hypot(a - x, b - z)));

/** Each in the nearest place to its own with room for it: clear of the road, the lanterns and one another. */
export function pines(open: (x: number, z: number) => boolean = () => true, posts: readonly { x: number; z: number }[] = []): Pine[] {
  const out: Pine[] = [];
  WANTED.forEach(([wx, wz], i) => {
    for (let k = 0; k < 60; k++) {
      const a = k * 2.4, r = 0.5 * Math.sqrt(k), x = wx + Math.cos(a) * r, z = wz + Math.sin(a) * r;
      const room = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].every(([dx, dz]) => open(x + dx * 1.2, z + dz * 1.2));
      if (!room || nearRoad(x, z) < OFF || posts.some((p) => Math.hypot(p.x - x, p.z - z) < 2.5) || out.some((p) => Math.hypot(p.x - x, p.z - z) < 4)) continue;
      out.push({ x, z, kind: (i % 2) as 0 | 1, size: 0.8 + 0.2 * Math.abs(Math.sin(i * 2.3)), yaw: i * 1.9, to: Math.atan2(BOSSES.bram.x - x, BOSSES.bram.z - z) });
      return;
    }
  });
  return out;
}

/** How loud it is from here, 0 where it is not heard: over the hill down to the turning, louder on the way, and full at the gate. */
export function loud(x: number, z: number): number {
  const gate = Math.hypot(GATE.x - x, GATE.z - z);
  if (gate < 34) return 0.24;
  return Math.hypot(HILL.x - x, HILL.z - z) < 95 ? 0.07 + 0.08 * Math.max(0, Math.min(1, (225 - gate) / 80)) : 0;
}
export const atGate = (x: number, z: number) => Math.hypot(GATE.x - x, GATE.z - z) < 34;

/** How many notes have sounded `since` seconds into a singing. */
export const sung = (since: number) => Math.max(0, Math.min(NOTES.length, Math.floor(since / BEAT) + 1));
/** How far over the pines are drawn, `since` seconds into a singing: further at each note, held, and let go. */
export function lean(since: number | null): number {
  if (since === null) return REST;
  const n = sung(since);
  return since < BEAT * (NOTES.length - 1) + HOLD ? PUSH[n - 1] ?? REST : REST;
}

export const SONG_LINES = {
  hill: "Three notes, from the gate over the river. The toy pines lean to hear them, toward the old stones.",
  gate: "The gate sounds three notes. Far off on the castle hill, the pines are leaning toward the old stones.",
} as const;
