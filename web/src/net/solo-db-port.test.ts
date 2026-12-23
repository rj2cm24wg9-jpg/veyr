// The single-player database across a thread (solo-db-port.ts): one message each way per call, as in the game's
// worker. Both ends run here over a MessageChannel, with the real schema in an in-process PGlite.
import assert from "node:assert/strict";
import { test, after } from "node:test";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { connectDb, serveDb, type Port, type SoloDb } from "./solo-db-port.ts";

const sql = (f: string) => readFileSync(new URL("../../server/" + f, import.meta.url), "utf8");
const channels: MessageChannel[] = [];
after(() => channels.forEach((c) => (c.port1.close(), c.port2.close())));

/** A worker's two ends, counting the messages the page sends. */
async function open(dump?: Blob): Promise<{ db: SoloDb; sent: () => number }> {
  const ch = new MessageChannel();
  channels.push(ch);
  serveDb(ch.port2 as unknown as Port, async (d) => {
    const db = new PGlite(d ? { loadDataDir: d } : {});
    await db.waitReady;
    return db;
  });
  let n = 0;
  const page = ch.port1 as unknown as Port;
  const counted: Port = { postMessage: (m) => (n++, page.postMessage(m)), addEventListener: (t, fn) => page.addEventListener(t, fn) };
  return { db: await connectDb(counted, dump), sent: () => n };
}

const { db, sent } = await open();
await db.exec(sql("schema.sql"));
await db.exec(sql("seed.sql"));

test("a query is one message there and one back, with its rows and parameters", async () => {
  const before = sent();
  const r = await db.query<{ n: number; s: string }>("select $1::int + 1 as n, $2::text as s", [41, "ok"]);
  assert.deepEqual(r.rows, [{ n: 42, s: "ok" }]);
  assert.equal(sent() - before, 1);
});

test("a Postgres error keeps its message and code", async () => {
  await db.query("create table if not exists port_t (k int primary key)");
  await db.query("insert into port_t values (1)");
  await assert.rejects(db.query("insert into port_t values (1)"), (e: Error & { code?: string }) => e.code === "23505" && /duplicate key/.test(e.message));
});

test("a transaction commits its queries together, and a thrown error takes them all back", async () => {
  await db.query("create table if not exists port_tx (k int)");
  await db.transaction(async (tx) => {
    await tx.query("insert into port_tx values (1)");
    await tx.query("insert into port_tx values (2)");
  });
  await assert.rejects(
    db.transaction(async (tx) => {
      await tx.query("insert into port_tx values (3)");
      throw new Error("no");
    }),
    /no/,
  );
  assert.deepEqual((await db.query<{ k: number }>("select k from port_tx order by k")).rows, [{ k: 1 }, { k: 2 }]);
});

test("a call made during a transaction waits until it ends", async () => {
  await db.query("create table if not exists port_hold (k int)");
  let inside = 0;
  const tx = db.transaction(async (t) => {
    await t.query("insert into port_hold values (1)");
    await new Promise((r) => setTimeout(r, 30));
    inside = (await t.query<{ n: number }>("select count(*)::int as n from port_hold")).rows[0].n;
    throw new Error("undo");
  });
  const seen = db.query<{ n: number }>("select count(*)::int as n from port_hold");
  await assert.rejects(tx, /undo/);
  assert.equal(inside, 1);
  assert.equal((await seen).rows[0].n, 0);
});

test("a snapshot crosses as a Blob and opens again with the same data", async () => {
  await db.query("create table if not exists port_snap (v text)");
  await db.query("insert into port_snap values ('kept')");
  const dump = await db.dumpDataDir("gzip");
  assert.ok(dump instanceof Blob && dump.size > 1000);
  const again = await open(dump);
  assert.deepEqual((await again.db.query<{ v: string }>("select v from port_snap")).rows, [{ v: "kept" }]);
  await again.db.close();
});

test("a database that cannot open says so to the page", async () => {
  await assert.rejects(open(new Blob([new Uint8Array([1, 2, 3])])));
});
