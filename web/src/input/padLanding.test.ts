// A screen that is still loading has only its close cross. The highlight must not land there: the screen that follows
// reuses the same element, the highlight would stay on the cross, and a new player's A would leave again.
import assert from "node:assert/strict";
import { test } from "node:test";
import { PadMenu } from "./padMenu.ts";
import type { PadFrame } from "./pad.ts";

type Fake = ReturnType<typeof button>;
let screen: Fake[] = [];
let clicked: string[] = [];
function button(label: string, classes: string) {
  const attrs = new Map<string, string>(classes.includes("vm-icon") ? [["aria-label", label]] : []);
  const is = (sel: string) => sel.split(",").some((s) => /^\.[\w.-]+$/.test(s.trim()) && s.trim().slice(1).split(".").every((c) => classes.split(" ").includes(c)));
  const el = {
    label, tagName: "BUTTON", isConnected: true, disabled: false,
    classList: { contains: (c: string) => classes.split(" ").includes(c) },
    getAttribute: (n: string) => attrs.get(n) ?? null,
    hasAttribute: (n: string) => attrs.has(n),
    setAttribute: (n: string, v: string) => void attrs.set(n, v),
    removeAttribute: (n: string) => void attrs.delete(n),
    matches: is,
    closest: () => null,
    querySelector: () => null,
    getBoundingClientRect: () => ({ left: 0, top: 0, right: 10, bottom: 10, width: 10, height: 10 }),
    focus: () => {}, scrollIntoView: () => {}, click: () => void clicked.push(label),
  };
  return el;
}
const root = {
  tagName: "DIV", matches: (s: string) => s.includes(".vm-panel-screen"), closest: () => null, contains: (e: Fake) => screen.includes(e),
  getBoundingClientRect: () => ({ width: 100, height: 100 }), querySelectorAll: () => screen, querySelector: () => null,
};
Object.assign(globalThis, {
  HTMLInputElement: class {},
  getComputedStyle: () => ({ visibility: "visible" }),
  document: {
    activeElement: null,
    querySelectorAll: (s: string) => (s === ".vm-panel-screen" ? [root] : s.startsWith("[data-pad-focus]") ? screen.filter((e) => e.hasAttribute("data-pad-focus")) : []),
  },
});

const frame = (pressed: number[] = []): PadFrame => ({ on: true, lost: false, lx: 0, ly: 0, rx: 0, ry: 0, down: new Set(pressed), pressed, released: [], used: false });
const on = () => screen.find((e) => e.hasAttribute("data-pad-focus"))?.label ?? null;

test("on a loading screen nothing is highlighted, and an early A does not leave it", () => {
  const menu = new PadMenu(() => {});
  screen = [button("Back", "vm-icon")];
  clicked = [];
  menu.step(frame(), 0.016, true);
  menu.step(frame([0]), 0.016, true);
  assert.deepEqual([on(), clicked], [null, []]);

  // the list arrives in the same element, with no character yet
  screen = [screen[0], button("New Character", "vm-mbtn primary")];
  menu.step(frame(), 0.016, true);
  assert.equal(on(), "New Character");
  menu.step(frame([0]), 0.016, true);
  assert.deepEqual(clicked, ["New Character"]);
});
