// NIGHT-01: the night director. Decides which night slots (data/night.ts) stand in the world right now.
//
// Pure: Game.ts asks it once a second and does what it says (wakes a slot: makes its foe; puts one to rest:
// removes it). The rules, all of them tested in director.test.ts:
//   - night slots wake only at night; "always" slots (caves, a sleeping bear) at any hour
//   - a group wakes whole, only when the player is between WAKE_MIN and WAKE_MAX of it (never beside them,
//     never somewhere they will not go), and only in the player's own zone
//   - a zone holds at most MAX_ACTIVE night foes and MAX_ELITE elites; nearer groups come first
//   - a group with a chance rolls once a night; a slot whose foe died waits REST seconds before it wakes again
//   - a foe that is fighting is never pulled away; one that is idle is put to rest at dawn or past REST_AT

import { isNightHour } from "../encounters.ts";
import type { NightSlot } from "../../data/night.ts";
import type { ZoneId } from "../../data/zones.ts";

/** nearest a group may wake to the player (m): nothing appears beside you */
export const WAKE_MIN = 24;
/** farthest a group wakes (m): beyond it nothing is spent on foes you cannot meet */
export const WAKE_MAX = 78;
/** an idle night foe this far from the player is put to rest (m) */
export const REST_AT = 105;
/** a foe farther than this from the player is not fighting them, whatever its state (the caller's rule) */
export const LOST_AT = 60;
/** night foes standing in one zone at once */
export const MAX_ACTIVE = 8;
/** elites standing in one zone at once */
export const MAX_ELITE = 1;
/** seconds a slot whose foe was killed waits before it may wake again (the realm's respawn is 150 s) */
export const REST = 180;

export type DirectorView = {
  hour: number;
  zone: ZoneId;
  x: number;
  z: number;
  /** seconds, monotonic */
  now: number;
  /** keys standing now, with whether each is fighting (true) or idle / returning (false) */
  active: ReadonlyMap<string, boolean>;
  /** key -> when its foe died (now-based seconds) */
  died: ReadonlyMap<string, number>;
  /** 0..1, the same for a group all night */
  roll: (group: string) => number;
  /** false where the ground cannot take a foe (a wall, deep water) */
  open?: (zone: ZoneId, x: number, z: number) => boolean;
};

export type Plan = { wake: NightSlot[]; rest: string[] };

const awake = (s: NightSlot, hour: number) => s.when === "always" || isNightHour(hour);

export function plan(slots: readonly NightSlot[], v: DirectorView): Plan {
  const rest: string[] = [];
  const byKey = new Map(slots.map((s) => [s.key, s]));
  let count = 0;
  let elites = 0;
  for (const [key, fighting] of v.active) {
    const s = byKey.get(key);
    if (!s) continue;
    const far = s.zone !== v.zone || Math.hypot(s.x - v.x, s.z - v.z) > REST_AT;
    if (!fighting && (far || !awake(s, v.hour))) {
      rest.push(key);
      continue;
    }
    if (s.zone === v.zone) {
      count++;
      if (s.elite) elites++;
    }
  }
  // the groups that could wake, nearest first
  const groups = new Map<string, NightSlot[]>();
  for (const s of slots) {
    if (s.zone !== v.zone || !awake(s, v.hour)) continue;
    const list = groups.get(s.group);
    if (list) list.push(s);
    else groups.set(s.group, [s]);
  }
  const centre = (l: NightSlot[]) => [l.reduce((a, s) => a + s.x, 0) / l.length, l.reduce((a, s) => a + s.z, 0) / l.length];
  const order = [...groups.entries()]
    .map(([id, l]) => {
      const [cx, cz] = centre(l);
      return { id, l, d: Math.hypot(cx - v.x, cz - v.z) };
    })
    .filter((o) => o.d >= WAKE_MIN && o.d <= WAKE_MAX)
    .sort((a, b) => a.d - b.d);
  const wake: NightSlot[] = [];
  for (const { id, l } of order) {
    const first = l[0];
    if (first.chance !== undefined && v.roll(id) >= first.chance) continue;
    const ready = l.filter((s) => !v.active.has(s.key) && !rested(s.key, v) && (!v.open || v.open(s.zone, s.x, s.z)));
    if (!ready.length) continue;
    // nothing wakes within WAKE_MIN of the player, even inside a group that is far enough as a whole
    const clear = ready.filter((s) => Math.hypot(s.x - v.x, s.z - v.z) >= WAKE_MIN);
    if (clear.length < ready.length) continue;
    if (first.elite && elites >= MAX_ELITE) continue;
    if (count + clear.length > MAX_ACTIVE) continue;
    for (const s of clear) wake.push(s);
    count += clear.length;
    if (first.elite) elites++;
  }
  return { wake, rest };
}

function rested(key: string, v: DirectorView) {
  const t = v.died.get(key);
  return t !== undefined && v.now - t < REST;
}

/** Which night it is: dusk (20.5) starts a new one, so the small hours belong to the evening before. */
export function nightOf(day: number, hour: number) {
  return hour < 5.5 ? day - 1 : day;
}

/** A 0..1 roll from a night and a group (FNV-1a): the same all night, different the next. */
export function nightRoll(night: number, group: string) {
  let h = 2166136261;
  for (const ch of `${night}:${group}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  return (h % 10000) / 10000;
}
