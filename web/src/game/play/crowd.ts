import * as THREE from "three";
import { CrowdBatch, type Clip, type Costume, type Outfit, type Person } from "../engine/crowd.ts";
import { HAIL_REST, outfit, type Job } from "./village-life.ts";
import { BACK, NOON, NOON_LAST, NOON_LINES, NOON_SPREAD, PLACES, REPLY_LINES, SIT_LINES, type Place } from "./village-noon.ts";
import { DOOR_GAP, DOUSE_LINES, DUSK, EVENINGS, EVENING_LINES, HOMES, LAMP_LINES, LAST_HOME, LEAVE, LEAVE_SPREAD, MORNING_LINES, RISE, STRETCH, WAKE, WAKE_SPREAD, isEvening, isMorning, roundOf, underLamp, villageClock, wayHome, type Evening, type HomeId, type Lantern, type Pt } from "./village-dusk.ts";
import type { DisposeLater } from "../engine/dispose";
import type { Stop } from "./npcs";
import { SUPPER } from "../world/hearthfen-closing.ts";
import { WIFE } from "../data/second-bell.ts";
import type { YardView } from "./yardView.ts";

/**
 * Background villagers: people at the edges of the street scenes who are there when you talk to nobody. Those with
 * a job (play/village-life.ts) hoe, sweep, carry and walk their rounds; the rest stand and talk in small groups and
 * now and then walk a few steps. They greet you and step aside for you. At dusk (play/village-dusk.ts) some go round
 * with the lanterns, everyone walks home, by night they are indoors, and at dawn they come
 * out one by one, the lanterns are put out, and they go to work.
 * They are scenery: not in the NPC table, not on the minimap, not interactable, never saved, and nothing in
 * combat, quests or the server can see them. Where they gather comes from the stops the named NPCs already use
 * (those spots are known to be walkable), so no zone geometry is read or changed.
 */

export type Spot = { x: number; z: number; r: number; n: number };

export type CrowdTier = "low" | "medium" | "high";

/** people per zone, and the costumes drawn, by tier */
export const CROWD_BUDGET: Record<CrowdTier, { people: number; costumes: number }> = {
  low: { people: 6, costumes: 2 },
  medium: { people: 16, costumes: 4 },
  high: { people: 24, costumes: 5 },
};

