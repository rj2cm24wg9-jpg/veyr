/**
 * What the spoil tub sounds like: iron wheels over the rail joints, rock landing in planks, and the box going over at the
 * tip with the load sliding out of it. All of it from the tub's own place, through the game's own sound engine, so the
 * volume, the mute and the room of the mine are the player's as ever. No recordings of its own.
 */
import type { Vector3 } from "three";
import { spatialPlan } from "../../audio/audio02/engineBridge.ts";
import type { Audio } from "../engine/audio";
import type { PlayerState } from "../play/env";
import { gaze } from "./seam-rock.ts";

/** What zones/mine.ts hands on of its ZoneEnv: the engine, and the players, the one at this device first. */
export type Voice = { audio: Pick<Audio, "tone" | "hiss" | "step">; players: () => Pick<PlayerState, "x" | "y" | "z">[] };

const JOINT = 1.7, SLEEPER = 0.42, AXLE = 0.42;
/** When each stone of the load comes down, in seconds from the start of the tip: a few, then a rush, then the last. */
const STONES = [0.86, 1.0, 1.09, 1.15, 1.22, 1.27, 1.33, 1.41, 1.5, 1.62, 1.79, 2.02];

export function tubSound({ audio, players }: Voice, at: Pick<Vector3, "x" | "y" | "z">) {
  /** From the player's head, as Game.ts places the engine's own ears, and not from the camera some way behind. */
  const heard = () => {
    const me = players()[0];
    if (!me) return null;
    const { cull, gain, pan } = spatialPlan({ pos: { x: me.x, y: me.y + 1.6, z: me.z }, forward: gaze, up: { x: 0, y: 1, z: 0 } }, { pos: at });
    return cull ? null : { gain, pan };
  };
  const knock = (surface: "wood" | "stone", vol: number) => audio.step(surface, { pos: { x: at.x, y: at.y + 0.5, z: at.z }, vol });
  const passed = (was: number, to: number, gap: number, off = 0) => Math.floor((was + off) / gap) !== Math.floor((to + off) / gap);
  const iron = (g: number, pan: number, freq: number, vol: number) => {
    audio.tone(freq, 0.16, "triangle", vol * g, { to: freq * 0.94, pan, attack: 0.002 });
    audio.tone(freq * 2.76, 0.09, "sine", vol * 0.4 * g, { pan, attack: 0.002 });
  };
  let fast = 0;
  return {
    /** It went from `was` to `to`, and is now doing `v`. Empty it rattles; the fuller it is (0 to 1) the lower and heavier it goes. */
    roll(was: number, to: number, v: number, full: number) {
      const speed = Math.abs(v), braked = fast > 1.2 && speed < 0.9;
      fast = braked ? 0 : Math.max(speed, fast);
      const h = heard();
      if (!h) return;
      const { gain: g, pan } = h, way = Math.min(1, speed / 5.5);
      if (passed(was, to, SLEEPER)) {
        audio.hiss(0.3, 190 + 190 * way - 70 * full, (0.34 + 0.56 * way) * (1 + 0.35 * full) * g, { type: "lowpass", to: 80, pan });
        if (full > 0.3) audio.tone(58 - 12 * full, 0.26, "sine", 0.12 * full * (0.2 + 0.8 * way) * g, { to: 38, pan, attack: 0.03 });
      }
      // the two axles take each joint one after the other
      for (const axle of [-AXLE, AXLE]) if (passed(was, to, JOINT, axle)) {
        iron(g, pan, 470 - 110 * full + axle * 60, 0.12 + 0.1 * way);
        audio.hiss(0.035, 2400, (0.18 + 0.2 * way) * g, { pan });
      }
      if (braked) audio.tone(1180, 0.42, "triangle", 0.045 * g, { to: 940, pan, attack: 0.08 });
    },
    /** Somebody steps up on the tail board, or down from it. */
    foot(surface: "wood" | "stone") { knock(surface, 0.9); },
    /** A load comes down in the box, the `nth` in it: on bare planks first, then more and more on stone. */
    land(nth: number) {
      const h = heard();
      if (!h) return;
      knock("wood", 1.4 - 0.18 * nth);
      knock("stone", 0.6 + 0.16 * nth);
      audio.tone(146 - 12 * nth, 0.3 - 0.03 * nth, "triangle", 0.18 * h.gain, { to: 62, pan: h.pan });
      audio.hiss(0.32, 700, 0.14 * h.gain, { type: "lowpass", to: 180, pan: h.pan });
    },
    /** The tip went on from `was` seconds to `to` (seam-tub.ts OVER). */
    tip(was: number, to: number) {
      const h = heard();
      if (!h) return;
      const { gain: g, pan } = h, now = (t: number) => was < t && to >= t;
      if (now(0.35)) {
        // the hinge takes the weight
        audio.tone(96, 0.7, "sawtooth", 0.035 * g, { to: 148, pan, attack: 0.12 });
        audio.tone(610, 0.55, "triangle", 0.016 * g, { to: 830, pan, attack: 0.15 });
      }
      if (now(0.86)) audio.hiss(1.25, 1300, 0.2 * g, { type: "lowpass", to: 260, pan });
      for (const [i, t] of STONES.entries()) if (now(t)) knock("stone", 0.8 + 0.7 * (i * 0.618 % 1));
      if (now(1.15)) {
        knock("wood", 1.6);
        iron(g, pan, 330, 0.1);
        audio.tone(74, 0.5, "sine", 0.34 * g, { to: 36, pan });
      }
      if (now(2.9)) {
        // down on its frame again, empty
        knock("wood", 1.3);
        iron(g, pan, 372, 0.13);
      }
    },
  };
}
