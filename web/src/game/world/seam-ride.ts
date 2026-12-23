/**
 * Riding the spoil tub: you stand on the board at its tail, look where you want to go, and it rolls there, to the last seam
 * in the mine or back up to daylight. Push along the rails to drive it on, or the other way to brake and turn back; push
 * aside, roll, or press the key again to step off. It takes no part in what a seam pays, and each player rides their own.
 *
 * Zones are updated after the player has moved and before the camera is placed (Game.ts). So each frame this reads where the
 * player's own legs would have taken them from where it last put them, which is what they are pushing at, and puts them back.
 */
import type { PlayerState } from "../play/env";
import { mineInside } from "./mineLayout.ts";
import { railAt, TIPS } from "./seam-line.ts";
import { gaze } from "./seam-rock.ts";
import type { ZoneInteract } from "./zone";

type Rider = Pick<PlayerState, "x" | "y" | "z"> & Partial<Pick<PlayerState, "yaw" | "dead" | "zone" | "action">> & {
  /** How fast their own legs carry them; Game.ts brings it up to speed over a tenth of a second. */
  vx?: number; vz?: number;
  /** How far through a pace they are. */
  phase?: number;
};
/** What zones/mine.ts lends for it: a list the prompts go in, and somewhere to say how high the rider stands. */
export type Seat = { stops: ZoneInteract[]; lift: (x: number, z: number) => number; say?: (text: string) => void; /** the world stands still: a menu is open in a world of one's own */ held?: boolean };

/** How far it goes. Whoever comes in from the quarry stands at 4, and the way out reaches almost as far. */
export const ENDS = [6, 83.6] as const;
/** Rolling by itself, and driven. */
export const ROLL = 5.5, DRIVE = 8.5;
const TAIL = 1, BOARD = 0.385, REACH = 2.2, GAP = 1.2;
/** Seconds to get up, to get down, and to stand at the end of the line before getting down. */
const UP = 0.35, DOWN = 0.28, REST = 0.45;

/** What the tub lets its rider do to it (seam-tub.ts). */
export type Reins = {
  z: () => number;
  /** Standing idle, with room in it: nobody rides off with a load still in the air, nor on a full tub. */
  idle: () => boolean;
  still: () => boolean;
  drive: (goal: number, fast: number) => void;
  /** Let go: it rolls to a stop and stays there. */
  leave: () => void;
  step: (surface: "wood" | "stone") => void;
  /** Whether anything lies at that tip. */
  heaped: (tip: number) => boolean;
};

