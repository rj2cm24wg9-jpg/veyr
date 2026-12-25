// A tap on a slow frame: the Xbox app has said "down" and "up" before the game looks. It must still act, once.
import assert from "node:assert/strict";
import { test } from "node:test";
import { PAD_DEFAULTS, PadReader } from "./pad.ts";
import { ShellTaps } from "./shellTaps.ts";

const A = 4, DOWN = 128;
const say = (b = 0, extra: object = {}) => ({ t: "pad", v: 1, i: 0, on: true, b, l: 0, r: 0, ...extra });
/** The page's gamepad as it stands when the game looks. */
const pad = (down: number[] = []) => ({ index: 0, connected: true, axes: [0, 0, 0, 0], buttons: Array.from({ length: 16 }, (_, i) => ({ pressed: down.includes(i), value: down.includes(i) ? 1 : 0 })) });

test("a press and release between two looks is seen on the next one, and let go on the one after", () => {
  const taps = new ShellTaps(), reader = new PadReader();
  const look = () => reader.read([pad()], PAD_DEFAULTS, (p) => taps.take(p.index));
  look();
  taps.hear(say(A));
  taps.hear(say());
  assert.deepEqual(look().pressed, [0]);
  const next = look();
  assert.deepEqual([next.pressed, next.released], [[], [0]]);
});

test("a button still held is pressed once, not again each look", () => {
  const taps = new ShellTaps(), reader = new PadReader();
  const look = () => reader.read([pad([0])], PAD_DEFAULTS, (p) => taps.take(p.index));
  taps.hear(say(A));
  assert.deepEqual(look().pressed, [0]);
  taps.hear(say(A)); // a stick moved while A stayed down
  assert.deepEqual(look().pressed, []);
});

test("the D-pad and triggers are kept too; a half-touched trigger is not a press", () => {
  const taps = new ShellTaps();
  taps.hear(say(DOWN, { r: 1, l: 0.2 }));
  taps.hear(say());
  assert.deepEqual(taps.take(0).sort((a, b) => a - b), [7, 13]);
  assert.deepEqual(taps.take(0), [], "taken once");
});

test("a tap from before the app lost the screen, or before the controller went, does nothing", () => {
  for (const gone of [{ t: "rest" }, { t: "suspend" }, { t: "pad", v: 1, i: 0, on: false }]) {
    const taps = new ShellTaps();
    taps.hear(say(A));
    taps.hear(gone);
    assert.deepEqual(taps.take(0), [], JSON.stringify(gone));
  }
});

test("messages that are not a controller's are ignored", () => {
  const taps = new ShellTaps();
  for (const m of [null, 7, "x", { t: "diag", v: 1, show: true }, { t: "pad", v: 2, i: 0, on: true, b: A }]) taps.hear(m);
  assert.deepEqual(taps.take(0), []);
});
