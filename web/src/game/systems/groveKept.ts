import { CLEARINGS } from "../world/layout.ts";

/**
 * Bram's grove once he has fallen: candles on the low stones and at the feet of the tall ones, roses beside them, and on the
 * tall stone by the road his belt and a slate with the oath's open hand. The people of Hearthfen bring them, so nothing appears
 * under anybody's eyes: the grove is found so by whoever comes back to it. He can be called back to fight among the stones, so
 * none of it is solid, and the candles are out while he is up.
 */
export const GROVE = CLEARINGS.find((c) => c.name === "shrine")!;
export type Stone = { x: number; z: number; tall: number };

/** the stones as world/overworld.ts stands them: six about the altar, eight about those */
export const STONES: readonly Stone[] = [
  ...[4.2, 2.1, 3.6, 1.2, 4.4, 2.6].map((tall, i) => ({ r: 4.5, a: (i / 6) * Math.PI * 2 - 0.5, tall })),
  ...Array.from({ length: 8 }, (_, i) => ({ r: 9.5, a: (i / 8) * Math.PI * 2, tall: i % 2 ? 2.2 : 1.2 })),
].map(({ r, a, tall }) => ({ x: GROVE.x + Math.cos(a) * r, z: GROVE.z + Math.sin(a) * r, tall }));
/** the one that tells of him: the tallest, beside the road where it comes in */
export const TOLD = STONES[4];
/** its slate looks down the road, at whoever walks up */
export const TOLD_YAW = Math.atan2(29 - TOLD.x, 112.3 - TOLD.z);

/** `top`: set on a low stone's flat head, that high above the grove's ground; otherwise it stands on the ground */
export type Gift = { x: number; z: number; yaw: number; size: number; top?: number };
/** where a gift stands before a stone, on the side given (0: toward whoever comes in by the road) */
const before = (s: Stone, turn: number, out: number, size: number): Gift => {
  const yaw = Math.atan2(29 - s.x, 112.3 - s.z) + turn;
  return { x: s.x + Math.sin(yaw) * out, z: s.z + Math.cos(yaw) * out, yaw, size };
};
const low = (s: Stone, i: number): Gift => ({ x: s.x, z: s.z, yaw: i * 1.7, size: 0.95 + (i % 3) * 0.12, top: s.tall - 0.22 });

export const CANDLES: readonly Gift[] = [
  before(TOLD, 0.75, 0.95, 1.5), before(TOLD, -0.85, 1, 1.25),
  ...STONES.filter((s) => s.tall < 1.5).map(low),
  before(STONES[5], 0.4, 0.9, 1.2), before(STONES[2], 0.3, 0.9, 1.2), before(STONES[9], 0.5, 0.95, 1.3), before(STONES[11], -0.5, 0.95, 1.3),
];
export const SHEAVES: readonly Gift[] = [
  before(TOLD, 0.1, 0.85, 1.7), before(TOLD, 1.35, 0.85, 1.35), before(TOLD, -1.45, 0.85, 1.4),
  before(STONES[9], -0.25, 0.8, 1.5), before(STONES[11], 0.25, 0.8, 1.5), before(STONES[10], 0.5, 0.8, 1.3), before(STONES[3], 0.1, 0.8, 1.4), before(STONES[5], -0.35, 0.8, 1.3), before(STONES[0], 0.2, 0.8, 1.3),
];

/** how far somebody has to have gone before the grove has been seen to */
export const AWAY = 32;
/** the stretch of road the belted oak stands on: his belt goes from there to his stone, so nobody may be by it either */
export const OAKS = { x: 18, z: 109 };
/**
 * Whether the grove is kept. `first`: the first look at the world since coming in, so whatever it shows was always so.
 * Whose prize is still owed has no say: a friend who joins after the fight has none, and finds the grove kept all the same.
 */
export function kept(was: boolean, now: { green: boolean; first: boolean; x: number; z: number }): boolean {
  if (!now.green) return false;
  if (was) return true;
  return now.first || [GROVE, OAKS].every((s) => Math.hypot(now.x - s.x, now.z - s.z) > AWAY);
}
const NEXT = 0.12;
/** how many have caught */
export const burning = (lit: number) => (lit <= 0 ? 0 : Math.min(CANDLES.length, Math.ceil(lit / NEXT)));
/** How bright a flame burns, 0..1.2: each to its own time, and out while he is up. `lit`: seconds they have been burning. */
export const flame = (i: number, t: number, lit: number) => Math.max(0, Math.min(1, (lit - i * NEXT) / 0.5)) * (1 + 0.1 * Math.sin(t * 7.3 + i * 2.1) + 0.07 * Math.sin(t * 13.7 + i * 5.3));

export const TALE = {
  name: "Bram's stone",
  place: "The old oath grove",
  lines: [
    "An open hand in lime wash. Under it hangs a belt too long for any man, its buckle cracked across.",
    "\"BRAM, WARDEN. He was told to close this road behind the last household.\"",
    "\"He stood in the way and held it open, until the trees grew through him.\"",
    "Fresh roses, and the candles are new. Somebody has been walking up from Hearthfen. The road is open.",
  ],
} as const;
