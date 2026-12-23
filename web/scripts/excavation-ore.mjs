// Buried ore in the W02 starter cut, on a production preview: node scripts/excavation-ore.mjs --url http://127.0.0.1:4183/ --out <dir> [--touch]
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { arg, open } from "./lib/harness.mjs";

const out = arg("out", "excavation-ore");
const touch = process.argv.includes("--touch");
const label = touch ? "mobile" : "desktop";
mkdirSync(out, { recursive: true });
const h = await open({ url: arg("url", "http://127.0.0.1:4183/"), width: touch ? 844 : 1440, height: touch ? 390 : 900, touch, seed: 41, serviceWorkers: "block",
  query: `?bench=1&w02=1&weather=zone&tier=${arg("tier", "low")}`, storage: { "veyrmarch.view": JSON.stringify({ first: true, bob: 0 }) } });
const { V, page } = h;
const wait = (fn, a) => page.waitForFunction(fn, a, { timeout: 60000 });
const count = async (def) => (await V("state")).items.reduce((n, i) => i.startsWith(def + ":") ? n + Number(i.split(":")[1]) : n, 0);
const edits = async () => (await V("excavation")).edits;
const stand = async (x, z, yaw, pitch) => { await V("teleport", x, z, "over"); await V("face", yaw, pitch); await V("soloPlace"); };
const arm = async (def) => { await V("give", def, 1); await V("equipOwned", def); };
const use = async () => {
  if (!touch) return V("press", "interact");
  // the button is as wide as its label, so measure it once it shows the current prompt
  await wait(() => document.querySelector(".vm-prompt")?.textContent.includes(window.__veyr.prompt()));
  await h.settle(2);
  const box = await page.locator(".vm-prompt").boundingBox();
  assert.ok(box, "touch interaction control is visible");
  await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
};
const shot = async (name) => {
  await V("renderMin", 1);
  await h.settle(12);
  await page.screenshot({ path: `${out}/${label}-${name}.png`, timeout: 90000 });
  const { passes } = await V("excavation");
  await V("renderMin", 24);
  console.log(label, name, JSON.stringify(passes));
};
const dig = async (prompt, def, gain) => {
  const [cuts, before] = [(await edits()).length, await count(def)];
  await wait((p) => window.__veyr.prompt() === p, prompt).catch(async (e) => { console.error("wanted", prompt, "got", await V("prompt"), await edits()); throw e; });
  await use();
  await wait(([def, n]) => window.__veyr.state().action === "none" &&
    window.__veyr.state().items.reduce((s, i) => i.startsWith(def + ":") ? s + Number(i.split(":")[1]) : s, 0) === n, [def, before + gain]).catch(async (e) => { console.error("dug", prompt, "had", before, cuts, "now", await count(def), await edits(), (await V("state")).action, h.errors); throw e; });
  assert.equal((await edits()).length, cuts + 1);
};
const DOWN = 1.51;
try {
  await h.enter("Quarry");
  await V("god", true);
  await V("setHour", 13);
  await V("renderMin", 24);

  await stand(-71, 20.4, Math.PI * 0.94, 0.62);
  await shot("1-copper-outcrop");
  await stand(-69, 17, 0, DOWN);
  await wait(() => window.__veyr.prompt() === "Copper · Equip Stone Pick");
  await use();
  assert.equal((await edits()).length, 0, "bare hands take nothing");

  await arm("wpn_stone_pick");
  for (let i = 0; i < 3; i++) await dig("Excavate Copper", "mat_copper", 2);
  console.log("ok  a Stone Pick follows the copper down three blocks, two ore each");
  await stand(-69, 21, 0, DOWN);
  for (let i = 0; i < 3; i++) await dig("Excavate rock", "mat_stone", 1);
  await wait(() => window.__veyr.prompt() === "Coal · Equip Copper Pick");
  await use();
  await h.settle(6);
  assert.equal((await edits()).length, 6, "coal refuses the Stone Pick");
  await V("face", 0, 1.0);
  await shot("2-coal-refused");
  await V("face", 0, DOWN);
  await arm("wpn_copper_pick");
  await dig("Excavate Coal", "mat_coal", 2);
  console.log("ok  hidden coal appears under the rock, refuses a Stone Pick and yields to a Copper Pick");

  let carried = 0;
  for (const i of (await V("state")).items) if (i.startsWith("mat_")) carried += Number(i.split(":")[1]);
  await V("give", "mat_fibre", 40 - carried);
  await V("refresh");
  const had = await count("mat_coal");
  await wait(() => window.__veyr.prompt() === "Excavate Coal");
  await use();
  await wait(() => window.__veyr.excavation().edits.length === 8);
  await wait(() => /^Pick up/.test(window.__veyr.prompt() ?? ""));
  assert.equal(await count("mat_coal"), had, "a full bag takes no more");
  await V("face", 0, 1.0);
  await shot("3-full-bag-drop");
  await V("face", 0, DOWN);
  await wait(() => /^Pick up 2 × Coal/.test(window.__veyr.prompt() ?? ""));
  await use();
  await wait((n) => window.__veyr.state().items.includes("mat_coal:" + n), had + 2);
  console.log("ok  a full bag leaves the coal on the pit floor, where it can be picked up");

  const saved = await edits();
  await page.waitForTimeout(6000); // the save is written 1.5 s after the last change (solo-save.ts)
  await V("soloPlace");
  await h.settle(20);
  await h.enter("Quarry");
  assert.deepEqual(await edits(), saved);
  assert.equal(await count("mat_copper"), 6);
  assert.equal(await count("mat_coal"), had + 2);
  await stand(-71, 20.4, Math.PI * 0.94, 0.62);
  await shot("4-after-reload");
  assert.deepEqual(h.errors, []);
  console.log("ok  cuts and ore survive reload; browser errors: []");
} catch (e) {
  await page.screenshot({ path: `${out}/${label}-fail.png`, timeout: 90000 }).catch(() => {});
  throw e;
} finally {
  await h.browser.close();
}
