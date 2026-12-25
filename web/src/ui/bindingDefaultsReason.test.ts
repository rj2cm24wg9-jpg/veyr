import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { bindingDefaultsReason } from "./bindingDefaultsReason.ts";

// Reset to defaults is disabled when every key is still the default.
// The accessible name says "no custom bindings". The button face does not,
// so a sighted player only sees a dim control.

test("a disabled reset says there is nothing custom to put back", () => {
  assert.equal(bindingDefaultsReason(true), "No custom bindings to reset.");
});

test("an enabled reset has no reason line", () => {
  assert.equal(bindingDefaultsReason(false), "");
});

test("the bindings editor shows that reason as text and keeps the accessible name", () => {
  const src = readFileSync(new URL("./Bindings.tsx", import.meta.url), "utf8");
  assert.ok(
    src.includes('import { bindingDefaultsReason } from "./bindingDefaultsReason";'),
    "editor does not use the reset reason helper",
  );
  assert.ok(
    src.includes("const defaultsReason = bindingDefaultsReason(noCustoms);"),
    "the reason is not taken from the one custom-count flag",
  );
  assert.equal(src.split("bindingDefaultsReason(").length - 1, 1, "the reason is asked more than once");
  assert.ok(src.includes("{defaultsReason ? <p>{defaultsReason}</p> : null}"), "the reason is not visible text");
  assert.ok(src.includes(">Reset to defaults</button>"), "the button no longer says what it does");
  assert.ok(src.includes("disabled={noCustoms}"), "reset stays enabled when nothing is custom");
  assert.ok(
    src.includes('aria-label={noCustoms ? "Reset to defaults, no custom bindings" : "Reset to defaults"}'),
    "the accessible name no longer says why the button is disabled",
  );
  assert.equal(src.includes("title={defaultsReason}"), false, "the reason is only a tooltip");
});
