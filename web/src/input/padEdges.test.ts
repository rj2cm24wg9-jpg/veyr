// The triggers and the two middle buttons, look by look: a light or wavering pull is not a string of attacks, and
// View or Menu held down is one press. Nothing here says what View does, only how often.
import assert from "node:assert/strict";
import { test } from "node:test";
import { PAD_DEFAULTS, PadLayers, PadReader, type PadFrame } from "./pad.ts";
import { ShellTaps } from "./shellTaps.ts";

const LT = 6, RT = 7, VIEW = 8, MENU = 9;
/** A pad as the Xbox app hands it over: it calls anything past 0.12 "pressed" (xbox/Veyrmarch/Bridge/bridge.js). */
const pad = (values: Record<number, number> = {}) => ({
  index: 0, connected: true, axes: [0, 0, 0, 0],
  buttons: Array.from({ length: 16 }, (_, i) => ({ value: values[i] ?? 0, pressed: (values[i] ?? 0) > 0.12 })),
});
/** The presses and releases of one button over a run of looks, as "+" and "-". */
function edges(button: number, run: number[]) {
  const reader = new PadReader();
  return run.map((v) => {
    const f = reader.read([pad({ [button]: v })], PAD_DEFAULTS);
    return (f.pressed.includes(button) ? "+" : "") + (f.released.includes(button) ? "-" : "") || ".";
  }).join("");
}

for (const [name, t] of [["LT", LT], ["RT", RT]] as const) {
  test(`${name}: a finger resting on it is not a pull`, () => assert.equal(edges(t, [0, 0.13, 0.2, 0.34, 0.13, 0]), "......"));
  test(`${name}: wavering about the threshold is one press`, () => assert.equal(edges(t, [0.36, 0.34, 0.36, 0.3, 0.4, 0.26]), "+....."));
  test(`${name}: let go and pulled again is a second press`, () => assert.equal(edges(t, [1, 1, 0.24, 0, 0.36, 0]), "+.-.+-"));
}

for (const [name, b] of [["View", VIEW], ["Menu", MENU]] as const) {
  test(`${name}: held down it acts once, and again only after being let go`, () => {
    const reader = new PadReader(), layers = new PadLayers();
    const run = [...Array(60).fill(1), 0, 0, 1, 1, 0];
    const events = run.flatMap((v) => layers.events(reader.read([pad({ [b]: v })], PAD_DEFAULTS), 1 / 60));
    assert.deepEqual(events.map((e) => e.down), [true, false, true, false]);
  });

  test(`${name}: in the app, held while a stick moves or tapped between two looks, it is one press`, () => {
    const taps = new ShellTaps(), reader = new PadReader();
    const flag = b === VIEW ? 2 : 1;
    const say = (on: boolean, lx = 0) => taps.hear({ t: "pad", v: 1, i: 0, on: true, b: on ? flag : 0, l: 0, r: 0, lx });
    const look = (v: number): PadFrame => reader.read([pad({ [b]: v })], PAD_DEFAULTS, (p) => taps.take(p.index));
    const presses: number[] = [];
    for (let i = 0; i < 30; i++) { say(true, i / 30); presses.push(look(1).pressed.length); }
    say(false);
    presses.push(look(0).pressed.length);
    say(true); say(false); // the tap the page was too busy to see
    presses.push(look(0).pressed.length, look(0).pressed.length);
    assert.equal(presses.reduce((a, n) => a + n, 0), 2);
  });
}

test("in the app, a trigger wavering about the threshold between looks is still one press", () => {
  const taps = new ShellTaps(), reader = new PadReader();
  let presses = 0;
  for (let i = 0; i < 10; i++) {
    for (const r of [0.36, 0.3, 0.36, 0.34]) taps.hear({ t: "pad", v: 1, i: 0, on: true, b: 0, l: 0, r });
    presses += reader.read([pad({ [RT]: 0.34 })], PAD_DEFAULTS, (p) => taps.take(p.index)).pressed.length;
  }
  assert.equal(presses, 1);
});
