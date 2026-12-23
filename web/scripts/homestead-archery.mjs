// An archery target built by hand and shot at: too near, low from afar, held over for gold, a whole end, and the best kept after a reload.
//   node scripts/homestead-archery.mjs --url http://127.0.0.1:4184/ --out <dir> [--touch] [--tier low|high]
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { arg, open } from "./lib/harness.mjs";

const out = arg("out", "homestead-archery"), touch = process.argv.includes("--touch"), tier = arg("tier", "low"), label = (touch ? "phone-" : "desktop-") + tier;
mkdirSync(out, { recursive: true });
const h = await open({ url: arg("url", "http://127.0.0.1:4184/"), width: touch ? 844 : 1280, height: touch ? 390 : 720, touch, quality: tier, seed: 41, serviceWorkers: "block",
  query: `?bench=1&weather=zone&tier=${tier}&fixed=1&hold=1&batchSteps=1`, storage: { "veyrmarch.view": JSON.stringify({ first: true, bob: 0 }) } });
const { V, page } = h;
const NODRAW = 1e6;
const step = (n) => page.evaluate((k) => window.__veyr.step(k), n);
const shot = async (name) => { await V("renderMin", 1); await step(2); await page.screenshot({ path: `${out}/${label}-${name}.png`, timeout: 90000 }); const m = (await V("benchFrame")).passes.main; await V("renderMin", NODRAW); return { calls: m.calls, tris: m.tris }; };
const until = async (fn, a, what) => { for (let n = 0; n < 200; n++) { if (await page.evaluate(fn, a)) return; await step(4); await page.waitForTimeout(20); } throw new Error("never: " + what); };
const press = async (sel, code) => { if (touch) await page.locator(sel).first().tap({ force: true }); else await page.keyboard.press(code); };
const X = 9, Z = -47;
const target = async () => (await V("targets"))[0];
/** Stands `d` from the face and looks at a point `up` above its middle (and `aside` of it). */
const stand = async (d, up = 0, aside = 0) => {
  const t = await target(), nx = Math.sin(t.yaw), nz = Math.cos(t.yaw);
  const x = t.x + nx * (d + 0.4), z = t.z + nz * (d + 0.4);
  await V("teleport", x, z, "over"); await step(6);
  const eye = (await target()).eye;
  await V("face", Math.atan2(-nx * d + nz * aside, -nz * d - nx * aside), Math.atan2(eye - 1.32 - up, d));
  await step(2);
};
const loose = async () => {
  await until(() => window.__veyr.fighter().action === "none" && window.__veyr.fighter().stam > 25, null, "ready");
  await press(".vm-attack", "KeyJ");
  await step(70);
};
const drop = (d) => 4.9 * (d / 36) ** 2;
const start = async () => { await V("soloHour", 16); await V("renderMin", NODRAW); };
try {
  page.setDefaultTimeout(30000);
  await page.addInitScript((n) => { const t = setInterval(() => { if (window.__veyr) { window.__veyr.renderMin(n); clearInterval(t); } }, 30); }, NODRAW);
  await h.enter("Archery Check");
  page.setDefaultTimeout(90000);
  await start();
  await V("teleport", X, Z - 3, "over");
  await V("soloPlace");
  for (const [id, n] of [["mat_wood", 6], ["mat_fibre", 8], ["wpn_hunting_bow", 1]]) await V("give", id, n);
  await V("refresh");
  await V("wear", "wpn_hunting_bow");
  await until(() => window.__veyr.fighter().weapon === "wpn_hunting_bow", null, "bow in hand");
  await V("face", 0, 0.5);
  await step(4);
  const bare = await shot("0-bare");
  await press(".vm-home-toggle", "KeyB");
  await page.locator(".vm-builder").waitFor();
  await page.locator(".vm-build-picker button").filter({ hasText: /^Archery target$/ }).evaluate((b) => b.click());
  await until(() => document.querySelector(".vm-builder").dataset.valid === "true", null, "a place for it");
  await page.waitForTimeout(1500);
  await shot("1-placing");
  if (touch) await page.locator(".vm-build-actions button").last().tap(); else await page.keyboard.press("KeyE");
  await until(() => window.__veyr.targets().length === 1, null, "built");
  await page.locator(".vm-builder button[aria-label='Exit build mode']").evaluate((b) => b.click());
  const t0 = await target();
  assert.ok(Math.abs(Math.cos(t0.yaw) + 1) < 0.01, "it faces whoever builds it");
  await V("teleport", X, Z - 3, "over"); await V("face", 0, 0.5); await step(6);
  const built = await shot("2-built");
  console.log("ok  built by hand, facing its builder");

  await stand(3);
  await loose();
  let t = await target();
  assert.equal(t.stuck, 1); assert.equal(t.shots.length, 0);
  console.log("ok  from three paces an arrow sticks and does not count");
  await stand(1.6);
  await until(() => window.__veyr.prompt() === "Pull the arrows", null, "pull prompt");
  await press(".vm-prompt", "KeyE");
  await until(() => window.__veyr.targets()[0].stuck === 0, null, "pulled");

  await stand(12);
  await loose();
  t = await target();
  await shot("3-low");
  assert.equal(t.shots.length, 1); assert.ok(t.shots[0] <= 2, "aimed level from twelve metres it falls short of the gold");
  const level = t.shots[0];
  await stand(12, drop(12));
  await until(() => window.__veyr.fighter().action === "none", null, "ready");
  await press(".vm-attack", "KeyJ");
  let flying = false;
  for (let n = 0; n < 60 && !flying; n++) { await step(1); const q = await target(); flying = q.shots.length === 2 && q.stuck < 2; }
  assert.ok(flying); await step(5);
  await shot("4-in-flight");
  await step(24);
  await shot("5-gold");
  await step(40);
  t = await target();
  assert.ok(t.shots[1] >= 8, "held over by what it falls, it comes up to the middle: " + t.shots);
  console.log("ok  twelve metres: aimed level it scored", level, "and held over", t.shots[1]);
  await stand(8, drop(8), 0.75);
  await loose();
  assert.equal((await target()).shots[2], 0, "wide is a miss, and counts");
  for (let n = 0; n < 3; n++) { await stand(8, drop(8)); if (n === 2) { await until(() => window.__veyr.fighter().action === "none", null, "ready"); await press(".vm-attack", "KeyJ"); await step(50); await shot("6-end"); await step(30); } else await loose(); }
  t = await target();
  assert.equal(t.shots.length, 6); assert.equal(t.total, t.shots.reduce((a, b) => a + b, 0));
  assert.equal(t.best.best, t.total); assert.equal(t.stuck, t.shots.filter(Boolean).length);
  console.log("ok  an end of six:", t.shots.join(" "), "=", t.total, "best", JSON.stringify(t.best));
  await stand(1.9, 0);
  await until((n) => window.__veyr.prompt() === `Pull the arrows · ${n} of 60`, t.total, "the end told at the target");
  const full = await shot("7-arrows-standing");
  await press(".vm-eye", "KeyV");
  await stand(6.5);
  await V("face", Math.atan2(t0.x - (await V("fighter")).x, t0.z - (await V("fighter")).z), 0.2);
  await step(30);
  await press(".vm-attack", "KeyJ");
  await step(26);
  const third = await target();
  assert.equal(third.shots.length, 1, "a seventh arrow starts a new end"); assert.ok(third.shots[0] >= 5);
  await shot("8-over-the-shoulder");
  console.log("ok  over the shoulder it scored", third.shots[0], "and began a new end");

  await page.waitForTimeout(1500);
  await page.reload();
  page.setDefaultTimeout(30000);
  await h.enter("Archery Check");
  page.setDefaultTimeout(90000);
  await start();
  await until(() => window.__veyr.targets().length === 1, null, "it still stands");
  const again = await target();
  assert.deepEqual(again.best, t.best); assert.equal(again.stuck, 0);
  await stand(1.9);
  await until((n) => window.__veyr.prompt() === `Archery target · best end ${n}`, t.total, "the best told after a reload");
  console.log("ok  after a reload it stands and remembers the best end");
  console.log(label, "draws: bare", JSON.stringify(bare), "built, same view", JSON.stringify(built), "close, arrows standing", JSON.stringify(full));
  assert.deepEqual(h.errors, []);
} catch (e) { await shot("zz-failure").catch(() => {}); throw e; } finally { await h.browser.close(); }
