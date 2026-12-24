import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  BINDINGS,
  actions,
  codes,
  bindingIssue,
  restoreIssue,
  parseBindings,
  saveBindings,
  matches,
  isNativeControlKey,
  keyLabel,
  type Binding,
  type Overrides,
} from "./bindings.ts";

// ---------------------------------------------------------------------------
// BINDINGS constant & actions list
// ---------------------------------------------------------------------------
describe("BINDINGS constant", () => {
  it("has the expected number of actions", () => {
    assert.equal(Object.keys(BINDINGS).length, 28); // four mining keys: put a block back, change block, climb out, level the ground
  });

  it("every entry is a 3-tuple [category, label, codes[]]", () => {
    for (const [key, value] of Object.entries(BINDINGS)) {
      assert.equal(value.length, 3, `${key} tuple length`);
      assert.equal(typeof value[0], "string", `${key} category`);
      assert.equal(typeof value[1], "string", `${key} label`);
      assert.ok(Array.isArray(value[2]), `${key} codes array`);
      assert.ok(value[2].length >= 1, `${key} has at least one default code`);
      for (const code of value[2]) {
        assert.equal(typeof code, "string", `${key} code type`);
      }
    }
  });

  it("actions array matches BINDINGS keys and preserves order", () => {
    assert.deepEqual(actions, Object.keys(BINDINGS));
  });

  it("actions elements are typed as Binding", () => {
    for (const a of actions) {
      assert.ok(a in BINDINGS);
    }
  });
});

// ---------------------------------------------------------------------------
// codes()
// ---------------------------------------------------------------------------
describe("codes()", () => {
  it("returns default codes when no override exists", () => {
    assert.deepEqual(codes("forward", {}), BINDINGS.forward[2]);
    assert.deepEqual(codes("attack", {}), BINDINGS.attack[2]);
  });

  it("returns a single-element array when an override is provided", () => {
    const result = codes("forward", { forward: "KeyP" });
    assert.deepEqual(result, ["KeyP"]);
  });

  it("override for one action does not affect another", () => {
    const overrides: Overrides = { forward: "KeyP" };
    assert.deepEqual(codes("back", overrides), BINDINGS.back[2]);
  });

  it("returns default codes when override value is undefined", () => {
    const overrides: Overrides = {};
    assert.deepEqual(codes("sprint", overrides), BINDINGS.sprint[2]);
  });
});

// ---------------------------------------------------------------------------
// bindingIssue()
// ---------------------------------------------------------------------------
describe("bindingIssue()", () => {
  it("rejects unsupported key codes", () => {
    const msg = bindingIssue("forward", "Digit1", {});
    assert.equal(msg, "This key is reserved or unsupported.");
  });

  it("rejects Escape as unsupported", () => {
    assert.equal(bindingIssue("forward", "Escape", {}), "This key is reserved or unsupported.");
  });

  it("accepts supported key patterns", () => {
    for (const code of ["KeyA", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight",
      "ShiftLeft", "ShiftRight", "BracketLeft", "BracketRight", "Space", "Tab"]) {
      const issue = bindingIssue("build", code, {});
      assert.notEqual(issue, "This key is reserved or unsupported.", `${code} should be supported`);
    }
  });

  it("Tab is reserved for bag only", () => {
    assert.equal(bindingIssue("forward", "Tab", {}), "Tab is reserved for the Bag and menu navigation.");
    assert.equal(bindingIssue("bag", "Tab", {}), ""); // no issue for bag
  });

  it("KeyR is reserved for rotate only", () => {
    assert.equal(bindingIssue("forward", "KeyR", {}), "R is reserved for the combat shortcut and build rotation.");
    assert.equal(bindingIssue("rotate", "KeyR", {}), "");
  });

  it("detects conflict with another action using default codes", () => {
    // KeyW is default for forward; assigning it to back should conflict
    const issue = bindingIssue("back", "KeyW", {});
    assert.ok(issue.includes("Move forward"), `expected forward conflict, got: ${issue}`);
  });

  it("detects conflict with an overridden action", () => {
    const overrides: Overrides = { attack: "KeyP" };
    const issue = bindingIssue("dodge", "KeyP", overrides);
    assert.ok(issue.includes("Attack"), `expected attack conflict, got: ${issue}`);
  });

  it("allows build-only and play-only actions to share a key", () => {
    // "place" is build-only, "attack" is play-only
    // attack is play-only, next is build-only: sharing next's default is allowed
    assert.equal(bindingIssue("attack", "BracketRight", {}), "");
    // and the reverse direction: build-only next may share attack's default
    assert.equal(bindingIssue("next", "KeyJ", {}), "");
  });

  it("does not conflict an action with itself", () => {
    // forward default is KeyW; re-binding forward to KeyW should be fine
    assert.equal(bindingIssue("forward", "KeyW", {}), "");
  });

  it("returns empty string when there is no issue", () => {
    // KeyP is not used by any default binding
    assert.equal(bindingIssue("forward", "KeyP", {}), "");
  });
});

