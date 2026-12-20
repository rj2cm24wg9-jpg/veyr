/**
 * The single-player database, run in a worker (solo.ts openDb). A save is a snapshot of the whole database,
 * which holds the thread it runs on for half a second on a desktop and about two seconds on a phone: here it
 * holds this worker, not the game. Calls and answers cross as one message each (solo-db-port.ts).
 */
import { PGlite } from "@electric-sql/pglite";
import { serveDb, type Port } from "./solo-db-port";

serveDb(self as unknown as Port, async (dump) => {
  const db = new PGlite(dump ? { loadDataDir: dump } : {});
  await db.waitReady;
  return db;
});
