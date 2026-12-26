import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { hotbarCount } from "./hotbarCount.ts";

// A stack of one used to draw no count, so the last bandage looked the
// same as a full stack until it was gone. Weapons stay uncounted at one.

test("a last consumable shows ×1 and says it is the last one", () => {
  assert.deepEqual(hotbarCount({ kind: "consumable", count: 1 }), {
    text: "×1",
    last: true,
    phrase: ", the last one",
  });
  assert.match(hotbarCount({ kind: "consumable", count: 1 }).phrase, /last one/);
});

test("a stack above one is unchanged and is not a last-one warning", () => {
  assert.deepEqual(hotbarCount({ kind: "consumable", count: 2 }), {
    text: "×2",
    last: false,
    phrase: " ×2",
  });
  assert.deepEqual(hotbarCount({ kind: "consumable", count: 12 }), {
    text: "×12",
    last: false,
    phrase: " ×12",
  });
  assert.deepEqual(hotbarCount({ kind: "weapon", count: 4 }), {
    text: "×4",
    last: false,
    phrase: " ×4",
  });
});

test("a single weapon or tool shows no count", () => {
  for (const kind of ["weapon", "tool", "armour", ""]) {
    assert.deepEqual(hotbarCount({ kind, count: 1 }), { text: null, last: false, phrase: "" }, kind);
  }
});

test("an empty or unusable count shows nothing", () => {
  assert.deepEqual(hotbarCount({ kind: "consumable", count: 0 }), { text: null, last: false, phrase: "" });
  assert.deepEqual(hotbarCount({ kind: "consumable", count: -1 }), { text: null, last: false, phrase: "" });
  assert.deepEqual(hotbarCount({ kind: "consumable", count: Number.NaN }), { text: null, last: false, phrase: "" });
});

test("the hotbar uses the count helper and warns only the last consumable", () => {
  const bar = readFileSync(new URL("./Hotbar.tsx", import.meta.url), "utf8");
  assert.ok(bar.includes("const count = hotbarCount(s);"), "slot count is not the shared helper");
  assert.ok(bar.includes("${count.phrase}"), "aria-label does not speak the count");
  assert.ok(bar.includes('count.last ? " is-last"'), "last consumable count has no warning class");
  assert.ok(!bar.includes("s.count > 1 &&"), "count is still hidden at one");
  const css = readFileSync(new URL("../styles.css", import.meta.url), "utf8");
  const at = css.indexOf(".vm-hot-count.is-last");
  assert.ok(at > css.indexOf(".vm-hot-count {"), "last-count rule is not with the hotbar count rules");
  const rule = css.slice(at, css.indexOf("}", at) + 1);
  assert.match(rule, /color:\s*#2a1a0c/, "last count ink is not the soot that stays readable on amber");
  assert.match(rule, /background:\s*#d99a3a/, "warning is not the warm amber hunger already uses");
  assert.doesNotMatch(rule, /animation/, "last-count warning does not animate");
});
