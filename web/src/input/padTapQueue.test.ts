import test from "node:test";
import assert from "node:assert/strict";
import { PadTapQueue, type TapContext } from "./padTapQueue.ts";

// Series X release checklist (manual, not simulated by these tests)
// • Cold launch with saved High. Verify Safe Startup Low, responsive menu,
//   no hidden world draw. Record renderer, GPU vs software, frame and tap latency.
// • Time sign-in, character list/create, select and world entry separately.
//   Stall each, check visible timeout/error, B cancel and A retry once. Restore
//   network, confirm no duplicate characters/worlds or late navigation.
// • Verify first controllable frame, pause/resume, reconnect, rumble during
//   navigation and reload the same save. Compare capture/drop counts to presses.
const menu: TapContext = { device: "0:1", route: "menu", focus: 1 };
const down = (...keys: number[]) => new Set(keys);

for (const fps of [5, 10, 15]) test(fps + " fps preserves sub-frame A, B, Menu in order", () => {
  const q = new PadTapQueue();
  const got = [];
  for (let t = 0; t <= 400; t += 200 / fps) {
    const at = Math.round(t);
    q.capture(at, menu, down(...([0, 1, 9].filter((_, i) => at >= i * 100 + 10 && at < i * 100 + 55))));
    if (at % 200 === 0 || Math.abs(t * fps / 1000 - Math.round(t * fps / 1000)) < 0.001) {
      let tap;
      while ((tap = q.take(at, menu))) got.push(tap.button);
    }
  }
  assert.deepEqual(got, [0, 1, 9]);
});

test("hold, bounce, deliberate double tap and LB at capture", () => {
  const q = new PadTapQueue();
  for (const t of [0, 5, 10, 15, 100, 200, 300]) q.capture(t, menu, t === 5 || t === 15 ? down() : down(4, 0));
  assert.deepEqual(q.take(301, menu), { at: 0, button: 0, shifted: true, releasedAt: 5 });
  assert.equal(q.take(301, menu)?.at, 100);
  assert.equal(q.take(301, menu), undefined);
  assert.equal(q.diagnostics().debounced, 1);
});

test("focus, blocking overlay and play never inherit menu confirm", () => {
  for (const ctx of [{ ...menu, focus: 2 }, { ...menu, route: "blocked" }, { ...menu, route: "play" }] as const) {
    const q = new PadTapQueue();
    q.capture(0, menu, down(0));
    assert.equal(q.take(5, ctx), undefined);
    q.capture(10, ctx, down(0));
    assert.equal(q.take(20, ctx), undefined);
    assert.equal(q.diagnostics().invalidated, 1);
  }
});

test("disconnect flushes queued taps and reconnect requires neutral", () => {
  const q = new PadTapQueue();
  q.capture(0, menu, down(1));
  q.capture(1, { ...menu, device: null }, down());
  const play = { ...menu, device: "0:2", route: "play" } as const;
  q.capture(2, play, down(1));
  assert.equal(q.take(3, play), undefined);
  q.capture(4, play, down());
  q.capture(5, play, down(1));
  assert.equal(q.take(6, play)?.at, 5);
});

test("expiry, invalid clock and observer reads cannot replay or consume edges", () => {
  const q = new PadTapQueue();
  q.capture(10, menu, down(9, 1));
  q.capture(9, menu, down(0));
  q.diagnostics().queued = 0;
  assert.equal(q.diagnostics().queued, 2);
  assert.equal(q.take(510, menu)?.button, 1);
  assert.equal(q.take(511, menu), undefined);
  assert.equal(q.diagnostics().expired, 1);
  assert.equal(q.diagnostics().badTime, 1);
});

test("two short gameplay taps and a live hold retain distinct release times", () => {
  const q = new PadTapQueue();
  const play = { ...menu, route: "play" } as const;
  for (const t of [7, 18, 60, 76, 135]) q.capture(t, play, t === 18 || t === 76 ? down() : down(0));
  assert.deepEqual([q.take(200, play), q.take(200, play), q.take(200, play)], [
    { at: 7, button: 0, shifted: false, releasedAt: 18 },
    { at: 60, button: 0, shifted: false, releasedAt: 76 },
    { at: 135, button: 0, shifted: false },
  ]);
  q.capture(210, play, down());
  assert.equal(q.take(220, play), undefined);
});

test("blocked inputs stay suppressed until release and overload is counted", () => {
  const q = new PadTapQueue();
  q.capture(0, { ...menu, route: "blocked" }, down(0));
  q.capture(1, menu, down(0));
  assert.equal(q.take(2, menu), undefined);
  for (let t = 5; t < 400; t += 30) {
    q.capture(t, menu, down());
    q.capture(t + 1, menu, down(0, 1, 9));
  }
  assert.equal(q.diagnostics().queued, 32);
  assert.equal(q.diagnostics().overflow, 10);
});
