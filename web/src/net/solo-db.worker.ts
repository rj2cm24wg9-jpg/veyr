/**
 * The single-player database, run in a worker (solo.ts openDb). A save is a snapshot of the whole database,
 * which holds the thread it runs on for half a second on a desktop and about two seconds on a phone: here it
 * holds this worker, not the game. The page hands over the snapshot to start from, if there is one.
 */
import { PGlite } from "@electric-sql/pglite";
import { worker } from "@electric-sql/pglite/worker";

void worker({
  async init(options) {
    const dump = (options.meta as { dump?: Blob } | undefined)?.dump;
    try {
      const db = new PGlite(dump ? { loadDataDir: dump } : {});
      await db.waitReady;
      return db;
    } catch (e) {
      // PGliteWorker would wait on a database that never opens: say so, and the page opens it itself
      postMessage({ type: "veyr-open-failed", message: e instanceof Error ? e.message : String(e) });
      throw e;
    }
  },
});
