import { padCode, padLabel, type PadAction } from "../input/pad.ts";

const on = (action: PadAction) => padLabel(padCode(action));

/** Advice written for a touch screen, said with the buttons the player has bound while a controller is in use. */
export function padText(text: string, pad: boolean): string {
  if (!pad) return text;
  return text
    .replace("Tap to strike, hold for a heavy blow.", `${on("attack")} to strike, hold it for a heavy blow.`)
    .replace("Hold block to guard.", `Hold ${on("block")} to guard.`)
    .replace("tap the flame button", `press ${on("ember")}`);
}
