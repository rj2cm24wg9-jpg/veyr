import assert from "node:assert/strict";
import test from "node:test";
import { AGAIN, cueGate, cueText, makesWay } from "./cues.ts";
import { DEFAULT_LISTENER, spatialPlan } from "./audio02/engineBridge.ts";

test("a cue says which side it came from, and only when it is clearly to one side", () => {
  assert.equal(cueText("howl"), "A howl");
  assert.equal(cueText("howl", 0.1), "A howl");
  assert.equal(cueText("howl", -0.8), "A howl, to your left");
  assert.equal(cueText("growl", 0.8), "A growl, to your right");
});

test("the same cue is told once until it is news again; another cue is not held back", () => {
  const news = cueGate();
  assert.equal(news("block", 0), "A blow is blocked");
  assert.equal(news("block", AGAIN - 0.1), null);
  assert.equal(news("parry", 1), "Steel rings: a parry");
  assert.equal(news("block", AGAIN), "A blow is blocked");
});

test("a creature's warning is the last to make way", () => {
  assert.equal(makesWay(["howl", "parry", "seam"]), 1);
  assert.equal(makesWay(["howl", "growl", "seam"]), 2);
  assert.equal(makesWay(["howl", "growl", "shriek"]), 0);
});

// mono televisions and downmixes add left and right: an equal-power pan must never come close to cancelling
test("no placed sound loses more than 3 dB against the centre when the two channels are mixed to one", () => {
  const mono = (pan: number) => (Math.cos(((pan + 1) * Math.PI) / 4) + Math.sin(((pan + 1) * Math.PI) / 4)) / 2;
  for (let deg = 0; deg < 360; deg += 15) {
    const pos = { x: 20 * Math.cos((deg * Math.PI) / 180), y: 0, z: 20 * Math.sin((deg * Math.PI) / 180) };
    const { pan } = spatialPlan(DEFAULT_LISTENER, { pos });
    assert.ok(20 * Math.log10(mono(pan) / mono(0)) > -3, `pan ${pan} at ${deg} degrees`);
  }
});
