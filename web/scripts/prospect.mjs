// W11 prospecting, played in Single Player: forge a Copper Pick at Mara's, plant sounding stakes in the starter cut, dig
// where they point, strike the coal and tin they heard, smelt that ore into bronze, reload and find the stakes standing.
// HEADLESS evidence: counts are counts, never frame rate. Needs a Vite dev server (materials and level are dev hooks).
//   node scripts/prospect.mjs --url http://127.0.0.1:5173/ --out shots [--phone] [--first] [--dpr 2]
// --phone plays the touch half only: plant by the prompt button, read the stake, pull it up.
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { arg, open, tap } from "./lib/harness.mjs";
import { snapPiece } from "../src/game/systems/homestead.ts";

const flag = (k) => process.argv.includes("--" + k);
const out = arg("out", "prospect-shots"), phone = flag("phone"), first = flag("first");
mkdirSync(out, { recursive: true });
const h = await open({
  url: arg("url", "http://127.0.0.1:5173/"), width: phone ? 844 : 960, height: phone ? 390 : 540, touch: phone, dpr: Number(arg("dpr", 1)), seed: 31,
  query: "?bench=1&w02=1&weather=zone&tier=low&seed=31", storage: { "veyrmarch.view": JSON.stringify({ first, bob: 0 }) },
});
const { browser, page, V, settle, enter, errors } = h;
page.setDefaultTimeout(60000);
const t0 = Date.now();
const log = (...a) => console.log(phone ? "PHONE" : "DESK", `${Math.round((Date.now() - t0) / 1000)}s`, ...a);
const until = (f, a) => page.waitForFunction(f, a, { timeout: 45000, polling: 200 });
const shot = async (name) => {
  await V("renderMin", 1);
  await settle(3);
  await page.screenshot({ path: join(out, `${phone ? "phone-" : ""}${name}.png`), timeout: 120000 });
  const { passes } = await V("excavation");
  await V("renderMin", 24);
  log(name, JSON.stringify(Object.fromEntries(Object.entries(passes).filter(([, v]) => v && typeof v === "object").map(([k, v]) => [k, Object.values(v)]))));
};
const count = async (id) => (await V("state")).items.reduce((n, s) => (s.startsWith(id + ":") ? n + Number(s.split(":")[1]) : n), 0);
const objective = async () => { const o = await V("objective"); return `${o.text} | ${o.sub}`; };
const stand = async (x, z, yaw, pitch = 0.3, dist = 5) => { await V("teleport", x, z, "over"); await V("face", yaw, pitch, yaw); if (!first) await V("camDistance", dist); await V("soloPlace"); await settle(4); };
const prompt = (re) => until((s) => new RegExp(s).test(window.__veyr.prompt() ?? ""), re).catch(async (e) => { log("wanted", re, "got", await V("prompt")); throw e; });
const use = async () => {
  if (!phone) return V("press", "interact");
  await until(() => document.querySelector(".vm-prompt")?.textContent.includes(window.__veyr.prompt()));
  const box = await page.locator(".vm-prompt").boundingBox();
  assert.ok(box && box.height >= 40, "the prompt is a touch target");
  await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
};
const idle = () => until(() => !window.__veyr.prospect().busy && window.__veyr.state().action === "none");
const plant = async (x, z, yaw, answer) => {
  const n = (await V("prospect")).stakes.length;
  await stand(x, z, yaw);
  await prompt("^Plant sounding stake · 1 Wood$");
  await use();
  await until((k) => window.__veyr.prospect().stakes.length === k, n + 1);
  await idle();
  const { readings } = await V("prospect");
  log("stake", n + 1, "says", readings[n]);
  assert.equal(readings[n], answer);
};
const dig = async (what) => {
  const n = (await V("excavation")).edits.length;
  await prompt(`^Excavate ${what}$`);
  await use();
  await until((k) => window.__veyr.excavation().edits.length === k, n + 1);
  await idle();
};
const DOWN = first ? 1.51 : 1.07; // third person adds to the tilt (nearestInteract)
try {
  await enter("Prospector");
  log("in play");
  await V("god", true);
  await V("setHour", 15.5);
  await V("renderMin", 24);
  await stand(-69, 15.4, 0);
  assert.ok(!/stake/i.test((await V("prompt")) ?? ""), "no stakes before the pick is forged");

  await V("soloXp", 2);
  await V("homesteadTestFund", [["mat_copper", 14], ["mat_wood", 8], ["wpn_stone_pick", 1]]);
  await stand(10, 7.6, Math.PI);
  await page.getByRole("button", { name: "Bag", exact: true }).evaluate((e) => e.click());
  await page.locator(".vm-tabs").getByRole("button", { name: /^Craft/ }).evaluate((e) => e.click());
  await page.locator(".vm-craft").filter({ hasText: "Copper Pick" }).first().locator(".vm-craft-pick").evaluate((e) => e.click());
  await page.getByRole("button", { name: /^Craft Copper Pick/ }).first().evaluate((e) => e.click());
  await until(() => window.__veyr.prospect().unlocked);
  await tap(page, "Close");
  await V("equipOwned", "wpn_copper_pick");
  log("Mara's forge made the pick; sounding is unlocked");

  await stand(-69, 15.4, 0);
  log("objective:", await objective());
  assert.match(await objective(), /Sound the starter cut/);
  const wood = await count("mat_wood");
  await plant(-69, 15.4, 0, "ore north, near");
  assert.equal(await count("mat_wood"), wood - 1);
  await settle(45); // the pennant hunts round before it settles
  await shot("1-stake-near");
  log("objective:", await objective());
  assert.match(await objective(), /Follow the pennant \| Ore north, near/);
  if (phone) {
    await prompt("^Pull up stake · ore north, near$");
    await use();
    await until(() => window.__veyr.prospect().stakes.length === 0);
    log("pulled up");
  } else {
    await plant(-75, 25.2, 0, "ore east, far");
    await settle(45);
    await V("face", Math.PI * 0.75, 0.3, Math.PI * 0.75);
    await shot("2-stake-far");

    await stand(-69, 21, 0, DOWN);
    for (let i = 0; i < 3; i++) await dig("rock");
    assert.deepEqual((await V("prospect")).readings, ["ore found", "ore found"], "both stakes crossed on the coal");
    assert.match(await objective(), /Dig out the coal \| Your stake found it/);
    await V("face", Math.PI, 0.5, Math.PI);
    await shot("3-coal-found");
    await V("face", 0, DOWN, 0);
    await dig("Coal");
    assert.equal(await count("mat_coal"), 2);

    await plant(-65, 18.2, 0, "ore north, near");
    await stand(-65, 25, 0, DOWN);
    await dig("rock");
    await dig("Tin Ore");
    assert.ok((await V("prospect")).readings[2] === "ore found");
    await dig("Tin Ore");
    assert.equal(await count("mat_tin"), 4);
    await settle(45);
    await stand(-67, 15.6, 0.1, 0.42, 9);
    await shot("4-three-stakes");

    await V("homesteadReload", [snapPiece("base_furnace", 13, -38, 0)]);
    await V("refresh");
    await V("homesteadTestFund", []);
    const ore = [await count("mat_coal"), await count("mat_tin")];
    await stand(13, -36.4, Math.PI);
    await page.getByRole("button", { name: "Bag", exact: true }).evaluate((e) => e.click());
    await page.locator(".vm-tabs").getByRole("button", { name: /^Craft/ }).evaluate((e) => e.click());
    await page.locator(".vm-craft").filter({ hasText: "Bronze Bar" }).first().locator(".vm-craft-pick").evaluate((e) => e.click());
    await page.getByRole("button", { name: /^Craft Bronze Bar/ }).first().evaluate((e) => e.click());
    await until(() => window.__veyr.state().items.some((s) => s.startsWith("mat_bronze_bar:")));
    await tap(page, "Close");
    assert.ok((await count("mat_coal")) < ore[0] && (await count("mat_tin")) < ore[1], "the dug coal and tin went into the bronze");
    log("smelted bronze from the ore the stakes found");

    const { stakes } = await V("prospect");
    await page.waitForTimeout(4000);
    await enter("Prospector");
    const after = await V("prospect");
    assert.deepEqual([after.unlocked, after.stakes, after.readings], [true, stakes, ["ore found", "ore found", "ore found"]]);
    await V("setHour", 15.5);
    await stand(-67, 15.6, 0.1, 0.42, 9);
    await shot("5-after-reload");
  }
  assert.deepEqual(errors, []);
  log("PASS");
} catch (e) {
  await page.screenshot({ path: join(out, `${phone ? "phone-" : ""}fail.png`), timeout: 60000 }).catch(() => {});
  log("FAIL", String(e.message).slice(0, 400), JSON.stringify(await V("prospect").catch(() => null)), await V("prompt").catch(() => ""), errors.slice(0, 4));
  process.exitCode = 1;
} finally { await browser.close(); }
