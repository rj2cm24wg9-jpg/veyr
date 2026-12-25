// The microphone as an Xbox package without the capability would answer: every way of failing ends in listening only,
// and says so.
import { test } from "node:test";
import assert from "node:assert/strict";
import { closeMic, micLive, micSilent, openMic } from "./device.ts";
import { micSays, micShort, SHELL_SAYS } from "./words.ts";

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
