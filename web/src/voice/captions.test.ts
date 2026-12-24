import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import { CAPTION_DEFAULTS, Captions, readingSeconds, readSettings, type CaptionSettings } from "./captions.ts";

const KEY = "veyrmarch.captions";
const real = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
/** a browser's storage, or what a browser has when the player has switched storage off */
function storage(at: { getItem(k: string): string | null; setItem(k: string, v: string): void } | (() => never)): void {
  Object.defineProperty(globalThis, "localStorage", { configurable: true, ...(typeof at === "function" ? { get: at } : { value: at }) });
}
let kept: Map<string, string>;
beforeEach(() => {
  kept = new Map();
  storage({ getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => void kept.set(k, v) });
});
afterEach(() => {
  if (real) Object.defineProperty(globalThis, "localStorage", real);
  else delete (globalThis as { localStorage?: unknown }).localStorage;
});

const set = (show: CaptionSettings["show"]) => {
  const c = new Captions();
  c.change({ show });
  return c;
};
const texts = (c: Captions) => c.snapshot().map((l) => l.text);

test("a boss's line shows whatever the setting; people and sounds only when they are asked for", () => {
  for (const [show, want] of [
    ["off", ["boss"]],
    ["speech", ["near", "boss"]],
    ["all", ["near", "sound", "boss"]],
  ] as const) {
    const shown = (["near", "sound", "boss"] as const).filter((kind) => set(show).show(kind, "", "words", 2, 0) > 0);
    assert.deepEqual(shown, want, show);
  }
});

test("asking for less takes down what is up, all but a boss's line", () => {
  const c = set("all");
  c.show("boss", "The Grave King", "Kneel.", 5, 0);
  c.show("sound", "", "A bell tolls", 5, 0);
  c.change({ show: "speech" });
  assert.deepEqual(texts(c), ["Kneel."]);
  c.show("near", "Mara", "Mind the sparks.", 5, 0);
  c.change({ show: "off" });
  assert.deepEqual(texts(c), ["Kneel."]);
});

test("a speaker has one line at a time, the last thing they said", () => {
  const c = new Captions();
  c.show("near", "Mara", "Mind the sparks.", 5, 0);
  c.show("near", "Odo", "I always do.", 5, 0);
  c.show("near", "Mara", "You never do.", 5, 0);
  assert.deepEqual(texts(c), ["I always do.", "You never do."]);
});

test("two lines at most: the oldest makes way, and a boss's after anyone else's", () => {
  const c = new Captions();
  for (const who of ["Mara", "Odo", "Sera"]) c.show("near", who, who, 5, 0);
  assert.deepEqual(texts(c), ["Odo", "Sera"]);
  c.show("boss", "Finlay", "Finlay", 5, 0);
  for (const who of ["Mara", "Odo"]) c.show("near", who, who, 5, 0);
  assert.deepEqual(texts(c), ["Finlay", "Odo"]);
});

test("a sound makes way for words, and never takes their place", () => {
  const c = set("all");
  c.show("near", "Mara", "Mara", 5, 0);
  c.show("sound", "", "A wolf howls", 5, 0);
  c.show("sound", "", "Thunder", 5, 0);
  assert.deepEqual(texts(c), ["Mara", "Thunder"], "one sound at a time");
  c.show("near", "Odo", "Odo", 5, 0);
  assert.deepEqual(texts(c), ["Mara", "Odo"]);
  assert.equal(c.show("sound", "", "Thunder", 5, 0), 0);
  assert.deepEqual(texts(c), ["Mara", "Odo"]);
});

test("a line goes when its time is up, or when it is taken down, and never says nothing", () => {
  const c = new Captions();
  const id = c.show("near", "Mara", "Mind the sparks.", 2, 1000);
  c.show("near", "Odo", "I always do.", 4, 1000);
  c.tick(2999);
  assert.equal(c.snapshot().length, 2);
  c.tick(3000);
  assert.deepEqual(texts(c), ["I always do."]);
  c.clear(id);
  c.clear(0);
  assert.deepEqual(texts(c), ["I always do."], "a line already gone is not missed");
  c.clear(c.snapshot()[0].id);
  assert.deepEqual(texts(c), []);
  assert.equal(c.show("near", "Mara", "", 2, 0), 0);
  assert.deepEqual(texts(c), []);
});

test("they are talking until nobody has said anything for a while, not until the end of each line", () => {
  const c = new Captions();
  let told = 0;
  c.subscribe(() => told++);
  assert.equal(c.talking(), false);
  c.show("near", "Mara", "Mind the sparks.", 2, 0);
  for (let t = 0; t <= 3200; t += 16) c.tick(t);
  assert.deepEqual(texts(c), []);
  assert.equal(c.talking(), true, "a pause");
  c.show("near", "Odo", "I always do.", 2, 3200);
  for (let t = 3200; t <= 6600; t += 16) c.tick(t);
  assert.equal(c.talking(), true);
  told = 0;
  for (let t = 6600; t <= 9000; t += 16) c.tick(t);
  assert.equal(c.talking(), false);
  assert.equal(told, 1, "whoever made way is told once");
  c.show("near", "Mara", "You never do.", 2, 9000);
  c.wipe();
  assert.equal(c.talking(), false, "you have left");
});

test("the snapshot is the same array until something changes, and only then is anyone told", () => {
  const c = new Captions();
  let told = 0;
  const stop = c.subscribe(() => told++);
  c.show("near", "Mara", "Mind the sparks.", 2, 0);
  const was = c.snapshot();
  c.tick(1);
  c.clear(99);
  assert.equal(c.snapshot(), was);
  assert.equal(told, 1);
  c.change({ size: "l" });
  assert.equal(c.snapshot(), was, "a larger size is the same words");
  assert.equal(c.settings(), c.settings());
  assert.equal(told, 2);
  c.wipe();
  assert.notEqual(c.snapshot(), was);
  c.wipe();
  assert.equal(told, 3);
  stop();
  c.show("near", "Mara", "Mind the sparks.", 2, 0);
  assert.equal(told, 3);
});

test("the settings are kept, and bad storage gives the usual ones", () => {
  new Captions().change({ show: "off", size: "l", plate: false, names: false });
  assert.deepEqual(new Captions().settings(), { show: "off", size: "l", plate: false, names: false });
  for (const raw of [null, "", "{", "7", "null", "[]", '{"show":"loud","size":"xl","plate":"no"}']) assert.deepEqual(readSettings(raw), CAPTION_DEFAULTS, String(raw));
  kept.set(KEY, "{");
  assert.deepEqual(new Captions().settings(), CAPTION_DEFAULTS);
  // storage switched off: even looking at it throws
  storage(() => {
    throw new Error("SecurityError");
  });
  const c = new Captions();
  assert.deepEqual(c.settings(), CAPTION_DEFAULTS);
  c.change({ size: "s" });
  assert.equal(c.settings().size, "s", "the choice lasts for the visit");
});

test("a line stays up long enough to read, and never outstays it", () => {
  assert.equal(readingSeconds("Hm."), 1.8);
  assert.ok(readingSeconds("x".repeat(60)) > 4 && readingSeconds("x".repeat(60)) < 5);
  assert.equal(readingSeconds("x".repeat(400)), 9);
});
