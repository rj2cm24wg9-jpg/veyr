import assert from "node:assert/strict";
import test from "node:test";
import { watchRelease, type ReleaseEnv } from "./release.ts";

const tick = () => new Promise((done) => setTimeout(done, 5));

function env(running: string | null, served: () => string) {
  const shown: (() => void)[] = [];
  let timer: (() => void) | null = null;
  const page = {
    visibilityState: "visible",
    addEventListener: (_: string, f: () => void) => void shown.push(f),
    removeEventListener: (_: string, f: () => void) => void shown.splice(shown.indexOf(f), 1),
  };
  const e: ReleaseEnv = {
    running,
    page,
    get: async () => ({ ok: true, json: async () => ({ build: served() }) }),
    every: (f) => ((timer = f), () => (timer = null)),
  };
  return { e, page, show: () => shown.forEach((f) => f()), timer: () => timer };
}

test("a new build on the host is told once, when the game is looked at again", async () => {
  let served = "a";
  let told = 0;
  const h = env("a", () => served);
  watchRelease(h.e, () => told++);
  await tick();
  assert.equal(told, 0);
  served = "b";
  h.page.visibilityState = "hidden";
  h.show();
  await tick();
  assert.equal(told, 0, "not while the game is put away");
  h.page.visibilityState = "visible";
  h.show();
  await tick();
  h.show();
  await tick();
  assert.equal(told, 1);
  assert.equal(h.timer(), null, "stops asking");
});

test("no network, and a page with no build id, say nothing", async () => {
  let told = 0;
  const offline = env("a", () => "b");
  offline.e.get = async () => Promise.reject(new Error("offline"));
  watchRelease(offline.e, () => told++);
  const dev = env(null, () => "b");
  watchRelease(dev.e, () => told++);
  await tick();
  assert.equal(told, 0);
  assert.equal(dev.timer(), null);
});
