/**
 * Limits on the steps that read or write this device, or load a part of the game. None of them is known to hang on a
 * console; each could otherwise wait for ever.
 */
export const LOCK_MS = 30_000;
/** one read or write of the browser's store */
export const STORE_MS = 30_000;
/** one query, or one snapshot of the database */
export const QUERY_MS = 45_000;
/** opening the database, with its schema: the longest honest step, a first start on a slow machine */
export const OPEN_MS = 150_000;
/** downloading a part of the game that a menu waits for */
export const PART_MS = 60_000;

/**
 * Something did not answer. It is not "there is nothing there" and not "this is damaged": whoever catches errors on
 * the way to the save must let this one through, or a slow read could get a good save replaced.
 */
export class DeviceSilent extends Error {
  code = "device_silent";
  constructor(what: string) {
    super(`${what} did not answer. Try again, or start the game again.`);
  }
}

/** `p`, or DeviceSilent after `ms`. The work behind `p` is not stopped. */
export function within<T>(p: Promise<T>, ms: number, what: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  return Promise.race([p, new Promise<never>((_, no) => (timer = setTimeout(() => no(new DeviceSilent(what)), ms)))]).finally(() => clearTimeout(timer));
}

/**
 * One transaction on an IndexedDB database. Past `ms` it is aborted, or never begun if the database had not opened
 * yet, so a write reported as failed does not land later.
 */
export function idbOp<T>(open: () => IDBOpenDBRequest, store: string, mode: IDBTransactionMode, op: (s: IDBObjectStore) => IDBRequest, ms: number, what: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    let tx: IDBTransaction | null = null;
    let late = false;
    const timer = setTimeout(() => {
      late = true;
      try {
        tx?.abort();
      } catch {
        return; // it has just finished: its own events say how, and a write that landed is not reported as lost
      }
      reject(new DeviceSilent(what));
    }, ms);
    const end = (fn: () => void) => (clearTimeout(timer), fn());
    let request: IDBOpenDBRequest;
    try {
      request = open();
    } catch (e) {
      return end(() => reject(e));
    }
    request.onupgradeneeded = () => request.result.createObjectStore(store);
    request.onerror = () => end(() => reject(request.error));
    request.onsuccess = () => {
      const db = request.result;
      if (late) return db.close();
      // a throw in here (the store refusing the value, the database closing) must reject, not leave the save hanging
      try {
        const t = (tx = db.transaction(store, mode, { durability: "strict" }));
        const req = op(t.objectStore(store));
        t.oncomplete = () => (db.close(), end(() => resolve(req.result as T)));
        t.onerror = t.onabort = () => (db.close(), end(() => reject(late ? new DeviceSilent(what) : t.error)));
      } catch (e) {
        db.close();
        end(() => reject(e));
      }
    };
  });
}
