import { test } from "node:test";
import assert from "node:assert/strict";
import { createLog, describe, redact, MAX_ENTRIES, MAX_MSG, NO_STORAGE } from "./log.ts";
import { codeText, gather, reportText, MAX_RUN_CHARS } from "./report.ts";

const memory = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};

test("keys, ids, tokens and join codes never reach a report", () => {
  const id = "3f2504e0-4f89-11d3-9a0c-0305e82c3301";
  const s = redact(`VM1.${id}.${"ab12".repeat(8)} https://x/?join=ABC234#key=zzz {"p_secret":"hunter2"} player ${id} eyJhbGci.eyJzdWIi.sig-1 probe: apikey=abc123 token=t0k9`);
  for (const bad of [id, "ab12ab12", "ABC234", "zzz", "hunter2", "eyJhbGci", "abc123", "t0k9"]) assert.ok(!s.includes(bad), bad);
});

test("an error is one line with where it was thrown, without the site's address", () => {
  const e = new TypeError("x is undefined");
  e.stack = "TypeError: x is undefined\n    at frame (https://veyrmarch.vercel.app/assets/Game-abc.js:1:2)";
  assert.equal(describe(e), "TypeError: x is undefined | at frame (/assets/Game-abc.js:1:2)");
});

test("the same error every frame is one entry, and the list stays short", () => {
  const log = createLog(memory(), () => 1000);
  for (let i = 0; i < 500; i++) log.add("error", "boom");
  assert.equal(log.read().now.entries.length, 1);
  assert.equal(log.read().now.entries[0].n, 500);
  for (let i = 0; i < MAX_ENTRIES + 5; i++) log.add("warn", `w${i}`);
  assert.equal(log.read().now.entries.length, MAX_ENTRIES);
  assert.equal(log.read().now.dropped, 6);
});

test("the run before is still there after a reload, and says if it stopped on screen", () => {
  const store = memory();
  let t = 0;
  const first = createLog(store, () => t);
  t = 65_000;
  first.add("graphics", "WebGL context lost");
  const second = createLog(store, () => 70_000);
  const text = reportText(second.read(), { shell: "browser", gpu: undefined });
  assert.match(text, /Run before: 1:05, STOPPED WHILE ON SCREEN\n {2}1:05 graphics: WebGL context lost/);
  assert.doesNotMatch(text, /gpu/);
  second.ended(true);
  assert.match(reportText(createLog(store).read(), {}), /Run before: .*closed normally/);
});

test("broken or full storage does not disturb the game", () => {
  const log = createLog({ getItem: () => "{not json", setItem: () => { throw new Error("full"); } });
  log.add("error", "still recorded");
  assert.equal(log.read().now.entries.length, 1);
  assert.equal(log.read().before, null);
});

test("the code holds whole ASCII lines and fits", () => {
  const code = codeText(["Veyrmarch diagnostics", "note: é", ...Array.from({ length: 50 }, (_, i) => `line ${i} ${"x".repeat(60)}`)].join("\n"));
  assert.ok(code.length <= 800);
  assert.ok(code.startsWith("Veyrmarch diagnostics\nnote: ?\n"));
  assert.ok(code.endsWith("\n"));
});

test("network addresses, emails, call descriptions and sign-in headers never reach a report", () => {
  const sdp = "v=0\r\no=- 46117 2 IN IP4 127.0.0.1\r\na=ice-pwd:s3cretpassw0rd";
  const s = redact(
    `peer 192.168.1.24 and 81.2.69.160:54321, fe80::1ff:fe23:4567:890a, 2001:0db8:85a3:0000:0000:8a2e:0370:7334, ::1 ` +
    `mail a.player+x@example.co.uk Authorization: Bearer abc.def-123 https://x.supabase.co/rest/v1/r?select=name&code=ABC234 {"p_code":"QRS789"} ${JSON.stringify({ sdp })}`,
  );
  for (const bad of ["192.168", "81.2.69", "1ff:fe23", "8a2e", "::1", "example.co", "a.player", "abc.def", "ABC234", "select=name", "QRS789", "s3cretpass", "46117"]) assert.ok(!s.includes(bad), `${bad} in ${s}`);
  assert.ok(!redact(sdp).includes("s3cretpass"));
});

test("times, places in code, and version numbers are left as they are", () => {
  for (const ok of ["1:05", "12:34:56", "2026-12-25T13:56:50.890Z", "at frame (/assets/Game-abc.js:1:2)", "Error::stack", "screen: 1920x1080 at 1.5"]) assert.equal(redact(ok), ok);
  const text = reportText(createLog(memory()).read(), { shell: "0.1.6.0 on Xbox Series X", browser: "Chrome/130.0.0.0 Edg/130.0.0.0", network: "online 10.0.0.7" });
  assert.match(text, /shell: 0\.1\.6\.0 on Xbox Series X/);
  assert.match(text, /browser: Chrome\/130\.0\.0\.0 Edg\/130\.0\.0\.0/);
  assert.doesNotMatch(text, /10\.0\.0\.7/);
});

