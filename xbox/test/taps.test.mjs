// Quick presses through the whole way: the shell's bridge.js, then the game's own once-a-frame reading (pollPad), which
// keeps quick presses itself on some branches (web/src/input/shellTaps.ts). Each press must act once: not lost, not twice.
//   node --test xbox/test/taps.test.mjs
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import vm from "node:vm";

const both = existsSync(new URL("../../web/src/input/shellTaps.ts", import.meta.url));
const FLAG = [4, 8, 16, 32, 1024, 2048, 0, 0, 2, 1, 4096, 8192, 64, 128, 256, 512]; // by the game's button number

const window = new EventTarget(), host = new EventTarget(), navigator = { getGamepads: () => [] }, timers = [], frames = [];
host.postMessage = () => {};
Object.assign(window, { chrome: { webview: host }, top: window });
vm.runInNewContext(readFileSync(new URL("../Veyrmarch/Bridge/bridge.js", import.meta.url), "utf8").replace("%SHELL%", "0").replace("%MODEL%", "Xbox Series X"), {
  window, navigator, localStorage: { getItem: () => null, setItem() {} }, performance, Event, Object, Promise, setTimeout: (f) => timers.push(f), requestAnimationFrame: (f) => frames.push(f),
});
globalThis.chrome = window.chrome; // before pad.ts is read: that is when it starts to listen
Object.defineProperty(globalThis, "navigator", { value: navigator, configurable: true });
const { pollPad } = await import("../../web/src/input/pad.ts");

const say = (data) => host.dispatchEvent(Object.assign(new Event("message"), { data }));
const pad = (n = -1) => say({ t: "pad", v: 1, i: 0, on: true, b: FLAG[n] ?? 0, l: n === 6 ? 1 : 0, r: n === 7 ? 1 : 0, lx: 0, ly: 0, rx: 0, ry: 0 });
// the game's own callback may come before or after the bridge's in one frame
const look = (first) => { const b = () => { for (const f of frames.splice(0)) f(0); }; if (first) b(); const { pressed } = pollPad(); if (!first) b(); return pressed; };
const settle = () => { for (const f of timers.splice(0)) f(); };
const rest = () => { pad(); for (let i = 0; i < 4; i++) { look(true); settle(); } };

/** One thread, as the page has: a frame is a look and then work; what arrived meanwhile is heard after it, in order. */
function play(presses, frame, rand, other) {
  const heard = presses.flatMap((p) => [{ at: p.at, n: p.n }, { at: p.at + p.ms, n: -1 }]).sort((a, b) => a.at - b.at);
  const end = heard.at(-1).at, seen = [];
  let now = 0;
  for (let after = 0; after < 5; after += now > end ? 1 : 0) {
    for (const n of look(rand() < 0.5)) seen.push(n);
    now += frame();
    const early = rand() < 0.5; // the bridge's timer runs before or after the messages that waited
    if (early) settle();
    while (heard.length && heard[0].at <= now) { pad(heard.shift().n); if (other && rand() < 0.3) navigator.getGamepads(); }
    if (!early) settle();
  }
  return seen;
}
const random = (seed) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };

for (const [name, low, high] of [["60 a second", 16, 17], ["as slow as the title was, 750 ms", 700, 800], ["stalls of up to 2.5 s among quick ones", 16, 2500]])
  test(`every press acts once, frames ${name}`, () => {
    const rand = random(high);
    for (let run = 0; run < 300; run++) {
      rest();
      const presses = [];
      // far enough apart for a look between them, whatever the frame: 30 ms taps to a button held for two seconds
      for (let at = 100; presses.length < 8; ) { const p = { at, n: Math.floor(rand() * 16), ms: 30 + rand() ** 3 * 2000 }; presses.push(p); at += p.ms + high * 3; }
      const seen = play(presses, () => low + rand() * (high - low), rand, run % 2);
      assert.deepEqual(seen, presses.map((p) => p.n), `run ${run}, game ${both ? "keeps presses too" : "only looks"}`);
    }
  });

test("two presses of one button within one slow frame act once, and never more often than pressed", () => {
  const rand = random(7);
  for (let run = 0; run < 300; run++) {
    rest();
    const presses = Array.from({ length: 6 }, (_, i) => ({ at: 100 + i * 200, n: 0, ms: 60 }));
    const seen = play(presses, () => 700 + rand() * 100, rand, false);
    assert.ok(seen.length >= 1 && seen.length <= 6, `${seen.length}`);
  }
});

test("a press just before the app loses the screen does nothing after it", () => {
  rest(); pad(0); pad(); say({ t: "rest" });
  assert.deepEqual([look(true), (settle(), look(true))], [[], []]);
});
