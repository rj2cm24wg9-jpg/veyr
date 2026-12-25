/** A loading screen that has not moved for this long is treated as stuck. First-time single player on a console is slow. */
export const STALL_MS = 60_000;

/**
 * Watches what the loading screen says. `see` is given its words (null when there is none) and answers with how long
 * they have stood unchanged once that is too long. Any change, progress included, starts the count again.
 */
export function createStall(limit = STALL_MS) {
  let words: string | null = null;
  let since = 0;
  return {
    see(now: number, says: string | null): number | null {
      if (says !== words) {
        words = says;
        since = now;
      }
      return says !== null && now - since >= limit ? Math.floor((now - since) / 1000) : null;
    },
    /** the player chose to wait: count again from here */
    wait(now: number) {
      since = now;
    },
  };
}

export type StallReport = { stage: string; seconds: number; fps: number; gpu: string; shell: string; model: string };

/** One line that says where it stopped and on what, for a photograph of the television. */
export const reportLine = (r: StallReport) =>
  [`${r.stage} · ${r.seconds}s`, `${r.fps} frames/s`, r.gpu || "graphics chip not named", r.shell && `shell ${r.shell}`, r.model].filter(Boolean).join(" · ");
