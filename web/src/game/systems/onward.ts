import { MINE_ENTRANCE } from "../data/mining.ts";
import { smoothPath } from "../engine/noise.ts";
import { PATH_EAST, PATH_MAIN } from "../world/layout.ts";
import { FORK, beside, type Post } from "./bramRoad.ts";

/**
 * The way on from Bram: once his lanterns have turned green, others catch where the grove road comes out, and go south through
 * Hearthfen, over the bridge and through the Green Gate, and on past Harrenvale to the old mine in its quarry, where the Shift
 * Below waits. At its mouth the wheel over the shaft is still until somebody comes, and then it turns with nobody at the crank.
 *
 * It opens no door and holds none shut. What burns is read from the world's flags; how far a character has followed it is kept
 * on this device only, so losing it costs them one walk past a lantern.
 */
type At = { x: number; z: number };
/** a pick board: on which post it hangs, which way it points, and what is said of it */
export type Board = { post: number; yaw: number; line: string };
export type Leg = { posts: Post[]; boards: Board[] };

/** the yaw that turns a board's point (+x in its model) along (dx, dz); beside a road it leans in, to show its face to whoever walks up */
const point = (dx: number, dz: number) => Math.atan2(-dz, dx);
const PICK = "A miner's pick in lime wash. ";

/** Hearthfen's side: from where the grove road comes out to the Kingsroad's end. */
export function overLeg(open: (x: number, z: number) => boolean = () => true): Leg {
  // straight ahead of whoever comes back from the stones, its lantern out over the board
  const first = [[-3.4, -0.6], [-3.9, -1.4], [-3.6, 0.6], [-4.4, -2.2]].map(([dx, dz]) => ({ x: FORK.x + dx, z: FORK.z + dz, yaw: Math.PI })).find((p) => open(p.x, p.z)) ?? { x: FORK.x - 3.4, z: FORK.z - 0.6, yaw: Math.PI };
  const south = beside(PATH_MAIN.filter(([, z]) => z <= 96 && z >= 37).slice().reverse(), 0.1, 13, 2.9, open);
  // out of the village; none on the bridge or under the gate
  const east = [[35, 69], [116, 224]].map(([a, b]) => beside(PATH_EAST.filter(([x]) => x >= a && x <= b), 0.1, 15, 3.4, open));
  const posts = [first, ...south, ...east.flat()];
  return { posts, boards: [
    { post: 0, yaw: point(-0.15, -1), line: PICK + "The old mine lies south: down to Hearthfen, and out along the east road." },
    { post: 1 + south.length, yaw: point(1, -0.6), line: PICK + "The old mine lies east: over the bridge, through the Green Gate, and on to Harrenvale." },
  ] };
}

/** the kingdom's own roads that this follows (world/zones/kingdom.ts lays them; the test keeps the two the same) */
export const KINGSROAD = [[-205, 0], [-160, 0.5], [-138, 2], [-112, -1.5], [-84, 1], [-62, -0.5], [-44, 0]] as const;
export const QUARRY_TRACK = [[4, 58], [28, 61], [56, 55], [82, 47], [104, 42], [116, 41]] as const;
const smooth = (p: readonly (readonly [number, number])[]) => smoothPath(p.map(([x, z]) => [x, z] as [number, number]));
/** Harrenvale's west gate, square and north gate: there is no lantern of this road inside the walls */
export const TOWN: readonly At[] = [{ x: -48, z: 0 }, { x: 0, z: 0 }, { x: 0, z: 50 }];

/** The kingdom's side, in its own metres: the Kingsroad to the west gate, then from the north gate to the quarry. The last two stand by the mouth. */
export function kingdomLeg(open: (x: number, z: number) => boolean = () => true): Leg {
  const west = beside(smooth(KINGSROAD).filter(([x]) => x >= -140 && x <= -58), 0.1, 15, 3.6, open);
  const track = beside(smooth(QUARRY_TRACK).filter(([x]) => x >= 5 && x <= 112), 0.1, 14, 3.1, open);
  const facing = (x: number, z: number) => ({ x, z, yaw: Math.atan2(MINE_ENTRANCE.x + 2 - x, 50 - z) });
  const mouth = [[[117.8, 46.8], [118.4, 48], [118.4, 45.8]], [[116.6, 53.6], [117.4, 54.6], [118, 53]]].map((s) => facing(...((s.find(([x, z]) => open(x, z)) ?? s[0]) as [number, number])));
  return { posts: [...west, ...track, ...mouth], boards: [
    { post: west.length - 1, yaw: point(1, 0.6), line: PICK + "Through Harrenvale, and out by the north gate." },
    { post: west.length, yaw: point(1, 0.15), line: PICK + "Along this track, to the quarry and the old mine." },
  ] };
}
/** how many of the last posts wait for somebody to come to the mouth */
export const AT_MOUTH = 2;