test("what an object holds is never written down", () => {
  assert.equal(describe({ name: "PostgrestError", message: "refused", code: "28000", details: "Key (name)=(Wren)" }), "PostgrestError refused code 28000");
  assert.equal(describe({ c: "abc", ev: [{ t: "say", text: "meet at mine" }] }), "[object: c, ev]");
  assert.equal(describe([{ name: "Wren" }]), "[list of 1]");
  assert.equal(describe(null), "null");
  const log = createLog(memory());
  log.add("promise", { payload: "meet at mine" });
  assert.ok(!reportText(log.read(), {}).includes("meet at mine"));
});

test("a freeze is in the run before even if nothing was written after it", () => {
  const store = memory();
  createLog(store, () => 0).stall(9000);
  assert.match(reportText(createLog(store).read(), {}), /Run before: .*1 stalls \(worst 9000 ms\)/);
});

test("messages that take turns are counted, not listed over and over", () => {
  let t = 0;
  const log = createLog(memory(), () => (t += 1000));
  for (let i = 0; i < 200; i++) log.add("warn", i % 2 ? "one" : "two");
  log.add("error", "the one that matters");
  log.add("warn", "two");
  const { entries, dropped } = log.read().now;
  assert.deepEqual(entries.map((e) => [e.msg, e.n]), [["one", 100], ["the one that matters", 1], ["two", 101]]);
  assert.equal(dropped, 0);
  assert.ok(entries[2].at > entries[1].at, "newest last, with its latest time");
});

test("a huge or many-lined message is one short line, quickly, with no half of a secret in it", () => {
  const log = createLog(memory());
  const started = Date.now();
  log.add("error", `first\nsecond\n\n${"a:".repeat(1_000_000)}`);
  // redaction shortens the long run, which would bring a token cut in two up into view
  log.add("warn", `${"f".repeat(3980)} eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJwbGF5ZXIifQ.c2lnbmF0dXJl`);
  assert.ok(Date.now() - started < 2000);
  const [a, b] = log.read().now.entries;
  assert.ok(a.msg.startsWith("first second ") && a.msg.length <= MAX_MSG && !a.msg.includes("\n"));
  assert.equal(b.msg, "[hex] [long]");
});

test("the whole report stays short enough to pass on, and the run before is still in it", () => {
  const store = memory();
  const first = createLog(store, () => 0);
  for (let i = 0; i < MAX_ENTRIES; i++) first.add("error", `before ${i} ${"word ".repeat(80)}`);
  const second = createLog(store, () => 0);
  for (let i = 0; i < MAX_ENTRIES; i++) second.add("error", `now ${i} ${"word ".repeat(80)}`);
  const text = reportText(second.read(), { controllers: "pad ".repeat(1000) });
  assert.ok(text.length < 2 * MAX_RUN_CHARS + 1000, String(text.length));
  assert.ok(text.split("\n").every((l) => l.length <= MAX_MSG + 40));
  assert.match(text, /This run: .*\n {2}0:00 error: now 39 /);
  assert.match(text, /Run before: .*\n {2}0:00 error: before 39 /);
  assert.equal(text.match(/older entries not shown/g)?.length, 2);
});

test("an older or spoiled stored log is held to the same limits and cannot break the report", () => {
  const store = memory();
  const entries = [null, { at: "x" }, { at: 5, kind: "error", msg: "y\n".repeat(100_000), n: "?" }, { at: 6, kind: "warn", msg: "as before", n: 3 }];
  store.setItem("veyrmarch.diag", JSON.stringify({ now: { started: 0, alive: 10, ended: true, entries, dropped: 0, stalls: 0, worstStall: 0 }, before: null }));
  const before = createLog(store, () => 0).read().before!;
  assert.deepEqual(before.entries.map((e) => [e.kind, e.n]), [["error", 1], ["warn", 3]]);
  assert.ok(before.entries[0].msg.length <= MAX_MSG);
  assert.match(reportText(createLog(store).read(), {}), /This run/);
});

test("a clock set back does not stop saving, reorder the run or shorten it", () => {
  const store = memory();
  let t = 1_000_000;
  const log = createLog(store, () => t);
  t += 60_000;
  log.add("error", "boom");
  t -= 3_600_000; // the console corrects its clock an hour back
  t += 1000;
  log.add("warn", "after the correction");
  for (let i = 0; i < 10; i++) {
    t += 1000;
    log.add("warn", "after the correction");
  }
  const saved = JSON.parse(store.getItem("veyrmarch.diag")!).now;
  assert.ok(saved.entries[1].n > 5, `the count was still being written (${saved.entries[1].n})`);
  assert.ok(saved.entries[1].at >= saved.entries[0].at && saved.alive >= saved.entries[1].at);
  t += 30_000;
  log.alive();
  assert.match(reportText(log.read(), {}), /This run: 1:40, running\n {2}1:00 warn x11: after the correction\n {2}1:00 error: boom/);
});

