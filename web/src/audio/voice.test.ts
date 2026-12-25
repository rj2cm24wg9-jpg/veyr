import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_VOLUMES } from "./audio02/engineBridge.ts";
import { speakLine, voiceVolume } from "./voice.ts";

const fake = () => {
  const log: (string | number)[] = [];
  return {
    log,
    synth: { cancel: () => void log.push("cancel"), speak: (u: SpeechSynthesisUtterance) => void log.push(u.volume) },
    make: () => ({}) as SpeechSynthesisUtterance,
  };
};

test("the voice is as loud as before at the default levels, and follows master and effects", () => {
  assert.equal(voiceVolume(DEFAULT_VOLUMES, false), 0.9);
  assert.equal(voiceVolume({ ...DEFAULT_VOLUMES, master: 0.5 }, false), 0.45);
  assert.equal(voiceVolume({ ...DEFAULT_VOLUMES, sfx: 0.4 }, false), 0.45);
  assert.equal(voiceVolume({ ...DEFAULT_VOLUMES, sfx: 1 }, false), 1);
  assert.equal(voiceVolume(DEFAULT_VOLUMES, true), 0);
});

test("a new line cuts off the old one, and a silenced game says nothing", () => {
  const a = fake();
  speakLine("You're late.", DEFAULT_VOLUMES, false, a.synth, a.make);
  assert.deepEqual(a.log, ["cancel", 0.9]);
  const b = fake();
  speakLine("You're late.", { ...DEFAULT_VOLUMES, master: 0 }, false, b.synth, b.make);
  assert.deepEqual(b.log, ["cancel"]);
});
