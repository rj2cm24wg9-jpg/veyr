import assert from "node:assert/strict";
import { test } from "node:test";
import { CONSOLES, CONSOLE_GFX, PIXELS } from "./platform.ts";
import { XBOX_PROFILE, overBudget, xboxPixels } from "./xboxProfile.ts";

test("a console never draws more pixels than its ceiling, whichever preset is picked", () => {
  assert.equal(xboxPixels("seriesx", "high"), PIXELS.high);
  assert.equal(xboxPixels("seriess", "high"), PIXELS.medium);
  assert.equal(xboxPixels("one", "high"), PIXELS.low);
  assert.equal(xboxPixels("seriesx", "low"), PIXELS.low);
  // each console's starting preset is drawn as sharp as before
  for (const c of CONSOLES) {
    const tier = CONSOLE_GFX[c].quality as "low" | "medium" | "high";
    assert.equal(xboxPixels(c, tier), PIXELS[tier], c);
  }
});

test("Series X has the most room, and every budget sits well inside a Game's 5 GB", () => {
  const [x, s, one] = (["seriesx", "seriess", "one"] as const).map((c) => XBOX_PROFILE[c].budget);
  for (const k of Object.keys(x) as (keyof typeof x)[]) assert.ok(x[k] > s[k] && s[k] > one[k], k);
  assert.ok(x.texMB + x.geoMB + x.heapMB < 5120 / 2);
});

test("only readings above their budget are named, and a reading the browser withholds is not", () => {
  const b = XBOX_PROFILE.seriess.budget;
  assert.deepEqual(overBudget("seriess", { ...b, heapMB: null }), []);
  assert.deepEqual(overBudget("seriess", { ...b, calls: b.calls + 1, texMB: b.texMB + 1, heapMB: null }), ["calls", "texMB"]);
});
