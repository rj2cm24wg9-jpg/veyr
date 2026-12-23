// HOME-02 in single player: a pantry shelf built by hand, filled, eaten from, and still holding its jars after a reload.
//   node scripts/homestead-pantry.mjs --url http://127.0.0.1:4184/ --out <dir> [--touch] [--tier low|high]
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { arg, open } from "./lib/harness.mjs";

const out = arg("out", "homestead-pantry"), touch = process.argv.includes("--touch"), tier = arg("tier", "low"), label = (touch ? "phone-" : "desktop-") + tier;
mkdirSync(out, { recursive: true });
const h = await open({ url: arg("url", "http://127.0.0.1:4184/"), width: touch ? 844 : 1280, height: touch ? 390 : 720, touch, quality: tier, seed: 41, serviceWorkers: "block",
  query: `?bench=1&weather=zone&tier=${tier}&fixed=1&hold=1&batchSteps=1` });
const { V, page } = h;
const NODRAW = 1e6, X = 9, Z = -47;
const step = (n) => page.evaluate((k) => window.__veyr.step(k), n);
const shot = async (name) => { await V("renderMin", 1); await step(3); await page.screenshot({ path: `${out}/${label}-${name}.png`, timeout: 90000 }); const m = (await V("benchFrame")).passes.main; await V("renderMin", NODRAW); return { calls: m.calls, tris: m.tris }; };
const until = async (fn, a, what) => { for (let n = 0; n < 200; n++) { if (await page.evaluate(fn, a)) return; await step(4); await page.waitForTimeout(20); } throw new Error(`never: ${what} (${JSON.stringify(await V("pantry"))})`); };
const use = async () => { if (touch) await page.locator(".vm-prompt").first().tap({ force: true }); else await page.keyboard.press("KeyE"); };
const press = async (text) => { const b = page.locator(".vm-pantry button").filter({ hasText: text }); await b.waitFor(); assert.ok(await b.isEnabled(), text + " can be pressed"); if (touch) await b.tap(); else await b.click(); };
const jars = async (n, what) => { await until((k) => { const p = window.__veyr.pantry(); return !p.busy && p.shelves[0]?.jars === k && p.drawn === k; }, n, `${n} jars: ${what}`); console.log(`ok  ${n} jars stand on the shelf: ${what}`); };
const view = async (x = X, z = Z) => { await V("teleport", x, z, "over"); await V("face", 0, 0.35); await V("camDistance", 5); await step(6); };
const start = async () => { await V("setHour", 15); await V("renderMin", NODRAW); };
const openShelf = async (s) => { await V("teleport", s.x + 0.3, s.z - 1.6, "over"); await V("face", 0, 0.3); await step(6); await use(); await until(() => !!document.querySelector(".vm-pantry"), null, "the panel opened"); };
try {
  page.setDefaultTimeout(30000);
  await page.addInitScript((n) => { const t = setInterval(() => { if (window.__veyr) { window.__veyr.renderMin(n); clearInterval(t); } }, 30); }, NODRAW);
  await h.enter("Pantry Check");
  page.setDefaultTimeout(90000);
  await start();
  await V("homesteadTestFund", [["mat_wood", 6], ["mat_fibre", 2], ["mat_stone", 2], ["mat_meat", 6], ["herb_marigold", 3]]);
  await view();
  const bare = await shot("1-before");
  if (touch) await page.locator(".vm-home-toggle").first().tap({ force: true }); else await page.keyboard.press("KeyB");
  await page.locator(".vm-builder").waitFor();
  await page.locator(".vm-build-picker button").filter({ hasText: /Pantry shelf$/ }).evaluate((b) => b.click());
  await page.evaluate(() => window.__veyr.step(2));
  for (let k = 0; k < 2; k++) await page.locator(".vm-build-actions button").first().evaluate((b) => b.click()); // turned to face the builder
  await until(() => document.querySelector(".vm-builder").dataset.valid === "true", null, "a place for it");
  await page.waitForTimeout(1500);
  await shot("2-placing");
  if (touch) await page.locator(".vm-build-actions button").last().tap(); else await page.keyboard.press("KeyE");
  await jars(0, "just built");
  await page.locator(".vm-builder button[aria-label='Exit build mode']").evaluate((b) => b.click());
  await view();
  const empty = await shot("3-empty");
  const shelf = (await V("pantry")).shelves[0];
  await openShelf(shelf);
  for (const n of [2, 4, 6]) { await press("Put up 2 jars"); await jars(n, "a batch put up"); }
  await shot("4-panel");
  const box = await page.locator(".vm-pantry").boundingBox(), size = page.viewportSize();
  assert.ok(box.x >= 0 && box.y >= 0 && box.x + box.width <= size.width && box.y + box.height <= size.height, "the panel fits the screen");
  assert.ok(await page.locator(".vm-pantry").evaluate((e) => e.scrollHeight <= e.clientHeight + 1 && e.scrollTop === 0), "nothing in it has to be scrolled to");
  for (const b of await page.locator(".vm-pantry button").all()) assert.ok((await b.boundingBox()).height >= 43, "every button can be hit with a thumb");
  assert.equal(await page.locator(".vm-pantry-cook button").isDisabled(), true, "nothing left to cook with");
  await V("takeBlow", 45);
  const hurt = (await V("state")).hp;
  if ((await page.locator(".vm-pantry button").filter({ hasText: "Eat a jar" }).innerText()).includes("holds 4")) throw new Error("bag full of healing items");
  await press("Eat a jar"); await jars(5, "one eaten");
  await until((was) => window.__veyr.state().hp >= was + 35, hurt, "the jar healed");
  await press("Take a jar"); await jars(4, "one taken");
  await press("Leave a jar"); await jars(5, "and put back");
  await page.locator(".vm-pantry button[aria-label='Close the pantry shelf']").evaluate((b) => b.click());
  await view();
  const stocked = await shot("5-stocked");
  await V("teleport", shelf.x + 1.1, shelf.z - 1.5, "over"); await V("face", -0.55, 0.15); await V("camDistance", 2.6); await step(6);
  await shot("6-close");
  await page.waitForTimeout(1500);
  await page.reload();
  page.setDefaultTimeout(30000);
  await h.enter("Pantry Check");
  page.setDefaultTimeout(90000);
  await start();
  await jars(5, "after a reload");
  await view();
  await shot("7-reloaded");
  console.log(label, "draws, same view: before", JSON.stringify(bare), "empty shelf", JSON.stringify(empty), "with jars", JSON.stringify(stocked));
  assert.deepEqual(h.errors, []);
} catch (e) { await shot("zz-failure").catch(() => {}); throw e; } finally { await h.browser.close(); }
