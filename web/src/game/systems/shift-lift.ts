import { BOSSES } from "../data/bosses.ts";
import { DIALOGUES } from "../data/dialogues.ts";
import type { JournalEntry } from "./quests.ts";

/**
 * What a clean lift at Lanternvein is good for. Whoever is down there for one has something to tell Mara, Hearthfen's smith,
 * who wants the copper that comes up that shaft; she says how it is ridden, and from then on the lift carries them between
 * the mouth and the landing (world/shift-approach.ts). It is a walk, not a quest: it pays nothing and asks the realm for
 * nothing. How far a character has got is kept on this device only, never in the save: losing it costs one more clean lift.
 */

/** "": no clean lift yet. "lifted": Mara has not heard. "told": she has, and the lift may be ridden. "ridden": it has been. */
export type LiftStage = "" | "lifted" | "told" | "ridden";
const ORDER: readonly LiftStage[] = ["", "lifted", "told", "ridden"];
export const LIFT_ID = "shift_lift";
export const LIFT_NAME = "A Clean Lift";
export const readLift = (raw: string | null): LiftStage => (ORDER.includes(raw as LiftStage) ? (raw as LiftStage) : "");

type Store = Pick<Storage, "getItem" | "setItem">;
export class LiftBook {
  private who = "";
  private at: LiftStage = "";
  /** the line under the objective: on until the Journal turns it off */
  private pin = true;
  private ears = new Set<() => void>();
  private store: () => Store | undefined;
  constructor(store: () => Store | undefined) { this.store = store; }

  /** Whose it is. Until somebody is in the world nothing is kept, and nothing is known. */
  bind(who: string) {
    if (who === this.who) return;
    this.who = who;
    this.pin = true;
    let raw: string | null = null;
    try { raw = who ? (this.store()?.getItem(this.key) ?? null) : null; } catch { /* storage is optional */ }
    this.at = readLift(raw);
    this.tell();
  }
  /** Only ever forward, and one step at a time: nobody rides it who has not been told how. */
  reach(to: LiftStage) {
    if (!this.who || ORDER.indexOf(to) !== ORDER.indexOf(this.at) + 1) return false;
    this.at = to;
    this.pin = true;
    try { this.store()?.setItem(this.key, to); } catch { /* it lasts for this visit */ }
    this.tell();
    return true;
  }
  follow() {
    this.pin = !this.pin;
    this.tell();
  }
  get stage() { return this.at; }
  get rides() { return this.at === "told" || this.at === "ridden"; }
  /** one value for everything the HUD shows of it */
  get view() { return `${this.at}|${this.pin ? "on" : ""}`; }
  listen = (f: () => void) => { this.ears.add(f); return () => { this.ears.delete(f); }; };
  private get key() { return "veyrmarch.shiftLift." + this.who; }
  private tell() { for (const f of this.ears) f(); }
}
export const LIFT = new LiftBook(() => (typeof localStorage === "undefined" ? undefined : localStorage));

/** Once the Shift Below itself is in the game the landing is its own, and there is no lift to ride. */
export const liftOpen = () => !BOSSES.shift_below;

const STEPS: Record<"lifted" | "told", { step: string; sub: string }> = {
  lifted: { step: "Tell Mara the lift runs", sub: "The smith, by the forge in Hearthfen" },
  told: { step: "Ride the lift at Lanternvein", sub: "Ring at the dial inside the mine's mouth" },
};
export const liftStep = (stage: LiftStage) => (stage === "lifted" || stage === "told" ? STEPS[stage] : null);

/** Its place in the Journal, beside the quests: none until there is something to tell. */
export function liftEntry(stage: LiftStage, on: boolean): JournalEntry | null {
  if (!stage) return null;
  const s = liftStep(stage), done = !s;
  return { id: LIFT_ID, name: LIFT_NAME, main: false, tracked: !done && on, shared: false, done, step: s?.step ?? "Done", sub: s?.sub ?? "", progress: "", stepN: stage === "lifted" ? 1 : 2, steps: 2 };
}

/** How Mara greets someone she has no other business with. A quest's words, or anybody else's, are never touched. */
const GREETINGS = new Set(DIALOGUES.mara.start.flatMap((s) => { const n = DIALOGUES.mara.nodes[s.to]; return [...n.lines, ...(n.pick ?? [])]; }));
export const MARA_SAYS = "A clean lift? Then it's a lift again, not a trap. Ring at the dial and it'll fetch you down. Pull the bar in the cage and it'll bring you up. Spare your legs, and carry copper.";
export const MARA_REPLY = "I'll ride it.";
export const maraHears = (stage: LiftStage, name: string, text: string) => stage === "lifted" && name === "Mara" && GREETINGS.has(text);
