// Sound for a player with only a controller. Browsers start audio from a key, click or touch; whether a controller
// press counts is up to the browser (Xbox Edge unmeasured). Each press asks, and if the sound is still held back
// the player is told what will free it (ui/PadSoundNotice.tsx).

export type SoundEngine = { unlock(): void; ctx: { state: string } | null; muted: boolean };

let engine: SoundEngine | null = null;
let blocked = false;
let looking: ReturnType<typeof setTimeout> | null = null;
const watchers = new Set<() => void>();

/** The game's sound engine says it is here (engine/audio.ts). */
export const soundEngine = (e: SoundEngine) => void (engine = e);
export const soundBlocked = () => blocked;
export function onSoundBlocked(fn: () => void) {
  watchers.add(fn);
  return () => void watchers.delete(fn);
}

const look = () => {
  looking = null;
  const next = !!engine?.ctx && engine.ctx.state !== "running" && !engine.muted;
  if (next !== blocked) {
    blocked = next;
    for (const w of watchers) w();
  }
  // until it runs: the click that frees it arrives some other way
  if (blocked) looking = setTimeout(look, 500);
};

/** A controller button went down. */
export function padPressed() {
  if (!engine || engine.ctx?.state === "running") return;
  try {
    engine.unlock();
  } catch {
    return;
  }
  // resume() settles a moment later
  looking ??= setTimeout(look, 600);
}
