import type { GameApi, Hud } from "../game/Game";
import type { CharacterJson, WorldCard } from "../net/realm";

/**
 * Where and when each character was last seen in the world. The realm keeps the world and its clock; the place is
 * what the game itself called it, noted on this device as they play (beside "Since you set out"). Saves are untouched.
 */
export type Seen = { code: string; place: string; day: number; hour: number; /** play time by then, in seconds, as the realm counts it */ play: number };

/** The realm counts play in beats and rounds it; more than this beyond our note means they played on elsewhere. */
const SLACK = 120;

export const dayPart = (h: number) => (h >= 20.5 || h < 5.5 ? "night" : h < 7.5 ? "dawn" : h < 12 ? "morning" : h < 17.5 ? "afternoon" : "dusk");

type Card = Pick<WorldCard, "id" | "code" | "name" | "day" | "hour">;
type Who = Pick<CharacterJson, "last_world" | "play_seconds">;
/** The world a character goes back to and what to call the spot, or null for someone who has not set out yet (or whose world is gone). */
export function resumeAt<W extends Card>(c: Who, worlds: W[], seen: Seen | null): { world: W; place: string; seen: Seen | null } | null {
  const world = worlds.find((x) => x.id === c.last_world);
  if (!world) return null;
  const mine = seen && seen.code === world.code && c.play_seconds <= seen.play + SLACK ? seen : null;
  return { world, place: mine?.place ?? world.name, seen: mine };
}

/** One line for the card: the place, and when that was. */
export function leftOff(c: Who, worlds: Card[], seen: Seen | null): { place: string; when: string } | null {
  const r = resumeAt(c, worlds, seen), at = r && (r.seen ?? r.world);
  return at && { place: r.place, when: `Day ${at.day}, ${dayPart(at.hour)}` };
}

const key = (id: string) => `veyrmarch.leftoff.${id}`;
export function lastSeen(id: string): Seen | null {
  try {
    const s = JSON.parse(localStorage.getItem(key(id)) ?? "null") as Seen | null;
    return s && typeof s.place === "string" && s.place && [s.day, s.hour, s.play].every(Number.isFinite) ? s : null;
  } catch {
    return null;
  }
}
export function forgetSeen(id: string) {
  try { localStorage.removeItem(key(id)); } catch { /* nothing was kept */ }
}

let stop: (() => void) | null = null;
/** From setting out until they leave the world: note the place, day and part of the day whenever one changes. */
export function follow(api: Pick<GameApi, "subscribe">, c: Pick<CharacterJson, "id" | "play_seconds">, now: () => number = () => performance.now()) {
  stop?.();
  let last = "", began: number | null = null, over = false;
  const note = (h: Pick<Hud, "mode" | "online" | "hour">) => {
    const place = h.online?.players.find((p) => p.me)?.zone;
    if (!place || !h.online) {
      if (began !== null) { over = true; stop?.(); } // back at the menus
      return;
    }
    if (h.mode !== "play") return;
    began ??= now();
    const is = `${place}|${h.online.day}|${dayPart(h.hour)}`, play = c.play_seconds + (now() - began) / 1000;
    // the play time is kept fresh too, a minute at a time
    const mark = `${is}|${Math.floor((now() - began) / 60_000)}`;
    if (mark === last) return;
    last = mark;
    try { localStorage.setItem(key(c.id), JSON.stringify({ code: h.online.code, place, day: h.online.day, hour: h.hour, play } satisfies Seen)); } catch { /* private mode: the realm's clock still tells the day */ }
  };
  const off = api.subscribe(note);
  stop = () => { off(); stop = null; };
  if (over) stop();
}
