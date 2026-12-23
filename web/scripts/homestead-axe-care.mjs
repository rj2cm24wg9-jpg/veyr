// An axe dulled on real trees, sharpened at the wheel on a homestead bench built by hand, used again, and still keen after a reload.
//   node scripts/homestead-axe-care.mjs --url http://127.0.0.1:4184/ --out <dir> [--touch] [--tier low|high]
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { arg, open } from "./lib/harness.mjs";

const out = arg("out", "homestead-axe-care"), touch = process.argv.includes("--touch"), tier = arg("tier", "low"), label = (touch ? "phone-" : "desktop-") + tier;
mkdirSync(out, { recursive: true });
const h = await open({ url: arg("url", "http://127.0.0.1:4184/"), width: touch ? 844 : 1280, height: touch ? 390 : 720, touch, quality: tier, seed: 41, serviceWorkers: "block",
  query: `?bench=1&weather=zone&tier=${tier}&fixed=1&hold=1&batchSteps=1`, storage: { "veyrmarch.view": JSON.stringify({ first: true, bob: 0 }) } });
const { V, page } = h;
const NODRAW = 1e6, AXE = "wpn_stone_hatchet", X = 9, Z = -47;
const step = (n) => page.evaluate((k) => window.__veyr.step(k), n);
const shot = async (name) => { await V("renderMin", 1); await step(2); await page.screenshot({ path: `${out}/${label}-${name}.png`, timeout: 90000 }); const m = (await V("benchFrame")).passes.main; await V("renderMin", NODRAW); return { calls: m.calls, tris: m.tris }; };
const until = async (fn, a, what) => { for (let n = 0; n < 200; n++) { if (await page.evaluate(fn, a)) return; await step(4); await page.waitForTimeout(20); } throw new Error("never: " + what + " (prompt: " + await V("prompt") + ")"); };
const use = async () => { if (touch) await page.locator(".vm-prompt").first().tap({ force: true }); else await page.keyboard.press("KeyE"); };
const edge = () => V("axeEdge");
/** Starts the wheel, once anything that followed from the trees has given up. */
const begin = async () => { for (let n = 0; n < 40; n++) { await use(); await step(4); if ((await edge()).mending) return; await step(30); } throw new Error("never: the wheel turned"); };
const start = async () => { await V("soloHour", 15); await V("renderMin", NODRAW); };
/** Faces a tree that still stands and cuts it once; answers how long the stroke took. */
const trees = [];
const stand = async (x, z, ax, az, up) => { await V("teleport", x, z, "over"); await V("face", Math.atan2(ax - x, az - z), up); await step(6); };
const chop = async () => {
  for (const t of trees) {
    await stand(t.x, t.z + 1.7, t.x, t.z, 0.1);
    const p = await V("prompt");
    if (!/^Chop/.test(p)) continue;
    await use();
    let stroke = 0;
    for (let n = 0; n < 10 && !stroke; n++) { await step(1); stroke = (await edge()).stroke; }
    assert.ok(stroke, "the stroke began");
    const was = await V("carried", "mat_wood");
    await until((u) => window.__veyr.carried("mat_wood") > u, was, "the tree gave wood");
    await until(() => window.__veyr.fighter().action === "none", null, "the stroke ended");
    return { prompt: p, stroke: Math.round(stroke * 100) / 100 };
  }
  throw new Error("no tree left standing");
};
try {
  page.setDefaultTimeout(30000);
  await page.addInitScript((n) => { const t = setInterval(() => { if (window.__veyr) { window.__veyr.renderMin(n); clearInterval(t); } }, 30); }, NODRAW);
  await h.enter("Axe Check");
  page.setDefaultTimeout(90000);
  await start();
  await V("teleport", X, Z - 2.4, "over");
  await V("soloPlace");
  for (const [id, n] of [["mat_wood", 4], ["mat_copper", 1], [AXE, 1]]) await V("give", id, n);
  await V("refresh");
  await V("wear", AXE);
  trees.push(...(await V("trees")));
  assert.ok(trees.length >= 3);

  const keen = await chop();
  assert.doesNotMatch(keen.prompt, /axe/);
  assert.equal((await edge()).stage, "keen");
  // the many strokes between are skipped: the last before each change is a real one
  await V("axeEdge", 39);
  const worn = await chop();
  assert.match(worn.prompt, /worn axe/);
  assert.equal((await edge()).stage, "blunt", "the fortieth stroke blunts it");
  const t = trees[1];
  await stand(t.x, t.z + 1.7, t.x, t.z, 0.1);
  await shot("1-blunt-at-the-tree");
  const blunt = await chop();
  assert.match(blunt.prompt, /blunt axe/);
  console.log(`ok  a stroke takes ${keen.stroke}s keen, ${worn.stroke}s worn, ${blunt.stroke}s blunt`);

  await V("teleport", X, Z - 2.4, "over"); await V("face", 0, 0.5); await step(6);
  const bare = await shot("0-bare");
  if (touch) await page.locator(".vm-home-toggle").first().tap({ force: true }); else await page.keyboard.press("KeyB");
  await page.locator(".vm-builder").waitFor();
  await page.locator(".vm-build-picker button").filter({ hasText: /Workbench$/ }).evaluate((b) => b.click());
  await until(() => document.querySelector(".vm-builder").dataset.valid === "true", null, "a place for it");
  await page.waitForTimeout(1500);
  await shot("2-placing");
  if (touch) await page.locator(".vm-build-actions button").last().tap(); else await page.keyboard.press("KeyE");
  await until(() => window.__veyr.homesteadPieces().some((p) => p.kind === "bench"), null, "built");
  await page.locator(".vm-builder button[aria-label='Exit build mode']").evaluate((b) => b.click());
  await V("teleport", X, Z - 2.4, "over"); await V("face", 0, 0.5); await step(6);
  const built = await shot("3-bench");
  const w = await V("wheels");
  /** At one end of the bench, looking at it. */
  const at = async (p) => { const s = 1.25; await stand(p.x + w[0].nx * s, p.z + w[0].nz * s, p.x, p.z, 0.32); };
  await at(w[0].craft);
  await until(() => /Craft/.test(window.__veyr.prompt()), null, "the clear end still crafts");
  await at(w[0].wheel);
  await until(() => window.__veyr.prompt() === "Wheel needs 1 Flint, 1 Fibre", null, "what it needs");
  await use(); await step(10);
  assert.equal((await edge()).mending, false, "nothing starts without the flint and fibre");
  for (const [id, n] of [["mat_flint", 2], ["mat_fibre", 2]]) await V("give", id, n);
  await V("refresh");
  await until(() => window.__veyr.prompt() === "Sharpen: 1 Flint, 1 Fibre", null, "the price");
  const count = (id) => page.evaluate((d) => window.__veyr.carried(d), id);
  const had = [await count("mat_flint"), await count("mat_fibre")];
  await shot("4-price");
  assert.ok(await page.locator(".vm-prompt span").first().evaluate((e) => e.scrollWidth <= e.clientWidth + 1), "the whole price can be read");
  // walking off part way costs nothing
  await begin(); await step(20);
  assert.equal((await edge()).mending, true);
  await V("teleport", w[0].wheel.x + w[0].nx * 2.6, w[0].wheel.z + w[0].nz * 2.6, "over"); await step(6);
  assert.equal((await edge()).mending, false);
  assert.deepEqual([await count("mat_flint"), await count("mat_fibre")], had);
  assert.equal((await edge()).stage, "blunt");
  console.log("ok  the price is told, and walking off part way costs nothing");
  await at(w[0].wheel);
  await until(() => /^Sharpen:/.test(window.__veyr.prompt()), null, "the wheel again");
  await begin(); await step(46);
  assert.equal((await edge()).mending, true);
  await V("face", Math.atan2(-w[0].nx, -w[0].nz), 0.2); await step(1);
  await shot("5-sharpening");
  await until(() => window.__veyr.axeEdge().stage === "keen", null, "keen again");
  await step(12);
  await shot("6-keen");
  assert.deepEqual([await count("mat_flint"), await count("mat_fibre")], [had[0] - 1, had[1] - 1]);
  await until(() => /Craft/.test(window.__veyr.prompt()), null, "with nothing to sharpen the bench is for crafting");
  const again = await chop();
  assert.equal(again.stroke, keen.stroke);
  assert.doesNotMatch(again.prompt, /axe/);
  console.log(`ok  one flint and one fibre later a stroke takes ${again.stroke}s`);

  const used = (await edge()).used;
  await page.waitForTimeout(1500);
  await page.reload();
  page.setDefaultTimeout(30000);
  await h.enter("Axe Check");
  page.setDefaultTimeout(90000);
  await start();
  await until(() => window.__veyr.homesteadPieces().some((p) => p.kind === "bench"), null, "the bench still stands");
  const after = await edge();
  assert.equal(after.used, used); assert.equal(after.stage, "keen");
  await chop();
  assert.equal((await edge()).used, used + 1);
  console.log("ok  after a reload the bench stands and the edge is as it was left");
  console.log(label, "draws: bare", JSON.stringify(bare), "built, same view", JSON.stringify(built));
  assert.deepEqual(h.errors, []);
} catch (e) { await shot("zz-failure").catch(() => {}); throw e; } finally { await h.browser.close(); }
