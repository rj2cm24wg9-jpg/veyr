import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { screenX, switchTarget, type Foe } from "./lock.ts";
import { bindingIssue, codes, isNativeControlKey, parseBindings } from "../../bindings.ts";

const P = { x: 0, z: 0 };
// camera yaw 0 looks along +z; screen right is -x (the movement code's convention)
const at = (id: string, sx: number, d: number): Foe<string> => ({ ref: id, x: -Math.sin(sx) * d, z: Math.cos(sx) * d });

test("screen sides: a foe at -x is right of centre when the camera looks along +z", () => {
  assert.ok(screenX(P, 0, -3, 5) > 0);
  assert.ok(screenX(P, 0, 3, 5) < 0);
  assert.ok(Math.abs(screenX(P, 0, 0, 5)) < 1e-9);
  assert.ok(screenX(P, Math.PI / 2, 5, 0) < 1e-9 && Math.abs(screenX(P, Math.PI / 2, 5, 0)) < 1e-9, "turning the camera moves the centre");
});

test("right picks the nearest foe to the right, left the nearest to the left", () => {
  const foes = [at("mid", 0, 6), at("r1", 0.3, 7), at("r2", 0.7, 5), at("l1", -0.4, 8), at("l2", -0.9, 4)];
  assert.equal(switchTarget(foes, "mid", "right", P, 0), "r1");
  assert.equal(switchTarget(foes, "mid", "left", P, 0), "l1");
  assert.equal(switchTarget(foes, "r1", "right", P, 0), "r2");
  assert.equal(switchTarget(foes, "l1", "left", P, 0), "l2");
});

test("at the edge there is nowhere to go: the lock stays (null)", () => {
  const foes = [at("a", 0, 6), at("b", 0.5, 6)];
  assert.equal(switchTarget(foes, "b", "right", P, 0), null);
  assert.equal(switchTarget(foes, "a", "left", P, 0), null);
});

test("foes beyond 16 m are never picked", () => {
  const foes = [at("a", 0, 6), at("far", 0.4, 17), at("near", 0.9, 10)];
  assert.equal(switchTarget(foes, "a", "right", P, 0), "near");
});

test("a foe straight behind the held one is not 'to the right'; a nearer tie wins", () => {
  const foes = [at("a", 0.2, 6), at("behind", 0.2, 12), at("t1", 0.6, 9), at("t2", 0.6, 5)];
  assert.equal(switchTarget(foes, "a", "right", P, 0), "t2");
});

test("it follows the camera yaw, not world axes", () => {
  const yaw = 1.1;
  const rel = (id: string, sx: number, d: number): Foe<string> => ({ ref: id, x: Math.sin(yaw) * Math.cos(sx) * d - Math.cos(yaw) * Math.sin(sx) * d, z: Math.cos(yaw) * Math.cos(sx) * d + Math.sin(yaw) * Math.sin(sx) * d });
  const foes = [rel("c", 0, 6), rel("r", 0.4, 6), rel("l", -0.4, 6)];
  assert.equal(switchTarget(foes, "c", "right", P, yaw), "r");
  assert.equal(switchTarget(foes, "c", "left", P, yaw), "l");
});

test("with no held foe (or one not in the list) nothing switches", () => {
  const foes = [at("a", 0, 6), at("b", 0.4, 6)];
  assert.equal(switchTarget(foes, null, "right", P, 0), null);
  assert.equal(switchTarget(foes, "gone", "right", P, 0), null);
});

test("Game.ts binds Z/X, the wheel and a right-stick flick to a switch that only acts while locked", () => {
  const src = readFileSync(new URL("../../Game.ts", import.meta.url), "utf8");
  assert.ok(src.includes("switchTarget(") && src.includes('"lockLeft"') && src.includes('"lockRight"'));
  assert.deepEqual(codes("lockLeft", {}), ["KeyZ"]);
  assert.deepEqual(codes("lockRight", {}), ["KeyX"]);
  assert.ok(src.includes('matches("lockLeft", e.code)') && src.includes('matches("lockRight", e.code)') && src.includes('addEventListener("wheel"'));
});

test("keyboard defaults retain alternate keys and custom bindings replace them", () => {
  assert.deepEqual(codes("forward", {}), ["KeyW", "ArrowUp"]);
  assert.deepEqual(codes("forward", { forward: "KeyU" }), ["KeyU"]);
});

test("keyboard conflicts follow gameplay contexts and preserve reserved shortcuts", () => {
  assert.equal(bindingIssue("place", "KeyE", {}), "");
  assert.equal(bindingIssue("lockRight", "KeyX", {}), "");
  assert.match(bindingIssue("place", "KeyW", {}), /Move forward/);
  assert.match(bindingIssue("attack", "Digit2", {}), /reserved/);
  assert.match(bindingIssue("attack", "KeyR", {}), /reserved/);
});

test("keyboard storage restores valid changes and discards invalid bindings", () => {
  assert.deepEqual(parseBindings('{"attack":"KeyU","bag":"Digit2","unknown":"KeyP"}'), { attack: "KeyU" });
  assert.deepEqual(parseBindings('{"forward":"Escape","attack":"KeyW"}'), {});
  assert.deepEqual(parseBindings("not json"), {});
});

test("Space and Enter activate menu controls but do not steal gameplay bindings from the HUD", () => {
  const element = (tagName: string, isContentEditable = false) => ({ tagName, isContentEditable, closest: () => null });
  const canvas = element("CANVAS");
  const button = element("BUTTON");
  for (const code of ["Space", "Enter", "NumpadEnter"]) {
    assert.equal(isNativeControlKey(code, false, button, null), true);
    assert.equal(isNativeControlKey(code, false, canvas, button), true);
    assert.equal(isNativeControlKey(code, true, button, button), false);
    assert.equal(isNativeControlKey(code, true, canvas, null), false);
    assert.equal(isNativeControlKey(code, true, { ...button, closest: () => canvas as unknown as Element }, null), true);
    for (const control of ["INPUT", "SELECT", "TEXTAREA"].map(tag => element(tag)).concat(element("DIV", true))) {
      assert.equal(isNativeControlKey(code, true, control, null), true);
      assert.equal(isNativeControlKey(code, true, canvas, control), true);
    }
  }
  assert.equal(isNativeControlKey("Escape", false, button), false);
  assert.ok(codes("dodge", {}).includes("Space"));
});

test("the in-play prompt reserves native button keys but still allows E and ordinary gameplay bindings", () => {
  const prompt = {
    tagName: "BUTTON",
    isContentEditable: false,
    closest: (selector: string) => selector.split(",").some((part) => part.trim() === ".vm-prompt") ? {} as Element : null,
  };
  for (const code of ["Space", "Enter", "NumpadEnter"]) {
    assert.equal(isNativeControlKey(code, true, prompt), true);
  }
  assert.equal(isNativeControlKey("KeyE", true, prompt), false);
});
