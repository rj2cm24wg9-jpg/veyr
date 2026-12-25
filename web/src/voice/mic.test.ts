// The microphone as an Xbox package without the capability would answer: every way of failing ends in listening only,
// and says so.
import { test } from "node:test";
import assert from "node:assert/strict";
import { closeMic, micLive, micRefusal, micSilent, openMic } from "./device.ts";
import { codeText, reportText } from "../diag/report.ts";
import { micSays, micShort, micVerdict, SHELL_SAYS } from "./words.ts";

const browser = (getUserMedia?: () => Promise<unknown>) =>
  Object.defineProperty(globalThis, "navigator", { configurable: true, value: getUserMedia ? { mediaDevices: { getUserMedia } } : {} });
const refuse = (name: string) => () => Promise.reject(new DOMException("no", name));
const stream = (track: object | null) => ({ getAudioTracks: () => (track ? [track] : []), getTracks: () => (track ? [track] : []) });
const track = (muted = false) => ({ readyState: "live", muted, stop() { this.readyState = "ended"; } });

test("every failure in the Xbox app says listen-only, in Settings and on the play screen", async () => {
  console.warn = () => {};
  const ways: [string, (() => Promise<unknown>) | undefined][] = [
    ["denied", refuse("NotAllowedError")],
    ["denied", refuse("SecurityError")],
    ["none", refuse("NotFoundError")],
    ["failed", refuse("NotReadableError")],
    ["failed", refuse("AbortError")],
    ["none", async () => stream(null)],
    ["unsupported", undefined],
  ];
  for (const [result, how] of ways) {
    browser(how);
    const got = await openMic(1000);
    assert.equal(got, result);
    assert.equal(micLive(), false);
    assert.equal(micSays(got, true), SHELL_SAYS);
    assert.equal(micShort(got, true), "Xbox app: listening only");
  }
});

test("no answer at all is a failure, and a late microphone is stopped at once", async () => {
  console.warn = () => {};
  const late = track();
  let answer = (_: unknown) => {};
  browser(() => new Promise((r) => (answer = r)));
  assert.equal(await openMic(20), "failed");
  answer(stream(late));
  await new Promise((r) => setImmediate(r));
  assert.equal(late.readyState, "ended");
  assert.equal(micLive(), false);
});

test("a microphone that opens works as before, and one giving no sound is noticed", async () => {
  const t = track();
  browser(async () => stream(t));
  assert.equal(await openMic(1000), "on");
  assert.equal(micSilent(), false);
  assert.equal(micShort("on", true), "Mic on");
  t.muted = true;
  assert.equal(micSilent(), true);
  closeMic();
  assert.equal(t.readyState, "ended");
  assert.equal(micSilent(), false);
});

test("outside the Xbox app the browser's own reasons are kept", () => {
  assert.match(micSays("denied", false), /browser's settings/);
  assert.equal(micShort("none", false), "No mic: listening only");
  assert.equal(micSays("asking", true), micSays("asking", false));
});

test("a tester's line tells listen-only, open but silent, and working apart, and fits the scanned code", async () => {
  console.warn = () => {};
  browser(refuse("NotAllowedError"));
  const refused = await openMic(1000);
  const lines = [
    micVerdict({ tried: null, picked: false, refusal: "", heard: false }),
    micVerdict({ tried: refused, picked: false, refusal: micRefusal(), heard: true }),
    micVerdict({ tried: "on", picked: false, refusal: "", heard: false }),
    micVerdict({ tried: "on", picked: true, refusal: "", heard: false }),
  ];
  assert.match(lines[0], /^NOT TRIED/);
  assert.equal(lines[1], "LISTEN-ONLY (denied: NotAllowedError); heard another player: yes");
  assert.match(lines[2], /^MIC OPEN, NO SOUND YET/);
  assert.match(lines[3], /^MIC WORKING/);
  const report = reportText({ now: { started: 0, alive: 0, ended: false, entries: [], dropped: 0, stalls: 0, worstStall: 0 }, before: null }, { "mic test": lines[1] });
  assert.ok(codeText(report).includes(`mic test: ${lines[1]}`));
});

test("allowed after a refusal: the next try opens, and the old reason is gone", async () => {
  console.warn = () => {};
  browser(refuse("NotAllowedError"));
  assert.equal(await openMic(1000), "denied");
  assert.equal(micRefusal(), "NotAllowedError");
  const t = track();
  browser(async () => stream(t));
  assert.equal(await openMic(1000), "on");
  assert.equal(micRefusal(), "");
  closeMic();
});

test("a refusal that arrives after the wait is over changes nothing", async () => {
  console.warn = () => {};
  let refuseNow = (_: unknown) => {};
  browser(() => new Promise((_, no) => (refuseNow = no)));
  assert.equal(await openMic(20), "failed");
  refuseNow(new DOMException("no", "NotAllowedError"));
  await new Promise((r) => setImmediate(r));
  assert.equal(micRefusal(), "no answer");
  assert.equal(micLive(), false);
});
