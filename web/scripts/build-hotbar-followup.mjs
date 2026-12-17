// BUILD-HOTBAR follow-up live check: a floor placed away from the old plot
// survives a full page reload, and Digit/wheel change the hotbar selection
// live. Run against a dev server: `npm run dev` then
// `node scripts/build-hotbar-followup.mjs` (or --url <preview url>).
// Uses ?bench=1&freeze=1 so the 5 s heartbeat cannot wipe the give() items
// the hotbar check hands the character, and the sim stands still while the
// software renderer catches up.
import assert from "node:assert/strict";
import { arg, open } from "./lib/harness.mjs";

const url = arg("url", "http://localhost:5173/");
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

const hotbar = (page) => page.evaluate(() =>
  [...document.querySelectorAll(".vm-hot-slot")].map((b, i) => ({
    slot: i + 1, label: b.getAttribute("aria-label"),
    selected: b.getAttribute("aria-pressed") === "true",
    equipped: b.classList.contains("is-equipped"),
  })));
const builderCount = (page) => page.evaluate(() =>
  document.querySelector(".vm-builder")?.getAttribute("data-piece-count"));

const { browser, page, enter, V, settle, errors } = await open({
  url, width: 960, height: 540, query: "?bench=1&freeze=1&tier=low&seed=31", seed: 31,
});
page.setDefaultTimeout(600000);
try {
  log("entering");
  await enter("Followup");
  await V("homesteadReload", []);
  log("funded + homestead emptied");

  // Hotbar: Digit2 selects slot 2, a wheel step down selects slot 3.
  await V("give", "wpn_copper_sword", 1);
  await V("give", "wpn_stone_pick", 1);
  await V("give", "cons_bandage", 2);
  await V("arrive");
  const before = await hotbar(page);
  assert.equal(before[0]?.label?.startsWith("Copper Sword"), true, JSON.stringify(before));
  assert.equal(before[1]?.label?.startsWith("Stone Pick"), true, JSON.stringify(before));
  assert.equal(before[2]?.label?.startsWith("Bandage"), true, JSON.stringify(before));
  await page.keyboard.press("Digit2");
  await page.waitForTimeout(1500);
  const afterDigit2 = await hotbar(page);
  assert.equal(afterDigit2[1]?.selected, true, "Digit2 selects slot 2: " + JSON.stringify(afterDigit2));
  await page.mouse.move(480, 270);
  await page.mouse.wheel(0, 120);
  await page.waitForTimeout(1500);
  const afterWheel = await hotbar(page);
  assert.equal(afterWheel[2]?.selected, true, "wheel down selects slot 3: " + JSON.stringify(afterWheel));
  log("PASS hotbar Digit2 + wheel selection live:", JSON.stringify(afterWheel.slice(0, 3)));

  // Player-chosen slots: in the bag, put the bandages in slot 6 with the slot buttons. The item moves there
  // (it was in slot 3), and the choice is kept for the reload check further down.
  await V("press", "bag");
  await page.locator(".vm-grid .vm-item[aria-label='Bandage']").first().click();
  await page.getByRole("button", { name: /^Put Bandage in hotbar slot 6/ }).click();
  await page.getByRole("button", { name: "Remove Bandage from hotbar slot 6" }).waitFor({ timeout: 60000 });
  await page.keyboard.press("Escape");
  await page.waitForTimeout(1500);
  const assigned = await hotbar(page);
  assert.equal(assigned[5]?.label?.startsWith("Bandage"), true, "bandages are in slot 6: " + JSON.stringify(assigned));
  assert.equal(assigned.filter((x) => x.label?.startsWith("Bandage")).length, 1, "and in no other slot: " + JSON.stringify(assigned));
  log("PASS bag slot buttons put the bandages in slot 6");

  // Flat ground away from the old plot (6,-53): first candidate whose
  // footprint varies by at most 0.5 m and is not blocked.
  let spot = null;
  for (const [cx, cz] of [[40, 60], [60, 40], [20, 40], [-20, 60], [80, 20]]) {
    const ys = [];
    let blocked = false;
    for (const [dx, dz] of [[0, 0], [-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const g = await V("ground", cx + dx, cz + dz);
      ys.push(g.y);
      blocked ||= g.blocked;
    }
    const range = Math.max(...ys) - Math.min(...ys);
    log(`candidate ${cx},${cz} range=${range.toFixed(2)} blocked=${blocked}`);
    if (range <= 0.5 && !blocked) { spot = { cx, cz }; break; }
  }
  assert.ok(spot, "no flat candidate found away from the old plot");
  // Target 3 m east of the player; face east (yaw = atan2(3, 0) = PI/2).
  const tx = spot.cx + 3, tz = spot.cz;
  await V("teleport", spot.cx, spot.cz, "over");
  await V("face", Math.PI / 2, 0.55);
  await V("camDistance", 10);
  await V("arrive");
  await settle(8);

  await page.keyboard.press("KeyB");
  const panel = page.getByRole("region", { name: "Homestead building" });
  await panel.waitFor();
  assert.equal(await builderCount(page), "0");
  const aim = async (x, z) => {
    const s = await V("homesteadScreen", x, z);
    await page.mouse.move(s.x, s.y);
    await V("arrive");
    return s;
  };
  const ready = async (valid) => {
    for (let i = 0; i < 120; i++) {
      if ((await page.evaluate(() => document.querySelector(".vm-builder")?.getAttribute("data-valid"))) === String(valid)) return true;
      await page.waitForTimeout(1000);
    }
    return false;
  };
  await aim(tx, tz);
  assert.equal(await ready(true), true, "placement never became valid at target");
  await page.keyboard.press("KeyE");
  for (let i = 0; i < 120; i++) {
    if ((await builderCount(page)) === "1") break;
    await page.waitForTimeout(1000);
  }
  assert.equal(await builderCount(page), "1", "piece count did not become 1 after place");
  log(`PASS placed a floor at ${tx},${tz} — away from the old plot`);
  await page.keyboard.press("Escape");

  // Server round-trip inside the session, then a full page reload.
  await V("homesteadReload");
  await page.keyboard.press("KeyB");
  await panel.waitFor();
  assert.equal(await builderCount(page), "1", "piece did not survive the homestead reload hook");
  await page.keyboard.press("Escape");
  // let the solo snapshot write to the device: it starts 1.5 s after the last change and is one whole-database dump,
  // which takes several seconds on the software renderer (3 s lost the piece here, 30 s kept it; smoke.mjs waits for the same reason)
  await page.waitForTimeout(Number(arg("save-wait", "20")) * 1000);
  log("reloading page");
  await page.reload();
  await page.waitForSelector(".vm-title");
  await enter("Followup");
  await V("teleport", spot.cx, spot.cz, "over");
  await V("face", Math.PI / 2, 0.55);
  await V("arrive");
  await page.keyboard.press("KeyB");
  await panel.waitFor();
  assert.equal(await builderCount(page), "1", "piece did not survive a full page reload");
  await page.keyboard.press("Escape");
  const kept = await hotbar(page);
  assert.equal(kept[5]?.label?.startsWith("Bandage"), true, "the chosen slot survives the reload: " + JSON.stringify(kept));
  assert.deepEqual(errors, []);
  log(`PASS floor at ${tx},${tz} and the chosen hotbar slot survive a full page reload, zero page errors`);
} finally {
  await browser.close();
}