// ---------------------------------------------------------------------------
// restoreIssue()
// ---------------------------------------------------------------------------
describe("restoreIssue()", () => {
  it("returns empty string when defaults are free", () => {
    assert.equal(restoreIssue("forward", {}), "");
  });

  it("detects when another action has been moved onto a default key", () => {
    // Move back onto KeyW (forward's default)
    const overrides: Overrides = { back: "KeyW" };
    const issue = restoreIssue("forward", overrides);
    assert.ok(issue.length > 0, "should report an issue");
    assert.ok(issue.includes("Move back"), `expected back conflict, got: ${issue}`);
  });

  it("returns empty when the action itself has an override but defaults are free", () => {
    const overrides: Overrides = { forward: "KeyP" };
    assert.equal(restoreIssue("forward", overrides), "");
  });
});

// ---------------------------------------------------------------------------
// parseBindings()
// ---------------------------------------------------------------------------
describe("parseBindings()", () => {
  it("returns empty object for null input", () => {
    assert.deepEqual(parseBindings(null), {});
  });

  it("returns empty object for empty string", () => {
    assert.deepEqual(parseBindings(""), {});
  });

  it("returns empty object for invalid JSON", () => {
    assert.deepEqual(parseBindings("{bad json"), {});
  });

  it("returns empty object for JSON array", () => {
    assert.deepEqual(parseBindings("[1,2,3]"), {});
  });

  it("returns empty object for JSON primitive", () => {
    assert.deepEqual(parseBindings('"hello"'), {});
    assert.deepEqual(parseBindings("42"), {});
    assert.deepEqual(parseBindings("true"), {});
  });

  it("ignores keys that are not valid action names", () => {
    const result = parseBindings(JSON.stringify({ notAnAction: "KeyP" }));
    assert.deepEqual(result, {});
  });

  it("ignores non-string values for valid actions", () => {
    const result = parseBindings(JSON.stringify({ forward: 123, back: true }));
    assert.deepEqual(result, {});
  });

  it("parses a valid single override", () => {
    const result = parseBindings(JSON.stringify({ forward: "KeyP" }));
    assert.deepEqual(result, { forward: "KeyP" });
  });

  it("strips overrides that would be invalid (unsupported key)", () => {
    const result = parseBindings(JSON.stringify({ forward: "Digit1" }));
    assert.deepEqual(result, {});
  });

  it("strips conflicting overrides iteratively", () => {
    // Both forward and back mapped to same key — at least one must be removed
    const result = parseBindings(JSON.stringify({ forward: "KeyP", back: "KeyP" }));
    const forwardSet = result.forward === "KeyP";
    const backSet = result.back === "KeyP";
    assert.ok(!(forwardSet && backSet), "both cannot keep the same key");
  });

  it("is deterministic for the same input", () => {
    const input = JSON.stringify({ forward: "KeyP", back: "KeyO" });
    const a = parseBindings(input);
    const b = parseBindings(input);
    assert.deepEqual(a, b);
  });
});

// ---------------------------------------------------------------------------
// saveBindings() — limited test since localStorage may not exist
// ---------------------------------------------------------------------------
describe("saveBindings()", () => {
  it("does not throw when called with an empty overrides object", () => {
    assert.doesNotThrow(() => saveBindings({}));
  });

  it("does not throw when called with valid overrides", () => {
    assert.doesNotThrow(() => saveBindings({ forward: "KeyP" }));
  });

  it("subsequent codes() calls reflect saved overrides", () => {
    saveBindings({ forward: "KeyO" });
    // codes() with no second arg uses the module-level overrides
    assert.deepEqual(codes("forward"), ["KeyO"]);
    // Clean up
    saveBindings({});
    assert.deepEqual(codes("forward"), BINDINGS.forward[2]);
  });
});

// ---------------------------------------------------------------------------
// matches()
// ---------------------------------------------------------------------------
describe("matches()", () => {
  it("matches a default code", () => {
    saveBindings({});
    assert.ok(matches("forward", "KeyW"));
    assert.ok(matches("forward", "ArrowUp"));
  });

  it("does not match a non-bound code", () => {
    saveBindings({});
    assert.ok(!matches("forward", "KeyP"));
  });

  it("respects saved overrides", () => {
    saveBindings({ forward: "KeyP" });
    assert.ok(matches("forward", "KeyP"));
    assert.ok(!matches("forward", "KeyW"));
    saveBindings({});
  });
});

