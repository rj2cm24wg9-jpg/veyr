/**
 * When the single-player save is written. Every change bumps a counter; a snapshot taken after a change is written
 * shortly afterwards (1.5 s after the last change, at least every 10 s while changes keep coming). Routine changes
 * (position, heartbeats, codex copies) wait for the next real change or ROUTINE_SAVE_MS. `mustPersist` is for
 * changes that are only reported once they are on the device (a character or world made or removed).
 *
 * A failed write is retried on its own after RETRY_MS: waiting for "the next change" could wait forever, because a
 * player standing still makes only routine changes. That is how a new character could be reported as made, never
 * reach the device, and be gone after a reload ("No characters yet").
 */
export const ROUTINE_SAVE_MS = 60000;
export const RETRY_MS = 5000;
export const WRITE_TIMEOUT_MS = 45000;
/** how long a lasting change waits between attempts before it reports that the device did not keep it */
export const LASTING_TRIES_MS = [0, 400, 1500];

export type Timers = {
  now: () => number;
  set: (fn: () => void, ms: number) => unknown;
  clear: (t: unknown) => void;
  sleep: (ms: number) => Promise<void>;
};

const realTimers: Timers = {
  now: () => Date.now(),
  set: (fn, ms) => setTimeout(fn, ms),
  clear: (t) => clearTimeout(t as ReturnType<typeof setTimeout>),
  sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
};

export class SaveFailed extends Error {}

/**
 * Calls `write` when the page may be about to go and there is no later chance: hidden, left, frozen by the browser,
 * or no longer in front (on a console the guide can cover the page without hiding it).
 */
export function onLeaving(write: () => void, win: EventTarget, doc: EventTarget & { visibilityState: string }) {
  win.addEventListener("pagehide", write);
  win.addEventListener("blur", write);
  doc.addEventListener("freeze", write);
  doc.addEventListener("visibilitychange", () => doc.visibilityState === "hidden" && write());
}

export function createSaver(write: () => Promise<void>, opts: { durable: boolean; timers?: Timers; warn?: (msg: string, e: unknown) => void }) {
  const t = opts.timers ?? realTimers;
  const warn = opts.warn ?? ((m, e) => console.warn(m, e));
  let changes = 0;
  let saved = 0;
  let writing: Promise<void> | null = null;
  let soon: unknown = null;
  let lazy = false;
  let since = 0;

  const schedule = (ms: number, isLazy: boolean) => {
    if (soon !== null) t.clear(soon);
    lazy = isLazy;
    soon = t.set(() => void persist(), ms);
  };
  const writeOnce = async () => {
    const upTo = changes;
    // a write that never settles (a blocked or dropped transaction) would hold every later save behind it
    let hung: unknown = null;
    await Promise.race([
      write(),
      new Promise<never>((_, no) => (hung = t.set(() => no(new SaveFailed("The save did not finish in time.")), WRITE_TIMEOUT_MS))),
    ]).finally(() => t.clear(hung));
    saved = Math.max(saved, upTo);
  };
  /** Write everything changed so far. True when it is all on the device; on failure, a retry is already scheduled. */
  async function persist(): Promise<boolean> {
    if (!opts.durable) return true;
    if (soon !== null) t.clear(soon);
    soon = null;
    lazy = false;
    const want = changes;
    while (saved < want) {
      writing ??= writeOnce().finally(() => (writing = null));
      try {
        await writing;
      } catch (e) {
        warn("Saving to this device failed; it will be tried again shortly.", e);
        if (soon === null) schedule(RETRY_MS, false);
        return false;
      }
    }
    return true;
  }
  function changed(routine = false) {
    changes++;
    if (!opts.durable) return;
    const now = t.now();
    if (routine) {
      // a save already on its way takes this change with it; otherwise it waits for a real one
      if (soon === null) schedule(ROUTINE_SAVE_MS, true);
      return;
    }
    if (soon === null || lazy) since = now;
    schedule(now - since > 10000 ? 0 : 1500, false);
  }
  /** For a change that is only reported once it is kept: retries briefly, then throws SaveFailed (a retry stays scheduled). */
  async function mustPersist(): Promise<void> {
    for (const ms of LASTING_TRIES_MS) {
      if (ms) await t.sleep(ms);
      if (await persist()) return;
    }
    throw new SaveFailed("This device did not keep the save. Free up some storage space; the game will keep trying while it is open.");
  }
  return {
    changed,
    persist,
    mustPersist,
    /** changes not yet on the device (for tests and diagnostics) */
    pending: () => changes - saved,
    /** count the opened state as a change, without scheduling (it is written at once by the caller) */
    bump: () => void changes++,
  };
}
