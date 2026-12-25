import assert from "node:assert/strict";
import { test, mock } from "node:test";
import { onSoundBlocked, padPressed, soundBlocked, soundEngine } from "./padSound.ts";

test("a controller press starts the sound, says when the browser holds it back, and stops saying once it runs", () => {
  mock.timers.enable({ apis: ["setTimeout"] });
  let unlocks = 0, told = 0;
  const e = { muted: false, ctx: null as { state: string } | null, unlock() { unlocks++; this.ctx ??= { state: "suspended" }; } };
  soundEngine(e);
  const off = onSoundBlocked(() => told++);
  padPressed();
  assert.equal(unlocks, 1);
  assert.equal(soundBlocked(), false, "not before resume has had its moment");
  mock.timers.tick(600);
  assert.equal(soundBlocked(), true);
  e.ctx!.state = "running";
  mock.timers.tick(500);
  assert.equal(soundBlocked(), false);
  assert.equal(told, 2);
  padPressed();
  assert.equal(unlocks, 1, "nothing to do while it runs");
  off();
  mock.timers.reset();
});

test("a player who muted the game is not told to turn sound on", () => {
  mock.timers.enable({ apis: ["setTimeout"] });
  soundEngine({ muted: true, ctx: { state: "suspended" }, unlock() {} });
  padPressed();
  mock.timers.tick(600);
  assert.equal(soundBlocked(), false);
  mock.timers.reset();
});
