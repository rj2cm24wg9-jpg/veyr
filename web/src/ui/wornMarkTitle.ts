import { wornShort } from "../game/play/worn-effect.ts";

/** HUD-only. The mark shows "+N" or "Calm"; this is the hover and the accessible name. */
export function wornMarkTitle(id: string): string {
  const short = wornShort(id);
  if (short === "Calm") return "Worn trinket: calm, no defence";
  return `Worn trinket: ${short} defence`;
}
