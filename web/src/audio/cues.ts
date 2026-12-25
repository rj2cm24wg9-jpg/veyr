import { cuesOn } from "../ui/dialogue/subtitleLook.ts";

/** Xbox sound cues in words, for a player across the room who has not heard the sound: warnings, combat, gathering, gates and rewards.
 *  The engine names the sound as it plays it (game/engine/audio.ts), so one culled for distance is never told. */

export const CUES = {
  growl: "A growl",
  howl: "A howl",
  shriek: "A shriek",
  screech: "A thin screech",
  chitter: "Chittering",
  gurgle: "A wet gurgle",
  roar: "A roar",
  wail: "A wail",
  draw: "A bowstring creaks",
  parry: "Steel rings: a parry",
  block: "A blow is blocked",
  timber: "Timber falls",
  stems: "Stems tear free",
  seam: "Rock breaks loose",
  bell: "A bell tolls",
  quest: "A quest chime",
  reward: "A reward chime",
} as const;
export type Cue = keyof typeof CUES;

/** creatures are a warning: a clink of steel or stone never pushes one off the screen */
const WARNINGS: readonly Cue[] = ["growl", "howl", "shriek", "screech", "chitter", "gurgle", "roar", "wail", "draw"];
export const warns = (cue: Cue): boolean => WARNINGS.includes(cue);

/** which of the lines up, oldest first, makes way when there are too many: the oldest that is no warning, else the oldest */
export const makesWay = (up: readonly Cue[]): number => Math.max(0, up.findIndex((c) => !warns(c)));

/** seconds before the same cue is news again */
export const AGAIN = 8;
/** seconds a line stays up, and how many stay up together */
export const STAYS = 3.5;
export const MOST = 2;

/** `pan` is where the sound was placed, -1 left to 1 right; undefined for your own and the game's */
export const cueText = (cue: Cue, pan?: number): string =>
  CUES[cue] + (pan === undefined || Math.abs(pan) < 0.35 ? "" : pan < 0 ? ", to your left" : ", to your right");

/** the words for a cue at `now` (seconds), or null when it was told a moment ago */
export function cueGate() {
  const last = new Map<Cue, number>();
  return (cue: Cue, now: number, pan?: number): string | null => {
    if (now - (last.get(cue) ?? -AGAIN) < AGAIN) return null;
    last.set(cue, now);
    return cueText(cue, pan);
  };
}

const news = cueGate();
let box: HTMLElement | null = null;

/** Show a cue on the play screen. A television only: elsewhere nothing changes. */
export function tellCue(cue: Cue, pan?: number): void {
  if (typeof document === "undefined" || document.documentElement.dataset.platform !== "xbox") return;
  const root = document.querySelector(".vm-root");
  if (!root || !cuesOn()) return;
  const text = news(cue, performance.now() / 1000, pan);
  if (!text) return;
  if (box?.parentElement !== root) {
    box = document.createElement("div");
    box.className = "vm-cues";
    box.setAttribute("role", "log");
    box.setAttribute("aria-label", "Sound cues");
    root.append(box);
  }
  const line = document.createElement("p");
  line.textContent = text;
  line.dataset.cue = cue;
  box.append(line);
  while (box.childElementCount > MOST) box.children[makesWay([...box.children].map((c) => (c as HTMLElement).dataset.cue as Cue))].remove();
  setTimeout(() => line.remove(), STAYS * 1000);
}
