import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { arg, open, OX } from "./lib/harness.mjs";

const out = arg("out", "e04-evidence");
const mobile = process.argv.includes("--mobile");
const name = mobile ? "mobile" : "desktop";
mkdirSync(out, { recursive: true });
const h = await open({
  url: arg("url", "http://127.0.0.1:4173/"),
  width: mobile ? 844 : 1440, height: mobile ? 390 : 900, touch: mobile, seed: 41,
  query: "?bench=1&fixed=1&hold=1&batchSteps=1&weather=zone",
  storage: { "veyrmarch.view": '{"first":true,"bob":0}' },
});
const { V, page } = h;
page.setDefaultTimeout(40000);
const state = () => V("state");
const step = async (n) => (await state()).mode === "play" ? V("step", n) : h.settle(n);
const count = async (id) => Number((await state()).items.find((s) => s.startsWith(id + ":"))?.split(":")[1] ?? 0);
const wait = async (test, message) => {
  for (let i = 0; i < 60; i++) {
    if (await test()) return;
    await step(8);
  }
  assert.fail(message + ": " + JSON.stringify({ state: await state(), prompt: await V("prompt") }));
};
const screenshot = async (id) => {
  await V("renderMin", 1);
  await step(3);
  await V("renderMin", 1000000);
  await page.screenshot({ path: `${out}/${name}-${id}.png`, timeout: 90000 });
};
const openCrafting = async () => {
  await V("press", "bag");
  await page.locator(".vm-pack-tabs").waitFor();
  if (!(await page.locator(".vm-crafts").count())) assert.ok(await h.click("^Craft(?: ·|$)"));
  await page.locator(".vm-crafts").waitFor();
};
const row = (name) => page.locator(".vm-craft")
  .filter({ has: page.getByText(name, { exact: true }) })
  .filter({ has: page.getByText("Blacksmith", { exact: true }) });
const craft = async (label) => {
  const button = row(label).getByRole("button", { name: "Craft", exact: true });
  await wait(async () => (await button.count()) === 1 && await button.isEnabled(), "available " + label);
  await button.evaluate((b) => b.click());
};

try {
  await page.addInitScript(() => {
    const timer = setInterval(() => {
      if (!window.__veyr) return;
      window.__veyr.renderMin(1000000);
      if (window.__veyr.state().mode === "play") {
        void window.__veyr.step(30);
        clearInterval(timer);
      }
    }, 50);
  });
  await h.enter("Cinder");
  await V("god", true);
  await V("soloXp", 7);
  assert.ok(await V("loadZone", "kingdom"));
  await V("give", "wpn_copper_pick", 1);
  await page.locator('.vm-hotbar button[title="Copper Pick"]').evaluate((b) => b.click());
  await wait(async () => (await V("perspective")).weapon === "wpn_copper_pick", "equip Copper Pick");
  assert.ok(await V("loadZone", "mine"));
  const z = 28;
  const x = 3 * Math.sin(z * 0.089) + 2 * Math.sin(z * 0.047) + 5.2 + 1 + Math.sin(z * 0.151) - 1.65;
  await V("teleport", OX.mine + x - 2.75, z, "mine");
  await V("face", Math.PI / 2, 0.12);
  assert.ok(await V("soloPlace"));
  for (let i = 0; i < 4; i++) {
    if (i) await page.waitForFunction((until) => Date.now() >= until, (await page.evaluate(() => Date.now())) + 350);
    await wait(async () => new RegExp(`Mine Coal.*${i}/4`, "i").test(await V("prompt") ?? ""), "coal hit " + i);
    await V("press", "interact");
    await wait(async () => (await state()).action === "none", "mining swing");
  }
  await wait(async () => (await count("mat_coal")) === 3, "coal yield");
  await screenshot("mined");
  console.log(name, "mined 3 Coal");

  await V("give", "mat_iron", 4);
  await V("give", "mat_bone", 1);
  const smith = async () => {
    assert.ok(await V("loadZone", "kingdom"));
    await V("teleport", OX.kingdom - 16, 16, "kingdom");
    await V("face", 0, 0.08);
    assert.ok(await V("soloPlace"));
    await step(12);
    await openCrafting();
  };
  await smith();
  await screenshot("refining");
  console.log(name, "at the blacksmith");
  await page.evaluate(() => {
    const remove = Storage.prototype.removeItem;
    Storage.prototype.removeItem = function (key) {
      if (!key.startsWith("veyrmarch.refining.v1.")) remove.call(this, key);
    };
  });
  await craft("Steel Ingot");
  await wait(async () => (await count("mat_steel")) === 1 && await row("Steel Ingot").innerText().then(s => s.includes("Retry pending craft")), "first ingot acknowledged");
  await h.enter("Cinder");
  assert.equal(await count("mat_steel"), 1);
  assert.equal(await count("mat_coal"), 2);
  await smith();
  assert.match(await row("Steel Ingot").innerText(), /Retry pending craft/);
  await craft("Steel Ingot");
  await wait(async () => !(await row("Steel Ingot").innerText()).includes("Retry pending craft"), "receipt acknowledged");
  assert.equal(await count("mat_steel"), 1);
  assert.equal(await count("mat_coal"), 2);
  await craft("Steel Ingot");
  await wait(async () => (await count("mat_steel")) === 2, "second ingot");
  await craft("Steel Dagger");
  await wait(async () => (await count("wpn_steel_dagger")) === 1, "dagger crafted");
  assert.equal(await count("mat_steel"), 0);
  await screenshot("crafted");
  await h.enter("Cinder");
  assert.equal(await count("wpn_steel_dagger"), 1);
  assert.equal(await count("mat_steel"), 0);
  assert.equal(await count("mat_coal"), 1);
  assert.deepEqual(h.errors, []);
  console.log(`ok ${name}: mined coal, refined steel, reloaded and retried funded batch, crafted dagger, reloaded; browser errors: []`);
} finally {
  await h.browser.close();
}