// ---------------------------------------------------------------------------
// isNativeControlKey()
// ---------------------------------------------------------------------------
describe("isNativeControlKey()", () => {
  const makeEl = (tagName: string, opts?: { contentEditable?: boolean; closestResult?: boolean }) => ({
    tagName,
    isContentEditable: opts?.contentEditable ?? false,
    closest: (_sel: string) => (opts?.closestResult ? ({} as HTMLElement) : null),
  });

  it("returns true for Space on an INPUT element", () => {
    assert.ok(isNativeControlKey("Space", false, makeEl("INPUT")));
  });

  it("returns true for Enter on a TEXTAREA element", () => {
    assert.ok(isNativeControlKey("Enter", false, makeEl("TEXTAREA")));
  });

  it("returns true for NumpadEnter on a SELECT element", () => {
    assert.ok(isNativeControlKey("NumpadEnter", false, makeEl("SELECT")));
  });

  it("returns true for Space on a contentEditable element", () => {
    assert.ok(isNativeControlKey("Space", false, makeEl("DIV", { contentEditable: true })));
  });

  it("returns true for Space on BUTTON when not in play", () => {
    assert.ok(isNativeControlKey("Space", false, makeEl("BUTTON")));
  });

  it("returns false for Space on BUTTON in play without home panel", () => {
    assert.ok(!isNativeControlKey("Space", true, makeEl("BUTTON", { closestResult: false })));
  });

  it("returns true for Space on BUTTON in play inside home panel", () => {
    assert.ok(isNativeControlKey("Space", true, makeEl("BUTTON", { closestResult: true })));
  });

  it("returns false for a non-control key like KeyW on INPUT", () => {
    assert.ok(!isNativeControlKey("KeyW", false, makeEl("INPUT")));
  });

  it("returns false when all elements are null", () => {
    assert.ok(!isNativeControlKey("Space", false, null));
  });

  it("returns false for Space on a plain DIV", () => {
    assert.ok(!isNativeControlKey("Space", false, makeEl("DIV")));
  });
});

// ---------------------------------------------------------------------------
// keyLabel()
// ---------------------------------------------------------------------------
describe("keyLabel()", () => {
  it('converts BracketLeft to "["', () => {
    assert.equal(keyLabel("BracketLeft"), "[");
  });

  it('converts BracketRight to "]"', () => {
    assert.equal(keyLabel("BracketRight"), "]");
  });

  it("converts ShiftLeft to 'Shift Left'", () => {
    assert.equal(keyLabel("ShiftLeft"), "Shift Left");
  });

  it("converts ShiftRight to 'Shift Right'", () => {
    assert.equal(keyLabel("ShiftRight"), "Shift Right");
  });

  it("converts ArrowUp to 'Arrow Up'", () => {
    assert.equal(keyLabel("ArrowUp"), "Arrow Up");
  });

  it("converts ArrowDown to 'Arrow Down'", () => {
    assert.equal(keyLabel("ArrowDown"), "Arrow Down");
  });

  it("strips Key prefix from letter codes", () => {
    assert.equal(keyLabel("KeyW"), "W");
    assert.equal(keyLabel("KeyA"), "A");
  });

  it("returns Space and Tab unchanged", () => {
    assert.equal(keyLabel("Space"), "Space");
    assert.equal(keyLabel("Tab"), "Tab");
  });
});

// ---------------------------------------------------------------------------
// Cross-cutting invariants
// ---------------------------------------------------------------------------
describe("cross-cutting invariants", () => {
  it("no two non-exempt default bindings share a code", () => {
    const buildOnlySet = new Set<Binding>(["rotate", "salvage", "place", "next", "previous"]);
    const playOnlySet = new Set<Binding>(["attack", "block", "ember", "lock", "lockLeft", "lockRight", "interact"]);

    for (let i = 0; i < actions.length; i++) {
      for (let j = i + 1; j < actions.length; j++) {
        const a = actions[i];
        const b = actions[j];
        // Skip exempt pairs (build-only vs play-only)
        if ((buildOnlySet.has(a) && playOnlySet.has(b)) || (playOnlySet.has(a) && buildOnlySet.has(b))) continue;
        const shared = BINDINGS[a][2].filter((c: string) => (BINDINGS[b][2] as readonly string[]).includes(c));
        assert.equal(shared.length, 0, `${a} and ${b} share default code(s): ${shared.join(", ")}`);
      }
    }
  });

  it("every default code passes bindingIssue for its own action", () => {
    for (const action of actions) {
      for (const code of BINDINGS[action][2]) {
        const issue = bindingIssue(action, code, {});
        assert.equal(issue, "", `${action} default code ${code} has issue: ${issue}`);
      }
    }
  });

  it("restoreIssue is empty for every action with no overrides", () => {
    for (const action of actions) {
      assert.equal(restoreIssue(action, {}), "", `${action} should have no restore issue`);
    }
  });
});
