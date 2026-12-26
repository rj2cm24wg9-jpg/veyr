import test from "node:test";
import assert from "node:assert/strict";
import { DeviceSilent, idbOp, within } from "./within.ts";

test("within passes an answer on, and gives up on silence", async () => {
  assert.equal(await within(Promise.resolve(3), 1000, "It"), 3);
  await assert.rejects(within(Promise.reject(new Error("no")), 1000, "It"), /^Error: no$/);
  await assert.rejects(within(new Promise(() => {}), 20, "The save database"), (e) => e instanceof DeviceSilent && /The save database did not answer/.test(e.message));
});

/** Just enough of IndexedDB: each stage answers only when the test says so. */
function fake() {
  const log: string[] = [];
  const req: { result: unknown; onsuccess?: () => void } = { result: "kept" };
  const tx: Record<string, unknown> & { oncomplete?: () => void; onabort?: () => void } = {
    error: null,
    objectStore: () => ({ get: () => req }),
    abort: () => (log.push("abort"), tx.onabort?.()),
  };
  const db = { transaction: () => (log.push("transaction"), tx), close: () => log.push("close") };
  const open: Record<string, unknown> & { onsuccess?: () => void } = { result: db };
  const run = () => idbOp<string>(() => open as unknown as IDBOpenDBRequest, "s", "readonly", (s) => s.get("k"), 30, "The store");
  return { log, open, tx, run };
}

test("a store that answers gives its value and is closed", async () => {
  const f = fake();
  const p = f.run();
  f.open.onsuccess!();
  f.tx.oncomplete!();
  assert.equal(await p, "kept");
  assert.deepEqual(f.log, ["transaction", "close"]);
});

test("a transaction that never ends is aborted", async () => {
  const f = fake();
  const p = f.run();
  f.open.onsuccess!();
  await assert.rejects(p, DeviceSilent);
  assert.ok(f.log.includes("abort"));
});

test("a database that opens too late gets no transaction, so nothing is written afterwards", async () => {
  const f = fake();
  await assert.rejects(f.run(), DeviceSilent);
  f.open.onsuccess!();
  assert.deepEqual(f.log, ["close"]);
});
