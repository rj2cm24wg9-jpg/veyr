// The controller bridge in a make-believe page, read back through the game's own controller code.
//   node --test xbox/test
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import vm from "node:vm";
import { PadReader, PAD_DEFAULTS } from "../../web/src/input/pad.ts";
import { parsePlatform, parseTv } from "../../web/src/input/platform.ts";

const SOURCE = readFileSync(new URL("../Veyrmarch/Bridge/bridge.js", import.meta.url), "utf8");
const F = { menu: 1, view: 2, a: 4, b: 8, x: 16, y: 32, up: 64, down: 128, left: 256, right: 512, lb: 1024, rb: 2048, l3: 4096, r3: 8192 };

function page({ model = "Xbox Series X", stored = {}, native = [], webview = true, framed = false } = {}) {
  const window = new EventTarget(), host = new EventTarget(), sent = [], frames = [], store = new Map(Object.entries(stored));
  host.postMessage = (m) => sent.push(m);
  Object.assign(window, { chrome: webview ? { webview: host } : {}, top: framed ? {} : window });
  const navigator = { getGamepads: () => native };
  const localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  vm.runInNewContext(SOURCE.replace("%SHELL%", "0.1.0.0").replace("%MODEL%", model), { window, navigator, localStorage, performance, Event, Object, Promise, setTimeout, requestAnimationFrame: (f) => frames.push(f) });
  const say = (data) => host.dispatchEvent(Object.assign(new Event("message"), { data }));
  const pad = (over = {}) => say({ t: "pad", v: 1, i: 0, on: true, b: 0, l: 0, r: 0, lx: 0, ly: 0, rx: 0, ry: 0, ...over });
  const draw = () => { for (const f of frames.splice(0)) f(0); };
  return { window, navigator, store, sent, say, pad, draw };
}
const nativePad = (over = {}) => ({ index: 0, connected: true, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })), ...over });

test("every button lands on the number the game's controls use", async () => {
  const p = page(), frame = () => (p.draw(), new Promise((r) => setTimeout(r, 1))), order = ["a", "b", "x", "y", "lb", "rb", null, null, "view", "menu", "l3", "r3", "up", "down", "left", "right"];
  for (const [n, name] of order.entries()) {
    if (!name) continue;
    p.pad({ b: F[name] });
    assert.deepEqual([...new PadReader().read(p.navigator.getGamepads(), PAD_DEFAULTS).down], [n], name);
    await frame();
  }
  p.pad({ l: 1 }); assert.deepEqual([...new PadReader().read(p.navigator.getGamepads(), PAD_DEFAULTS).down], [6]);
  await frame();
  p.pad({ r: 0.8 }); assert.deepEqual([...new PadReader().read(p.navigator.getGamepads(), PAD_DEFAULTS).down], [7]);
});

test("a press that came and went inside one slow frame still counts, once", async () => {
  const p = page(), reader = new PadReader(), frame = () => (p.draw(), reader.read(p.navigator.getGamepads(), PAD_DEFAULTS)), next = () => new Promise((r) => setTimeout(r, 5));
  p.pad(); frame(); await next();
  p.pad({ b: F.a }); p.pad(); p.pad({ r: 1 }); p.pad();
  p.navigator.getGamepads(); // someone else in the same frame, as the rumble does
  assert.deepEqual([...frame().pressed].sort(), [0, 7]);
  await next();
  let f = frame(); assert.deepEqual([[...f.pressed], [...f.released].sort()], [[], [0, 7]]);
  await next();
  f = frame(); assert.deepEqual([f.pressed.length, f.released.length, f.down.size], [0, 0, 0]);
  // a press straight after a frame's reading waits for the next frame
  p.pad({ b: F.y }); p.pad(); await next();
  assert.deepEqual([...frame().pressed], [3]); await next(); frame(); await next();
  // held as usual: pressed once, for as long as it is held
  p.pad({ b: F.x }); assert.deepEqual([...frame().pressed], [2]); await next();
  assert.deepEqual([frame().pressed.length, frame().down.has(2)], [0, true]);
  // let go of because the app lost the screen: nothing is left over to act later
  p.pad(); await next(); frame(); p.pad({ b: F.b }); p.say({ t: "rest" });
  assert.equal(frame().pressed.length, 0);
});

test("pushing a stick up is up in the game: turned over once", () => {
  const p = page();
  p.pad({ ly: 1, rx: 0.5, ry: -1 });
  assert.deepEqual([...p.navigator.getGamepads()[0].axes], [0, -1, 0.5, 1]);
  p.pad();
  assert.ok([...p.navigator.getGamepads()[0].axes].every((a) => Object.is(a, 0)));
});

