/**
 * The single-player database across a thread: one message there and one back for each call.
 *
 * PGlite's own worker client speaks the Postgres wire protocol across the thread, about fourteen round trips
 * for one query. A page that is drawing as fast as its graphics allow takes messages in only once a frame, so
 * each query cost fourteen frames: half a second at 28 frames a second, twenty seconds in a software renderer.
 * Here the worker runs the whole query, or the whole snapshot, and answers once: one frame at most.
 */
import type { PGlite, Results } from "@electric-sql/pglite";

/** What the single-player save asks of its database: PGlite itself, or PGlite in a worker (connectDb). */
export type Query = {
  query<T>(sql: string, params?: unknown[]): Promise<Results<T>>;
};
export type SoloDb = Query & {
  exec(sql: string): Promise<unknown>;
  transaction<T>(fn: (tx: Query) => Promise<T>): Promise<T>;
  dumpDataDir(compression: "gzip"): Promise<Blob>;
  close(): Promise<void>;
};

/** The two ends of a worker, or of a MessageChannel. */
export type Port = {
  postMessage(msg: unknown): void;
  addEventListener(type: "message", fn: (e: { data: unknown }) => void): void;
};

type Op = "open" | "query" | "exec" | "dump" | "close";
type Call = { id: number; op: Op; sql?: string; params?: unknown[]; dump?: Blob };
type Reply = { id: number; ok: true; result: unknown } | { id: number; ok: false; error: Record<string, unknown> };

/** Postgres errors carry their code (e.g. 23505) and detail as own fields; they cross as a plain object. */
function errorFields(e: unknown): Record<string, unknown> {
  const out: Record<string, unknown> = { message: e instanceof Error ? e.message : String(e) };
  if (e && typeof e === "object") {
    for (const [k, v] of Object.entries(e)) if (v === null || ["string", "number", "boolean"].includes(typeof v)) out[k] = v;
  }
  return out;
}

/** The worker's end. Calls run one at a time, in the order they came. `open` makes the database. */
export function serveDb(port: Port, make: (dump?: Blob) => Promise<PGlite>) {
  let db: PGlite | null = null;
  let chain: Promise<void> = Promise.resolve();
  const handle = async (c: Call): Promise<unknown> => {
    if (c.op === "open") {
      db = await make(c.dump);
      return null;
    }
    if (!db) throw new Error("The database is not open.");
    if (c.op === "query") return db.query(c.sql!, c.params ?? []);
    if (c.op === "exec") return db.exec(c.sql!);
    if (c.op === "dump") return db.dumpDataDir("gzip");
    await db.close();
    db = null;
    return null;
  };
  port.addEventListener("message", (e) => {
    const c = e.data as Call;
    if (!c || typeof c.id !== "number" || typeof c.op !== "string") return;
    chain = chain.then(async () => {
      let reply: Reply;
      try {
        reply = { id: c.id, ok: true, result: await handle(c) };
      } catch (err) {
        reply = { id: c.id, ok: false, error: errorFields(err) };
      }
      port.postMessage(reply);
    });
  });
}

/**
 * The page's end. Resolves once the database is open, from `dump` if given. A transaction holds every other
 * call until it ends; its own queries go straight through.
 */
export async function connectDb(port: Port, dump?: Blob): Promise<SoloDb> {
  let next = 0;
  const waiting = new Map<number, { ok: (v: unknown) => void; no: (e: Error) => void }>();
  port.addEventListener("message", (e) => {
    const r = e.data as Reply;
    const w = r && typeof r.id === "number" ? waiting.get(r.id) : undefined;
    if (!w) return;
    waiting.delete(r.id);
    if (r.ok) w.ok(r.result);
    else w.no(Object.assign(new Error(String(r.error.message)), r.error));
  });
  const send = <T>(c: Omit<Call, "id">) =>
    new Promise<T>((ok, no) => {
      const id = ++next;
      waiting.set(id, { ok: ok as (v: unknown) => void, no });
      port.postMessage({ ...c, id });
    });

  let held: Promise<void> = Promise.resolve();
  /** Waits for a transaction in progress; `fn` runs once it has ended. */
  const after = <T>(fn: () => Promise<T>): Promise<T> => {
    const p = held.then(fn);
    held = p.then(() => {}, () => {});
    return p;
  };
  const query = <T>(sql: string, params: unknown[] = []) => send<Results<T>>({ op: "query", sql, params });

  await send({ op: "open", dump });
  return {
    query: (sql, params) => after(() => query(sql, params)),
    exec: (sql) => after(() => send({ op: "exec", sql })),
    dumpDataDir: () => after(() => send<Blob>({ op: "dump" })),
    close: () => after(() => send<void>({ op: "close" })),
    transaction: (fn) =>
      after(async () => {
        await query("begin");
        try {
          const r = await fn({ query });
          await query("commit");
          return r;
        } catch (e) {
          await query("rollback").catch(() => {});
          throw e;
        }
      }),
  };
}