/** Where the objective points for somebody following it: the next lantern on, not a straight line through the hills. */
export function nextOn(route: readonly At[], x: number, z: number): At {
  const far = (p: At) => Math.hypot(p.x - x, p.z - z);
  let i = 0;
  route.forEach((p, k) => { if (far(p) < far(route[i])) i = k; });
  const on = route[i + 1];
  // by it already, or between it and the one after
  return on && (far(route[i]) < 8 || far(on) < Math.hypot(on.x - route[i].x, on.z - route[i].z)) ? on : route[i];
}
/** where the forest road meets the east one, by the bell */
const BELL_TURN: At = { x: 8, z: 4 };
export const overRoute = (): At[] => {
  const { posts, boards } = overLeg(), east = boards[1].post;
  return [...posts.slice(0, east), BELL_TURN, ...posts.slice(east), { x: 228, z: 3 }];
};
export const kingdomRoute = (): At[] => {
  const { posts } = kingdomLeg(), gate = posts.findIndex((p) => p.z > 40);
  return [...posts.slice(0, gate), ...TOWN, ...posts.slice(gate), MINE_ENTRANCE];
};

/** How far a character has come. null: never seen them catch. go: following. heard: stood at the mouth. done: been down. */
export type Stage = null | "go" | "heard" | "done";
export const readStage = (raw: string | null): Stage => (raw === "go" || raw === "heard" || raw === "done" ? raw : null);
/** how near the mouth the wheel starts */
export const COME = 15;
export type Step = { kind: "led" } | { kind: "at"; zone: string; x: number; z: number };

/** The next stage, for a player to whom the way is open. */
export function advance(stage: Stage, step: Step): Stage {
  if (step.kind === "led") return stage ?? "go";
  if (step.zone === "mine") return "done";
  if (step.zone === "kingdom" && stage !== "done" && stage !== "heard" && atMouth(step.x, step.z)) return "heard";
  return stage;
}
export const atMouth = (x: number, z: number) => Math.hypot(x - MINE_ENTRANCE.x, z - MINE_ENTRANCE.z) < COME;

/** The objective line while it is followed, or null to leave it to the quests. `road`: the Green Gate's own quest is behind them. */
export function onwardLine(stage: Stage, road: boolean): { text: string; sub: string } | null {
  if (!road) return null;
  if (stage === "go") return { text: "Follow the new lanterns", sub: "To the old mine in Harrenvale's quarry" };
  if (stage === "heard") return { text: "Go down the old mine", sub: "Cold air is coming up the stair" };
  return null;
}

/** How fast the wheel turns, `since` seconds after somebody came: it jolts, hangs, and then runs. */
export const turning = (since: number) => (since < 0.35 ? 1.6 * (since / 0.35) : since < 1.1 ? 0.12 : Math.min(0.75, 0.12 + (since - 1.1) * 0.35));
/** How much of their light the lanterns by the mouth keep in the cold breath that comes with it. */
export const gutter = (since: number) => (since < 0.2 || since > 2.6 ? 1 : 0.45 + 0.3 * Math.sin(since * 23) * Math.sin(since * 9));
/**
 * The winch, tapped with the pit tally's three notches: three knocks go down, the wheel stops, and three come back from below
 * before it runs on. Seconds since the first knock.
 */
export const KNOCKS = [0, 0.4, 0.8] as const, ANSWERS = [2.6, 3.4, 4.2] as const, TAPPED = 6;
/** the wheel's share of its speed while it listens and answers: it stops, jerks back at each knock, and then runs on */
export const listening = (t: number) => {
  if (t >= TAPPED) return 1;
  const hit = ANSWERS.find((a) => t >= a && t < a + 0.22);
  if (hit !== undefined) return -2.4 * (1 - (t - hit) / 0.22);
  if (t < 0.8) return 1 - t / 0.8;
  return t < ANSWERS[2] + 0.6 ? 0 : (t - ANSWERS[2] - 0.6) / (TAPPED - ANSWERS[2] - 0.6);
};
/** the lanterns by the mouth dip at each answer */
export const answered = (t: number) => {
  const hit = ANSWERS.find((a) => t >= a && t < a + 0.5);
  return hit === undefined ? 1 : 0.25 + 1.5 * (t - hit);
};
/** when the last two catch, one after the other */
export const LAST = [1.5, 2.1] as const;

export const WORDS = {
  led: "By the paw board more lanterns are catching. A miner's pick is painted under the first, and they go south.",
  mouth: ["The Old Mine", "The wheel turns. Nobody is at the crank."],
  sealed: "Eighteen tags for eighteen men, and one more on a nail of its own. The wheel stands still: there is a warden's mark cut in the post. Bram's.",
  tap: "Three notches are cut in the handle, the same three as on the pit tally in Bram's belt. You knock three times.",
  answer: "Three knocks come back up the cable.",
  tally: "Eighteen tags for eighteen men. One more hangs below the line, and it is still swinging.",
} as const;