/** Body shapes, most needed first: Low draws only the first two. Colours are per person (village-life.ts outfit). */
export const COSTUMES: Costume[] = [
  { boots: 0x3a2c20, cut: "tunic", hat: "cap", height: 1.76 },
  { boots: 0x40301f, cut: "dress", height: 1.66 },
  { boots: 0x3a2c20, cut: "cloak", height: 1.62 },
  { boots: 0x4a3826, cut: "tunic", hat: "straw", height: 1.8 },
  { boots: 0x33271c, cut: "tunic", height: 1.74 },
];

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** mulberry32 */
function stream(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Gathering spots from a zone's NPC stops: places somebody lingers at least six seconds, thinned so no two are
 * within `apart` metres. Each gets a group of two or three, stood a couple of metres off the named person.
 */
export function crowdSpots(stops: Stop[], total: number, apart = 7): Spot[] {
  const lingers = stops.filter((s) => s.wait >= 6);
  const out: Spot[] = [];
  for (const s of lingers) {
    if (out.some((o) => gap(o, s) < apart)) continue;
    out.push({ x: s.x, z: s.z, r: 3.2, n: 2 });
  }
  // fill the budget evenly: 2 each, then a third where there is still room
  let left = total - out.reduce((a, s) => a + s.n, 0);
  for (let i = 0; left > 0 && out.length; i = (i + 1) % out.length) {
    if (out[i].n < 3) {
      out[i].n++;
      left--;
    } else if (out.every((s) => s.n >= 3)) break;
  }
  // too many spots for the budget: keep the first ones
  let used = 0;
  return out.filter((s) => (used + s.n <= total ? ((used += s.n), true) : false));
}

type Member = {
  p: Person;
  batch: number;
  slot: number;
  hx: number;
  hz: number;
  r: number;
  tx: number;
  tz: number;
  wait: number;
  speed: number;
  /** their round, for those with one */
  job: Job | null;
  at: number;
  /** seconds spent walking without getting nearer */
  stuck: number;
  /** seconds you have been stood in their way */
  held: number;
  /** corners left of the way round you, which are not to be cut */
  arc: number;
  /** seconds left of a greeting, and until they may greet again */
  hail: number;
  rest: number;
  said: string;
  heard: number;
  /** their evening, and where in the day they are: at their round, on the way home, indoors, up and putting lanterns out, away to eat, sitting up after supper, gone to market, taking the eggs round, or opening up the market or seeing to supper with the others */
  eve: Evening | null;
  leaves: number;
  wakes: number;
  day: "out" | "going" | "in" | "up" | "noon" | "late" | "shop" | "eggs" | "pot";
  /** the bench they are in or on their way to; and, on the evenings it is their turn to sit up, the one they have then */
  seat: Place | null;
  bench: Place | null;
  /** at market: which place in the queue is theirs, seconds they have been served for (null until it is their turn), whether they have been today, and seconds it will take to set down what they are bringing back */
  queue: number;
  served: number | null;
  shopped: boolean;
  /** opening up, and supper: whether they have seen to their part of it this half of the day, and how far on with it they are: fetching, bringing, setting down, done */
  cooked: boolean;
  part: number;
  load: number;
  /** where they eat at midday, how long after noon they stop work, and whether they have sat down to it */
  place: Place | null;
  late: number;
  sat: boolean;
  /** seconds until they answer somebody who has just sat down */
  answer: number;
  /** seconds left of a breather from their work, and who they have turned to */
  beat: number;
  to: Person | null;
  /** when they may next stop for somebody they meet on the way */
  met: number;
  /** what they answer with, and whether a neighbour and they have said good morning today */
  back: string[];
  greeted: boolean;
  /** seconds left of a stretch on the doorstep, or at their work */
  yawn: number;
  /** the lantern they are going to or reaching up to, and seconds left there once it burns */
  lamp: Lantern | null;
  wick: number;
  /** corners still to walk round before they are where they are going */
  path: Pt[];
  hop: { x: number; z: number; d: number; rise: number } | null;
  /** of an evening and a morning: where they stand by their own door, which way the house is, seconds before they go in (null once they are), and whether they have got there */
  porch: { x: number; z: number; nx: number; nz: number; left: number | null; here: boolean } | null;
};

/** seconds one of a pair speaks before the other answers */
const TURN = 4.5;
/** seconds a greeting stays up, and how much of it they stand still for */
const HAIL = 3.4, HAIL_STILL = 2.2;
/** how much lower a head is on a bench */
const SEATED = 0.42;

type At = { x: number; z: number };
const gap = (a: At, b: At) => Math.hypot(a.x - b.x, a.z - b.z);
/** which way `b` lies from `a` */
const bearing = (a: At, b: At) => Math.atan2(b.x - a.x, b.z - a.z);

/** make for a place, or stay at it */
const aim = (m: { tx: number; tz: number }, a: At) => {
  m.tx = a.x;
  m.tz = a.z;
};
const put = (p: At, a: At) => {
  p.x = a.x;
  p.z = a.z;
};

const turnTo = (p: Person, want: number, step: number) => {
  const diff = Math.atan2(Math.sin(want - p.yaw), Math.cos(want - p.yaw));
  p.yaw += Math.sign(diff) * Math.min(Math.abs(diff), step);
};

/** Which people a tier shows: those with jobs first, in order, then the groups at the spots. */
export function crowdPlan(spots: Spot[], jobs: Job[], tier: CrowdTier, seed: string) {
  const { people, costumes } = CROWD_BUDGET[tier];
  const plan: { spot: Spot; job: Job | null; k: number }[] = [];
  const shapes = COSTUMES.slice(0, costumes);
  for (const job of jobs.slice(0, people)) {
    const s = job.stops[0];
    const fits = shapes.map((c, k) => ({ c, k })).filter((o) => o.c.cut === job.cut);
    const k = fits.length ? fits[hash(job.id) % fits.length].k : 0;
    plan.push({ spot: { x: s.x, z: s.z, r: 0, n: 1 }, job, k });
  }
  for (const spot of spots)
    for (let i = 0; i < spot.n && plan.length < people; i++) plan.push({ spot, job: null, k: (hash(seed + plan.length) >>> 3) % shapes.length });
  return plan;
}

/** hours before LEAVE that those without a lantern to light start for home, so there is light to see them by;
 * seconds spent by the door once there; and the hour by which everybody turns in */
const EARLY = 0.7, LINGER = 20, TURN_IN = 20.5;
/** to whoever comes by as they stand there, and over the shoulder as they go in. Plain words: no quest or story news. */
const DOORSTEP_LINES = ["That's me home. Good evening.", "Good to be off my feet.", "Lanterns look well tonight.", "Get yourself somewhere warm.", "Quiet evening. I like them quiet."];
const NIGHT_LINES = ["Good night.", "Good night to you.", "Sleep well.", "That's me. Good night."];

/** seconds a morning is looked over from the step before work, by those with no lanterns to put out; and what they say as they go */
const LOOK = 6;
const OFF_LINES = ["Well. Work won't do itself.", "Best make a start.", "I'll be off, then. Mind how you go.", "Right. To it."];

/** seconds of work between breathers, how long one shared with a neighbour lasts, and how far off a neighbour may be */
const SPELL = 16, BEAT = 5, CALL = 8;
/** called across to whoever is working nearby, and back. Plain words: no quest or story news. */
const CALL_LINES = ["How goes it?", "Warm work, this.", "All well?", "Nearly done?"];
const ANSWER_LINES = ["Getting there.", "Can't complain.", "Slow but sure.", "Ask me at supper."];

/** how near two people pass before they stop for a word, seconds before either does so again, and how it opens */
const MEET = 2.2, MEET_REST = 45;
const MEET_LINES = ["Busy day?", "Off again?", "How are you keeping?"];

/** as they put their work down for the midday meal, and as they get up from it. Plain words: no quest or story news. */
const DOWN_LINES = ["That's midday.", "That'll keep.", "Time to eat, I'd say."];
const BACK_LINES = ["Back to it, then.", "That was good broth.", "No rest for some."];

/** the end of the day: as they put their work down or meet on the way home, and what comes back. Plain words: no quest or story news. */
const PART_LINES = ["That's me done.", "Enough for one day.", "Lamps are coming on. Home.", "Leave it for the morning."];
const TILL_LINES = ["Till morning, then.", "Good night to you.", "Mind how you go.", "Sleep well."];

/**
 * Market: by twos, a few of them put their work down and go to Corrin's stall. The second waits behind the first, and
 * both behind you if you are at the counter; each asks for what they came for, and carries it back to where they work.
 * Scenery: nothing is bought, no coin changes hands and Corrin's stock is his own. The hour each sets off is by job id.
 */
export const ERRANDS: Record<string, { at: number; ask: string }> = {
  "gossip-a": { at: 10.05, ask: "Nails, Corrin. The long ones." },
  "gossip-b": { at: 10.18, ask: "Any twine left, Corrin?" },
  "west-bed": { at: 10.85, ask: "Onions, please. Don't tell the east bed." },
  "smithy-sweeper": { at: 11, ask: "Lamp oil, if you've any." },
  "south-bed": { at: 14.9, ask: "Has the seed come in? Beans." },
  "stall-sweeper": { at: 15.2, ask: "A new broom head, Corrin. This one's done." },
  "bench-a": { at: 16.2, ask: "A candle or two, please." },
  "bell-b": { at: 16.35, ask: "A bit of paper, Corrin, and ink." },
};
export const COUNTER = { x: 3.6, z: -4.5, face: 1.45 }, QUEUE = [{ x: 2.2, z: -4 }, { x: 1, z: -3.6 }];
/** seconds: asking, then until they have it and say thank you, then until they go; kept waiting by you before they give it up; and setting it down again */
const ASK = 3.6, THANK = 5.2, SERVED = 7.6, PATIENCE = 22, SET_DOWN = 2.6;
/** Plain words: no quest or story news. */
const SHOP_LINES = ["Only a few bits to get.", "Out of everything again, wouldn't you know.", "Corrin will have it. He always has."], ERRAND_LINES = ["I'll just go to the stall.", "Back in a moment.", "Won't be long."];
const BEHIND_LINES = ["Take your time.", "Busy today.", "I'm after you, then."], AFTER_YOU = ["After you. I'm in no hurry.", "You were first. Go on."], LATER_LINES = ["I'll come back later."];
const THANK_LINES = ["Much obliged.", "That's the one. Thank you.", "On the slate, if you would."];

/**
 * The egg round: each morning whoever feeds the hens looks for eggs and takes them to neighbours at their work,
 * one after another. Each stops, has theirs and puts it down by them; then it is home to the well with an empty basket.
 * Everybody in it is on every tier. Scenery: nothing is picked up, given to you or saved.
 */
export const EGGS = { by: "well-carrier", at: 9.02, last: 9.52, end: 10.4, nest: { x: -8.3, z: -4.4, face: -1.75 } };
export const EGGS_TO = [
  { id: "stall-sweeper", going: ["Eggs for the stalls first. Walk with me, if you like."], give: "Two for you. Still warm.", back: "Bless you. And the hens." },
  { id: "gossip-b", going: ["These are for the basket weaver. Mind the shells."], give: "Yours. Brown ones, this time.", back: "Lovely. I'll save you a basket." },
  { id: "south-bed", going: ["Last ones are for the south bed. It's a fair walk."], give: "Over the rail. Don't drop them.", back: "I dropped one. Once." },
];
/** seconds spent looking for them, how near is near enough to hand them over (and over a rail), how long a handover takes, how long she waits for somebody busy, and how near and for how long you keep her company to be thanked for it */
const LOOKING = 6, HAND = 1.9, OVER = 2.8, HANDED = HAIL + 2, HOLD_ON = 26, COMPANY = 6, COMPANY_FOR = 15;
/** Plain words: no quest or story news. */
const LAID_LINES = ["Six today. Good girls.", "There you are. And another.", "Somebody's been busy."], EMPTY_LINES = ["All gone. Back to the well.", "That's the lot, bar the walk home."];
const ROUND_LINES = ["That's everybody fed."], ROUND_WITH_YOU = ["That's the lot. Thanks for the company."];

/**
 * Supper: late in the afternoon the basket weaver puts her withies down and goes to the long table to start it, and
 * three neighbours each bring something in from where they work: water, cabbages, flour off the wagon. Each has a word
 * with her and sets it down; once all of it is in they go back to work, and she sees to the pot until the lanterns want
 * lighting. Everybody in it is on every tier. Scenery: nothing is cooked, given to you or saved.
 */
const byTable = (u: number, v: number) => { const c = Math.cos(SUPPER.yaw), s = Math.sin(SUPPER.yaw); return { x: SUPPER.x + u * c + v * s, z: SUPPER.z - u * s + v * c }; };
type Stand = Pt & { face: number };
/** what one of them brings, or comes to do: where they stand with it, where it is fetched from if that is not their first stop, and what is said */
type Bring = Pt & { at: number; clip: Clip; off: string; way: string; give: string; back: string; from?: Stand; /** work done there, facing it, with nothing carried */ job?: { clip: Clip; face: number; for: number } };
/** something several of them do together: who sees to it and where, the hours they start, are waited for until and are back at work by */
type Gathering = Stand & {
  by: string; at: number; last: number; close: number; end: number; brings: Record<string, Bring>;
  /** somewhere they see to first, and what they do once at it, turn about */
  first?: Stand; clips: [Clip, Clip]; stays: boolean;
  /** as they start, while they wait, after; from the others when theirs is done; all in, the same if you walked with somebody, and what comes back */
  start: string[]; waiting: string[]; after: string[]; brought: string[]; allIn: string[]; withYou: string[]; off: string[];
};
/** Plain words, all of these: no quest or story news. */
export const BRINGS: Record<string, Bring> = {
  "well-carrier": { at: 17.1, ...byTable(0.15, 1.95), clip: "draw", off: "Supper wants water. Walk with me, if you like.", way: "Water for the pot. Mind your feet.", give: "Water. Cold as you like.", back: "Set it by me. Bless you." },
  "south-bed": { at: 17.06, ...byTable(-0.4, 3.05), clip: "stow", off: "Cabbages for supper. The good ones.", way: "These are for the pot. Come along, if you like.", give: "Cabbages. I've had the slugs off.", back: "All of them, I hope." },
  "road-walker": { at: 17.04, ...byTable(-1.95, 2), clip: "stow", off: "Flour's somewhere under all this.", way: "Flour for supper. Heavier than it looks.", give: "Flour, off the wagon.", back: "There's dumplings, then." },
};
export const POT: Gathering = {
  by: "gossip-b", at: 17.02, last: 17.4, close: 18, end: 18.14, ...byTable(-0.9, 1.8), face: SUPPER.yaw + Math.PI, brings: BRINGS, clips: ["stow", "feed"], stays: true,
  start: ["Supper won't make itself.", "Pot on. Who's fetching?"], waiting: ["Water, cabbage and flour. They're bringing it now.", "It all comes in at once. You'll see."],
  after: ["It wants an hour yet.", "Smells of supper already.", "Stir, and wait. That's all it is."], brought: ["That's mine brought.", "She'll have it on in no time."],
  allIn: ["That's everything. Off you go, it wants an hour."], withYou: ["That's everything. And thank you for walking it in."], off: ["Call us when it's ready.", "Don't let it catch."],
};
/**
 * Opening up: once everybody is out of a morning, the stall sweeper clears up after whoever sat late at the long table
 * and then sweeps before Corrin's stall, while the carter brings goods off the wagon, the basket weaver brings baskets,
 * and whoever mends the rail knocks a post of the stall tight. When it is all done she calls it open, and they go to
 * work. Everybody in it is on every tier. Scenery: Corrin trades at all hours, and his stock is his own.
 */
export const OPENING: Gathering = {
  by: "stall-sweeper", at: 8.02, last: 8.4, close: 8.88, end: 8.98, x: 2.6, z: -5.2, face: 1.2, first: { ...byTable(-0.9, 1.8), face: SUPPER.yaw + Math.PI }, clips: ["sweep", "sweep"], stays: false,
  brings: {
    "road-walker": { at: 8.04, x: 4.2, z: -5.6, clip: "stow", off: "Stall wants stocking. Walk up with me, if you like.", way: "First load of the day. Corrin'll be glad of it.", give: "That's the wagon's lot for the stall.", back: "By the counter. Mind my clean boards." },
    "gossip-b": { at: 8.08, x: 4.2, z: -3.2, from: { x: 2.2, z: -10.6, face: 0.97 }, clip: "stow", off: "Two baskets done. They can go up to the stall.", way: "Baskets for Corrin to sell. My best ones.", give: "Baskets. He can hang them where he likes.", back: "They'll be gone by noon." },
    "gossip-a": { at: 8.06, x: 4.9, z: -6.75, from: { x: 7.2, z: -16.6, face: -2.6 }, clip: "stow", off: "One post up at the stall's working loose.", way: "Never without a mallet. Come and see, if you like.", give: "Stand clear. This post wants a knock.", back: "Go on. I'll hold my ears.", job: { clip: "hammer", face: 0, for: 6 } },
  },
  start: ["Table first. Somebody sat up late.", "Crumbs. That'll be last night's two."], waiting: ["Swept, stocked and standing. Then it's open.", "I sweep, they carry. It's how it's always done."],
  after: ["Open. Go and see what Corrin has."], brought: ["That's my part done.", "She likes it just so."],
  allIn: ["Swept, stocked and standing. That's us open."], withYou: ["That's us open. And you're the first through. Thank you."], off: ["To work, then.", "Good trade to him."],
};
/** seconds spent fetching it, and between one and the next going back to work */
const FETCH = 7, FILE_OFF = 1.6;
/** whichever of the two this half of the day has */
const gathering = (hour: number) => (hour < 12 ? OPENING : POT);

/**
 * After supper: two of them sit up under the lantern at the market's long table while the rest turn in, a different two
 * each evening. All six are on every tier, so a phone sees who a desktop does. They sit until UP, which gets them
 * home before the road is anybody else's; SAT is when whoever has only just come finds them there already.
 */
export const SITTERS = [["gossip-a", "gossip-b"], ["stall-sweeper", "south-bed"], ["well-carrier", "road-walker"], ["gossip-b", "stall-sweeper"], ["well-carrier", "gossip-a"], ["road-walker", "south-bed"]] as const;
const BENCHES = [PLACES["stall-sweeper"], PLACES["well-carrier"]];
export const SAT = 19.3, UP = 20.16;
/** the hour they are in by, and seconds they stand at their door first */
const ABED = 20.9, LAST_LOOK = 13;
/** how near, and for how many seconds, you stand by them before one has a word for you, and then the other */
const BESIDE = 4.5, STAY = [2.5, 16];
/** what they say to each other, turn about. Plain words: no quest or story news. */
const TALKS = [
  ["Long day.", "They're all long.", "This one's done, though."],
  ["My back's had a word with me.", "What did it say?", "Sit down."],
  ["Quiet, with the stalls shut.", "Best part of the day.", "Don't tell Corrin."],
  ["Any of that broth left?", "You had the last of it.", "So I did."],
  ["Who's up first tomorrow?", "You are. You always are.", "Somebody has to be."],
  ["Lanterns are all lit.", "So they are.", "Looks well, doesn't it?"],
];
/** and to you, about their own work or the market in the morning */
export const TOMORROW: Record<string, string[]> = {
  "stall-sweeper": ["Evening. I sweep the stalls first thing. Come by after.", "Sit a while. Market's open again in the morning."],
  "gossip-a": ["Evening. That rail wants mending tomorrow. Again.", "Rest your feet. I've a hammer to swing in the morning."],
  "gossip-b": ["Evening. I've a basket to finish tomorrow.", "Stay a bit. It's back to the withies in the morning."],
  "well-carrier": ["Evening. Water first tomorrow, then the hens.", "Sit a while. The hens won't, come morning."],
  "south-bed": ["Evening. The south bed wants hoeing tomorrow.", "Rest while you can. Weeds don't, and nor do I tomorrow."],
  "road-walker": ["Evening. Half that wagon's still to unload tomorrow.", "Stay a bit. It's all lifting for me in the morning."],
};
const JOIN_LINES = ["Room for one more?", "Not abed yet?", "Mind if I sit?"], JOINED_LINES = ["There you are.", "Sit, sit.", "I kept you a place."];
const BED_LINES = ["Well. That's me for bed.", "Up we get, then.", "I'll be asleep before I'm in."], BED_TO_YOU = ["We're for our beds. Good night to you.", "That's us. Good night, and thanks for stopping."];

/** whether the miner's wife, at her table by the west door, has that place or stands between it and the door */
const inHerWay = (door: Pt, p: Pt) => [0, 0.25, 0.5, 0.75, 1].some((k) => gap(WIFE, { x: door.x + (p.x - door.x) * k, z: door.z + (p.z - door.z) * k }) < 0.75);

/** hours that those with a lantern to put out are up before they need be, for a word on the step; no earlier, or the village stirs in the dark */
const EARLIER = 0.03;
/** the start of it: what comes back to whoever sets off for work, the first good morning to a neighbour, and what comes back to that */
const GO_LINES = ["Mind how you go.", "I'm not far behind you.", "See you at midday.", "Go easy."];
const GREET_LINES = ["Morning, neighbour.", "You're up early.", "Fair morning for it."];
const GREETED_LINES = ["Morning to you.", "Same as ever.", "It'll do.", "Morning. Sleep all right?"];

/** the way round the houses from one place to another, or straight there when there is none */
const way = (m: Member, from: Pt, to: Pt, clear: (x: number, z: number) => boolean) => {
  m.path.push(...(wayHome(from, to, clear) ?? [to]));
};

/** the way to their work: where there is no finding a way in (the well has a yard's width to come at it by), in by the next place on their round, as they do all day */
const toWork = (m: Member, from: Pt, to: Pt, clear: (x: number, z: number) => boolean) => {
  const by = m.job!.stops[1], steps = wayHome(from, to, clear), round = steps ? null : wayHome(from, by, clear);
  m.path.push(...(steps ?? (round ? [...round, { x: to.x, z: to.z }] : [to])));
};

/** and from it to somewhere else: out by that same next place when there is no other way out */
const outOf = (m: Member, from: Pt, to: Pt, clear: (x: number, z: number) => boolean) => {
  const by = m.job!.stops[1], steps = wayHome(from, to, clear), round = steps ? null : wayHome(by, to, clear);
  m.path.push(...(steps ?? (round ? [{ x: by.x, z: by.z }, ...round] : [{ x: to.x, z: to.z }])));
};

/** lamplighters step out: the round will not wait for them */
const LAMP_PACE = 1.5;

/** The points to walk through to get from one place to another without brushing anything; none when the straight way will do. */
function around(from: Pt, to: Pt, clear: (x: number, z: number) => boolean): Pt[] {
  const dx = to.x - from.x, dz = to.z - from.z, d = Math.hypot(dx, dz);
  const open = (a: Pt, b: Pt) => {
    const n = Math.ceil(gap(b, a) / 0.25);
    for (let i = 1; i < n; i++) if (!clear(a.x + ((b.x - a.x) * i) / n, a.z + ((b.z - a.z) * i) / n)) return false;
    return true;
  };
  // somebody working among the pumpkins squeezes in as they always have
  if (d < 1 || !clear(to.x, to.z) || open(from, to)) return [];
  let first = -1, last = 0;
  for (let s = 0; s < d; s += 0.25) if (!clear(from.x + (dx * s) / d, from.z + (dz * s) / d)) { if (first < 0) first = s; last = s; }
  // one thing in the way: a step to the nearer side as they come up to it, and back as they leave it
  const past = (side: number) => {
    const at = (s: number) => ({ x: from.x + (dx * s - dz * side) / d, z: from.z + (dz * s + dx * side) / d });
    const a = at(Math.max(d * 0.1, first - 0.6)), b = at(Math.min(d * 0.9, last + 0.6));
    return clear(a.x, a.z) && clear(b.x, b.z) && open(from, a) && open(a, b) && open(b, to) ? [a, b, to] : null;
  };
  if (first >= 0) for (let off = 0.2; off <= 3; off += 0.2) for (const side of [1, -1]) {
    // with room to spare where there is any, as people cut their corners
    const way = past(off * side);
    if (way) return past((off + 0.35) * side) ?? way;
  }
  return wayHome(from, to, clear) ?? [];
}

export class Crowd {
  private batches: CrowdBatch[] = [];
  private members: Member[] = [];
  private rand: () => number;
  private clock = 0;
  /** Hearthfen only: the hens and the yard cat, who come and go with the villagers */
  private yard: YardView | null = null;
  private gone = false;
  readonly people: number;
  readonly zone: string;
  /** the village's lanterns in the order they are lit, those burning now, and those somebody is seeing to */
  private round: Lantern[] = [];
  private burning: readonly Pt[] = [];
  private seen = new Set<Lantern>();
  private morning = false;
  /** when each door is next free */
  private doors = new Map<HomeId, number>();
  private started = false;
  private hour = 12;
  /** those sitting up this evening, once it has come; and how their talk stands: which one, how far in, seconds of quiet left, seconds you have been by, who has spoken to you, and seconds since they called it a night */
  private pair: Member[] | null = null;
  private talk = { n: 0, line: 0, quiet: 0, by: 0, told: [] as Member[], end: 0 };
  /** the egg round: whose turn it is (-1 while she is still looking for them), seconds spent on it, where she is making for and when she last looked, and seconds you have walked with her */
  private eggs = { n: -1, t: 0, goal: null as Pt | null, look: 0, with: 0 };
  /** opening up, and supper: seconds you have walked with somebody bringing something, and seconds since the last of it was in */
  private pot = { with: 0, done: 0 };
  /** which evening it is: the same for everyone in the realm, and never the same as the one before, slept through or not */
  private evening = (hour: number) => Math.floor((Date.now() / 90e3 - hour) / 15);

  constructor(parent: THREE.Object3D, zone: string, spots: Spot[], tier: CrowdTier, seed: string, groundAt: (x: number, z: number) => number, jobs: Job[] = []) {
    this.zone = zone;
    // their own file, fetched once the village stands: they are not needed to walk into it
    if (zone === "over") import("./yardView.ts").then(({ YardView }) => { if (!this.gone) this.yard = new YardView(parent, tier, groundAt); }, (e) => console.warn("[yard] not loaded", e));
    this.rand = stream(hash(seed));
    const plan = crowdPlan(spots, jobs, tier, seed);
    this.people = plan.length;
    const wear: Outfit[][] = COSTUMES.map(() => []);
    plan.forEach(({ spot, job, k }, i) => {
      const slot = wear[k].push(outfit(i, hash(seed), COSTUMES[k].cut)) - 1;
      // stood on a ring around the spot, so a group is a group and not a pile
      const a = this.rand() * Math.PI * 2;
      const d = job ? 0 : 1.6 + this.rand() * Math.max(0.1, spot.r - 1.6);
      const x = spot.x + Math.sin(a) * d, z = spot.z + Math.cos(a) * d;
      const eve = (job && EVENINGS[job.id]) ?? null, h = hash(seed + i), part = (k: number) => ((h >>> k) % 100) / 100;
      this.members.push({
        p: { x, z, y: groundAt(x, z), yaw: job?.stops[0].face ?? this.rand() * Math.PI * 2, scale: 0.94 + this.rand() * 0.12, clip: "idle", phase: this.rand(), show: true, outfit: wear[k][slot] },
        batch: k,
        slot,
        hx: spot.x,
        hz: spot.z,
        r: spot.r,
        tx: x,
        tz: z,
        wait: job ? job.stops[0].wait * this.rand() : 2 + this.rand() * 10,
        speed: 0.95 + this.rand() * 0.35,
        job,
        at: 0,
        stuck: 0,
        held: 0,
        arc: 0,
        hail: 0,
        rest: 0,
        said: "",
        heard: 0,
        eve,
        leaves: eve?.lamps ? DUSK + i * 0.02 : LEAVE - EARLY + LEAVE_SPREAD * part(5),
        wakes: eve?.lamps ? RISE - EARLIER + i * 0.005 : WAKE + WAKE_SPREAD * part(9),
        day: "out",
        yawn: 0,
        beat: 0,
        to: null,
        met: 0,
        back: ANSWER_LINES,
        greeted: false,
        porch: null,
        place: (job && PLACES[job.id]) ?? null,
        seat: null,
        bench: null,
        queue: 0,
        served: null,
        shopped: false,
        cooked: false,
        part: 0,
        load: 0,
        late: NOON_SPREAD * part(13),
        sat: false,
        answer: 0,
        lamp: null,
        wick: 0,
        path: [],
        hop: null,
      });
    });
    wear.forEach((w, k) => {
      if (!w.length) return;
      const b = new CrowdBatch(COSTUMES[k], w, tier !== "low");
      parent.add(b.mesh);
      this.batches[k] = b;
    });
  }

  /** somebody who takes turns talking, close enough to talk to: not while the other is away at work */
  private company(m: Member) {
    return this.members.some((o) => o !== m && o.job?.turn !== undefined && o.day === "out" && gap(o.p, m.p) < 2.6);
  }

  /** what a person does when they are where they mean to be */
  private atRest(m: Member): Clip {
    if (m.job) {
      const clip = m.job.stops[m.at].clip ?? (m.job.gait === "carry" ? "hold" : "idle");
      if (m.job.turn === undefined || clip !== "talk") return clip;
      return Math.floor(this.clock / TURN) % 2 === m.job.turn && this.company(m) ? "talk" : "idle";
    }
    return Math.floor(this.clock / TURN + m.p.phase * 3) % 3 === 0 ? "talk" : "idle";
  }

  update(dt: number, night: boolean, visible: boolean, groundAt: (x: number, z: number) => number, resolve: (x: number, z: number) => { x: number; z: number }, player: { x: number; z: number }, cam: { x: number; z: number }, hour = 12, lamps?: readonly Pt[]) {
    this.clock += dt;
    this.hour = hour;
    if (lamps) {
      villageClock.hour = hour;
      this.burning = lamps;
      this.round = roundOf(lamps);
    }
    const clear = (x: number, z: number) => {
      const s = resolve(x, z);
      return gap(s, { x, z }) < 0.02;
    };
    // each half of the day has a lantern round of its own
    if (this.morning !== hour < 12) {
      this.morning = hour < 12;
      this.seen.clear();
    }
    // the realm puts the clock right now and then: a small step back must not send people in and out again
    const slack = this.started ? 0.3 : 0, fresh = !this.started;
    this.started = true;
    const live = new Array(COSTUMES.length).fill(0) as number[];
    this.sitUp(dt, player, clear);
    for (const m of this.members) {
      const p = m.p;
      const dc = gap(p, cam);
      // beyond the draw distance, or indoors at night: not shown and not simulated
      const drawn = visible && dc < 90;
      p.show = drawn && !night;
      if (m.eve) {
        // whoever is still walking home in front of you when night falls is let get there
        const late = night && m.day === "going" && visible && hour >= DUSK && hour < LAST_HOME && dc < 45;
        if (m.bench && (fresh || !drawn) && (m.day === "out" || m.day === "going") && hour >= SAT && hour < UP) this.sit(m);
        if (night && !late) this.indoors(m);
        else if (hour >= m.leaves && m.day === "out" && !night) {
          // a word they are in the middle of is finished first, and so is one that somebody beside them has for you; and whoever is squeezing past is let by
          if (m.beat <= 0 && !this.members.some((o) => o !== m && o.job && this.about(o) && gap(o.p, m.p) < (o.hail > 0 ? 3 : o.day === "going" ? 0.9 : 0))) this.leave(m, clear);
        } else if (m.day === "out" && hour >= 4 && hour < m.wakes - slack) this.indoors(m);
        else if (!night && hour < DUSK - slack) {
          if (m.day === "going" || m.day === "late") this.setOut(m, clear);
          else if (m.day === "in" && hour >= m.wakes) this.rise(m, clear);
        }
        const errand = ERRANDS[m.job!.id];
        if (errand && hour < errand.at - slack) m.shopped = false;
        else if (errand && !m.shopped && m.day === "out" && hour < errand.at + 0.25 && hour >= errand.at && m.beat <= 0 && m.hail <= 0) this.errand(m, clear);
        if (m.job!.id === EGGS.by) {
          const due = hour >= EGGS.at && hour < EGGS.end;
          if (hour < EGGS.at - slack) m.shopped = false;
          else if (due && hour < EGGS.last && !m.shopped && m.day === "out" && m.beat <= 0 && m.hail <= 0) this.forEggs(m, clear);
          if (m.day === "eggs" && !due && m.served === null && (hour >= EGGS.end || hour < EGGS.at - slack)) this.setOut(m, clear);
        }
        const g = gathering(hour), mine = m.job!.id === g.by ? g : g.brings[m.job!.id];
        if (mine && hour < g.at - slack) m.cooked = false;
        else if (mine && !m.cooked && m.day === "out" && hour >= mine.at && hour < g.last && m.beat <= 0 && m.hail <= 0) this.gather(m, g, clear);
        if (m.day === "pot" && (hour >= g.end || hour < g.at - slack)) this.setOut(m, clear);
        if (m.place && m.day === "out" && hour >= NOON + m.late && hour < (fresh ? BACK : NOON_LAST)) this.dine(m, clear, fresh && hour > NOON + 0.3);
        else if (m.day === "noon" && (hour < NOON - slack || hour >= BACK + m.late)) this.setOut(m, clear);
        p.show = drawn && m.day !== "in";
      }
      live[m.batch] = Math.max(live[m.batch], m.slot + 1);
      if (!p.show) {
        m.hail = 0;
        this.batches[m.batch]?.set(m.slot, p, m.speed);
        continue;
      }
      if (m.day === "eggs") this.eggRound(m, dt, player, clear);
      if (m.day === "pot" && m.part === 1 && gap(p, player) < COMPANY) this.pot.with += dt;
      if (m.path.length && Math.hypot(m.tx - p.x, m.tz - p.z) <= 0.3) this.corner(m);
      const dx = m.tx - p.x, dz = m.tz - p.z;
      const dist = Math.hypot(dx, dz), ahead = Math.atan2(dx, dz);
      const dpl = gap(player, p);
      const toPlayer = bearing(p, player);
      const walk: Clip = m.day === "pot" ? (m.part === 1 && !gathering(hour).brings[m.job!.id]?.job && m.job!.id !== gathering(hour).by ? "carry" : "walk") : m.load > 0 ? "carry" : m.day === "eggs" ? (this.eggs.n < EGGS_TO.length ? "carry" : "walk") : m.day === "shop" || (m.eve?.lamps && m.day !== "out" && m.day !== "noon") ? "walk" : m.job?.gait ?? "walk";
      let pace = m.lamp || (m.day === "pot" && m.part === 0) ? LAMP_PACE : m.speed; // empty hands go quicker
      if (m.day === "shop" && this.givesWay(m)) pace *= 0.35;
      m.rest -= dt;
      m.hail -= dt;
      m.beat -= dt;
      const seated = m.sat && !!m.seat?.from;
      // somebody stood still in the way: a step aside or two, and then the long way round them
      m.held = dpl < 1.3 && dist > 0.3 && !seated && !m.hop ? m.held + dt : Math.max(0, m.held - dt / 2);
      if (m.held > 2.2 && m.job && m.day !== "out") {
        m.held = 0;
        this.past(m, player, clear);
      }
      // at work, and which work: a passer-by gets a word, and then they get on with it
      const stop = m.job && m.day === "out" && !m.path.length ? m.job.stops[m.at] : null;
      // work is done at the thing itself, not a step short of it
      const near = stop?.clip ? 0.08 : 0.3;
      const task = dist <= near ? stop : null;
      if (task) m.hop = null; // over the rail and at work
      const busy = !!task?.clip && task.clip !== "talk";
      if (m.answer > 0 && (m.answer -= dt) <= 0 && (m.sat || m.beat > 0)) this.say(m, m.day === "noon" ? REPLY_LINES : m.back);
      // by a door they wait for one another to finish: three talking at once is nobody heard
      if (m.job && m.day !== "late" && dpl < 3.6 && m.rest <= 0 && m.hail <= 0 && m.yawn <= 0 && m.beat <= 0 && !(m.eve && (m.day === "up" || m.day === "going") && gap(p, HOMES[m.eve.home].door) < 4 && this.members.some((o) => o !== m && o.hail > 0 && gap(o.p, p) < 4))) {
        m.rest = HAIL_REST;
        const early = isMorning(hour), late = isEvening(hour);
        this.say(m, m.day === "noon" ? NOON_LINES : m.day === "pot" ? this.potLines(m) : m.day === "shop" ? SHOP_LINES : m.day === "eggs" ? EGGS_TO[Math.max(0, this.eggs.n)]?.going ?? EMPTY_LINES : early ? (m.lamp && gap(p, HOMES[m.eve!.home].door) > 4 ? DOUSE_LINES : MORNING_LINES) : late ? (m.lamp ? LAMP_LINES : m.porch?.here ? DOORSTEP_LINES : EVENING_LINES) : task?.say ?? m.job.lines);
      }
      if (m.load > 0 && task?.wait && m.beat <= 0) {
        // what they went to market for, or were brought, goes down beside their work
        m.load -= dt;
        p.clip = "stow";
        turnTo(p, task.face ?? p.yaw, dt * 4);
      } else if (seated || task?.clip === "weave") {
        // a seat is a seat: they neither get up for you nor turn round in it, and those who weave talk without getting up
        const ease = Math.min(1, dt * 6);
        p.x += dx * ease;
        p.z += dz * ease;
        turnTo(p, (seated ? m.seat! : task!).face ?? p.yaw, dt * 6);
        if (seated) p.clip = m.hail > 0 || Math.floor(this.clock / TURN) % 3 === m.slot % 3 ? "sit" : "eat";
        else {
          p.clip = "weave";
          m.wait -= dt;
          if (m.wait <= 0) this.next(m, clear);
        }
      } else if (dpl < (m.arc ? 0.7 : 1) && !m.hop && m.p.clip !== "light") {
        // step aside from the player rather than stand in their way
        let ax = (p.x - player.x) / (dpl || 1), az = (p.z - player.z) / (dpl || 1);
        const then = m.path[0];
        if (stop && !stop.wait && dist < 1.6) this.next(m, clear); // stood on the corner they were turning at: near enough
        else if (m.porch && !then && dist < 1.6) {
          // you are stood in their place by the door: beside you will do
          aim(m, p);
        } else if (then && !then.hop && (!then.step || m.seat) && !m.arc && dist < 1.6) this.corner(m); // cut the corner; or in to their seat past you
        else if (dist > near) {
          // on their way somewhere: round the player on the side that gets them there, not back and forth
          const side = az * dx - ax * dz < 0 ? -1 : 1;
          [ax, az] = [ax * 0.5 + az * side * 0.87, az * 0.5 - ax * side * 0.87];
        }
        pace = 1.6;
        const s = resolve(p.x + ax * 1.6 * dt, p.z + az * 1.6 * dt);
        put(p, s);
        p.clip = walk;
        turnTo(p, Math.atan2(ax, az), dt * 8);
      } else if (m.beat > 0 && m.yawn <= 0 && this.about(m)) {
        // work, or the walk, stops for a word: whoever is speaking has their hands going, if there is no basket in them
        p.clip = (!task || m.load > 0) && walk === "carry" ? "hold" : m.hail > 1 ? "talk" : "idle";
        turnTo(p, bearing(p, m.to!), dt * 4);
      } else if (m.hail > HAIL - HAIL_STILL && dpl < 5 && m.served === null && !(m.day === "pot" && m.beat > 0) && !m.hop && m.yawn <= 0 && p.clip !== "light") {
        // a word with whoever has come up to them, then back to it
        p.clip = walk === "carry" ? "hold" : "talk";
        turnTo(p, toPlayer, dt * 5);
      } else if (m.yawn > 0) {
        m.yawn -= dt;
        p.clip = "wake";
        turnTo(p, m.porch?.here ? Math.atan2(-m.porch.nx, -m.porch.nz) : task?.face ?? ahead, dt * 3);
      } else if (dist > near) {
        const step = Math.min(dist, pace * dt);
        const nx = p.x + (dx / dist) * step, nz = p.z + (dz / dist) * step;
        const s = m.hop ? { x: nx, z: nz } : resolve(nx, nz);
        // blocked by a wall or a post: slide along it for a moment, then give up on that target
        const gain = dist - Math.hypot(m.tx - s.x, m.tz - s.z);
        m.stuck = gain < step * 0.3 ? m.stuck + dt : Math.max(0, m.stuck - dt);
        put(p, s);
        p.clip = walk;
        if (m.stuck > (m.job ? 1.5 : 0.1)) {
          m.stuck = 0;
          if (this.detour(m, clear, player) || m.path.length) this.corner(m);
          else if (m.job && m.day === "out") this.next(m, clear);
          else {
            aim(m, p);
          }
        }
        turnTo(p, ahead, dt * 4);
        if (m.job && this.about(m) && !m.hop && dist > 0.6 && dpl > MEET && this.clock > m.met) {
          const o = this.near(m, MEET);
          // somebody they are coming up to, not somebody they are leaving
          if (o && this.clock > o.met && Math.cos(bearing(p, o.p) - ahead) > 0.6) {
            m.met = o.met = this.clock + MEET_REST;
            if (isEvening(hour)) this.word(m, o, PART_LINES, TILL_LINES);
            else if (isMorning(hour) && !m.greeted && !o.greeted) this.word(m, o, GREET_LINES, GREETED_LINES);
            else this.word(m, o, MEET_LINES);
          }
        }
      } else if (m.day === "going" || m.day === "up") {
        this.arrive(m, dt, dpl, toPlayer, clear);
      } else if (m.day === "noon") {
        this.settle(m, dt, dpl);
      } else if (m.day === "eggs") {
        // among the hens for them, or waiting on somebody
        m.stuck = 0;
        m.hop = null;
        const o = this.members.find((q) => q.job?.id === EGGS_TO[this.eggs.n]?.id);
        p.clip = this.eggs.n < 0 ? "stow" : "hold";
        turnTo(p, this.eggs.n < 0 || !o ? EGGS.nest.face : bearing(p, o.p), dt * 5);
      } else if (m.day === "pot") {
        this.atPot(m, dt, clear);
      } else if (m.day === "shop") {
        this.atMarket(m, dt, player, clear);
      } else if (m.job) {
        m.stuck = 0;
        const stop = m.job.stops[m.at];
        if (!m.greeted && isMorning(hour) && stop.wait > 0 && m.hail <= 0 && dpl >= 3.6) this.greet(m, clear);
        const spell = Math.ceil((m.wait - 5) / SPELL);
        m.wait -= dt;
        if (m.wait <= 0 && m.job.stops.length > 1) this.next(m, clear);
        else if (busy && dpl >= 3.6 && m.hail <= 0 && spell > Math.ceil((m.wait - 5) / SPELL)) this.breather(m, clear);
        // somebody close by gets the attention of anyone with nothing in hand
        if (stop.wait > 0) {
          const free = dpl < 2.6 && !busy;
          p.clip = free ? (m.job.gait === "carry" ? "hold" : "idle") : this.atRest(m);
          if (free) turnTo(p, toPlayer, dt * 3);
          else if (stop.face !== undefined) turnTo(p, stop.face, dt * 2.5);
        }
      } else {
        m.wait -= dt;
        p.clip = this.atRest(m);
        // those at rest turn to face the middle of their group, or you when you are near
        turnTo(p, dpl < 6 ? toPlayer : bearing(p, { x: m.hx, z: m.hz }), dt * 1.5);
        if (m.wait <= 0) {
          m.wait = 6 + this.rand() * 14;
          const a = this.rand() * Math.PI * 2;
          const d = 1.2 + this.rand() * m.r;
          const to = resolve(m.hx + Math.sin(a) * d, m.hz + Math.cos(a) * d);
          aim(m, to);
        }
      }
      p.y = groundAt(p.x, p.z);
      if (m.hop) p.y += m.hop.rise * Math.sin(Math.PI * Math.min(1, Math.max(0, 1 - gap(m.hop, p) / m.hop.d)));
      this.batches[m.batch]?.set(m.slot, p, pace);
    }
    this.batches.forEach((b, k) => b?.flush(this.clock, live[k]));
    this.yard?.update(dt, night, visible, groundAt, resolve, player, cam);
  }

  /** caught on something: the way round it to where they were going, if there is one that is not the way they tried */
  private detour(m: Member, clear: (x: number, z: number) => boolean, who: At) {
    if (!m.job || m.hop) return false;
    const to = { x: m.tx, z: m.tz }, near = gap(who, m.p) < 3;
    // not back through whoever is stood there, if there is any other way
    const way = (near && wayHome(m.p, to, (x, z) => clear(x, z) && gap(who, { x, z }) > 1.05)) || wayHome(m.p, to, clear);
    if (!way || way.length < 2) return false;
    m.path.unshift(...way);
    return true;
  }

  /** round somebody stood in the way: an arc about them, on whichever side there is room, until the way on is open */
  private past(m: Member, who: At, clear: (x: number, z: number) => boolean) {
    // where they are stood is only a corner: make for the one after it
    if (m.path.length && !m.path[0].hop && !m.path[0].step && gap(who, { x: m.tx, z: m.tz }) < 1.2) this.corner(m);
    const to = { x: m.tx, z: m.tz }, a0 = bearing(who, m.p);
    // the next few metres, which is all that being in the way is about
    const open = (a: At, b: At) => {
      const d = gap(a, b);
      for (let s = 0.3; s < Math.min(d, 4); s += 0.3) {
        const x = a.x + ((b.x - a.x) * s) / d, z = a.z + ((b.z - a.z) * s) / d;
        if (!clear(x, z) || gap(who, { x, z }) < 1.05) return false;
      }
      return true;
    };
    let best: Pt[] | null = null;
    for (const side of [1, -1]) {
      const arc: Pt[] = [];
      for (let i = 1; i <= 6; i++) {
        const a = a0 + (side * i * Math.PI) / 6, c = { x: who.x + Math.sin(a) * 1.5, z: who.z + Math.cos(a) * 1.5 };
        if (!clear(c.x, c.z)) break;
        arc.push(c);
        if (!open(c, to)) continue;
        if (!best || arc.length < best.length) best = arc;
        break;
      }
    }
    if (!best) return;
    m.path.unshift(...best, to);
    this.corner(m);
    m.arc = best.length;
  }

  private corner(m: Member) {
    const c = m.path.shift()!;
    m.stuck = 0;
    m.arc = m.path.length ? Math.max(0, m.arc - 1) : 0;
    aim(m, c);
    m.hop = c.hop || c.step ? { rise: c.hop ? 0.85 : 0, x: c.x, z: c.z, d: Math.max(0.5, gap(c, m.p)) } : null;
  }

  /** caught at work rather than between two jobs: they straighten up from it and stretch before they go */
  private midJob(m: Member) {
    return !m.path.length && !["idle", "walk", "carry", "hold", "talk"].includes(m.p.clip);
  }

  /** the working day is over: lanterns first for those who see to them, then home */
  private leave(m: Member, clear: (x: number, z: number) => boolean) {
    const done = this.midJob(m), stood = !m.path.length && Math.hypot(m.tx - m.p.x, m.tz - m.p.z) < 0.3;
    m.day = "going";
    m.rest = m.load = 0;
    const at = this.stand(m);
    // over the rail only if they are still inside it: from there no way round exists
    this.onward(m, this.over(m, at, clear), clear);
    m.met = 0;
    if (done) m.yawn = STRETCH;
    if (!stood && !done) return;
    // a last word to whoever is near enough to answer, or to nobody in particular
    const mate = this.near(m, CALL);
    if (mate && !around(m.p, mate.p, clear).length) this.word(m, mate, PART_LINES, TILL_LINES);
    else this.say(m, PART_LINES);
  }

  /** drop whatever way they were on; the way starts from the side of their seat if they are in one */
  private stand(m: Member): Pt {
    const s = m.seat;
    m.seat = null;
    m.path = [];
    m.hop = null;
    m.sat = false;
    m.answer = 0;
    if (!s?.from || gap(m.p, s) > 0.4) return m.p;
    m.path.push({ ...s.from, step: true });
    return s.from;
  }

  /** over the garden rail, if they are inside it */
  private over(m: Member, at: Pt, clear: (x: number, z: number) => boolean): Pt {
    const hop = m.eve?.hop;
    if (!hop || wayHome(at, hop, clear)) return at;
    m.path.push({ ...hop, hop: true });
    return hop;
  }

  /** midday: down tools and off to eat, or there already when the village is first seen halfway through it */
  private dine(m: Member, clear: (x: number, z: number) => boolean, there: boolean) {
    const s = m.place!, to = s.from ?? s, done = this.midJob(m);
    const at = this.stand(m);
    m.day = "noon";
    m.load = 0;
    m.seat = s;
    if (there) {
      put(m.p, s);
      aim(m, s);
      m.p.yaw = s.face;
      m.sat = true;
      return;
    }
    const from = this.over(m, at, clear);
    way(m, from, to, clear);
    if (s.from) m.path.push({ ...s, step: true });
    this.corner(m);
    if (!done) return;
    m.yawn = STRETCH;
    this.say(m, DOWN_LINES);
  }

  /** where they eat: down on the bench, or stood in the ring, with a word for whoever is there already */
  private settle(m: Member, dt: number, dpl: number) {
    const s = m.place!;
    m.hop = null;
    if (!m.sat && gap(m.p, s) < 0.5) {
      m.sat = true;
      aim(m, s);
      const near = this.members.filter((o) => o !== m && o.sat && gap(o.p, s) < 2.6);
      if (near.length && dpl < 12) {
        this.say(m, SIT_LINES);
        near[m.heard % near.length].answer = 1.6;
      }
    }
    m.p.clip = Math.floor(this.clock / TURN) % 4 === m.slot % 4 ? "talk" : "idle";
    turnTo(m.p, s.face, dt * 3);
  }

  /** a pause in the work: a word with the nearest neighbour in sight who is at theirs, or a stretch if there is none */
  private breather(m: Member, clear: (x: number, z: number) => boolean) {
    const mate = this.near(m, CALL, true);
    if (mate && !around(m.p, mate.p, clear).length) this.word(m, mate, CALL_LINES);
    else m.yawn = STRETCH;
  }

  /** at their work of a morning: good morning, once, to a neighbour in sight they have not had a word with yet */
  private greet(m: Member, clear: (x: number, z: number) => boolean) {
    const mate = this.near(m, CALL);
    if (mate && mate.p !== m.to && !mate.greeted && !around(m.p, mate.p, clear).length) this.word(m, mate, GREET_LINES, GREETED_LINES);
  }

  /** out and about, and free to stop: at work or between jobs, or going home, with time in hand for any lantern still to see to */
  private about(m: Member) {
    if (m.day === "out") return true;
    // by the door: of an evening they are home, of a morning they are out on the step
    if ((m.day !== "going" && m.day !== "up") || (m.porch && m.porch.here !== (m.day === "up"))) return false;
    return !m.lamp || m.beat > 0 || (m.day === "up" ? m.lamp.out : m.lamp.due) - this.hour > ((gap(m.lamp, m.p) * 1.25) / LAMP_PACE + BEAT * 1.5) / 90;
  }

  /** the nearest of the others out and about who is not in the middle of anything else, or only of those stood at their place */
  private near(m: Member, reach: number, still = false) {
    let mate: Member | undefined;
    for (const o of this.members) {
      const d = gap(o.p, m.p);
      if (o !== m && o.job && d > 0.65 && d < reach && this.about(o) && Math.max(o.hail, o.yawn, o.beat) <= 0 && (!still || (!o.path.length && Math.hypot(o.tx - o.p.x, o.tz - o.p.z) < 0.3))) { mate = o; reach = d; }
    }
    return mate;
  }

  /** both stop and turn to each other: one speaks, the other answers */
  private word(m: Member, mate: Member, lines: string[], back = ANSWER_LINES) {
    m.beat = mate.beat = BEAT;
    m.to = mate.p;
    mate.to = m.p;
    mate.answer = 1.8;
    mate.back = back;
    if (lines === GREET_LINES) m.greeted = mate.greeted = true;
    this.say(m, lines);
  }

  private say(m: Member, lines: string[]) {
    m.said = lines[(m.heard++ + this.members.indexOf(m)) % lines.length];
    m.hail = HAIL;
  }

  /** to the next lantern they can be at before its turn, or home (to work, of a morning) when there is none left for them */
  private onward(m: Member, from: Pt, clear: (x: number, z: number) => boolean) {
    const eve = m.eve!, up = m.day === "up";
    m.wick = 0;
    m.lamp = null;
    if (eve.lamps) for (const l of up ? [...this.round].reverse() : this.round) {
      // a way round is longer than the straight line, and the hour is 90 seconds long
      const there = this.hour + (gap(l, from) * 1.25) / LAMP_PACE / 90;
      if (this.seen.has(l) || there > (up ? l.out : l.due)) continue;
      const at = underLamp(l, from, clear), steps = at && wayHome(from, at, clear);
      if (!steps) continue;
      this.seen.add(l);
      m.lamp = l;
      m.path.push(...steps);
      return this.corner(m);
    }
    if (up) return this.setOut(m, clear);
    if (m.bench && this.hour < UP) {
      m.seat = m.bench;
      way(m, from, m.seat.from!, clear);
      m.path.push({ ...m.seat, step: true });
      return this.corner(m);
    }
    const { door } = HOMES[eve.home];
    m.porch = this.doorstep(m, clear);
    if (m.bench) m.porch.left = LAST_LOOK;
    way(m, from, wayHome(from, m.porch, clear) ? m.porch : door, clear);
    this.corner(m);
  }

  /** a place of their own by the door they live behind: beside it, not in the way of it, and not on anybody's toes */
  private doorstep(m: Member, clear: (x: number, z: number) => boolean): NonNullable<Member["porch"]> {
    const { home } = m.eve!, { door } = HOMES[home];
    let nx = 0, nz = 0;
    for (let a = 0; a < Math.PI * 2; a += Math.PI / 8) if (!clear(door.x + Math.sin(a) * 0.9, door.z + Math.cos(a) * 0.9)) { nx += Math.sin(a); nz += Math.cos(a); }
    if (Math.hypot(nx, nz) < 0.5) { nx = door.x; nz = door.z; }
    const n = Math.hypot(nx, nz);
    nx /= n;
    nz /= n;
    const left = LINGER + this.rand() * 10;
    // beside the door, or a row further out once that is full
    for (const row of [[0.2, 0.6, 1], [1.8]]) for (const side of [1.1, -1.1, 2, -2]) for (const out of row) {
      const x = door.x - nx * out - nz * side, z = door.z - nz * out + nx * side;
      if (clear(x, z) && !inHerWay(door, { x, z }) && !this.members.some((o) => o !== m && o.porch && gap(o.porch, { x, z }) < 0.8)) return { x, z, nx, nz, left, here: false };
    }
    return { x: door.x - nx * 0.6, z: door.z - nz * 0.6, nx, nz, left, here: false };
  }

  /** stood by the door: out at the day, half turned to whoever is beside them, and to you if you come up */
  private byDoor(m: Member, dt: number, dpl: number, toPlayer: number) {
    const s = m.porch!;
    const mate = this.members.find((o) => o !== m && o.porch?.here && o.porch.left !== null && o.eve!.home === m.eve!.home && gap(o.p, m.p) < 3.4);
    m.p.clip = mate && Math.floor(this.clock / TURN) % 2 === (m.slot < mate.slot || (m.slot === mate.slot && m.batch < mate.batch) ? 0 : 1) ? "talk" : m.job!.gait === "carry" && !m.eve!.lamps ? "hold" : "idle";
    // out at the evening or the morning, half turned to whoever is beside them
    const fx = -s.nx + (mate ? (mate.p.x - m.p.x) / 2.4 : 0), fz = -s.nz + (mate ? (mate.p.z - m.p.z) / 2.4 : 0);
    turnTo(m.p, dpl < 4 ? toPlayer : Math.atan2(fx, fz), dt * 3);
  }

  /** home for the night: by the door until the last of the household is back, a word between them, then in, one at a time */
  private atDoor(m: Member, dt: number, dpl: number, toPlayer: number) {
    const { home } = m.eve!, { door } = HOMES[home], s = m.porch!;
    if (s.left === null) return this.indoors(m);
    if (!s.here) { s.here = true; m.rest = 0; } // home: they have a word for you again
    s.left -= dt;
    this.byDoor(m, dt, dpl, toPlayer);
    const waiting = this.members.some((o) => o.eve?.home === home && !o.bench && (o.day === "out" || (o.day === "going" && !o.porch?.here)));
    if (((s.left > 0 || waiting) && this.hour < (m.bench ? ABED : TURN_IN)) || m.hail > 0 || !this.through(home)) return;
    if (dpl < 9) this.say(m, NIGHT_LINES);
    s.left = null;
    m.path = [{ ...door, step: true }, { x: door.x + s.nx, z: door.z + s.nz, step: true }];
    this.corner(m);
  }

  /** at a lantern: reach up until it has caught (or gone out), then on to the next, or home; at the door: in */
  private arrive(m: Member, dt: number, dpl: number, toPlayer: number, clear: (x: number, z: number) => boolean) {
    m.hop = null;
    const l = m.lamp, up = m.day === "up";
    if (!l && m.seat) {
      if (this.hour < UP) return this.sit(m);
      return this.onward(m, this.stand(m), clear);
    }
    if (!l) return !up ? this.atDoor(m, dt, dpl, toPlayer) : m.porch ? this.onStep(m, dt, dpl, toPlayer, clear) : this.setOut(m, clear);
    const turn = up ? l.out : l.due;
    turnTo(m.p, bearing(m.p, l), dt * 5);
    // hands up a few seconds before its turn; waiting under it until then
    const soon = this.hour > turn - 3 / 90;
    m.p.clip = soon ? "light" : "idle";
    if (!soon) return;
    m.wick += this.burning.includes(l.lamp) !== up ? dt : 0;
    if (m.wick > 1.2 || this.hour > turn + 8 / 90) this.onward(m, m.p, clear);
  }

  /** put their work down and off to the stall, to the first free place in the queue */
  private errand(m: Member, clear: (x: number, z: number) => boolean) {
    const done = this.midJob(m), from = this.over(m, this.stand(m), clear);
    m.shopped = true;
    m.day = "shop";
    m.queue = this.members.some((o) => o !== m && o.day === "shop" && o.served === null && o.queue === 0) ? 1 : 0;
    m.served = null;
    m.wait = 0;
    way(m, from, QUEUE[m.queue], clear);
    this.corner(m);
    if (done) m.yawn = STRETCH;
    this.say(m, ERRAND_LINES);
  }

  /** two on their way to the stall together: whoever has the other in front of them hangs back, or the second in the queue if it is both or neither */
  private givesWay(m: Member) {
    if (m.served !== null) return false;
    const o = this.members.find((q) => q !== m && q.day === "shop" && q.served === null && gap(q.p, m.p) < 1.7);
    if (!o) return false;
    const sees = (a: Member, b: Member) => Math.cos(bearing(a.p, b.p) - bearing(a.p, { x: a.tx, z: a.tz })) > 0.5, mine = sees(m, o);
    return mine === sees(o, m) ? m.queue > o.queue : mine;
  }

  /** at the stall: wait for the counter, ask, thank Corrin, and back to work with it */
  private atMarket(m: Member, dt: number, player: At, clear: (x: number, z: number) => boolean) {
    m.hop = null;
    if (m.served === null) {
      const was = m.wait, taken = this.members.find((o) => o !== m && o.day === "shop" && (o.served !== null || o.queue < m.queue)), you = gap(player, COUNTER) < 1.5;
      m.wait += dt;
      m.p.clip = "idle";
      turnTo(m.p, bearing(m.p, COUNTER), dt * 4);
      if (was < 0.5 && m.wait >= 0.5 && (taken || you)) {
        this.say(m, you ? AFTER_YOU : BEHIND_LINES);
        m.rest = HAIL_REST;
      }
      if (you && !taken && m.wait > PATIENCE) {
        this.setOut(m, clear);
        return this.say(m, LATER_LINES);
      }
      if (taken || you || m.wait < 1 || m.hail > 0) return;
      m.served = 0;
      return aim(m, COUNTER);
    }
    const was = m.served, t = (m.served += dt);
    turnTo(m.p, COUNTER.face, dt * 5);
    if (was === 0) this.say(m, [ERRANDS[m.job!.id].ask]);
    if (was < THANK && t >= THANK) this.say(m, THANK_LINES);
    if (t > ASK) m.load = SET_DOWN;
    m.p.clip = t < ASK ? "talk" : "hold";
    if (t < SERVED) return;
    this.setOut(m, clear);
    m.load = SET_DOWN;
    m.rest = HAIL_REST / 2;
  }

  /** put the hens' feed by and look for the eggs */
  private forEggs(m: Member, clear: (x: number, z: number) => boolean) {
    const from = this.stand(m);
    m.shopped = true;
    m.day = "eggs";
    m.served = null;
    this.eggs = { n: -1, t: 0, goal: null, look: 0, with: 0 };
    way(m, from, EGGS.nest, clear);
    this.corner(m);
  }

  /** the egg round, step by step: find them, take them to each in turn wherever their work has got them to, and home */
  private eggRound(m: Member, dt: number, player: At, clear: (x: number, z: number) => boolean) {
    const e = this.eggs, there = !m.path.length && gap(m.p, { x: m.tx, z: m.tz }) < 0.35;
    const on = () => {
      Object.assign(e, { n: e.n + 1, t: 0, goal: null, look: 0 });
      m.served = null;
      m.rest = 0; // a word for you about who is next
    };
    if (e.n < 0) {
      if (!there) return;
      if (e.t === 0) { this.say(m, LAID_LINES); m.rest = HAIL_REST; }
      if ((e.t += dt) > LOOKING) on();
      return;
    }
    if (gap(m.p, player) < COMPANY) e.with += dt;
    const next = EGGS_TO[e.n];
    if (!next) {
      const home = m.job!.stops[0];
      if (!e.goal) {
        e.goal = home;
        m.path = [];
        toWork(m, m.p, home, clear);
        return this.corner(m);
      }
      if (!there) return;
      this.say(m, e.with > COMPANY_FOR ? ROUND_WITH_YOU : ROUND_LINES);
      m.rest = HAIL_REST / 2;
      // brought up short of it: they find their own way to work from there
      if (gap(m.p, home) > 0.5) return this.setOut(m, clear);
      m.day = "out";
      m.at = 0;
      m.wait = home.wait;
      return aim(m, home);
    }
    if (m.served !== null) {
      if ((m.served += dt) > HANDED) on();
      return;
    }
    const o = this.members.find((q) => q.job?.id === next.id);
    e.t += there ? dt : 0;
    if (!o || o.day !== "out" || !o.p.show || e.t > HOLD_ON) return on();
    if ((o.eve?.hop ? there && gap(m.p, o.p) < OVER : gap(m.p, o.p) < HAND) && !m.hop && Math.max(o.hail, o.beat, o.yawn, m.hail) <= 0 && !o.hop) {
      m.path = [];
      m.arc = 0;
      aim(m, m.p);
      m.served = 0;
      o.load = SET_DOWN;
      return this.word(m, o, [next.give], [next.back]);
    }
    // they get on with their work meanwhile: make for where they are now, or for the rail if they are behind one
    e.look -= dt;
    if (e.look > 0 || m.arc || (e.goal && gap(e.goal, o.p) < HAND - 0.2)) return;
    e.look = 1.5;
    const rail = o.eve?.hop, spots: Pt[] = rail ? [rail] : [];
    if (!rail) for (let a = 0; a < 8; a++) spots.push({ x: o.p.x + Math.sin((a * Math.PI) / 4) * 1.4, z: o.p.z + Math.cos((a * Math.PI) / 4) * 1.4 });
    spots.sort((a, b) => gap(a, m.p) - gap(b, m.p));
    if (rail && e.goal) return;
    for (const c of spots) {
      const steps = clear(c.x, c.z) && gap(c, player) > 0.9 ? wayHome(m.p, c, clear) : null;
      if (!steps) continue;
      e.goal = c;
      m.path = steps;
      return this.corner(m);
    }
  }

  /** one sets off to see to it, the others to where their part of it is */
  private gather(m: Member, g: Gathering, clear: (x: number, z: number) => boolean) {
    const done = this.midJob(m), at = this.stand(m), b = g.brings[m.job!.id], stop = b?.from ?? m.job!.stops[0], hop = m.eve!.hop;
    m.cooked = true;
    m.day = "pot";
    m.part = m.wait = m.load = 0;
    if (!b) {
      this.pot = { with: 0, done: 0 };
      if (!g.first) m.part = 1;
      outOf(m, at, g.first ?? g, clear);
      this.say(m, g.start);
    } else if (hop && wayHome(at, hop, clear)) m.path.push(...wayHome(at, hop, clear)!, { x: stop.x, z: stop.z, hop: true });
    else if (hop) m.path.push(stop);
    else toWork(m, at, stop, clear);
    this.corner(m);
    if (done) m.yawn = STRETCH;
  }

  /** what they have to say to you about it */
  private potLines(m: Member) {
    const g = gathering(this.hour), b = g.brings[m.job!.id];
    if (!b) return this.pot.done > 0 ? g.after : m.part === 0 ? g.start : g.waiting;
    return m.part === 0 ? [b.off] : m.part === 1 ? [b.way] : g.brought;
  }

  /** where their part of it has got them to: fetching what they bring, or where it goes */
  private atPot(m: Member, dt: number, clear: (x: number, z: number) => boolean) {
    const g = gathering(this.hour), b = g.brings[m.job!.id], p = m.p, stop: Pt & { face?: number } = b?.from ?? m.job!.stops[0], to = m.part === 0 ? (b ? stop : g.first ?? g) : b ?? g;
    m.hop = null;
    if (gap(p, to) > 0.6) {
      // brought up short of it: another try from here
      p.clip = b && !b.job && m.part === 1 ? "hold" : "idle";
      if ((m.wait += dt) < 1.5) return;
      m.wait = 0;
      outOf(m, p, to, clear);
      return this.corner(m);
    }
    const lead = this.members.find((o) => o.job?.id === g.by)!;
    if (m.part === 0) {
      p.clip = b ? b.clip : g.clips[0];
      turnTo(p, (b ? stop : to as Stand).face ?? p.yaw, dt * 5);
      if ((m.wait += dt) < FETCH) return;
      m.part = 1;
      m.wait = m.rest = 0;
      outOf(m, this.over(m, p, clear), b ?? g, clear);
      return this.corner(m);
    }
    if (!b) return this.leads(m, g, dt, clear);
    turnTo(p, m.part === 2 && b.job && m.beat <= 0 ? b.job.face : bearing(p, lead.p), dt * 5);
    if (m.part === 1) {
      p.clip = b.job ? "idle" : "hold";
      // one at a time, and only once she is there to take it
      if (lead.day !== "pot" || !lead.part || gap(lead.p, g) > 0.6 || Math.max(lead.hail, lead.beat, lead.answer, m.hail) > 0) return;
      m.part = 2;
      m.load = b.job?.for ?? SET_DOWN;
      m.rest = HAIL_REST / 2;
      return this.word(m, lead, [b.give], [b.back]);
    }
    if (m.load > 0) {
      p.clip = m.beat > 0 ? (b.job ? "talk" : "hold") : b.job?.clip ?? "stow";
      if (m.beat <= 0) m.load -= dt;
      return;
    }
    m.part = 3;
    p.clip = Math.floor(this.clock / TURN) % 3 === m.slot % 3 ? "talk" : "idle";
  }

  /** whoever sees to it: gets on with it, and when the last of the others is done they are thanked and sent back to work */
  private leads(m: Member, g: Gathering, dt: number, clear: (x: number, z: number) => boolean) {
    const t = this.pot, was = t.done, bringing = this.members.filter((o) => o.day === "pot" && o !== m);
    turnTo(m.p, g.face, dt * 4);
    m.p.clip = g.clips[Math.floor(this.clock / TURN) % 3 === 0 ? 0 : 1];
    if (m.beat > 0 && m.to) {
      m.p.clip = m.hail > 0 ? "talk" : "idle";
      turnTo(m.p, bearing(m.p, m.to), dt * 8);
    }
    if (!was) {
      const due = this.members.some((o) => g.brings[o.job?.id ?? ""] && !o.cooked) && this.hour < g.last;
      if ((due || bringing.some((o) => o.part < 3)) && this.hour < g.close) return;
      if (Math.max(m.hail, m.answer, ...bringing.map((o) => o.hail)) > 0) return;
      t.done = dt;
      this.say(m, t.with > COMPANY_FOR ? g.withYou : g.allIn);
      m.rest = HAIL_REST / 2;
      if (bringing[0]) {
        bringing[0].answer = 1.8;
        bringing[0].back = g.off;
        // the answer is theirs to give, stood where they are
        bringing[0].beat = BEAT;
        bringing[0].to = m.p;
      }
      return;
    }
    t.done += dt;
    if (t.done < BEAT + 0.5 || Math.floor((t.done - dt) / FILE_OFF) === Math.floor(t.done / FILE_OFF)) return;
    const o = bringing[0] ?? (g.stays ? null : m);
    if (!o) return;
    o.load = 0;
    this.setOut(o, clear);
    o.rest = HAIL_REST;
  }

  /** down on the bench for the evening */
  private sit(m: Member) {
    const s = m.bench!;
    if (gap(m.p, s) > 0.5) {
      put(m.p, s);
      m.p.yaw = s.face;
    }
    aim(m, s);
    m.day = "late";
    m.seat = s;
    m.path = [];
    m.hop = null;
    m.lamp = null;
    m.porch = null;
    m.sat = true;
    m.yawn = m.beat = 0;
    const o = this.pair!.find((q) => q !== m && q.sat);
    if (!o || !m.p.show || o.hail > 0) return;
    this.say(m, JOIN_LINES);
    o.answer = 1.8;
    o.back = JOINED_LINES;
    this.talk.quiet = 5;
  }

  /** the two who sit up after supper: who they are, what they say to each other and to you, and when they go home */
  private sitUp(dt: number, player: At, clear: (x: number, z: number) => boolean) {
    const hour = this.hour, t = this.talk;
    if (!isEvening(hour)) {
      if (this.pair) for (const m of this.pair) m.bench = null;
      this.pair = null;
      return;
    }
    if (!this.pair) {
      const n = this.evening(hour), ids: readonly string[] = SITTERS[n % SITTERS.length];
      this.pair = this.members.filter((m) => m.job && ids.includes(m.job.id));
      if (this.pair.length < 2) this.pair = [];
      this.pair.forEach((m, i) => (m.bench = BENCHES[i]));
      this.talk = { n, line: 0, quiet: 0, by: 0, told: [], end: 0 };
      return;
    }
    const here = this.pair.filter((m) => m.day === "late" && m.p.show);
    if (!here.length) return;
    const by = here.map((m) => gap(m.p, player)), near = Math.min(...by);
    t.by = near < BESIDE ? t.by + dt : Math.max(0, t.by - dt * 2);
    t.quiet -= dt;
    if (hour >= UP) {
      if (!t.end) {
        if (here.some((m) => m.hail > 0 || m.answer > 0)) return;
        this.say(here[0], near < BESIDE ? BED_TO_YOU : BED_LINES);
        if (here[1]) { here[1].answer = 1.8; here[1].back = TILL_LINES; }
      }
      t.end += dt;
      // up one after the other, once both have had their say
      if (t.end > HAIL + 2 && (t.end > HAIL + 3.2 || here.length === this.pair.length)) {
        const m = here[0];
        m.day = "going";
        m.rest = HAIL_REST;
        this.onward(m, this.stand(m), clear);
      }
      return;
    }
    if (here.some((m) => m.hail > 0 || m.answer > 0)) return;
    if (t.told.length < here.length && t.by > STAY[t.told.length]) {
      // you have stopped by them: the nearer one has a word for you, and later the other
      const m = here.filter((o) => !t.told.includes(o)).sort((a, b) => gap(a.p, player) - gap(b.p, player))[0];
      if (m) {
        t.told.push(m);
        if (t.line) { t.line = 0; t.n++; }
        t.quiet = 3;
        return this.say(m, TOMORROW[m.job!.id]);
      }
    }
    if (here.length < 2 || t.quiet > 0) return;
    const lines = TALKS[t.n % TALKS.length];
    this.say(here[(t.line + t.n) % 2], [lines[t.line]]);
    t.quiet = HAIL + 0.6;
    if (++t.line < lines.length) return;
    t.line = 0;
    t.n++;
    t.quiet = HAIL + 7;
  }

  /** one at a time through a door: whether it is their turn, which it then has been */
  private through(home: HomeId) {
    if (this.clock < this.doors.get(home)!) return false;
    this.doors.set(home, this.clock + DOOR_GAP);
    return true;
  }

  private indoors(m: Member) {
    if (m.day === "in") return;
    const { door } = HOMES[m.eve!.home];
    m.day = "in";
    put(m.p, door);
    aim(m, door);
    m.path = [];
    m.lamp = null;
    m.hop = null;
    m.porch = null;
    m.sat = false;
    m.seat = null;
    m.served = null;
    m.load = 0;
    m.wick = m.hail = m.yawn = m.beat = m.answer = 0;
  }

  /** morning: out through the door when nobody else is in it, to their own side of the step */
  private rise(m: Member, clear: (x: number, z: number) => boolean) {
    const { home } = m.eve!;
    if (!this.through(home)) return;
    m.day = "up";
    const { door } = HOMES[home], s = (m.porch = this.doorstep(m, clear));
    m.greeted = false;
    m.to = null;
    m.rest = 20; // not a word until they are out on the step
    s.left = m.eve!.lamps ? 0 : LOOK + this.rand() * 5;
    put(m.p, { x: door.x + s.nx, z: door.z + s.nz });
    m.p.yaw = Math.atan2(-s.nx, -s.nz);
    m.path = [{ ...door, step: true }, { ...s, step: true }];
    this.corner(m);
  }

  /** out on the step of a morning: a stretch, a word for whoever is there, and off */
  private onStep(m: Member, dt: number, dpl: number, toPlayer: number, clear: (x: number, z: number) => boolean) {
    const s = m.porch!;
    if (!s.here) {
      s.here = true;
      m.yawn = STRETCH; // the stretch first, then good morning
      m.rest = 0;
      return;
    }
    s.left! -= dt;
    this.byDoor(m, dt, dpl, toPlayer);
    if (s.left! > 0 || (m.hail > 0 && !m.eve!.lamps)) return;
    // whoever is coming out behind them, or still stretching, is given a moment: nobody goes off without a word
    if (s.left! > -6 && this.members.some((o) => o !== m && o.eve?.home === m.eve!.home && (o.day === "in" ? o.wakes - this.hour < 2 / 90 : o.day === "up" && o.porch && (!o.porch.here || o.yawn > 0)))) return;
    m.porch = null;
    this.onward(m, m.p, clear);
    // a word as they go: to a neighbour, who has one back, or else to you
    const mate = this.about(m) ? this.near(m, CALL) : undefined;
    if (mate && ((mate.porch && mate.eve!.home === m.eve!.home) || !around(m.p, mate.p, clear).length)) {
      m.met = mate.met = this.clock + MEET_REST;
      this.word(m, mate, OFF_LINES, GO_LINES);
    } else if (dpl < 5 && !m.eve!.lamps) this.say(m, OFF_LINES);
  }

  /** off to work, from wherever they are */
  private setOut(m: Member, clear: (x: number, z: number) => boolean) {
    const stop = m.job!.stops[0], hop = m.eve!.hop;
    if (m.day === "noon" && m.sat) {
      this.say(m, BACK_LINES);
      m.met = this.clock + MEET_REST; // they have been talking to each other this last hour
    }
    const at = this.stand(m);
    m.day = "out";
    m.served = null;
    m.porch = null;
    m.at = 0;
    m.wait = stop.wait;
    m.wick = 0;
    m.lamp = null;
    toWork(m, at, hop ?? stop, clear);
    if (hop) m.path.push({ ...stop, hop: true });
    this.corner(m);
  }

  /** set off for the next stop of the round, round whatever stands in the way: the better tiers put out things Low does not */
  private next(m: Member, clear: (x: number, z: number) => boolean) {
    m.at = (m.at + 1) % m.job!.stops.length;
    const s = m.job!.stops[m.at];
    aim(m, s);
    m.wait = s.wait * (0.8 + this.rand() * 0.4);
    m.path = around(m.p, s, clear);
    if (m.path.length) this.corner(m);
  }

  /** call `say` for everyone greeting the player just now */
  eachSpeech(say: (id: string, x: number, y: number, z: number, text: string) => void) {
    for (const m of this.members) if (m.job && m.hail > 0 && m.p.show) say(m.job.id, m.p.x, m.p.y + (COSTUMES[m.batch].height - (m.p.clip === "sit" || m.p.clip === "eat" ? SEATED : 0)) * m.p.scale, m.p.z, m.said);
  }

  /** for the browser checks: where everyone is, what they are doing and which stop they are on */
  roll() {
    return this.members.map((m) => ({ id: m.job?.id ?? "group", x: m.p.x, z: m.p.z, clip: m.p.clip, at: m.at, show: m.p.show, day: m.day, lamp: m.lamp ? [m.lamp.x, m.lamp.z] : null }));
  }

  dispose(defer?: DisposeLater) {
    for (const b of this.batches) b?.dispose(defer);
    this.gone = true;
    this.yard?.dispose(defer);
    this.yard = null;
    this.batches = [];
    this.members = [];
  }
}
