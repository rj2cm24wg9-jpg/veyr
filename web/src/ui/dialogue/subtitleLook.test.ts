import assert from "node:assert/strict";
import test from "node:test";
import { cuesOn, saveCuesOn, saveSubLook, showSubLook, SUB_KEY, subLook } from "./subtitleLook.ts";

const store = (first?: string) => {
  const m = new Map<string, string>(first === undefined ? [] : [[SUB_KEY, first]]);
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};

test("size and background are kept, and other captions choices stored beside them survive", () => {
  const s = store('{"show":"all","names":false}');
  saveSubLook({ size: "l" }, s);
  saveSubLook({ plate: false }, s);
  assert.deepEqual(subLook(s), { size: "l", plate: false });
  assert.deepEqual(JSON.parse(s.getItem(SUB_KEY)!), { show: "all", names: false, size: "l", plate: false });
});

test("nothing stored, or something unreadable, is medium with a background", () => {
  for (const raw of [undefined, "", "{", "null", '{"size":"huge"}']) assert.deepEqual(subLook(store(raw)), { size: "m", plate: true });
});

test("the choice goes on the page for the stylesheet", () => {
  const data: Record<string, string> = {};
  showSubLook({ size: "s", plate: false }, data);
  assert.deepEqual(data, { subSize: "s", subPlate: "off" });
});

test("sound captions are on until turned off, and only a stored \"off\" turns them off", () => {
  for (const raw of [null, "", "0", "false", "on", "{"]) assert.equal(cuesOn({ getItem: () => raw, setItem: () => {} }), true, String(raw));
  const s = store();
  saveCuesOn(false, s);
  assert.equal(cuesOn(s), false);
  saveCuesOn(true, s);
  assert.equal(cuesOn(s), true);
});

test("the choice survives the voice captions rewriting the subtitle key", () => {
  const s = store();
  saveCuesOn(false, s);
  s.setItem(SUB_KEY, JSON.stringify({ show: "speech", size: "m", plate: true, names: true }));
  assert.equal(cuesOn(s), false);
});

test("values of the wrong type and storage that throws fall back to medium with a background", () => {
  for (const raw of ["[1,2]", "7", '"l"', '{"size":2,"plate":"off"}', '{"size":"L"}']) assert.deepEqual(subLook(store(raw)), { size: "m", plate: true }, raw);
  const broken = { getItem: (): string => { throw new Error("SecurityError"); }, setItem: () => { throw new Error("QuotaExceededError"); } };
  assert.deepEqual(subLook(broken), { size: "m", plate: true });
  assert.equal(cuesOn(broken), true);
  assert.doesNotThrow(() => { saveSubLook({ size: "l" }, broken); saveCuesOn(false, broken); });
});
