// node scripts/creator-preview.mjs --url http://127.0.0.1:4173/ --out <directory>
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { arg, open, tap } from "./lib/harness.mjs";

const url = arg("url", "http://127.0.0.1:4173/");
const out = arg("out", ".");
const baseline = process.argv.includes("--baseline");
mkdirSync(out, { recursive: true });
const oldGear = ["arm_iron_chest:1", "wpn_iron_sword:1"];
const starterGear = ["arm_cloth:1"];
const legacy = {
  name: "Veteran",
  items: oldGear.map(item => ({ def: item.split(":")[0], count: 1, equipped: true })),
};

for (const [device, width, height, touch] of [["desktop", 1280, 720, false], ["mobile", 844, 390, true]]) {
  const { browser, page, V, settle, errors } = await open({
    url, width, height, touch, seed: 90210,
    storage: { "veyrmarch.v2.slot0": JSON.stringify(legacy) },
  });
  page.setDefaultTimeout(90000);
  await page.addInitScript(() => {
    const limitDraws = () => {
      if (window.__veyr) window.__veyr.renderMin(1000000);
      else requestAnimationFrame(limitDraws);
    };
    requestAnimationFrame(limitDraws);
  });
  const mode = (name) => page.waitForFunction(name => window.__veyr?.state().mode === name, name);
  const gear = async () => (await V("state")).items.sort();
  const play = name => page.locator(".vm-card").filter({ hasText: name }).getByRole("button", { name: "Play", exact: true }).evaluate(button => button.click());
  const singlePlayer = () => tap(page, /^Single Player/);
  try {
    await page.goto(url, { waitUntil: "domcontentloaded" });
    await singlePlayer();
    await mode("select");
    assert.deepEqual(await gear(), oldGear);
    await tap(page, "New Character");
    await mode("create");
    assert.deepEqual(await gear(), baseline ? oldGear : starterGear);
    assert.equal((await V("perspective")).weapon, baseline ? "wpn_iron_sword" : "wpn_fists");
    await V("renderMin", 1);
    await settle(3);
    await V("renderMin", 1000000);
    await page.screenshot({ path: join(out, `${device}-${baseline ? "before" : "after"}.png`), scale: "css" });
    console.log(`${device}: ${baseline ? "reproduced inherited gear" : "creator shows starter gear"}`);
    if (baseline) continue;

    await tap(page, "Back");
    await mode("select");
    assert.deepEqual(await gear(), oldGear, "returning restores the veteran's preview");
    await tap(page, "New Character");
    await page.getByPlaceholder("Name your character").fill("Orin");
    await tap(page, "Create");
    await play("Orin");
    await tap(page, "New World");
    await tap(page, "Create");
    await mode("play");
    assert.deepEqual(await gear(), starterGear);
    await page.reload({ waitUntil: "domcontentloaded" });
    await singlePlayer();
    const orin = page.locator(".vm-select .vm-card").filter({ hasText: "Orin" });
    assert.match(await orin.innerText(), /Village Wool/, "starter armour remains equipped on the saved character");
    await play("Orin");
    await play("Orin's Hearthfen");
    await mode("play");
    assert.deepEqual(await gear(), starterGear);
    assert.deepEqual(errors, [], "no browser errors");
    console.log(`${device}: veteran preview restored; new character, starter gear and world survive reload`);
  } catch (error) {
    console.error(device, { mode: (await V("state").catch(() => null))?.mode, errors });
    throw error;
  } finally {
    await browser.close();
  }
}
