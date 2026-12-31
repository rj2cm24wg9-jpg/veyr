import { test } from "node:test";
import assert from "node:assert/strict";
import { GOB_HEIGHT, gaitPick, inTurn, shade } from "./npcdress.ts";
import { modelsLoading } from "./models.ts";

test("npcdress loads under node and its re-exports behave", () => {
  assert.ok(GOB_HEIGHT > 0 && GOB_HEIGHT < 1, "goblin bodies are shorter than a person");
  assert.equal(shade(0x804020, 1), 0x804020, "shade by 1 is identity");
  assert.equal(shade(0xffffff, 2), 0xffffff, "shade clamps channels at 255");
  assert.equal(shade(0x804020, 0), 0, "shade by 0 is black");
  assert.ok(gaitPick(1, 1.4, 3.2).rate > 0, "gaitPick re-export is wired");
});

test("bodies are put together a few a frame, in order, and a hidden tab does not hold them up", async () => {
  const g = globalThis as Record<string, unknown>;
  let frames: (() => void)[] = [];
  const doc = { hidden: false };
  Object.assign(g, { document: doc, requestAnimationFrame: (f: () => void) => frames.push(f), cancelAnimationFrame: () => { frames = []; } });
  const draw = () => frames.shift()!();
  try {
    const made: number[] = [];
    const slow = (n: number) => () => {
      for (const end = performance.now() + 5; performance.now() < end;);
      made.push(n);
      return n;
    };
    const all = Promise.all([1, 2, 3].map((n) => inTurn(slow(n))));
    const bad = inTurn(() => { throw new Error("torn"); });
    bad.catch(() => {});
    assert.deepEqual(made, []);
    assert.equal(modelsLoading(), 4);
    draw();
    assert.deepEqual(made, [1]);
    draw();
    assert.deepEqual(made, [1, 2]);
    assert.equal(frames.length, 1);
    // the tab goes away with a frame already asked for, which never comes
    doc.hidden = true;
    assert.deepEqual(await all, [1, 2, 3]);
    await assert.rejects(bad, /torn/);
    assert.equal(await inTurn(() => 5), 5);
    assert.equal(modelsLoading(), 0);
  } finally {
    for (const k of ["document", "requestAnimationFrame", "cancelAnimationFrame"]) delete g[k];
  }
  assert.equal(await inTurn(() => 6), 6);
});
