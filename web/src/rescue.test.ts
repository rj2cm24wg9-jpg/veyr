import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const source = readFileSync(new URL("../public/rescue.js", import.meta.url), "utf8");

function load(saved: Record<string, string>) {
  const data = new Map(Object.entries(saved));
  const localStorage = {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
    key: (i: number) => [...data.keys()][i] ?? null,
    get length() { return data.size; },
  };
  const window: Record<string, any> = { localStorage, addEventListener() {}, console: { error() {} } };
  const context = {
    window, console: window.console, URL, setTimeout, setInterval: () => 0, requestAnimationFrame: () => 0,
    navigator: {}, location: { href: "https://example.test/?platform=xbox", origin: "https://example.test", search: "?platform=xbox" },
    document: { querySelector: () => null, addEventListener() {}, createElement: () => ({ getContext: () => null }) },
    innerWidth: 1920, innerHeight: 1080,
  };
  vm.runInNewContext(source, context);
  return { rescue: window.__veyrRescue, data };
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