test("a clock that answers nonsense is ignored", () => {
  let t = 5000;
  const log = createLog(memory(), () => t);
  t = NaN;
  log.add("error", "boom");
  log.stall(NaN);
  log.stall(-5);
  log.alive();
  assert.doesNotMatch(reportText(log.read(), {}), /NaN|Infinity|stalls/);
});

test("junk numbers and times out of order in a stored run are read as something sensible", () => {
  const store = memory();
  const run = { started: 100_000, alive: "soon", ended: "yes", entries: [{ at: 1e9, kind: "error", msg: "from the future", n: -4 }, { at: 0, kind: "warn", msg: "before it began", n: 2.5 }], dropped: "lots", stalls: null, worstStall: {} };
  store.setItem("veyrmarch.diag", JSON.stringify({ now: run }));
  const text = reportText(createLog(store).read(), {});
  assert.doesNotMatch(text, /NaN|undefined|null|object|lots|-4|x2\.5/);
  assert.match(text, /Run before: over 24 h \(or the clock was changed\), /);
});

test("when storage is too full for both runs, the current one is still kept", () => {
  const kept = new Map<string, string>();
  let limit = Infinity;
  const store = {
    getItem: (k: string) => kept.get(k) ?? null,
    setItem: (k: string, v: string) => {
      if (v.length > limit) throw new DOMException("full", "QuotaExceededError");
      kept.set(k, v);
    },
  };
  const first = createLog(store);
  for (let i = 0; i < MAX_ENTRIES; i++) first.add("error", `old ${i} ${"word ".repeat(50)}`);
  for (const room of [6000, 900]) {
    limit = room;
    const log = createLog(store);
    for (let i = 0; i < 12; i++) log.add("error", `new ${i} ${"word ".repeat(30)}`);
    assert.match(JSON.parse(kept.get("veyrmarch.diag")!).now.entries.at(-1).msg, /^new 11 /, `with ${room}`);
    assert.equal(log.read().now.entries.length, 12, "all of it is still in memory");
    assert.match(reportText(createLog(store).read(), {}), /Run before: [^\n]*\n(?: {2}\(\d+ older entries dropped\)\n)? {2}\d+:\d\d error: new 11 /);
    limit = Infinity;
    const again = createLog(store);
    for (let i = 0; i < MAX_ENTRIES; i++) again.add("error", `old ${i} ${"word ".repeat(50)}`);
  }
});

