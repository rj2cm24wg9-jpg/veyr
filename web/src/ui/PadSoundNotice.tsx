import { useSyncExternalStore } from "react";
import { onSoundBlocked, soundBlocked } from "../input/padSound";
import { isXbox } from "../input/platform";
import "./pad-sound.css";

/** Shown while the browser holds the sound back from a controller player. Holding Menu is Edge's way out of gamepad mode. */
export function PadSoundNotice() {
  if (!useSyncExternalStore(onSoundBlocked, soundBlocked)) return null;
  return <div className="vm-pad-sound" role="status">{isXbox() ? "Sound is off. Hold Menu for Edge's pointer, then click the game once." : "Sound is off. Click or press a key once to turn it on."}</div>;
}
