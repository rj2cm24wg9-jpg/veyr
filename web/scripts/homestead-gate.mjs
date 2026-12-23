// A gate built by hand, shut against its owner, opened, walked through, and still as it was left after a reload. On a preview:
//   node scripts/homestead-gate.mjs --url http://127.0.0.1:4184/ --out <dir> [--touch] [--tier low|high]
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { arg, open } from "./lib/harness.mjs";

const out = arg("out", "homestead-gate"), touch = process.argv.includes("--touch"), tier = arg("tier", "low"), label = (touch ? "phone-" : "desktop-") + tier;
mkdirSync(out, { recursive: true });
const h = await open({ url: arg("url", "http://127.0.0.1:4184/"), width: touch ? 844 : 1280, height: touch ? 390 : 720, touch, quality: tier, seed: 41, serviceWorkers: "block",
  query: `?bench=1&weather=zone&tier=${tier}&fixed=1&hold=1&batchSteps=1`, storage: { "veyrmarch.view": JSON.stringify({ first: true, bob: 0 }) } });
const { V, page } = h;
const NODRAW = 1e6;
const step = (n) => page.evaluate((k) => window.__veyr.step(k), n);
const shot = async (name) => { await V("renderMin", 1); await step(2); await page.screenshot({ path: `${out}/${label}-${name}.png`, timeout: 90000 }); const m = (await V("benchFrame")).passes.main; await V("renderMin", NODRAW); return m; };
const until = async (fn, a, what) => { for (let n = 0; n < 200; n++) { if (await page.evaluate(fn, a)) return; await step(4); await page.waitForTimeout(20); } throw new Error("never: " + what); };
const press = async (sel, code) => { if (touch) await page.locator(sel).first().tap({ force: true }); else await page.keyboard.press(code); };
const X = 9, Z = -49;
const gate = async () => (await V("homesteadPieces")).find((p) => p.kind === "gate");
/** Walks forward for two seconds of game time and says how far along z it came. */
const walk = async (z, yaw) => { await V("teleport", X, z, "over"); await V("face", yaw, 0.1); await step(4); await page.keyboard.down("KeyW"); await step(120); await page.keyboard.up("KeyW"); return (await V("fighter")).z; };
const use = async (prompt) => { await until((w) => (window.__veyr.prompt() ?? "") === w, prompt, prompt); await press(".vm-prompt", "KeyE"); };
try {
  page.setDefaultTimeout(30000);
  await page.addInitScript((n) => { const t = setInterval(() => { if (window.__veyr) { window.__veyr.renderMin(n); clearInterval(t); } }, 30); }, NODRAW);
  await h.enter("Gate Check");
  page.setDefaultTimeout(90000);
  await V("soloHour", 16.5);
  await V("teleport", X, Z - 3, "over");
  await V("soloPlace");
  for (const [id, n] of [["mat_wood", 32], ["mat_iron", 1]]) await V("give", id, n);
  await V("refresh");
  await V("face", 0, 0.5);
  await press(".vm-home-toggle", "KeyB");
  await page.locator(".vm-builder").waitFor();
  await page.locator(".vm-build-picker button").filter({ hasText: /^Gate$/ }).evaluate((b) => b.click());
  await until(() => document.querySelector(".vm-builder").dataset.valid === "true", null, "a place for it");
  await shot("1-placing");
  if (touch) await page.locator(".vm-build-actions button").last().tap(); else await page.keyboard.press("KeyE");
  await until(() => window.__veyr.homesteadPieces().some((p) => p.kind === "gate"), null, "built");
  await page.locator(".vm-builder button[aria-label='Exit build mode']").evaluate((b) => b.click());
  const g = await gate();
  assert.ok(Math.abs(g.x - X) < 1.1 && !g.open);
  const stopped = await walk(g.z - 2.2, 0);
  assert.ok(stopped < g.z - 0.4, `a shut gate stops its owner (${stopped})`);
  console.log("ok  built by hand, and shut it stops you", stopped.toFixed(2), "of", g.z);
  await V("teleport", X, g.z - 2.2, "over"); await V("face", 0, 0.1); await step(6);
  const shutCounts = await shot("2-shut");
  await use("Open the gate");
  await until(() => window.__veyr.homesteadPieces().some((p) => p.open), null, "opened");
  await step(10);
  await shot("3-swinging");
  await step(40);
  await V("teleport", X, g.z - 2.2, "over"); await V("face", 0, 0.1); await step(6);
  const openCounts = await shot("4-open");
  const past = await walk(g.z - 2.2, 0);
  assert.ok(past > g.z + 1, `open, it lets you through (${past})`);
  await V("teleport", X, g.z, "over"); await V("face", 0, 0.1); await step(4);
  await use("Shut the gate");
  await until(() => /Step out of the gateway/.test(document.body.innerText), null, "will not shut on you");
  assert.equal((await gate()).open, true);
  console.log("ok  E opens it, you walk through, and it will not shut on you");
  await V("homesteadReload");
  assert.equal((await gate()).open, true, "left open, it is open after a reload");
  await V("teleport", X, g.z + 1.8, "over"); await V("face", Math.PI, 0.1); await step(4);
  await use("Shut the gate");
  await until(() => !window.__veyr.homesteadPieces().some((p) => p.open), null, "shut");
  await step(40);
  assert.ok(await walk(g.z + 2.2, Math.PI) > g.z + 0.4, "shut from inside it stops you again");
  await V("homesteadReload");
  assert.equal((await gate()).open, undefined);
  await V("teleport", X, g.z + 2.6, "over"); await V("face", Math.PI, 0.1); await step(6);
  await shot("5-from-inside");
  console.log("ok  shut again from inside, and kept that way");
  // the same view with nothing built (a test build can clear the plot; a production one leaves it as it is)
  await V("homesteadReload", []);
  if (!(await gate())) { await V("teleport", X, g.z - 2.2, "over"); await V("face", 0, 0.1); await step(6); console.log(label, "draws without it", JSON.stringify(await shot("6-without"))); }
  console.log(label, "draws shut", JSON.stringify(shutCounts), "open", JSON.stringify(openCounts));
  assert.deepEqual(h.errors, []);
} catch (e) { await shot("zz-failure").catch(() => {}); throw e; } finally { await h.browser.close(); }
