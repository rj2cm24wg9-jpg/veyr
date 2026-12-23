import type { HumanAction } from "../engine/rig.ts";
import { hitWindow } from "../engine/anim/markers.ts";

// When another player's blow lands, from the action their client already sends (its counter, name and progress).

/** Seconds a swing at rock takes (Game.ts startAction("gather", 0.7)): the only gather of that length made with a pick in hand. */
export const ROCK_SWING = 0.7;

/** A gather that is really a pick swung at rock. The wearer sees the overhead swing; the action sent only says "gather". */
export const minesRock = (a: HumanAction, dur: number, moveset: string | undefined): boolean =>
  a === "gather" && !!moveset?.includes("pick") && Math.abs(dur - ROCK_SWING) < 0.006;

/**
 * The yaw to give `Flashes.arc` for a flat slash in front of someone facing `yaw`. It lays the slash mirrored (in front when
 * facing east or west, behind when facing north or south), so it is handed the mirrored yaw.
 */
export const slashYaw = (yaw: number) => Math.PI - yaw;

const swings = (a: HumanAction) => a === "heavy" || a.startsWith("light");

/** The fraction of the action at which its blow peaks, for the pose; undefined for anything that strikes nothing. */
export const strikePeak = (a: HumanAction, armed: boolean, rock: boolean): number | undefined =>
  rock ? hitWindow("gather.mine").at : swings(a) ? hitWindow(a, armed).at : undefined;

/**
 * Says once per swing, shot or cast that it has struck. A new action has a new counter; hearing "none" under the same
 * counter means that the sender has finished it, so a blow this client was too slow to reach is still shown.
 */
export class BlowWatch {
  private ac = -1;
  private pending: HumanAction | null = null;
  private late = false;

  hear(ac: number, a: HumanAction) {
    if (ac !== this.ac) {
      this.ac = ac;
      this.late = false;
      this.pending = swings(a) || a === "cast" || a === "gather" ? a : null;
    } else if (a === "none" && this.pending) this.late = true;
  }

  /** The action whose blow lands now, or null. `at` is how far the action has been played here; `peak` is when a gather's bites. */
  strike(at: number, armed: boolean, peak = 1): HumanAction | null {
    const a = this.pending;
    if (!a || (!this.late && at < (a === "gather" ? peak : hitWindow(a, armed).at))) return null;
    this.pending = null;
    return a;
  }

  forget() {
    this.pending = null;
  }
}
