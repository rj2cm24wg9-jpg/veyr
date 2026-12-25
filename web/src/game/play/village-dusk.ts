import { walk } from "../world/hearthfen-lanterns.ts";

/**
 * Hearthfen at dusk and dawn (midday is village-noon.ts): who goes round with the lanterns, who lives behind which door, and the ways between. Moved by
 * play/crowd.ts. Cosmetic and per client, like the villagers: the hour is the realm's, the rest is not sent. The lights
 * themselves belong to world/hearthfen-lanterns.ts.
 */

export type Pt = { x: number; z: number; /** stepped over: a garden rail between here and the last point */ hop?: boolean; /** stepped in to or out of: a bench at a table */ step?: boolean };

/** lamplighters set out as the sun goes down; everyone else drifts off between LEAVE and LEAVE + LEAVE_SPREAD */
export const DUSK = 18.2, LEAVE = 19.1, LEAVE_SPREAD = 0.7;
/** lamplighters are up first, to put the lanterns out; everyone else between WAKE and WAKE + WAKE_SPREAD */
export const RISE = 6.1, WAKE = 6.35, WAKE_SPREAD = 0.75;
/** seconds between two people coming out of the same door, and what the first of them spend on a stretch */
export const DOOR_GAP = 3.5, STRETCH = 2.9;
/** when the first and last of them are put out: the sun puts out the last one lit first */
const DOUSE = [6.867, 6.41] as const;
/** the first and last lantern's turn, and where the round begins (Corrin's stall) */
export const ROUND = [18.55, 19.05] as const, ROUND_FROM = { x: 6.4, z: -4.5 };
/** the last hour anybody still walking home in front of you is let finish the walk */
export const LAST_HOME = 22;

export const isEvening = (hour: number) => hour >= DUSK || hour < 4;
export const isMorning = (hour: number) => hour >= 4 && hour < 9;

/** The realm's hour as the crowd last saw it, for the named people's greetings (play/npcs.ts). */
export const villageClock = { hour: 12 };

/** front doors people go in at */
export const HOMES = {
  west: { door: { x: -15.6, z: -0.6 } },
  corner: { door: { x: -15.8, z: 17.6 } },
  hives: { door: { x: 10.9, z: -7 } },
  lane: { door: { x: 11.2, z: 16.1 } },
  north: { door: { x: -7.6, z: 20.4 } },
  east: { door: { x: 17.2, z: 8.5 } },
} satisfies Record<string, { door: Pt }>;
export type HomeId = keyof typeof HOMES;

export type Evening = { home: HomeId; /** goes round with the lanterns first */ lamps?: true; /** where they step over the rail of the bed they tend */ hop?: Pt };

/** By job id (play/village-life.ts). The lamplighters are all among the six people the Low tier has. */
export const EVENINGS: Record<string, Evening> = {
  "stall-sweeper": { home: "hives", lamps: true },
  "gossip-a": { home: "west", lamps: true },
  "gossip-b": { home: "lane", lamps: true },
  "south-bed": { home: "west", lamps: true, hop: { x: -13.2, z: -18.4 } },
  "well-carrier": { home: "corner", lamps: true },
  "road-walker": { home: "east" },
  "west-bed": { home: "west", hop: { x: -17.6, z: 4.6 } },
  "bell-a": { home: "corner" },
  "bell-b": { home: "north" },
  "smithy-sweeper": { home: "lane" },
  "east-bed": { home: "east" },
  "lane-carrier": { home: "west" },
  "north-walker": { home: "north" },
  "bench-a": { home: "lane" },
  "bench-b": { home: "corner" },
  "gate-sweeper": { home: "north" },
};

export type Lantern = { x: number; z: number; /** the hours it is lit and put out */ due: number; out: number; /** the lamp itself, which is in the village's list while it burns */ lamp: Pt };

/**
 * The village's lanterns in the order they are lit, and when. world/hearthfen-lanterns.ts lights them, off the realm's
 * clock, so all players see the same round whether or not anybody walks it; this is so somebody is there as it happens.
 */
export function lanternRound(lamps: readonly Pt[]): Lantern[] {
  // the keep's two gate lamps, far to the north, are on the list and are not the village's
  const order = walk(lamps.filter((l) => Math.hypot(l.x, l.z) < 40), ROUND_FROM);
  return order.map((lamp, i) => ({ x: lamp.x, z: lamp.z, due: ROUND[0] + ((ROUND[1] - ROUND[0]) * i) / Math.max(1, order.length - 1), out: DOUSE[0] + ((DOUSE[1] - DOUSE[0]) * i) / Math.max(1, order.length - 1), lamp }));
}

const rounds = new WeakMap<readonly Pt[], { of: number; round: Lantern[] }>();
/** The round of a live list, which only names every lantern until the village is first drawn, and then those burning. */
export function roundOf(live: readonly Pt[]) {
  let r = rounds.get(live);
  if (!r || live.length > r.of) rounds.set(live, (r = { of: live.length, round: lanternRound(live) }));
  return r.round;
}

