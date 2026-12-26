/**
 * Riding the lift in the Smugglers' Cut (cutLift.ts draws it): from the ring at the far landing up to a second pit head
 * just inside the mouth, or back down. It carries whoever has once stood clear of it, and it is always at the end you are at.
 *
 * There is no storey above the cave, so the shaft comes to the rider: its rock slides down past the cage, and while it is all
 * there is to see, in a beat of dark, cage and rider change ends. Going down is going up run backwards. Each player rides
 * their own, and nothing is sent: a realm takes the new place once a walker could have come as far (server/schema.sql
 * vm_heartbeat), which is what the length of the ride allows for.
 */
import { CUT_LIFT } from "../data/caveSketch.ts";
import { CUT_TOP } from "./cut-lamps.ts";

export type Rider = { x: number; y: number; z: number; vx?: number; vz?: number; phase?: number };
/** Each end, cave-local, and where you stand when you step off it. The far landing is 0, the mouth 1. */
export const ENDS = [
  { x: CUT_LIFT.x, z: CUT_LIFT.z, yaw: CUT_LIFT.yaw, off: [1.98, 0.2] },
  { x: CUT_TOP.x, z: CUT_TOP.z, yaw: CUT_TOP.yaw, off: [1.98, 0] },
] as const;
/** Seconds stepping in or out, on the way, and from the start of it to the change of ends. */
export const STEP = 0.5, RIDE = 10.4, SWAP = 3.2;
/** How fast the rock goes by, how tall one length of it is and how many there are; how far the cage itself is hauled up before the rock takes over. */
export const PACE = 3.4, LENGTH = 1.5, LENGTHS = 7, LIFTED = 0.8;
const EASE = 1.6, DIM = 0.3, OPEN = 6, CLOSE = 2.2;
const ease = (k: number) => { const c = Math.max(0, Math.min(1, k)); return c * c * (3 - 2 * c); };

/** The shaft round the cage, `u` seconds up from the far landing: how high above the floor its foot is, and whether it is all there is to see. */
export function shaftAt(u: number, end: 0 | 1) {
  const tall = LENGTH * LENGTHS;
  if (end) {
    // its head sinks into the floor as the cage comes up out of it
    let head = PACE * (RIDE - 0.3 - u);
    if (head > 7) head = 7 + (head - 7) % LENGTH;
    return { foot: head - tall, shut: head >= 5.4 };
  }
  let foot = 6 - PACE * (u - 0.3);
  if (foot < -1.5) foot = -1.5 - ((-1.5 - foot) % LENGTH);
  return { foot, shut: foot <= 0 };
}

/** The lanterns on the shaft's wall, how high over the floor `u` seconds up: one pair, met again and again. It comes in over the top and goes out under the floor as the rock closes and opens. */
export const lanternAt = (u: number) => { const h = 13.5 + 0.7 - PACE * u; return h - Math.floor(h / 7.4) * 7.4 - 0.7; };

export function cutRide(floor: readonly [number, number]) {
  let phase: "off" | "in" | "on" | "out" = "off", t = 0, end: 0 | 1 = 0, way = 1, u = 0;
  const put = { x: 0, z: 0 }, from = { x: 0, z: 0 };
  /** how high the cage stands over the floor at the end it is at */
  const lifted = () => (phase === "on" && !end ? LIFTED * ease((u - 0.2) / EASE) : 0);
  const change = () => (way > 0 ? SWAP : RIDE - SWAP);
  return {
    aboard: () => phase !== "off",
    moving: () => phase === "on",
    end: () => end,
    /** Where the cage waits, while nobody is in it. */
    wait(at: 0 | 1) { if (phase === "off") end = at; },
    lifted,
    under: (x: number, z: number, stand: number) => (phase !== "off" && Math.hypot(x - put.x, z - put.z) < 0.6 ? lifted() + stand * (phase === "on" ? 1 : phase === "in" ? ease(t / STEP) : 1 - ease(t / STEP)) : 0),
    shaft: () => (phase === "on" ? shaftAt(u, end) : null),
    lantern: () => lanternAt(u),
    /** 1 when it is too dark to see anything. */
    dark: () => (phase === "on" ? 1 - ease((Math.abs(u - change()) - 0.12) / DIM) : 0),
    /** How far off the camera may stand: the shaft is no wider than that. */
    room: () => (phase === "off" ? Infinity : phase === "on" ? CLOSE : phase === "in" ? OPEN + (CLOSE - OPEN) * ease(t / STEP) : CLOSE + (OPEN - CLOSE) * ease(t / STEP)),
    board(p: Rider) {
      if (phase !== "off") return false;
      phase = "in"; t = 0; way = end ? -1 : 1; u = end ? RIDE : 0;
      from.x = put.x = p.x; from.z = put.z = p.z;
      return true;
    },
    /** Moves the rider with the cage. `p` is cave-local; what has just happened comes back, for its sound and words. */
    step(p: Rider, dt: number, stand: number): "" | "start" | "change" | "stop" | "off" {
      if (phase === "off") return "";
      // woken elsewhere, or sent there: let go of where they are
      if (Math.hypot(p.x - put.x, p.z - put.z) > 3) { phase = "off"; return "off"; }
      let told: "" | "start" | "change" | "stop" | "off" = "";
      t += dt;
      const E = ENDS[end];
      if (phase === "in") {
        const k = ease(t / STEP);
        put.x = from.x + (E.x - from.x) * k; put.z = from.z + (E.z - from.z) * k;
        p.y = floor[end] + stand * k;
        if (t >= STEP) { phase = "on"; t = 0; told = "start"; }
      } else if (phase === "on") {
        const was = u;
        u = Math.max(0, Math.min(RIDE, u + way * dt));
        if ((was - change()) * (u - change()) <= 0 && was !== change()) { end = way > 0 ? 1 : 0; told = "change"; }
        put.x = ENDS[end].x; put.z = ENDS[end].z;
        p.y = floor[end] + stand + lifted();
        if (u === (way > 0 ? RIDE : 0)) { phase = "out"; t = 0; told = "stop"; }
      } else {
        const k = ease(t / STEP);
        put.x = E.x + E.off[0] * k; put.z = E.z + E.off[1] * k;
        p.y = floor[end] + stand * (1 - k);
        if (t >= STEP) { phase = "off"; told = "off"; }
      }
      p.x = put.x; p.z = put.z;
      if (p.vx !== undefined) p.vx = p.vz = 0;
      if (p.phase !== undefined) p.phase = 0;
      return told;
    },
  };
}
