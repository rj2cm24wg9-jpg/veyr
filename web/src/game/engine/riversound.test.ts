import assert from "node:assert/strict";
import { test } from "node:test";
import { REST, type RiverCue, riverCue } from "./riversound.ts";

test("every cue sounds, briefly, and well under a sword stroke", () => {
  for (const cue of Object.keys(REST) as RiverCue[]) for (const d of [0, 0.5, 1]) {
    let voices = 0, loud = 0, end = 0;
    riverCue({
      tone: (f, dur, _t, vol = 0.2, o = {}) => { voices++; loud += vol; end = Math.max(end, dur + (o.delay ?? 0)); assert.ok(f > 100 && (o.to ?? f) < 3000); },
      hiss: (dur, f, vol, o = {}) => { voices++; loud += vol; end = Math.max(end, dur + (o.delay ?? 0)); assert.ok(f > 500 && f < 9000); },
    }, cue, () => d);
    assert.ok(voices >= 1 && voices <= 3 && loud < 0.4 && end < 0.6, `${cue}: ${voices} voices, ${loud}, ${end}s`);
  }
});
