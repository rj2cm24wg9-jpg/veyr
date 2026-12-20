import assert from "node:assert/strict";
import { mkdirSync, readFileSync } from "node:fs";
import { arg, open, OX } from "./lib/harness.mjs";
import { mineCenter, SEAMS } from "../src/game/data/mining.ts";

const out = arg("out", "w05e04-evidence");
const url = arg("url", "http://127.0.0.1:4173/");
const baseline = process.argv.includes("--baseline");
const mobile = process.argv.includes("--mobile");
const name = baseline ? "main" : mobile ? "mobile" : "desktop";
const character = "Lanternsmith";
const frozen = "?bench=1&freeze=1&seed=1&tier=low";
mkdirSync(out, { recursive: true });
const h = await open({
  url, width: mobile ? 844 : 1280, height: mobile ? 390 : 720, touch: mobile, seed: 1,
  query: baseline ? frozen : "?bench=1&fixed=1&hold=1&batchSteps=1&weather=zone&w05=1",
  storage: { "veyrmarch.view": '{"first":true,"bob":0}' },
});
const { page, V } = h;
page.setDefaultTimeout(90000);
const state = () => V("state");
const step = async (n) => (await state()).mode === "play" ? V("step", n) : h.settle(n);
const depths = async () => (await V("cavePrep")).depths;
const qty = async (id) => (await state()).items
  .filter((s) => s.startsWith(id + ":"))
  .reduce((n, s) => n + Number(s.split(":")[1]), 0);
const wait = async (test, label) => {
  for (let i = 0; i < 65; i++) {
    if (await test()) return;
    await step(8);
  }
  assert.fail(label + ": " + JSON.stringify({ state: await state(), prompt: await V("prompt") }));
};
const prompt = (re) => wait(async () => re.test(await V("prompt") ?? ""), String(re));
const shot = async (label) => {
  await V("renderMin", 1);
  await step(3);
  await V("renderMin", 1000000);
  await page.screenshot({ path: `${out}/${name}-${label}.png` });
};
const portal = async (id, to) => {
  assert.equal((await V("travel", id)).open, true);
  await wait(async () => (await state()).zone === to, "entered " + to);
};
const quarry = async () => {
  assert.ok(await V("loadZone", "kingdom"));
  await V("teleport", OX.kingdom + 111, 57.5, "kingdom");
};
const move = async (zone, x, z) => {
  const at = { zone, x: OX[zone] + x, z };
  assert.deepEqual(await V("movePlayer", at), { ok: true, at });
};
const equip = async (id, label) => {
  await page.locator(`.vm-hotbar button[title="${label}"]`).evaluate((b) => b.click());
  await wait(async () => (await V("perspective")).weapon === id, "equip " + label);
};
const gate = async (id) => {
  while ((await depths())[id]) {
    const hp = (await depths())[id];
    await prompt(/^Mine rockfall/);
    await V("press", "interact");
    await wait(async () => (await depths())[id] < hp && (await state()).action === "none", "strike " + id);
  }
};
const ore = async (id, label, hits) => {
  const seam = SEAMS.find((s) => s.id === id);
  const side = Math.sign(seam.x - mineCenter(seam.z));
  await move("mine", seam.x - side * 2.75, seam.z);
  await V("face", side * Math.PI / 2, 0.12);
  for (let i = 0; i < hits; i++) {
    if (i) {
      const until = await page.evaluate(() => Date.now() + 350);
      await page.waitForFunction((t) => Date.now() >= t, until);
    }
    await prompt(new RegExp(`Mine ${label}.*${i}/${hits}`, "i"));
    await V("press", "interact");
    await wait(async () => (await state()).action === "none", "strike " + id);
  }
};
const crafting = async () => {
  await V("press", "bag");
  await page.locator(".vm-pack-tabs").waitFor();
  if (!(await page.locator(".vm-crafts").count())) assert.ok(await h.click("^Craft(?: ·|$)"));
  await page.locator(".vm-crafts").waitFor();
};
const row = (label) => page.locator(".vm-craft").filter({ has: page.getByText(label, { exact: true }) })
  .filter({ has: page.getByText("Blacksmith", { exact: true }) });
const craft = async (label) => {
  const button = row(label).getByRole("button", { name: "Craft", exact: true });
  await wait(async () => (await button.count()) === 1 && await button.isEnabled(), "available " + label);
  await button.evaluate((b) => b.click());
};
const inventory = async (expected) => {
  for (const [id, n] of Object.entries(expected)) assert.equal(await qty(id), n, id);
};

