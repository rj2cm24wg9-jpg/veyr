// What the player set up is still there the next time the game starts, and storage that fails costs nothing.
import assert from "node:assert/strict";
import { test } from "node:test";

const kept = new Map<string, string>();
let broken = false;
Object.defineProperty(globalThis, "localStorage", { configurable: true, value: {
  getItem: (k: string) => { if (broken) throw new Error("off"); return kept.get(k) ?? null; },
  setItem: (k: string, v: string) => { if (broken) throw new Error("off"); kept.set(k, v); },
} });
/** The module as a fresh start of the game reads it. */
let starts = 0;
const start = () => import(`./pad.ts?start=${++starts}`) as Promise<typeof import("./pad.ts")>;

test("dead zones, speeds, inverts, vibration and buttons come back after a restart", async () => {
  const first = await start();
  const set = { look: 150, aim: 40, deadLeft: 30, deadRight: 9, invertX: true, invertY: true, edgeRun: true, aimAssist: false, vibration: false };
  first.savePadSettings(set);
  first.savePadBindings(first.rebindPad("dodge", 0, {}).next);
  const again = await start();
  assert.deepEqual(again.padSettings(), set);
  assert.deepEqual([again.padCode("dodge"), again.padCode("lock")], [0, 1]);
});

test("changing one setting keeps the others", async () => {
  const first = await start();
  first.savePadSettings({ deadLeft: 25 });
  const again = await start();
  assert.deepEqual([again.padSettings().deadLeft, again.padSettings().look, again.padSettings().vibration], [25, 150, false]);
});

test("with storage off the choice still holds for the visit", async () => {
  broken = true;
  const pad = await start();
  assert.deepEqual(pad.padSettings(), pad.PAD_DEFAULTS);
  pad.savePadSettings({ vibration: false });
  pad.savePadBindings({ dodge: 0, lock: 1 });
  assert.deepEqual([pad.padSettings().vibration, pad.padCode("dodge")], [false, 0]);
  broken = false;
});
