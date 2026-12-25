import assert from "node:assert/strict";
import test from "node:test";
import { saveSubLook, showSubLook, SUB_KEY, subLook } from "./subtitleLook.ts";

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
