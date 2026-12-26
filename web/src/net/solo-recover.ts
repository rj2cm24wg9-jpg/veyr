import { DeviceSilent } from "./within.ts";

/**
 * Opening the single player save when something is wrong with it. The rule throughout: nothing the player might
 * want back is overwritten. A snapshot that will not open is set aside, the copy that last opened is used, and if
 * neither opens the game runs in memory and writes nothing.
 */

/** "db" is the save, "prev" the last snapshot that opened, "damaged" one that would not. */
export type SnapKey = "db" | "prev" | "damaged";
export type SaveHealth =
  | "ok"
  | "recovered" // the latest save would not open: an earlier one is in use
  | "restore-failed" // a save being loaded would not open: this device's own is in use
  | "lost" // this device had a save and no longer does (the browser cleared it)
  | "unreadable" // nothing opens: running in memory, the damaged save kept
  | "memory"; // this browser keeps nothing

export type SaveDeps<D, S extends { dump: Blob }> = {
  staged: { get: () => Promise<S | null>; clear: () => Promise<unknown> };
  snaps: { get: (k: SnapKey) => Promise<Blob | null>; put: (k: SnapKey, v: Blob) => Promise<unknown> };
  /** Opens a database, from a snapshot if given, and proves a snapshot holds a save. Throws if it does not. */
  open: (dump?: Blob) => Promise<D>;
  /** A save from before snapshots, as a snapshot; null if there is none. */
  legacy: () => Promise<Blob | null>;
  /** whether this device is known to have had a save */
  hadSave: boolean;
};

export type OpenedSave<D, S> = { db: D; health: SaveHealth; durable: boolean; swap: S | null };

/** For a failure that may be passed over: silence is not one (see DeviceSilent). */
const unlessSilent =
  <T>(instead: T) =>
  (e: unknown): T => {
    if (e instanceof DeviceSilent) throw e;
    return instead;
  };

export async function openSave<D, S extends { dump: Blob }>(deps: SaveDeps<D, S>): Promise<OpenedSave<D, S>> {
  const { snaps, open } = deps;
  const inMemory = async (health: SaveHealth): Promise<OpenedSave<D, S>> => ({ db: await open(), health, durable: false, swap: null });
  // twice: a console short of memory can fail to open a sound save once
  const tryOpen = (dump: Blob) => open(dump).catch((e) => (e instanceof DeviceSilent ? Promise.reject(e) : open(dump))).catch(unlessSilent(null));
  const result = (db: D, health: SaveHealth, swap: S | null = null) => ({ db, health, durable: true, swap });
  let restoreFailed = false;
  try {
    const swap = await deps.staged.get().catch(unlessSilent(null));
    if (swap) {
      const db = await tryOpen(swap.dump);
      if (db) {
        const old = await snaps.get("db").catch(unlessSilent(null));
        if (old) await snaps.put("prev", old).catch(unlessSilent(undefined));
        return result(db, "ok", swap);
      }
      restoreFailed = true;
      await deps.staged.clear().catch(unlessSilent(undefined));
    }
    const fine: SaveHealth = restoreFailed ? "restore-failed" : "ok";
    const snap = await snaps.get("db");
    if (snap) {
      const db = await tryOpen(snap);
      if (db) {
        await snaps.put("prev", snap).catch(() => {});
        return result(db, fine);
      }
      // it must be safely aside before anything may be written over it
      try {
        await snaps.put("damaged", snap);
      } catch (e) {
        if (e instanceof DeviceSilent) throw e;
        return inMemory("unreadable");
      }
    }
    const prev = await snaps.get("prev");
    if (prev) {
      const db = await tryOpen(prev);
      if (db) {
        // the damaged one is aside: the good one takes its place, so nothing later treats the damage as the save
        await snaps.put("db", prev).catch(() => {});
        return result(db, "recovered");
      }
    }
    if (snap || prev) return inMemory("unreadable");
    const old = await deps.legacy();
    if (old) {
      const db = await open(old);
      await snaps.put("db", old);
      return result(db, fine);
    }
    return result(await open(), deps.hadSave ? "lost" : fine);
  } catch (e) {
    // it did not answer: nothing is known about the save, so no empty world is shown in its place
    if (e instanceof DeviceSilent) throw e;
    // storage that cannot be read may still hold the save: write nothing
    return inMemory(deps.hadSave ? "unreadable" : "memory");
  }
}
