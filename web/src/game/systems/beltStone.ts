import { BOSSES } from "../data/bosses.ts";
import { PATH_EAST, PATH_MAIN, PATH_SHRINE, VOSS } from "../world/layout.ts";
import { FORK } from "./bramRoad.ts";
import { TOWN, kingdomRoute } from "./onward.ts";

/**
 * The waystone by the Green Gate, with Bram's belt cut round it. While Cookie stands it is a mossy stone. Once she is down his
 * name burns on it to the gate's three notes, somebody has chalked the way from her button to his belt, and whoever reads it is
 * sent back to the forest: at once by a run of sparks along the road, and by the objective when the Green Gate's own quest is
 * behind them. When he has fallen it is at rest, with flowers. It opens nothing and holds nothing shut; how far a character has
 * followed it is kept on this device only, and losing it costs them one more reading.
 */
type At = { x: number; z: number };
/** the best place first: by the road, on the forest's side, short of the gate */
const PLACES: readonly At[] = [96, 94, 98, 92, 90].flatMap((x) => [5, 5.8, -5, -5.8].map((z) => ({ x, z })));
export const STONE_R = 0.85;

/** Where it stands, turned to whoever comes along the road from the village. */
export function stoneSpot(open: (x: number, z: number) => boolean = () => true): At & { yaw: number } {
  const room = (p: At) => [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].every(([dx, dz]) => open(p.x + dx * STONE_R, p.z + dz * STONE_R));
  const p = PLACES.find(room) ?? PLACES[0];
  return { ...p, yaw: Math.atan2(-7, -p.z) };
}

/** The sparks that run back from it toward the bridge, in the order they fly. */
export const trail = (from: At): At[] => {
  const back = PATH_EAST.filter(([x]) => x < from.x - 2 && x > from.x - 34).slice().reverse(), out: At[] = [];
  for (const [x, z] of back) if (!out.length || Math.hypot(out[out.length - 1].x - x, out[out.length - 1].z - z) > 2.4) out.push({ x, z });
  return out;
};
/** seconds from one spark to the next; and until the chalk under the name is read out */
export const FLY = 0.13, SECOND = 5.5;

/** The way back to him, for the objective to point along: through the village, up the forest road, and in by the paw board. */
export const backOver = (): At[] => {
  const far = (p: At, q: At) => Math.hypot(p.x - q.x, p.z - q.z), out: At[] = [{ x: VOSS.x, z: VOSS.z }];
  const add = (path: readonly (readonly number[])[], gap: number) => { for (const [x, z] of path) if (far(out[out.length - 1], { x, z }) >= gap) out.push({ x, z }); };
  add(PATH_EAST.slice().reverse().filter(([x]) => x < VOSS.x && x > 8), 14);
  add(PATH_MAIN.filter(([, z]) => z > 4 && z < FORK.z - 8), 14);
  out.push(FORK);
  add(PATH_SHRINE.filter(([x, z]) => far({ x, z }, BOSSES.bram) > BOSSES.bram.r + 3), 7);
  return out;
};
/** the same out of Harrenvale: by the west gate and down the Kingsroad */
export const backKingdom = (): At[] => { const r = kingdomRoute(); return [...r.slice(0, r.findIndex((p) => p === TOWN[1]) + 1).reverse(), { x: -205, z: 0 }]; };

/** null: not read. back: sent back to the forest. there: has come to his stones. */
export type Sent = null | "back" | "there";
export const readSent = (raw: string | null): Sent => (raw === "back" || raw === "there" ? raw : null);
export const arrived = (x: number, z: number) => Math.hypot(x - BOSSES.bram.x, z - BOSSES.bram.z) < 24;

export type Mood = "dark" | "stands" | "fallen";
export const STONE = {
  label: "Read the waystone",
  dark: ["A broad belt is cut all the way round the stone. Moss has filled the name on its plate."],
  stands: ["A broad belt, cut round the stone, and a name on its plate: BRAM. It hums with the gate's three notes.", "Under it, in chalk: \"I know this belt. It is Bram's. Look for him back in the forest. Voss.\""],
  fallen: ["BRAM. There are flowers at the foot of the stone, and in fresh chalk: \"At rest in his forest. Voss.\""],
  goal: { text: "Return to the forest", sub: "The belt is Bram's. Follow the paw board to the old stones" },
} as const;
