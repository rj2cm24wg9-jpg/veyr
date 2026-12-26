import { DeviceSilent } from "./within.ts";
import test from "node:test";
import assert from "node:assert/strict";
import { openSave, type SnapKey } from "./solo-recover.ts";

const blob = (s: string) => new Blob([s]);
/** A device: what is in each place, and a database that opens any snapshot not starting "bad". */
function device(start: Partial<Record<SnapKey | "staged" | "legacy", string>>, opts: { hadSave?: boolean; readFails?: boolean; putFails?: boolean; flaky?: number } = {}) {
  const at = new Map<string, Blob>(Object.entries(start).map(([k, v]) => [k, blob(v)]));
  let flaky = opts.flaky ?? 0;
  return {
    text: async (k: string) => at.get(k)?.text(),
    run: () =>
      openSave<string, { dump: Blob }>({
        staged: { get: async () => (at.has("staged") ? { dump: at.get("staged")! } : null), clear: async () => at.delete("staged") },
        snaps: {
          get: async (k) => {
            if (opts.readFails) throw new Error("IndexedDB is not answering");
            return at.get(k) ?? null;
          },
          put: async (k, v) => {
            if (opts.putFails) throw new Error("full");
            at.set(k, v);
          },
        },
        open: async (dump) => {
          if (!dump) return "new";
          const s = await dump.text();
          if (s.startsWith("bad") || flaky-- > 0) throw new Error("will not open");
          return s;
        },
        legacy: async () => at.get("legacy") ?? null,
        hadSave: !!opts.hadSave,
      }),
  };
}
const brief = ({ db, health, durable }: { db: string; health: string; durable: boolean }) => [db, health, durable];

test("a sound save opens and is kept as the fallback", async () => {
  const d = device({ db: "v2", prev: "v1" });
  assert.deepEqual(brief(await d.run()), ["v2", "ok", true]);
  assert.equal(await d.text("prev"), "v2");
});

test("a first visit is not reported as a loss", async () => {
  assert.deepEqual(brief(await device({}).run()), ["new", "ok", true]);
});

test("a save that fails to open once is not rolled back", async () => {
  assert.deepEqual(brief(await device({ db: "v2", prev: "v1" }, { flaky: 1 }).run()), ["v2", "ok", true]);
});

test("a damaged save gives way to the last good one, and is kept", async () => {
  const d = device({ db: "bad v2", prev: "v1" });
  assert.deepEqual(brief(await d.run()), ["v1", "recovered", true]);
  assert.equal(await d.text("damaged"), "bad v2");
  assert.equal(await d.text("db"), "v1");
});

test("with nothing that opens, nothing is written over the save", async () => {
  const d = device({ db: "bad v2", prev: "bad v1" });
  assert.deepEqual(brief(await d.run()), ["new", "unreadable", false]);
  assert.equal(await d.text("db"), "bad v2");
});

test("a damaged save that cannot be set aside is not replaced", async () => {
  assert.deepEqual(brief(await device({ db: "bad", prev: "v1" }, { putFails: true }).run()), ["new", "unreadable", false]);
});

test("storage that cannot be read is left alone", async () => {
  assert.deepEqual(brief(await device({ db: "v2" }, { readFails: true, hadSave: true }).run()), ["new", "unreadable", false]);
  assert.deepEqual(brief(await device({}, { readFails: true }).run()), ["new", "memory", false]);
});

test("a cleared save is reported", async () => {
  assert.deepEqual(brief(await device({}, { hadSave: true }).run()), ["new", "lost", true]);
});

test("a restore that will not open is dropped, not tried for ever", async () => {
  const d = device({ staged: "bad file", db: "v2" });
  assert.deepEqual(brief(await d.run()), ["v2", "restore-failed", true]);
  assert.equal(await d.text("staged"), undefined);
});

test("a restore keeps the save it replaces", async () => {
  const d = device({ staged: "from phone", db: "v2" });
  const got = await d.run();
  assert.equal(got.db, "from phone");
  assert.ok(got.swap);
  assert.equal(await d.text("prev"), "v2");
});

test("a save from before snapshots is carried over", async () => {
  const d = device({ legacy: "old" });
  assert.deepEqual(brief(await d.run()), ["old", "ok", true]);
  assert.equal(await d.text("db"), "old");
});

test("a save that does not answer is not a damaged or a missing one: nothing is written", async () => {
  const good = new Blob(["good"]);
  for (const slow of ["staged", "read", "open", "legacy"] as const) {
    const wrote: string[] = [];
    let opens = 0;
    const silent = () => Promise.reject(new DeviceSilent("It"));
    await assert.rejects(
      openSave({
        staged: { get: async () => (slow === "staged" ? silent() : null), clear: async () => void wrote.push("clear") },
        snaps: {
          get: async (k) => (slow === "read" ? silent() : k === "db" && slow === "open" ? good : null),
          put: async (k) => void wrote.push(k),
        },
        open: async () => (slow === "open" ? (opens++, silent()) : "db"),
        legacy: async () => (slow === "legacy" ? silent() : null),
        hadSave: true,
      }),
      DeviceSilent,
      slow,
    );
    assert.deepEqual(wrote, [], slow);
    if (slow === "open") assert.equal(opens, 1, "not tried again as if it had failed");
  }
});
