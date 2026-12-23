// W10: a wall, a doorway, a floor and a chest confirmed by touch beside the ghost, on a phone both ways up, in the real game.
//   npx vite --port 5173 &   node scripts/touch-place.mjs --size portrait|landscape --part Wall|Doorway|Floor|Chest|chip|snap --out /tmp/w10 [--before 1]
// Each part is about a minute in software rendering and stands alone, so run them side by side.
// Needs the dev server: the material fund is a dev-only hook. --before only takes the stills, for an older build.
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { arg, open } from "./lib/harness.mjs";

const out = arg("out", "/tmp/w10");
const size = arg("size", "portrait");
const part = arg("part", "Wall");
assert.ok(["Wall", "Doorway", "Floor", "Chest", "chip", "snap"].includes(part), "--part is Wall, Doorway, Floor, Chest, chip or snap");
const before = arg("before", "") === "1";
const [width, height] = size === "landscape" ? [844, 390] : [390, 844];
mkdirSync(out, { recursive: true });
const { browser, page, enter, V, settle, errors } = await open({ url: arg("url", "http://127.0.0.1:5173/"), width, height, touch: true, query: "?bench=1&freeze=1&tier=low&seed=31", seed: 31 });
page.setDefaultTimeout(45000);
const say = (what) => console.log("ok   " + size + ": " + what);
try {
  await enter("Hearthwright");
  await V("homesteadReload", [{ kind: "floor", i: 5, j: -19, turn: 0 }]);
  await V("setHour", 13.5);
  await V("teleport", 12.9, -35, "over");
  await V("face", Math.PI, 0.55);
  await V("camDistance", 10);
  await V("arrive");
  await settle(42);
  await page.getByRole("button", { name: "Open homestead building" }).tap();
  await page.locator(".vm-builder").waitFor();
  const chip = page.locator(".vm-place-chip");
  const go = chip.locator('[data-do="place"]');
  const count = () => page.evaluate(() => Number(document.querySelector(".vm-builder").dataset.pieceCount));
  const counted = (n) => page.waitForFunction((c) => Number(document.querySelector(".vm-builder")?.dataset.pieceCount) === c, n);
  // the tap the ghost lands on: `homesteadScreen` is the same flat aim the ghost uses
  const tapGround = async (x, z) => { const s = await V("homesteadScreen", x, z); await page.touchscreen.tap(s.x, s.y); await V("arrive"); await settle(3); return s; };
  const pick = async (name) => { await page.locator(".vm-build-picker button").filter({ hasText: new RegExp(`^${name}$`) }).tap(); };
  const verdict = (v) => page.waitForFunction((want) => { const c = document.querySelector(".vm-place-chip"); return c && !c.hidden && c.dataset.verdict === want; }, v);
  // freeze holds the picture between arrivals, so ask for a fresh one or the still shows the last ghost
  const shot = async (name) => { await V("arrive"); await settle(42); await page.screenshot({ path: `${out}/${size}-${name}.png` }); };
  const panelReady = (v) => page.waitForFunction((want) => document.querySelector(".vm-builder")?.dataset.valid === String(want), v);
  const FREE = [13, -38], FAR = [13, -60];

  for (const name of part === "chip" || part === "snap" ? [] : [part]) {
    await pick(name);
    const tap = await tapGround(...FREE);
    await panelReady(true);
    if (!before) {
      await verdict("ok");
      const box = await chip.boundingBox();
      const clear = await page.evaluate((b) => { const p = document.querySelector(".vm-builder").getBoundingClientRect(); return b.x >= p.right || b.x + b.width <= p.left || b.y >= p.bottom || b.y + b.height <= p.top; }, box);
      assert.ok(clear, "the chip covers the build panel");
      const onQuest = await page.evaluate((b) => [".vm-tracker-head", "#vm-tracker-details"].filter((q) => {
        const r = document.querySelector(q)?.getBoundingClientRect();
        return r && r.width && b.x < r.right && b.x + b.width > r.left && b.y < r.bottom && b.y + b.height > r.top;
      }), box);
      assert.deepEqual(onQuest, [], "the chip covers the quest");
      assert.ok(box.x >= 0 && box.y >= 0 && box.x + box.width <= width && box.y + box.height <= height, "the chip is off screen");
      for (const b of await chip.locator("button:visible").all()) { const r = await b.boundingBox(); assert.ok(r.width >= 44 && r.height >= 44, "a chip button is under 44 px"); }
      say(`${name}: green beside the tap (${Math.round(tap.x)},${Math.round(tap.y)}), ${await chip.getAttribute("data-form")}, clear of the panel and the quest, 44 px targets`);
    }
    await shot(name.toLowerCase() + "-fits");
    if (before) continue;
    const n = await count();
    await go.tap();
    await counted(n + 1);
    await page.waitForFunction(() => document.querySelector(".vm-place-chip").hidden);
    say(`${name}: one tap on Place built one piece, and the chip left`);
    // the same ground again: taken
    await tapGround(...FREE);
    await verdict("blocked");
    assert.equal(await go.isDisabled(), true);
    assert.match(await chip.locator("p").textContent(), /occupied|in the way/);
    await shot(name.toLowerCase() + "-taken");
    await go.tap({ force: true });
    await settle(5);
    assert.equal(await count(), n + 1, "a red chip must not build");
    say(`${name}: red on taken ground ("${await chip.locator("p").textContent()}"), and pressing it builds nothing`);
  }
  if (part === "snap") {
    // A piece stands in its 2 m cell, not under the thumb. Tap near both sides of the cell round FREE: the piece stays put,
    // and the chip must keep off where it really is (its outline round the cell's middle, measured on the upright phone).
    const scale = size === "portrait" ? 1 : 390 / 844;
    const outline = { Wall: [46, 123, -20], Chest: [28, 41, 6], Palisade: [46, 158, -15] };
    const mid = await V("homesteadScreen", ...FREE);
    const covered = [];
    for (const [name, [half, up, down]] of Object.entries(outline)) for (const x of [12.15, 13.85]) {
      await pick(name);
      await tapGround(x, FREE[1]);
      await verdict("ok");
      const b = await chip.boundingBox();
      const wide = Math.min(b.x + b.width, mid.x + half * scale) - Math.max(b.x, mid.x - half * scale);
      const high = Math.min(b.y + b.height, mid.y + down * scale) - Math.max(b.y, mid.y - up * scale);
      const line = `${name} tapped at ${x}: chip ${Math.round(b.x)},${Math.round(b.y)} ${Math.round(b.width)}x${Math.round(b.height)}`;
      if (wide > 1 && high > 1) covered.push(`${line} covers ${Math.round(wide)}x${Math.round(high)} px of it`);
      else say(line + ", clear");
      await shot(`snap-${name.toLowerCase()}-${x < FREE[0] ? "left" : "right"}`);
      await chip.locator('[data-do="close"]').tap();
    }
    if (before) console.log(covered.join("\n") || "nothing covered");
    else assert.deepEqual(covered, []);
  } else if (part !== "chip") { /* done */ }
  else if (before) { await pick("Wall"); await tapGround(...FAR); await panelReady(false); await shot("wall-far"); }
  else {
    await pick("Wall");
    await tapGround(...FREE);
    await verdict("ok");
    const stood = await chip.boundingBox();
    await chip.locator('[data-do="rotate"]').tap();
    await settle(3);
    await verdict("ok");
    const stands = await chip.boundingBox();
    assert.deepEqual([stands.x, stands.y], [stood.x, stood.y], "the chip moved under the thumb");
    await shot("wall-turned");
    say("Rotate turns the ghost and leaves the chip up");
    await chip.locator('[data-do="close"]').tap();
    await page.waitForFunction(() => document.querySelector(".vm-place-chip").hidden);
    await tapGround(...FREE);
    await verdict("ok");
    await page.getByRole("button", { name: "Exit build mode" }).tap();
    await page.waitForFunction(() => document.querySelector(".vm-place-chip").hidden);
    say("closing it, or leaving build mode, takes it away");
  }
  assert.deepEqual(errors, []);
  console.log("PASS " + size + " " + part);
} finally { await browser.close(); }