/** where somebody can stand to reach a lantern, on the side they come from if there is room */
export function underLamp(l: Pt, from: Pt, clear: (x: number, z: number) => boolean): Pt | null {
  const a0 = Math.atan2(from.x - l.x, from.z - l.z);
  for (const r of [0.6, 0.85, 1.1]) for (const k of [0, 1, -1, 2, -2, 3, -3, 4]) {
    const a = a0 + (k * Math.PI) / 4, p = { x: l.x + Math.sin(a) * r, z: l.z + Math.cos(a) * r };
    if (clear(p.x, p.z)) return p;
  }
  return null;
}

const CELL = 4, REACH = 28;

/**
 * The way from one place to another round the houses: over a coarse grid of the village, joined where a person can
 * walk straight, then pulled tight. `clear` says whether a person can stand at a point, `cell` how coarse the grid is.
 * Null when there is no way.
 */
export function wayHome(from: Pt, to: Pt, clear: (x: number, z: number) => boolean, cell = CELL): Pt[] | null {
  const seen = new Map<string, boolean>();
  const open = (a: Pt, b: Pt) => {
    const key = `${a.x},${a.z}>${b.x},${b.z}`;
    let ok = seen.get(key);
    if (ok === undefined) {
      const d = Math.hypot(b.x - a.x, b.z - a.z), n = Math.max(1, Math.ceil(d / 0.35));
      ok = true;
      for (let i = 1; i <= n && ok; i++) ok = clear(a.x + ((b.x - a.x) * i) / n, a.z + ((b.z - a.z) * i) / n);
      seen.set(key, ok);
    }
    return ok;
  };
  if (open(from, to)) return [to];
  const nodes: Pt[] = [from, to];
  for (let x = -REACH; x <= REACH; x += cell) for (let z = -REACH; z <= REACH; z += cell) if (Math.hypot(x, z) <= REACH && clear(x, z)) nodes.push({ x, z });
  // A*: only the links it looks at are walked, so a short way home is a cheap one
  const cost = nodes.map(() => Infinity), back = nodes.map(() => -1), done = nodes.map(() => false);
  cost[0] = 0;
  for (;;) {
    let at = -1, best = Infinity;
    for (let i = 0; i < nodes.length; i++) {
      const f = cost[i] + Math.hypot(nodes[i].x - to.x, nodes[i].z - to.z);
      if (!done[i] && f < best) { best = f; at = i; }
    }
    if (at < 0) return null;
    if (at === 1) break;
    done[at] = true;
    for (let j = 1; j < nodes.length; j++) {
      const d = Math.hypot(nodes[j].x - nodes[at].x, nodes[j].z - nodes[at].z);
      if (done[j] || d > cell * 1.5 || cost[at] + d >= cost[j] || !open(nodes[at], nodes[j])) continue;
      cost[j] = cost[at] + d;
      back[j] = at;
    }
  }
  const way: Pt[] = [];
  for (let i = 1; i >= 0; i = back[i]) way.unshift(nodes[i]);
  const out: Pt[] = [];
  for (let i = 0; i < way.length - 1; ) {
    let j = Math.min(way.length - 1, i + 5);
    while (j > i + 1 && !open(way[i], way[j])) j--;
    out.push(way[j]);
    i = j;
  }
  return out;
}

/** What background villagers say to you of an evening. Plain good-nights: no quest or story news. */
export const EVENING_LINES = ["Good evening.", "Home for me.", "Mind how you go in the dark.", "That's the day done.", "Evening to you.", "Supper won't wait."];
export const LAMP_LINES = ["Lanterns first, then supper.", "There. That's better."];

/** And first thing in the morning. */
export const MORNING_LINES = ["Morning.", "Good morning to you.", "Up with the hens, are we?", "Slept well, I hope.", "Another day, then.", "Morning. Bit of a chill yet."];
export const DOUSE_LINES = ["Morning. Just seeing to the lanterns.", "Daylight's free. Out you go."];

export const MORNING_HAILS: Record<string, string[]> = {
  tanic: ["Good morning. Good to see you up.", "Come over, if you've a moment."],
  mara: ["Morning. Fire's just caught.", "Mind the sparks."],
  penn: ["Morning. The hives are waking.", "Good morning to you."],
  bramble: ["Morning. Quiet night, that.", "Early start?"],
  sera: ["Morning. Quiet feet, now.", "Good hunting."],
  corrin: ["Good morning! First of the day.", "Just setting out."],
  child1: ["I was up first!", "Can't catch me!"],
  child2: ["Is it breakfast?", "Wait for me!"],
  v1: ["Morning.", "Good morning to you."],
  v2: ["Fine morning for the garden.", "Hello there."],
  v3: ["Morning. Go steady.", "Up already?"],
};

/** The named people's evening versions of their greeting. */
export const EVENING_HAILS: Record<string, string[]> = {
  tanic: ["Still up? So am I.", "Good evening."],
  mara: ["Last of the forge heat, this.", "Evening."],
  penn: ["The hives are asleep. Softly.", "Good evening to you."],
  bramble: ["Dark soon. Stay near the lanterns.", "Evening. All quiet."],
  sera: ["Good light for listening, this.", "Evening."],
  corrin: ["Packing up soon.", "Good evening, friend."],
  child1: ["Not bedtime yet!", "One more game!"],
  child2: ["Is it supper?", "Wait for me!"],
  v1: ["Evening.", "Long day."],
  v2: ["Good evening.", "Time I was in."],
  v3: ["Good night, then.", "Mind your step in the dark."],
};