export function rides(seat: Seat, players: () => Rider[], ground: (x: number, z: number) => number, ox: number, tub: Reins) {
  let phase: "off" | "up" | "on" | "down" = "off", t = 0, way = 1, end = -1, rested = 0, told = false;
  // where the rider was last put, where they came from or are going to, and how long they have pushed along and aside
  const put = { x: 0, y: 0, z: 0 }, other = { x: 0, z: 0 };
  let along = 0, aside = 0, free = false;
  // which way they leaned last and for how much longer it counts, and whether they are still in the roll that brought them here
  let lean = 0, leant = 0, rolled = false;

  const frame = () => { const z = tub.z(), { x, yaw } = railAt(z); return { x: ox + x, z, c: Math.cos(yaw), s: Math.sin(yaw), yaw }; };
  const tail = () => { const f = frame(); return { x: f.x + end * TAIL * f.s, z: f.z + end * TAIL * f.c }; };
  const lifted = () => (phase === "up" ? t / UP : phase === "down" ? 1 - t / DOWN : phase === "on" ? 1 : 0);
  const go = (to: number) => { way = to; tub.drive(ENDS[way > 0 ? 1 : 0], ROLL); };
  /** Let go of, where they are; `gone` when it is another's tub from here on. */
  const drop = (gone = false) => { if (phase !== "off") { phase = "off"; if (!gone) tub.leave(); } };

  const board = () => {
    const p = players()[0], z = tub.z();
    if (!p || p.dead || phase !== "off" || !tub.idle()) return;
    const f = frame(), looks = gaze.x * f.s + gaze.z * f.c > 0 ? 1 : -1;
    // at the end of the line there is only one way to go
    const to = z >= ENDS[1] - 1 ? -1 : z <= ENDS[0] + 1 ? 1 : looks;
    end = -to;
    phase = "up"; t = rested = along = aside = leant = 0; free = false; rolled = p.action === "dodge";
    Object.assign(other, { x: p.x, z: p.z }); Object.assign(put, { x: p.x, y: p.y, z: p.z });
    if (p.yaw !== undefined) p.yaw = f.yaw + (to > 0 ? 0 : Math.PI);
    tub.step("wood");
    if (!told) { told = true; seat.say?.("Push along the rails to drive. Push aside to step off."); }
    go(to);
  };
  /** Down on that side of the rails if there is clear floor there, or else on the other. */
  const alight = (side = 0) => {
    if (phase !== "on") return;
    const f = frame(), from = tail();
    const at = (s: number) => ({ x: from.x + s * 1.3 * f.c, z: from.z - s * 1.3 * f.s });
    const open = (s: number) => !TIPS.some((q, i) => q.side === s && Math.abs(from.z - q.z) < 2 && tub.heaped(i)) && [0.75, 1, 1.35].every((k) => mineInside(from.x + s * 1.3 * k * f.c - ox, from.z - s * 1.3 * k * f.s));
    // the rails lie a metre left of the middle of the gallery, so that right of them there is the more room
    const s = [side, 1, -1].find((v) => v && open(v)) ?? 1;
    Object.assign(other, at(s));
    phase = "down"; t = 0;
    tub.leave();
    tub.step("stone");
  };

  const nearest = (i: number) => Math.round((tub.z() - ENDS[0]) / GAP) === i;
  for (let i = 0, z: number = ENDS[0]; z <= ENDS[1] + GAP / 2; i++, z += GAP) {
    const x = ox + railAt(z).x;
    const near = () => { const p = players()[0]; return !!p && !p.dead && nearest(i) && Math.hypot(p.x - ox - railAt(tub.z()).x, p.z - tub.z()) < REACH; };
    // a prompt of last resort, so it can be generous to whoever stands by it: whatever else is in reach, and the seam above
    // all, comes first
    const up: ZoneInteract & { fallback: () => boolean; height: number; radius: number } = { x, z, r: REACH + GAP, height: 2, radius: 1.7, fallback: () => true, label: () => (phase === "off" && tub.idle() && near() ? "Ride the tub" : null), act: board };
    // and once up, one that is there whichever way you look
    const off: ZoneInteract & { height: number; radius: number } = { x, z, r: TAIL + GAP, height: 5, radius: 9, label: () => ((phase === "on" || phase === "up") && nearest(i) ? "Step off" : null), act: () => alight() };
    seat.stops.push(up, off);
  }
  seat.lift = (x, z) => (phase !== "off" && Math.hypot(x - put.x, z - put.z) < 0.6 ? BOARD * lifted() : 0);

  return {
    up: () => phase !== "off",
    drop,
    /** Before the tub moves: what the rider is pushing at. */
    push(dt: number) {
      if (phase === "off") return;
      const p = players()[0], dx = p ? p.x - put.x : 0, dz = p ? p.z - put.z : 0, far = Math.hypot(dx, dz);
      // dead, sent elsewhere, or gone to another land: they are let go where they are
      if (!p || p.dead || (p.zone !== undefined && p.zone !== "mine") || far > 3) return drop();
      if (p.action !== "dodge") rolled = false;
      if (phase !== "on" || !dt) return;
      const f = frame(), lag = 1 - Math.exp(-10 * dt), wx = p.vx === undefined ? dx / dt : p.vx / lag, wz = p.vz === undefined ? dz / dt : p.vz / lag;
      const a = wx * f.s + wz * f.c, b = wx * f.c - wz * f.s, side = Math.sign(dx * f.c - dz * f.s);
      if (Math.hypot(a, b) < 0.6) { along = aside = 0; free = true; }
      else if (Math.abs(a) >= Math.abs(b)) { along += dt; aside = 0; }
      // whoever walked up to it still has the key down: aside counts only after letting go
      else if (free) { aside += dt; along = 0; }
      // a roll goes the way the eyes look, their own legs being still, so it is what they leaned to just before that tells the side
      if (p.action === "dodge") { if (!rolled) alight(leant > 0 ? lean : side); return; }
      if (Math.abs(b) > 0.6 && Math.abs(b) > Math.abs(a)) { lean = Math.sign(b); leant = 0.3; } else leant -= dt;
      if (aside > 0.22) return alight(side);
      if (along > 0.12) { way = Math.sign(a); tub.drive(ENDS[way > 0 ? 1 : 0], DRIVE); }
      else tub.drive(ENDS[way > 0 ? 1 : 0], ROLL);
    },
    /** After it has moved: the rider goes with it. */
    carry(dt: number) {
      const p = players()[0];
      if (phase === "off" || !p) return;
      t += dt;
      if (phase === "on") {
        rested = tub.still() ? rested + dt : 0;
        if (rested > REST) alight();
      }
      if (phase === "up" && t >= UP) phase = "on";
      const on = tail(), k = phase === "up" ? t / UP : phase === "down" ? Math.max(0, 1 - t / DOWN) : 1, e = k * k * (3 - 2 * k);
      p.x = put.x = other.x + (on.x - other.x) * (phase === "on" ? 1 : e);
      p.z = put.z = other.z + (on.z - other.z) * (phase === "on" ? 1 : e);
      if (phase === "down" && t >= DOWN) phase = "off";
      // their legs are still: they do not walk on the board, and what they push at next is told afresh
      if (p.vx !== undefined && phase !== "off") p.vx = p.vz = 0;
      if (p.phase !== undefined) p.phase = 0;
      p.y = put.y = ground(p.x, p.z) + BOARD * Math.max(0, lifted());
    },
  };
}

/** The tubs under everybody else who rides. Nothing is sent about them: whoever stands a board's height over the rails is on one. */
export function mates(players: () => Rider[], ground: (x: number, z: number) => number, ox: number, make: () => { put: (z: number) => void; mesh: { visible: boolean } }) {
  type Mate = { tub: ReturnType<typeof make>; from: number; way: number; told: boolean; seen: boolean };
  const all = new Map<Rider, Mate>();
  return () => {
    for (const m of all.values()) m.seen = false;
    const [, ...rest] = players();
    for (const q of rest) {
      if (q.dead || q.zone !== "mine" || q.y - ground(q.x, q.z) < BOARD / 2) continue;
      const { x, yaw } = railAt(q.z);
      if (Math.abs(q.x - ox - x) > 0.45) continue;
      let m = all.get(q);
      if (!m) all.set(q, (m = { tub: make(), from: q.z, way: 1, told: false, seen: false }));
      if (!m.tub.mesh.visible) Object.assign(m, { from: q.z, told: false, way: Math.cos((q.yaw ?? yaw) - yaw) < 0 ? -1 : 1 });
      m.seen = true;
      // it is ahead of them as they set out, whichever way it goes after that
      if (!m.told && Math.abs(q.z - m.from) > 0.3) { m.told = true; m.way = Math.sign(q.z - m.from); }
      m.tub.put(q.z + m.way * TAIL * Math.cos(yaw));
    }
    for (const m of all.values()) m.tub.mesh.visible = m.seen;
  };
}
