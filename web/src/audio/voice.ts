// The boss lines read aloud by the device's own speech synthesis. No recording is shipped, so there is nothing
// to license; this only makes that voice obey the game's sound settings, which it used to ignore.
import { DEFAULT_VOLUMES, type Volumes } from "./audio02/engineBridge.ts";

/** 0.9 at the default levels, as it has always been; follows master and effects from there. */
export function voiceVolume(vol: Volumes, muted: boolean): number {
  return muted ? 0 : Math.min(1, 0.9 * vol.master * (vol.sfx / DEFAULT_VOLUMES.sfx));
}

type Synth = Pick<SpeechSynthesis, "speak" | "cancel">;
const device = (): Synth | null => (typeof window !== "undefined" && "speechSynthesis" in window ? window.speechSynthesis : null);

export function stopVoice(synth: Synth | null = device()) {
  synth?.cancel();
}

/** Says a line, cutting off the one before so the voice never runs behind the subtitle. */
export function speakLine(text: string, vol: Volumes, muted: boolean, synth: Synth | null = device(), make = (t: string) => new SpeechSynthesisUtterance(t)) {
  const volume = voiceVolume(vol, muted);
  try {
    if (!synth) return;
    synth.cancel();
    if (volume <= 0) return;
    const u = make(text);
    u.pitch = 0.55;
    u.rate = 0.92;
    u.volume = volume;
    synth.speak(u);
  } catch {
    /* no voice on this device: the subtitle carries it */
  }
}

// a hidden page (the Xbox guide, another app) must not keep talking
if (typeof document !== "undefined" && document.addEventListener) document.addEventListener("visibilitychange", () => document.hidden && stopVoice());
