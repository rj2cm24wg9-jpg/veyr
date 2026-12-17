import assert from "node:assert/strict";
import test from "node:test";
import { createSaver, LASTING_TRIES_MS, RETRY_MS, ROUTINE_SAVE_MS, SaveFailed, WRITE_TIMEOUT_MS, type Timers } from "./solo-save.ts";

/** Hand-cranked clock: timers fire only when `advance` passes them. */
function clock() {
  let now = 0;
  let id = 0;
  const due = new Map<number, { at: number; fn: () => void }>();
  const timers: Timers = {
    now: () => now,
    set: (fn, ms) => (due.set(++id, { at: now + ms, fn }), id),
    clear: (t) => void due.delete(t as number),
    sleep: (ms) => new Promise((r) => timers.set(() => r(), ms)),
  };
  const flush = () => new Promise((r) => setImmediate(r));
  async function advance(ms: number) {
    const end = now + ms;
    for (;;) {
      await flush();
      const next = [...due.entries()].sort((a, b) => a[1].at - b[1].at)[0];
      if (!next || next[1].at > end) break;
      now = next[1].at;
      due.delete(next[0]);
      next[1].fn();
    }
    now = end;
    await flush();
  }
  return { timers, advance, pendingTimers: () => due.size };
}

/** A device store that can refuse writes, and remembers what it last kept. */
function store() {
  let fail = 0;
  let writes = 0;
  return {
    write: async () => {
      writes++;
      if (fail > 0) {
        fail--;
        throw new DOMException("quota", "QuotaExceededError");
      }
    },
    failNext: (n: number) => void (fail = n),
    writes: () => writes,
  };
}
const quiet = () => {};

test("a character made while the device refuses a write is retried on its own, with no further change", async () => {
  // The reload bug: the write after making a character failed, nothing else changed (a player standing still makes
  // only routine changes), so no save ever ran again and a reload found no character.
  const c = clock();
  const s = store();
  const saver = createSaver(s.write, { durable: true, timers: c.timers, warn: quiet });
  s.failNext(LASTING_TRIES_MS.length);
  saver.changed();
  const made = saver.mustPersist();
  const failed = made.then(() => null, (e) => e);
  await c.advance(5000);
  assert.ok((await failed) instanceof SaveFailed, "the making is not reported as kept");
  assert.equal(saver.pending(), 1);
  await c.advance(RETRY_MS);
  assert.equal(saver.pending(), 0, "the retry wrote it without any new change");
});

test("a lasting change rides out a brief refusal and is reported once it is kept", async () => {
  const c = clock();
  const s = store();
  const saver = createSaver(s.write, { durable: true, timers: c.timers, warn: quiet });
  s.failNext(1);
  saver.changed();
  const made = saver.mustPersist();
  await c.advance(LASTING_TRIES_MS[1]);
  await made;
  assert.equal(saver.pending(), 0);
});

test("an ordinary failed save is retried after RETRY_MS, not only on the next change", async () => {
  const c = clock();
  const s = store();
  const saver = createSaver(s.write, { durable: true, timers: c.timers, warn: quiet });
  s.failNext(1);
  saver.changed();
  await c.advance(1500);
  assert.equal(saver.pending(), 1);
  await c.advance(RETRY_MS);
  assert.equal(saver.pending(), 0);
});

test("routine changes wait for ROUTINE_SAVE_MS, and a real change brings them along sooner", async () => {
  const c = clock();
  const s = store();
  const saver = createSaver(s.write, { durable: true, timers: c.timers, warn: quiet });
  saver.changed(true);
  await c.advance(ROUTINE_SAVE_MS - 1);
  assert.equal(s.writes(), 0);
  saver.changed();
  await c.advance(1500);
  assert.equal(s.writes(), 1);
  assert.equal(saver.pending(), 0);
  saver.changed(true);
  await c.advance(ROUTINE_SAVE_MS);
  assert.equal(s.writes(), 2);
});

test("steady changes are written at least every 10 s, and a device that keeps nothing never writes", async () => {
  const c = clock();
  const s = store();
  const saver = createSaver(s.write, { durable: true, timers: c.timers, warn: quiet });
  for (let i = 0; i < 12; i++) {
    saver.changed();
    await c.advance(1000);
  }
  assert.ok(s.writes() >= 1);
  const none = store();
  const memory = createSaver(none.write, { durable: false, timers: c.timers, warn: quiet });
  memory.changed();
  await memory.mustPersist();
  await c.advance(ROUTINE_SAVE_MS);
  assert.equal(none.writes(), 0);
});

test("a write that never finishes is given up on and tried again, so later saves are not stuck behind it", async () => {
  const c = clock();
  let calls = 0;
  const saver = createSaver(() => (++calls === 1 ? new Promise<void>(() => {}) : Promise.resolve()), { durable: true, timers: c.timers, warn: quiet });
  saver.changed();
  await c.advance(1500 + WRITE_TIMEOUT_MS);
  assert.equal(saver.pending(), 1);
  await c.advance(RETRY_MS);
  assert.equal(calls, 2);
  assert.equal(saver.pending(), 0);
});
