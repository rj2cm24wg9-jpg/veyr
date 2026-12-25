import assert from "node:assert/strict";
import test from "node:test";
import { padWake } from "./padWake.ts";

const pad = (pressed: boolean) => ({ buttons: [{ pressed: false }, { pressed }] });

test("a new button press wakes the sound, a held one only once, and each later press tries again", () => {
  let down = false, woke = 0;
  const look = padWake(() => false, () => woke++, () => [null, pad(down)]);
  look();
  assert.equal(woke, 0);
  down = true; look(); look();
  assert.equal(woke, 1);
  down = false; look(); down = true; look();
  assert.equal(woke, 2);
});

test("nothing is tried while the sound is running", () => {
  let woke = 0;
  padWake(() => true, () => woke++, () => [pad(true)])();
  assert.equal(woke, 0);
});
