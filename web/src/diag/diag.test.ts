import { test } from "node:test";
import assert from "node:assert/strict";
import { createLog, describe, redact, MAX_ENTRIES } from "./log.ts";
import { codeText, reportText } from "./report.ts";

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