test("a controller that goes is reported lost, so the game pauses, and comes back", () => {
  const p = page(), reader = new PadReader(), events = [];
  for (const n of ["gamepadconnected", "gamepaddisconnected"]) p.window.addEventListener(n, (e) => events.push([n, e.gamepad.index]));
  p.pad({ b: F.a });
  assert.equal(reader.read(p.navigator.getGamepads(), PAD_DEFAULTS).on, true);
  p.say({ t: "pad", v: 1, i: 0, on: false });
  const f = reader.read(p.navigator.getGamepads(), PAD_DEFAULTS);
  assert.deepEqual([f.on, f.lost, [...f.released]], [false, true, [0]]);
  p.pad();
  assert.equal(reader.read(p.navigator.getGamepads(), PAD_DEFAULTS).on, true);
  assert.deepEqual(events, [["gamepadconnected", 0], ["gamepaddisconnected", 0], ["gamepadconnected", 0]]);
});

test("a controller the browser sees as well never counts twice", () => {
  const twin = nativePad(), p = page({ native: [twin] });
  p.pad({ b: F.a });
  twin.buttons[0] = { pressed: true, value: 1 };
  assert.equal(p.navigator.getGamepads().filter(Boolean).length, 1);
  assert.match(p.navigator.getGamepads()[0].id, /Veyrmarch shell/);
});

test("if only the browser's controller works, that one is used", () => {
  const only = nativePad(), p = page({ native: [only] });
  p.pad();
  only.buttons[7] = { pressed: true, value: 1 };
  assert.equal(p.navigator.getGamepads()[0], only);
  only.buttons[7] = { pressed: false, value: 0 };
  assert.equal(p.navigator.getGamepads().length, 1, "and it stays the one source once let go");
});

test("buttons typed as keys are stopped, and real keys are not", () => {
  const p = page(), got = [];
  p.window.addEventListener("keydown", (e) => got.push(e.keyCode));
  for (const keyCode of [195, 218, 194, 219, 13]) p.window.dispatchEvent(Object.assign(new Event("keydown"), { keyCode }));
  assert.deepEqual(got, [194, 219, 13]);
});

test("a shake is asked of the shell, within bounds", async () => {
  const p = page();
  p.pad();
  await p.navigator.getGamepads()[0].vibrationActuator.playEffect("dual-rumble", { duration: 99999, strongMagnitude: 3, weakMagnitude: 0.25 });
  assert.deepEqual({ ...p.sent.at(-1) }, { t: "rumble", v: 1, i: 0, strong: 1, weak: 0.25, ms: 2000 });
});

test("losing the screen lets everything go, and a suspend saves as leaving the page does", () => {
  const p = page(); let saved = 0;
  p.window.addEventListener("pagehide", () => saved++);
  p.pad({ b: F.a, lx: 1 });
  p.say({ t: "rest" });
  assert.equal(p.navigator.getGamepads()[0].buttons[0].pressed, false);
  assert.equal(p.navigator.getGamepads()[0].axes[0], 0);
  assert.equal(saved, 0);
  p.say({ t: "suspend" });
  assert.equal(saved, 1);
});

test("a first run starts in Xbox mode for the console it is on, and a choice already made is left alone", () => {
  for (const [model, console_, quality, cap] of [["Xbox Series X", "seriesx", "high", 0], ["Xbox Series S", "seriess", "medium", 0], ["Xbox One X", "one", "low", 30]]) {
    const { store } = page({ model }), tv = parseTv(store.get("veyrmarch.tv"));
    assert.equal(parsePlatform(store.get("veyrmarch.platform")), "xbox");
    assert.deepEqual([tv.console, tv.margin, tv.cap, tv.size, store.get("veyrmarch.quality")], [console_, 5, cap, 100, quality]);
  }
  const kept = { "veyrmarch.platform": "xbox", "veyrmarch.tv": '{"margin":2}' };
  assert.deepEqual(Object.fromEntries(page({ stored: kept }).store), kept);
  assert.equal(page({ model: "Desktop" }).store.size, 0, "on a PC the game asks");
});

test("nonsense from outside is ignored, and nothing happens away from the shell", () => {
  const p = page();
  for (const m of [null, "pad", { t: "pad", v: 2, i: 0, on: true }, { t: "pad", v: 1, i: 99, on: true }, { t: "pad", v: 1, i: 0.5, on: true }]) p.say(m);
  assert.equal(p.navigator.getGamepads().length, 0);
  p.pad({ lx: NaN, l: 9 });
  assert.deepEqual([p.navigator.getGamepads()[0].axes[0], p.navigator.getGamepads()[0].buttons[6].value], [0, 1]);
  for (const q of [page({ webview: false }), page({ framed: true })]) { assert.equal(q.window.__veyrXbox, undefined); assert.equal(q.store.size, 0); }
});