async function route() {
  await h.enter(character);
  await V("god", true);
  assert.equal(await V("soloXp", 7), true);
  for (const id of ["wpn_stone_pick", "wpn_copper_pick", "wpn_iron_pick", "mat_bone"]) await V("give", id, 1);
  await inventory({ mat_coal: 0, mat_iron: 0, mat_steel: 0, mat_bone: 1 });
  await equip("wpn_stone_pick", "Stone Pick");
  assert.ok(await V("loadZone", "mine"));
  // Start at the quarry rather than completing the earlier Green Gate campaign.
  await quarry();
  await V("face", 0, 0.22);
  await shot("entrance");
  await portal("kingdom_mine", "mine");
  await move("mine", 2.25, 4.75);
  await V("face", 0, 0.06);
  assert.deepEqual(await depths(), { upper: 3, deep: 3 });
  assert.deepEqual(await V("movePlayer", { zone: "mine", x: OX.mine + 4.5, z: 18.15 }),
    { ok: false, reason: "blocked" });
  await gate("upper");
  assert.equal((await V("ground", OX.mine + 2, 6.5)).blocked, false);
  await V("face", 0.25, 0.03);
  await page.keyboard.down("KeyW");
  try { await wait(async () => (await state()).z > 9, "walk down first slope"); }
  finally { await page.keyboard.up("KeyW"); }
  await move("mine", 4.5, 18.15);
  await V("face", 0, 0.11);
  await prompt(/Copper Pick/);
  await V("press", "interact");
  assert.deepEqual(await depths(), { upper: 0, deep: 3 });
  assert.equal((await V("ground", OX.mine + 4.5, 20.5)).blocked, true);
  await shot("refusal");
  await equip("wpn_copper_pick", "Copper Pick");
  await gate("deep");
  assert.equal((await V("ground", OX.mine + 4.5, 20.5)).blocked, false);
  await move("mine", 4.5, 22.2);
  await V("face", 0.2, 0.1);
  await shot("descent");
  await ore("seam_mine_coal_0", "Coal", 4);
  await wait(async () => await qty("mat_coal") === 3, "W05 coal yield");
  await shot("coal");
  await equip("wpn_iron_pick", "Iron Pick");
  for (const i of [0, 1]) {
    await ore("seam_mine_iron_" + i, "Iron", 5);
    await wait(async () => await qty("mat_iron") === 3 * (i + 1), "iron yield");
  }
  await move("mine", 0, 3);
  await portal("mine_kingdom", "kingdom");
  await move("kingdom", -16, 16);
  await V("face", 0, 0.08);
  await step(12);
  await crafting();
  await shot("smithy");

  // Lose the acknowledgement, not the database write: keep the original request ID across reload.
  await page.evaluate(() => {
    const remove = Storage.prototype.removeItem;
    Storage.prototype.removeItem = function (key) {
      if (!key.startsWith("veyrmarch.refining.v1.")) remove.call(this, key);
    };
  });
  await craft("Steel Ingot");
  await wait(async () => await qty("mat_steel") === 1, "first ingot saved");
  assert.match(await row("Steel Ingot").innerText(), /Retry pending craft/);
  await h.enter(character);
  const first = { mat_iron: 4, mat_coal: 2, mat_steel: 1, mat_bone: 1, wpn_steel_dagger: 0 };
  await inventory(first);
  // The unplayed Green Gate campaign makes savedZone return this fixture to Hearthfen.
  assert.equal((await state()).zone, "over");
  await quarry();
  await move("kingdom", -16, 16);
  await V("face", 0, 0.08);
  await step(12);
  await crafting();
  assert.match(await row("Steel Ingot").innerText(), /Retry pending craft/);
  await shot("retry");
  await craft("Steel Ingot");
  await wait(async () => !(await row("Steel Ingot").innerText()).includes("Retry pending craft"), "replay acknowledged");
  await inventory(first);
  await craft("Steel Ingot");
  await wait(async () => await qty("mat_steel") === 2, "second ingot saved");
  await inventory({ mat_iron: 2, mat_coal: 1, mat_steel: 2 });
  await craft("Steel Dagger");
  await wait(async () => await qty("wpn_steel_dagger") === 1, "dagger crafted");
  await shot("dagger");
  await h.enter(character);
  await inventory({ mat_iron: 2, mat_coal: 1, mat_steel: 0, mat_bone: 0, wpn_steel_dagger: 1 });
  assert.deepEqual(await depths(), { upper: 0, deep: 0 }, "both rockfalls stay clear on reload above them");
  assert.deepEqual(h.errors, []);
  console.log(`ok ${name}: Copper Pick refusal, both rockfalls, 3 coal + 6 iron mined, portal + movePlayer to Holt's Smithy, exact-once ingot replay, dagger and gates persisted; browser errors: []`);
}

