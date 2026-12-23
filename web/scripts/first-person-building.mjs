// Building in first person with real input, on a production preview:
//   node scripts/first-person-building.mjs --url http://127.0.0.1:4184/ --out <dir> [--touch]
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { arg, open } from "./lib/harness.mjs";

const out = arg("out", "first-person-building");
const touch = process.argv.includes("--touch");
const label = touch ? "mobile" : "desktop";
mkdirSync(out, { recursive: true });
const h = await open({ url: arg("url", "http://127.0.0.1:4184/"), width: touch ? 844 : 1280, height: touch ? 390 : 720, touch, seed: 41, serviceWorkers: "block",
  query: `?bench=1&weather=zone&tier=${arg("tier", "low")}`, storage: { "veyrmarch.view": JSON.stringify({ first: true, bob: 0 }) } });
const { V, page } = h;
// Headless Chromium answers every press under pointer lock with a made-up (-640, -360) move, even on an empty page; no real mouse sends it.
await page.addInitScript(() => document.addEventListener("mousemove", (e) => { if (e.movementX === -640 && e.movementY === -360) e.stopImmediatePropagation(); }, true));
const wait = (fn, a, timeout = 45000) => page.waitForFunction(fn, a, { timeout });
const count = async (def) => (await V("state")).items.reduce((n, i) => i.startsWith(def + ":") ? n + Number(i.split(":")[1]) : n, 0);
const pieces = () => V("homesteadPieces");
const stand = async (x, z, yaw, pitch) => { await V("teleport", x, z, "over"); await V("face", yaw, pitch); await V("soloPlace"); await h.settle(3); };
const shot = async (name) => {
  await V("renderMin", 1);
  await h.settle(10);
  await page.screenshot({ path: `${out}/${label}-${name}.png`, timeout: 90000 });
  await V("renderMin", 24);
};
const status = () => page.locator(".vm-build-status").innerText();
const says = (text) => wait((t) => document.querySelector(".vm-build-status")?.textContent.includes(t), text)
  .catch(async (e) => { console.error("wanted", text, "got", await status(), await pieces(), (await V("state")).items); await shot("fail"); throw e; });
const press = async (key, button) => touch ? page.getByRole("button", { name: button }).tap() : page.keyboard.press(key);
const click = async () => { await page.mouse.down(); await page.mouse.up(); };
const act = async () => touch ? page.locator(".vm-build-actions button").last().tap() : click();
/** A refused spot: the touch button is disabled, a click does nothing. */
const refused = async () => touch ? assert.ok(await page.locator(".vm-build-actions button").last().isDisabled()) : act();
const has = (n) => wait((n) => window.__veyr.homesteadPieces().length === n, n);
// Raised, level ground off the old homestead plot: the ghost has to follow the hill, not the sea-level plane under it.
const [X, Z] = arg("at", "53,34").split(",").map(Number);
try {
  await h.enter("Joiner");
  await V("god", true);
  await V("setHour", 13);
  await V("renderMin", 24);
  await stand(X, Z, 0, 0.42);
  console.log(label, `standing at ${X},${Z}, height`, (await V("state")).y.toFixed(2));

  if (touch) await page.locator(".vm-home-toggle").tap();
  else {
    await page.mouse.move(640, 360);
    await page.keyboard.press("KeyB");
    await page.locator(".vm-builder").waitFor();
    await click();
    await wait(() => document.pointerLockElement);
    await h.settle(3);
    await V("face", 0, -0.6);
    await V("give", "mat_wood", 2);
    await V("refresh");
    await says("Look down");
    await act();
    await h.settle(4);
    assert.equal((await pieces()).length, 0, "nothing goes down out of sight");
    await V("face", 0, 0.42);
    await says("Ready to place");
    await act();
    await has(1);
    assert.equal(await count("mat_wood"), 0);
    await press("KeyX");
    await says("Ready to salvage");
    await act();
    await has(0);
    await press("KeyX");
    console.log("ok  a real click under pointer lock places at the crosshair, and never out of sight");
  }
  await says("Not enough materials");
  await refused();
  await shot("1-no-materials");
  assert.equal((await pieces()).length, 0, "nothing is placed without the wood");

  await V("give", "mat_wood", 20 - await count("mat_wood"));
  await V("refresh");
  await says("Ready to place");
  await shot("2-floor-ghost");
  await act();
  await has(1);
  assert.equal(await count("mat_wood"), 18, "a floor costs two wood");
  const [floor] = await pieces();
  assert.ok(floor.z > Z && Math.hypot(floor.x - X, floor.z - Z) < 5, "it stands where the crosshair points");
  await says("occupied");
  await refused();
  await h.settle(4);
  assert.equal(await count("mat_wood"), 18, "an occupied spot takes nothing");
  await shot("3-occupied");
  console.log("ok  ghost refuses without wood and on an occupied spot; a floor costs exactly two wood");

  if (touch) await page.getByRole("button", { name: /^Wall:/ }).tap();
  else await page.mouse.wheel(0, 120);
  await wait(() => document.querySelector(".vm-build-pricing strong").textContent === "Wall");
  await V("face", 0, 0.42);
  await says("Ready to place");
  await shot("4-wall-ghost");
  await press("KeyR", /^Rotate/);
  await h.settle(3);
  await shot("5-wall-rotated");
  for (let i = 0; i < 3; i++) await press("KeyR", /^Rotate/);
  await says("Ready to place");
  await act();
  await has(2);
  assert.equal(await count("mat_wood"), 14, "a wall costs four wood");
  const wall = (await pieces())[1];
  assert.equal(wall.turn % 2, 0, "the wall faces the player");
  await shot("6-wall-placed");

  if (!touch) {
    await page.keyboard.down("KeyW");
    const from = (await V("state")).z;
    await h.settle(90); // long enough to walk well past an unsolid wall
    await page.keyboard.up("KeyW");
    const at = await V("state");
    assert.ok(at.z > Z + 0.5 && at.z < wall.z - 0.3, `the wall stops the player: ${at.z} against ${wall.z}`);
    console.log("ok  the wall is solid: stopped at", at.z.toFixed(2), "before", wall.z);
    await stand(X, Z, 0, 0.42);
  }

  await press("KeyX", "Enter salvage mode");
  await V("face", 0, 0.1);
  await says("Ready to salvage");
  await shot("7-salvage");
  await act();
  await has(1);
  assert.equal(await count("mat_wood"), 16, "half the wall comes back");
  await press("KeyX", "Leave salvage mode");
  await V("face", 0, 0.42);
  await says("Ready to place");
  await act();
  await has(2);
  console.log("ok  salvage returns half and the wall goes up again");

  const kept = await pieces();
  await stand(1.5, -32, 0, 0.42);
  await wait(() => /road clear|protected/.test(document.querySelector(".vm-build-status").textContent));
  await refused();
  await shot("8-road");
  assert.deepEqual(await pieces(), kept, "the road takes no wall");
  console.log("ok  the road refuses a wall:", await status());
  await page.waitForTimeout(7000);
  await page.reload();
  await h.enter("Joiner");
  await V("renderMin", 24);
  assert.deepEqual(await pieces(), kept, "both pieces survive a reload");
  assert.equal(await count("mat_wood"), 12);
  await stand(X, Z, 0, 0.12);
  await V("setHour", 13);
  await shot("9-after-reload");
  console.log("ok  the floor and wall are there after a reload");
  assert.deepEqual(h.errors, []);
} finally {
  await h.browser.close();
}
