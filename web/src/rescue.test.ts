import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const source = readFileSync(new URL("../public/rescue.js", import.meta.url), "utf8");

function load(saved: Record<string, string>, pads: () => unknown[] = () => []) {
  const data = new Map(Object.entries(saved));
  const localStorage = {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
    key: (i: number) => [...data.keys()][i] ?? null,
    get length() { return data.size; },
  };
  const window: Record<string, any> = { localStorage, addEventListener() {}, console: { error() {} } };
  const frames: ((t: number) => void)[] = [];
  const navigator: Record<string, any> = { getGamepads: pads };
  const context = {
    window, console: window.console, URL, setTimeout, setInterval: () => 0, requestAnimationFrame: (f: (t: number) => void) => frames.push(f),
    navigator, location: { href: "https://example.test/?platform=xbox", origin: "https://example.test", search: "?platform=xbox" },
    document: { querySelector: () => null, addEventListener() {}, createElement: () => ({ getContext: () => null }) },
    innerWidth: 1920, innerHeight: 1080,
  };
  vm.runInNewContext(source, context);
  let now = 0;
  // one frame every 100 ms for as long as asked
  const run = (ms: number) => { for (const end = now + ms; now < end; ) frames.shift()!((now += 100)); };
  return { rescue: window.__veyrRescue, data, navigator, run };
}

const SAVES = { "sb-abc-auth-token": "eyJhbGciOiJIUzI1NiJ9.secretsecretsecret.sig", "veyrmarch.codex.1": "{}", "veyrmarch.hotbar": "[]" };
const GFX = { "veyrmarch.quality": "high", "veyrmarch.preset": "high", "veyrmarch.gfx": "{}" };

test("reset graphics and low mode touch only the graphics choices", () => {
  const a = load({ ...SAVES, ...GFX });
  a.rescue.resetGraphics();
  assert.deepEqual(Object.fromEntries(a.data), SAVES);
  a.rescue.lowMode();
  assert.deepEqual(Object.fromEntries(a.data), { ...SAVES, "veyrmarch.quality": "low", "veyrmarch.preset": "low" });
});

test("the report says a sign-in is stored without showing it", () => {
  const { rescue } = load(SAVES);
  const text = rescue.report();
  assert.match(text, /a sign-in is stored/);
  assert.doesNotMatch(text, /eyJ|secretsecret/);
});

test("addresses and messages lose queries and tokens", () => {
  const { rescue } = load({});
  assert.equal(rescue.clean("https://db.example.co/auth/v1/token?apikey=abc#x"), "db.example.co/auth/v1/token");
  assert.equal(rescue.scrub("bad eyJhbGciOiJIUzI1NiJ9.aaaa.bbbb here"), "bad [hidden] here");
});

test("recovery never reaches a save database or empties storage", () => {
  assert.doesNotMatch(source, /indexedDB|localStorage\.clear|\.clear\(\)|deleteDatabase/);
});

const LB = 4, RB = 5, B = 1, VIEW = 8, MENU = 9;
function controller() {
  const held = new Set<number>();
  const pad = () => ({
    id: "pad", index: 0, connected: true, mapping: "standard", timestamp: 0, axes: [1, 0, 0, 0],
    buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: held.has(i), value: held.has(i) ? 1 : 0 })),
  });
  const press = (...b: number[]) => { held.clear(); for (const i of b) held.add(i); };
  return { pads: () => [pad()], press };
}
/** Open means the game is shown an untouched controller. */
const muted = (navigator: any) => navigator.getGamepads()[0].axes[0] === 0;

test("LB + RB + View held for two seconds opens it", () => {
  const c = controller(), { run, navigator } = load({}, c.pads);
  c.press(LB, RB, VIEW);
  run(1900);
  assert.equal(muted(navigator), false);
  run(300);
  assert.equal(muted(navigator), true);
});

test("the multiplayer chord and part of the chord do not open it", () => {
  for (const buttons of [[VIEW, MENU], [LB, RB, VIEW, MENU], [LB, VIEW], [RB, VIEW], [LB, RB], [VIEW]]) {
    const c = controller(), { run, navigator } = load({}, c.pads);
    c.press(...buttons);
    run(4000);
    assert.equal(muted(navigator), false, buttons.join("+"));
  }
});

test("the game keeps a connected, idle controller, and does not get the press that closes the screen", () => {
  const c = controller(), { run, navigator } = load({}, c.pads);
  c.press(LB, RB, VIEW);
  run(2400);
  const seen = navigator.getGamepads()[0];
  assert.equal(seen.connected, true);
  assert.equal(seen.buttons.some((b: { pressed: boolean }) => b.pressed), false);
  c.press();
  run(200);
  c.press(B);
  run(500);
  assert.equal(muted(navigator), true, "B is still down");
  c.press();
  run(200);
  assert.equal(muted(navigator), false);
});