async function counts() {
  if (!baseline) {
    await page.goto(url + frozen + "&w05=1");
    await page.waitForSelector(".vm-title");
    assert.ok(await h.click("^Single Player"));
    await page.waitForFunction(() => {
      if (window.__veyr?.state().mode === "play") return true;
      const button = [...document.querySelectorAll("button")]
        .find((b) => !b.disabled && b.offsetParent !== null && /^(Continue|Play)$/.test(b.textContent.trim()));
      button?.click();
      return false;
    }, null, { polling: 1500 }).catch(async (error) => {
      throw new Error("Could not reopen the route save for counts: " + (await page.locator("body").innerText()).slice(0, 500), { cause: error });
    });
    assert.deepEqual(await depths(), { upper: 0, deep: 0 });
  } else await h.enter(character);
  // Match gear across builds rather than comparing the route's Iron Pick against starter gear.
  await V("wield", "wpn_stone_pick");
  await page.addStyleTag({ content: ".vm-hud,.vm-toast,.vm-region,.vm-hint,.vm-touch,.vm-perf,.vm-cluster,.vm-stick,.vm-top,.vm-topright,.vm-banner,.vm-objective{opacity:0!important}" });
  const spec = JSON.parse(readFileSync(new URL("./bench/views.json", import.meta.url)));
  const hearthfen = spec.views.find((v) => v.name === "hearthfen_square");
  const vein = SEAMS.find((s) => s.id === "seam_mine_coal_0");
  for (const [label, zone, x, z, yaw, pitch, hour] of [
    ["hearthfen", "over", hearthfen.x, hearthfen.z, hearthfen.yaw, hearthfen.pitch ?? spec.pitch, hearthfen.hour],
    ["entrance", "kingdom", 111, 57.5, 0, 0.22, 10],
    ["descent", "mine", 4.5, 22.2, 0.2, 0.1, 10],
    ["vein", "mine", vein.x - 2.75, vein.z, Math.PI / 2, 0.12, 10],
    ["smithy", "kingdom", -16, 16, 0, 0.08, 10],
  ]) {
    assert.ok(await V("loadZone", zone));
    await page.evaluate(([x, z, zone, yaw, pitch, hour]) => {
      const g = window.__veyr;
      g.setHour(hour);
      g.teleport(x, z, zone);
      g.face(yaw, pitch);
      g.arrive();
    }, [OX[zone] + x, z, zone, yaw, pitch, hour]);
    await page.waitForFunction(() => window.__veyr.bench().loading <= 0, null, { polling: 250 });
    await h.settle(30);
    const frames = await page.evaluate(() => new Promise((done) => {
      const frames = [];
      const sample = () => {
        const frame = window.__veyr.benchFrame();
        if (frames.at(-1)?.frame !== frame.frame) frames.push(frame);
        if (frames.length < 10) requestAnimationFrame(sample);
        else done(frames);
      };
      sample();
    }));
    assert.ok(frames.every((f) => f.tier === "low"));
    const median = (key) => frames.map((f) => Object.values(f.passes).reduce((n, p) => n + p[key], 0))
      .sort((a, b) => a - b)[4];
    assert.ok(median("calls") > 0);
    console.log(`HEADLESS Low ${name} ${label}: ${median("calls")} draws / ${median("tris")} tris`);
  }
  assert.deepEqual(h.errors, []);
}

try {
  if (!baseline) {
    await page.addInitScript(() => {
      if (new URLSearchParams(location.search).has("freeze")) return;
      const timer = setInterval(() => {
        if (!window.__veyr) return;
        window.__veyr.renderMin(1000000);
        if (window.__veyr.state().mode === "play") {
          void window.__veyr.step(30);
          clearInterval(timer);
        }
      }, 50);
    });
    await route();
  }
  if (!mobile) await counts();
} finally {
  if (h.errors.length) console.error(h.errors);
  await h.browser.close();
}
