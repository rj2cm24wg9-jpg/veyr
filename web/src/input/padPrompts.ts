// What the controller's buttons do on this screen, as data: the hint bar draws it, and any other part of the HUD can
// ask the same question. Button numbers already follow the player's own bindings.
import type { Hud } from "../game/Game";
import { LB, padCode, padOverrides, type PadAction, type PadOverrides } from "./pad.ts";
import { isWork } from "./padWork.ts";

export type PadPrompt = { codes: number[]; text: string };
export type PromptHud = Pick<Hud, "mode" | "prompt" | "combat" | "locked"> & {
  home?: Pick<NonNullable<Hud["home"]>, "building" | "removing" | "chest"> | null;
  earth?: Pick<NonNullable<Hud["earth"]>, "open"> | null;
};

/** `leaves` is whether B shuts the menu that is open. */
export function padPrompts(hud: PromptHud, leaves: boolean, over: PadOverrides = padOverrides()): { menu: boolean; prompts: PadPrompt[] } {
  const p = (text: string, ...codes: number[]): PadPrompt => ({ text, codes });
  const a = (text: string, action: PadAction) => p(text, padCode(action, over));
  const { mode, home } = hud;
  if (mode === "play" && !home?.chest && !hud.earth?.open) {
    if (home?.building)
      return { menu: false, prompts: [
        p(home.removing ? "Remove" : "Place", 0), p("Rotate", 3), p(home.removing ? "Build" : "Salvage", 2),
        p("Piece", 4, 5), p("Distance", 12, 13), p("Leave", 1),
      ] };
    const work = isWork(hud.prompt) && !hud.combat;
    return { menu: false, prompts: [
      ...(hud.prompt && !work ? [a("Interact", "interact")] : []),
      a(work ? `Hold: ${hud.prompt.split(" ")[0].toLowerCase()}` : "Attack", "attack"),
      a("Hold: block", "block"), a("Dodge", "dodge"), a("Switch", "swap"),
      ...(hud.combat || hud.locked ? [a(hud.locked ? "Let go" : "Hold in view", "lock")] : []),
      p("More", LB),
    ] };
  }
  return { menu: true, prompts: [
    p("Select", 0),
    ...(leaves ? [p("Back", 1)] : []),
    ...(mode === "bag" ? [p("Use, equip or craft", 2)] : []),
    ...(mode === "bag" || mode === "journal" || mode === "shop" ? [p("Section", 4, 5)] : []),
    ...(mode === "bag" ? [p("Category", 6, 7)] : []),
  ] };
}
