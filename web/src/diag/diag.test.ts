import { test } from "node:test";
import assert from "node:assert/strict";
import { createLog, describe, redact, MAX_ENTRIES, MAX_MSG } from "./log.ts";
import { codeText, reportText, MAX_RUN_CHARS } from "./report.ts";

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
