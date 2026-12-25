import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { keepSound, readSound } from "./savedSound.ts";

const store = (first: Record<string, string> = {}) => {
  const m = new Map(Object.entries(first));
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};

test("what was chosen comes back after a restart", () => {
  const s = store();
  keepSound("muted", "1", s);
  keepSound("muted.music", "0", s);
  keepSound("vol.music", "0.35", s);
  keepSound("vol.sfx", "0", s);
  assert.deepEqual(readSound(s), { muted: true, musicMuted: false, vol: [["music", 0.35], ["sfx", 0]] });
});

test("empty or unreadable levels are left at the default, not read as silence", () => {
  for (const bad of ["", "  ", "abc", "NaN", "Infinity", "[object Object]"]) assert.deepEqual(readSound(store({ "veyrmarch.vol.master": bad })).vol, [], JSON.stringify(bad));
  for (const bad of ["", "true", "off", "null"]) assert.equal(readSound(store({ "veyrmarch.muted": bad })).muted, false);
});

test("storage that is switched off or full neither stops the game nor the change", () => {
  const broken = { getItem: (): string => { throw new Error("SecurityError"); }, setItem: () => { throw new Error("QuotaExceededError"); } };
  assert.deepEqual(readSound(broken), { muted: false, musicMuted: false, vol: [] });
  assert.doesNotThrow(() => keepSound("muted", "1", broken));
});

test("the game reads and keeps sound only through this", () => {
  const src = readFileSync(new URL("../game/Game.ts", import.meta.url), "utf8");
  assert.doesNotMatch(src, /localStorage\.(get|set)Item\("veyrmarch\.(muted|vol)/);
  assert.match(src, /readSound\(\)/);
});
