// What voice chat says about the microphone: in Settings (a sentence) and on the play screen (a few words).
import type { MicResult } from "./device";

export type MicState = MicResult | "off" | "asking";

/** In the Xbox app every failure comes to the same thing, and there are no browser settings to send the player to. */
const appCannot = (mic: MicState, inShell: boolean) => inShell && mic !== "on" && mic !== "off" && mic !== "asking";

const SAYS: Record<MicState, string> = {
  off: "",
  asking: "Waiting for you to allow the microphone…",
  on: "Your microphone is on: near players hear you.",
  denied: "The microphone was not allowed. You can still listen. Allow it for this site in the browser's settings, then turn voice chat off and on.",
  none: "No microphone was found. You can still listen.",
  unsupported: "This browser cannot use a microphone. You can still listen.",
  failed: "The microphone could not be opened. You can still listen.",
};

const SHORT: Record<MicState, string> = {
  off: "Voice: listening only",
  asking: "Voice: waiting for the microphone",
  on: "Mic on",
  denied: "Mic refused: listening only",
  none: "No mic: listening only",
  unsupported: "No mic here: listening only",
  failed: "Mic failed: listening only",
};

export const SHELL_SAYS = "Listen-only: this Xbox app cannot use a microphone. You still hear players near you, but they cannot hear you.";

export const micSays = (mic: MicState, inShell: boolean) => (appCannot(mic, inShell) ? SHELL_SAYS : SAYS[mic]);
export const micShort = (mic: MicState, inShell: boolean) => (appCannot(mic, inShell) ? "Xbox app: listening only" : SHORT[mic]);
