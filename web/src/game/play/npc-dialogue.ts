/**
 * NPC-02: what an ordinary villager says when they have no quest business with you.
 *
 * Two rules, both pure and both per conversation partner:
 *  - they work through their lines before saying one again, and never say the same line twice running;
 *  - they pass one remark on what is going on around you both (the hour, the weather, your wounds) and
 *    do not make that remark again until something has changed.
 *
 * Quest dialogue, Tanic's teaching and the scripted branches in Game.ts do not go through here.
 */
import type { WeatherLabel } from "../systems/weather";

export type TalkCtx = {
  /** the game clock, 0-24 */
  hour: number;
  weather: WeatherLabel;
  /** the player is below a third of their health */
  hurt: boolean;
  /** under a roof or underground: nobody remarks on a sky they cannot see */
  roofed: boolean;
};

export type RemarkKind = "hurt" | "storm" | "rain" | "snow" | "fog" | "night" | "dawn";

type Memory = { deck: string[]; last: string | null; remark: RemarkKind | null };
export type TalkMemory = Map<string, Memory>;

export const newTalkMemory = (): TalkMemory => new Map();

const REMARKS: Record<RemarkKind, readonly string[]> = {
  hurt: [
    "You're bleeding. Sit a while before you go back out.",
    "That wants binding. Don't walk it off, it won't walk off.",
    "You look half finished. Eat something and rest.",
  ],
  storm: [
    "Hear that? Keep off the high ground until it passes.",
    "This one's set in. I'd not be on the road in it.",
    "Thunder over the hills. The beasts go strange in it, mind.",
  ],
  rain: [
    "Wet through, the pair of us.",
    "Rain again. Good for the ground, bad for the knees.",
    "Mind the mud on the lane. It takes boots.",
  ],
  snow: [
    "Snow's come down. Keep moving or it gets into you.",
    "Cold enough to crack a pail. Find a fire before dark.",
  ],
  fog: [
    "Can't see the far fence in this. Keep to the road.",
    "Fog like this, you hear things before you see them.",
  ],
  night: [
    "Out late, aren't you. Little good walks at this hour.",
    "It's dark. Whatever it is can keep till morning.",
    "You should be under a roof by now.",
  ],
  dawn: [
    "Up with the light. Good. The day's short enough.",
    "Early for it. The dew's not off the grass yet.",
  ],
};

/** The one thing worth remarking on right now, or null on an ordinary day. Wounds first, then sky, then hour. */
export function remarkKind(ctx: TalkCtx): RemarkKind | null {
  if (ctx.hurt) return "hurt";
  if (!ctx.roofed) {
    if (ctx.weather === "storm") return "storm";
    if (ctx.weather === "rain") return "rain";
    if (ctx.weather === "snow") return "snow";
    if (ctx.weather === "fog") return "fog";
  }
  if (ctx.hour >= 21 || ctx.hour < 4.5) return "night";
  if (ctx.hour >= 4.5 && ctx.hour < 6.5) return "dawn";
  return null;
}

/** A stable small number from a name, so each villager has their own way of putting a remark. */
function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

function memoryOf(mem: TalkMemory, key: string): Memory {
  let m = mem.get(key);
  if (!m) {
    m = { deck: [], last: null, remark: null };
    mem.set(key, m);
  }
  return m;
}

/**
 * The next of `lines` for this speaker: every line once before any repeats, and never the line they said last
 * (unless it is the only one they have). `rand` is Math.random in play and a fixed stream in tests.
 */
export function nextLine(mem: TalkMemory, key: string, lines: readonly string[], rand: () => number = Math.random): string {
  if (!lines.length) return "";
  const m = memoryOf(mem, key);
  // the lines can change under a speaker (a boss falls and they have new things to say): start that set afresh
  m.deck = m.deck.filter((l) => lines.includes(l));
  if (!m.deck.length) {
    m.deck = [...lines];
    for (let i = m.deck.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [m.deck[i], m.deck[j]] = [m.deck[j], m.deck[i]];
    }
    // a fresh deck must not open with the line that closed the last one
    if (m.deck.length > 1 && m.deck[m.deck.length - 1] === m.last) m.deck.unshift(m.deck.pop()!);
  }
  const line = m.deck.pop()!;
  m.last = line;
  return line;
}

/**
 * A remark on the moment from this villager, if there is a new one to make; null otherwise. Remembers the
 * current kind even when it is null, so the same remark comes back once the rain has stopped and started again.
 * `own`: this villager's own words for it, where they have some (data/folk), in turn.
 */
export function ambientRemark(mem: TalkMemory, key: string, ctx: TalkCtx, own?: Partial<Record<RemarkKind, readonly string[]>>): string | null {
  const m = memoryOf(mem, key);
  const kind = remarkKind(ctx);
  const was = m.remark;
  m.remark = kind;
  if (!kind || kind === was) return null;
  const mine = own?.[kind];
  if (mine?.length) return nextLine(mem, `${key}\u0000${kind}`, mine);
  const set = REMARKS[kind];
  return set[hash(key) % set.length];
}

/**
 * What a villager says this time: a remark on the moment if there is a new one to make, then their own line.
 * `remarks: false` is for speakers who would not make small talk.
 */
export function villagerTalk(
  mem: TalkMemory,
  key: string,
  lines: readonly string[],
  ctx: TalkCtx,
  opts: { remarks?: boolean; rand?: () => number } = {},
): string[] {
  const out: string[] = [];
  const r = opts.remarks === false ? null : ambientRemark(mem, key, ctx);
  if (r) out.push(r);
  const line = nextLine(mem, key, lines, opts.rand);
  if (line) out.push(line);
  return out;
}

/**
 * NPC-03: once per thing, per speaker. Returns true the first time `thing` is put to this speaker under `topic`
 * (a boss they have news of, a weapon they have seen you carry) and false after that.
 */
export function firstTime(mem: TalkMemory, key: string, topic: string, thing: string): boolean {
  const k = `${key}\u0000${topic}`;
  const m = memoryOf(mem, k);
  if (m.last === thing) return false;
  m.last = thing;
  return true;
}

/** A stable choice from `set` for this speaker, so the same villager says the same thing about the same weapon. */
export function speakerPick(key: string, set: readonly string[]): string {
  return set[hash(key) % set.length];
}