test("a fact that cannot be read does not stop the report", () => {
  const facts = gather(() => {
    throw new Error("join=ABC234");
  });
  const text = reportText(createLog(memory()).read(), facts);
  assert.match(text, /facts: could not be read \(Error: join=\[hidden\]/);
  assert.match(text, /This run/);
  assert.deepEqual(gather(() => ({ a: 1 })), { a: 1 });
});

const NOTICE = /This run: [^\n]*\n {2}\(not saved on this device: lost if the game restarts\)/;

test("with storage blocked, or no room for one entry, the report says it is only in memory", () => {
  const refuse = () => {
    throw new DOMException("full", "QuotaExceededError");
  };
  const blocked = [NO_STORAGE, { getItem: refuse, setItem: refuse }, null as unknown as typeof NO_STORAGE];
  for (const store of blocked) {
    const log = createLog(store);
    log.add("error", "boom");
    const text = reportText(log.read(), {});
    assert.match(text, NOTICE);
    assert.match(text, /error: boom/);
    assert.doesNotMatch(text, /Run before/);
  }
});

test("the notice is there only while saving fails, and is never stored", () => {
  const store = memory();
  let full = false;
  const log = createLog({ getItem: store.getItem, setItem: (k, v) => { if (full) throw new Error("full"); store.setItem(k, v); } });
  assert.doesNotMatch(reportText(log.read(), {}), /not saved/);
  full = true;
  log.add("error", "boom");
  assert.match(reportText(log.read(), {}), NOTICE);
  full = false;
  log.alive();
  assert.doesNotMatch(reportText(log.read(), {}), /not saved/);
  assert.deepEqual(Object.keys(JSON.parse(store.getItem("veyrmarch.diag")!)), ["now", "before"]);
});

test("the device's clock jumping forward or back mid-run does not change how long the run was", () => {
  const real = Date.now;
  let jump = 0;
  Date.now = () => real() + jump;
  try {
    const log = createLog(memory());
    for (jump of [400 * 86_400_000, -400 * 86_400_000]) {
      log.add("warn", `jump ${jump}`);
      log.alive();
      assert.match(reportText(log.read(), {}), /This run: 0:0\d, running/);
    }
    const { started } = log.read().now;
    assert.ok(Math.abs(started - real()) < 60_000 && Number.isInteger(started), "times are still stored as dates in ms");
  } finally {
    Date.now = real;
  }
});

test("a length no one could trust is not given as a number", () => {
  let t = 0;
  const store = memory();
  const log = createLog(store, () => t);
  t = 23 * 3_600_000;
  log.add("warn", "a long day");
  assert.match(reportText(log.read(), {}), /This run: 1380:00, running\n {2}1380:00 warn: a long day/);
  t = 9000 * 3_600_000;
  log.add("error", "after a jump");
  for (const text of [reportText(log.read(), {}), reportText(createLog(store).read(), {})])
    assert.match(text, /: over 24 h \(or the clock was changed\), [^\n]*\n {2}>24h error: after a jump\n {2}1380:00 warn: a long day/);
});

const KEY = "veyrmarch.diag";
/** The report of a new run on a device that has `raw` stored. */
const after = (raw: string | null, facts = {}) => {
  const store = memory();
  if (raw !== null) store.setItem(KEY, raw);
  return reportText(createLog(store).read(), facts);
};
const good = { started: 0, alive: 65_000, ended: false, entries: [{ at: 60_000, kind: "error", msg: "boom", n: 1 }], dropped: 0, stalls: 2, worstStall: 1500 };
const without = (k: string) => JSON.stringify({ now: { ...good, [k]: undefined }, before: null });

test("a first launch says nothing of a run before, and an undamaged one has no notice", () => {
  assert.doesNotMatch(after(null), /Run before|damaged/);
  assert.match(after(JSON.stringify({ now: good, before: null })), /Run before: 1:05, STOPPED WHILE ON SCREEN, 2 stalls \(worst 1500 ms\)\n {2}1:00 error: boom$/);
});

test("a stored log that cannot be read is said to be damaged, not passed off as a first launch", () => {
  const whole = JSON.stringify({ now: good, before: null });
  for (const raw of ["", "{not json", whole.slice(0, whole.length / 2), "null", "7", '"text"', "[]", "{}", '{"now":null}', '{"now":[]}', '{"now":"x"}', without("started")]) {
    const text = after(raw);
    assert.match(text, /\nRun before: not known \(what was stored is damaged\)$/, raw);
    assert.match(text, /This run: 0:00, running/, raw);
  }
});

test("a missing field is said to be missing, never filled in with something that reads as fact", () => {
  assert.match(after(without("ended")), /Run before: 1:05, ending not known, 2 stalls .*\n {2}\(stored data damaged, missing: ending\)\n {2}1:00 error: boom$/);
  assert.match(after(without("alive")), /Run before: at least 1:00, STOPPED .*\n {2}\(stored data damaged, missing: length\)/);
  assert.match(after(without("stalls")), /Run before: 1:05, STOPPED WHILE ON SCREEN\n {2}\(stored data damaged, missing: counts\)/);
  assert.match(after(without("entries")), /Run before: 1:05, STOPPED .*\n {2}\(stored data damaged, missing: entries\)$/);
  assert.match(after('{"now":{"started":5}}'), /Run before: length not known, ending not known\n {2}\(stored data damaged, missing: length, ending, counts, entries\)$/);
  // an end before the start is no length at all
  assert.match(after(JSON.stringify({ now: { ...good, alive: -9e6, entries: [] } })), /Run before: length not known, /);
});

test("spoiled entries are left out and counted, and the good ones kept", () => {
  const entries = [null, 7, [], {}, { at: 1, kind: "warn" }, { at: "1", kind: "warn", msg: "x", n: 1 }, good.entries[0]];
  const text = after(JSON.stringify({ now: { ...good, entries } }));
  assert.match(text, /\n {2}\(stored data damaged, missing: 6 entries\)\n {2}1:00 error: boom$/);
});

test("a spoiled setting cannot write lines of its own into the report", () => {
  const text = after(null, { quality: "low\nRun before: 9:99, STOPPED WHILE ON SCREEN" });
  assert.equal(text.split("\n").filter((l) => l.startsWith("Run before")).length, 0);
  assert.match(text, /quality: low Run before/);
});

test("the damage is not carried into what is stored next", () => {
  const store = memory();
  store.setItem(KEY, "{not json");
  createLog(store);
  assert.deepEqual(Object.keys(JSON.parse(store.getItem(KEY)!)), ["now", "before"]);
  assert.doesNotMatch(reportText(createLog(store).read(), {}), /damaged/);
});
