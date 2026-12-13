import { test } from "node:test";
import assert from "node:assert/strict";
import { bindingIssue, codes, parseBindings } from "./bindings.ts";

test("defaults keep keyboard alternatives and custom bindings replace them", () => {
  assert.deepEqual(codes("forward", {}), ["KeyW", "ArrowUp"]);
  assert.deepEqual(codes("forward", { forward: "KeyU" }), ["KeyU"]);
});

test("context-local overlap is allowed but concurrent and fixed bindings are reserved", () => {
  assert.equal(bindingIssue("place", "KeyE", {}), "");
  assert.equal(bindingIssue("lockRight", "KeyX", {}), "");
  assert.match(bindingIssue("place", "KeyW", {}), /Move forward/);
  assert.match(bindingIssue("attack", "Digit2", {}), /reserved/);
  assert.match(bindingIssue("attack", "KeyR", {}), /reserved/);
});

test("loads valid shortcuts, falls back for corrupt input and revalidates restored defaults", () => {
  assert.deepEqual(parseBindings('{"attack":"KeyU","bag":"Digit2","unknown":"KeyP"}'), { attack: "KeyU" });
  assert.deepEqual(parseBindings('{"forward":"Escape","attack":"KeyW"}'), {});
  assert.deepEqual(parseBindings("not json"), {});
});
