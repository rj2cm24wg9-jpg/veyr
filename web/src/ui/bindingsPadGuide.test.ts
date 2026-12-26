import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { BINDINGS_PAD_GUIDE, bindingsPadGuide } from "./bindingsPadGuide.ts";

// The keyboard bindings list only said to press a key. A controller
// opening it had no line for moving, choosing, or going back.

test("a controller gets one plain line for the bindings list", () => {
  assert.equal(BINDINGS_PAD_GUIDE, "D-pad moves, A chooses, B goes back.");
  assert.equal(bindingsPadGuide(true), "D-pad moves, A chooses, B goes back.");
  assert.equal(bindingsPadGuide(true), BINDINGS_PAD_GUIDE);
});

test("keyboard and touch leave the bindings list without a controller line", () => {
  assert.equal(bindingsPadGuide(false), "");
});

test("the bindings list shows the controller line only while a pad is in use", () => {
  const src = readFileSync(new URL("./Bindings.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('import { bindingsPadGuide } from "./bindingsPadGuide";'), "editor does not use the pad-guide helper");
  assert.ok(src.includes("const padGuide = bindingsPadGuide(usePad());"), "the line is not taken once from the controller");
  assert.equal(src.split("bindingsPadGuide(").length - 1, 1, "bindingsPadGuide is called more than once");
  assert.ok(src.includes("{padGuide ? <p>{padGuide}</p> : null}"), "the line is not a plain paragraph, shown only when the helper has one");
  assert.ok(
    src.includes("<p>Select an action, then press a key. Escape or Cancel stops. Rebinding needs a physical keyboard.</p>"),
    "the keyboard instructions were replaced",
  );
  const open = src.indexOf("<summary>Keyboard bindings</summary>");
  const keys = src.indexOf("Select an action, then press a key.");
  const hint = src.indexOf("{padGuide ? <p>{padGuide}</p> : null}");
  const groups = src.indexOf("{grouped.map");
  assert.ok(open >= 0 && keys > open && hint > keys && groups > hint, "the line is not under the keyboard instructions, before the action groups");
});
