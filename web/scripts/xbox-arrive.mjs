// What a player can do when a download never arrives: the page's own code and styles, a zone, a boss, every model.
// SIMULATED controller on this machine's software renderer, not a console.
//   npm run mp:build && node scripts/xbox-arrive.mjs [--out dir]
import { mkdirSync } from "node:fs";
import { arg, open, OX, tap } from "./lib/harness.mjs";
import { startStack } from "./mp/driver.mjs";

const out = arg("out", "scripts/mp/out");
mkdirSync(out, { recursive: true });
const stack = await startStack({ realmPort: 8803, webPort: 4194 });
const results = [];
const check = (name, ok, note = "") => { results.push(!!ok); console.log(`${ok ? "ok  " : "FAIL"} ${name}${note ? "  " + note : ""}`); };
const until = async (fn, ms = 60000) => { const t = Date.now(); while (Date.now() - t < ms) { const v = await fn().catch(() => null); if (v) return v; await new Promise((r) => setTimeout(r, 200)); } return null; };

async function scenario(name, fn) {
  const h = await open({ url: stack.url, storage: { "veyrmarch.platform": "xbox", "veyrmarch.realm": "local" }, serviceWorkers: "block" });
  const { page } = h;
  await page.addInitScript(() => {
    window.__veyrStallMs = 6000;
    window.__veyrBootMs = 5000;
    window.__pad = { index: 0, connected: true, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
    navigator.getGamepads = () => [window.__pad];
  });
  const press = async (b) => { for (const down of [true, false]) { await page.evaluate(([b, down]) => { window.__pad.buttons[b] = { pressed: down, value: down ? 1 : 0 }; }, [b, down]).catch(() => {}); await page.waitForTimeout(600); } };
  /** Requests that match are left hanging until `let_()`. */
  const hold = async (re) => { const held = []; let on = true; await page.route(re, (r) => (on ? void held.push(r) : r.continue())); return { held, let_: async () => { on = false; await Promise.all(held.splice(0).map((r) => r.continue().catch(() => {}))); } }; };
  const boot = () => page.evaluate(() => document.querySelector("#vm-boot")?.textContent ?? "");
  const box = () => page.evaluate(() => document.querySelector('.vm-qr[aria-label="Loading is taking too long"]')?.textContent ?? "");
  const lit = () => page.evaluate(() => document.querySelector(".vm-qr [data-pad-focus]")?.textContent.trim() ?? "");
  const restarts = async () => { await page.evaluate(() => (window.__before = true)); await press(0); return until(() => page.evaluate(() => !window.__before)); };
  const title = () => until(() => page.evaluate(() => !!document.querySelector(".vm-title")), 90000);
  try { await fn({ ...h, press, hold, boot, box, lit, restarts, title, state: () => h.V("state") }); } catch (e) {
    check(`${name}: ran to the end`, false, String(e).slice(0, 300));
    await page.screenshot({ path: `${out}/arrive-stop.png` }).catch(() => {});
  }
  await h.browser.close();
}
const MAIN = /\/assets\/index-[^/]*\.js$/, STYLES = /\/assets\/index-[^/]*\.css$/;

const scenarios = {
  boot: () => scenario("game code hangs", async (h) => {
    const code = await h.hold(MAIN);
    await h.page.goto(stack.url, { waitUntil: "commit" });
    check("game code hangs: the page itself says so", /taking too long/.test((await until(h.boot, 20000)) ?? ""));
    await h.page.screenshot({ path: `${out}/arrive-boot.png` });
    await h.press(1);
    check("game code hangs: B keeps waiting", !(await h.boot()));
    check("game code hangs: and it asks again", await until(h.boot, 20000));
    check("game code hangs: A starts again", await h.restarts());
    await until(h.boot, 20000);
    await code.let_();
    check("game code arrives late: the title comes and the box goes by itself", (await h.title()) && !(await h.boot()));
  }),
  refused: () => scenario("game code refused", async (h) => {
    await h.page.route(MAIN, (r) => r.fulfill({ status: 404, body: "" }));
    await h.page.goto(stack.url, { waitUntil: "commit" });
    check("game code refused: said at once, with no empty wait offered", await until(async () => /could not be downloaded/.test(await h.boot()) && !/Keep waiting/.test(await h.boot()), 4000));
    check("game code refused: A starts again", await h.restarts());
  }),
  styles: () => scenario("styles hang", async (h) => {
    const css = await h.hold(STYLES);
    await h.page.goto(stack.url, { waitUntil: "commit" });
    check("styles hang: said on a page that can be seen", await until(h.boot, 20000));
    await h.page.waitForTimeout(3000); // the game may start behind it by now, undressed
    check("styles hang: the box stays", await h.boot());
    await h.page.screenshot({ path: `${out}/arrive-styles.png` });
    await css.let_();
    check("styles hang: A starts again, dressed", (await h.restarts()) && (await h.title()) && !(await h.boot()));
  }),
  zone: () => scenario("zone hangs", async (h) => {
    const hunt = await h.hold(/\/assets\/hunt-[^/]*\.js$/);
    await h.enter("Ysolt");
    await h.view("kingdom", 62, 150);
    await h.V("soloPlace");
    await h.V("teleport", OX.kingdom + 62, 160, "kingdom"); // on the road's edge, as if walked
    const said = await until(h.box, 60000);
    check("zone hangs: the place can be given up", /Turn back/.test(said ?? ""), said?.slice(0, 160));
    check("zone hangs: the controller is on Turn back", await until(async () => (await h.lit()) === "Turn back", 10000), await h.lit());
    await h.page.screenshot({ path: `${out}/arrive-zone.png` });
    await h.press(0);
    await h.page.waitForTimeout(4000);
    const s = await h.state();
    check("zone hangs: A leaves the player where they were, in play", s.zone === "kingdom" && s.mode === "play" && !(await h.page.$(".vm-loading")), `${s.zone} ${s.mode}`);
    await hunt.let_();
    await until(async () => (await h.V("zoneLoads")).built.includes("hunt"), 60000);
    await h.V("teleport", OX.kingdom + 62, 160, "kingdom");
    check("zone arrives late: the same road now leads there", await until(async () => (await h.state()).zone === "hunt", 60000));
  }),
  boss: () => scenario("boss hangs", async (h) => {
    const boe = await h.hold(/\/assets\/boe-[^/]*\.js$/);
    await h.enter("Ysolt");
    await h.view("hunt", 10, 122);
    await h.V("travel", "hunt_kennel");
    check("boss hangs: the place can be given up", /Turn back/.test((await until(h.box, 60000)) ?? ""));
    await until(async () => (await h.lit()) === "Turn back", 10000);
    await h.press(0);
    check("boss hangs: its den is not left half built", !(await h.V("zoneLoads")).built.includes("kennel") && (await h.state()).zone === "hunt");
    await boe.let_();
    await until(async () => (await h.V("zoneLoads")).built.includes("kennel"), 60000);
    await h.V("travel", "hunt_kennel");
    check("boss arrives late: the den opens", await until(async () => (await h.state()).zone === "kennel", 60000));
  }),
  saved: () => scenario("saved in a zone that hangs", async (h) => {
    await h.enter("Ysolt");
    await h.view("burger", 0, 12); // a solo save may always wake here; past the shut Green Gate it would be sent home
    // the snapshot on the device, told apart by its bytes: the place counts once a newer one than this is stored
    const stored = () => h.page.evaluate(() => new Promise((ok) => { const r = indexedDB.open("veyrmarch-solo-snapshot"); r.onsuccess = () => { const db = r.result, name = db.objectStoreNames[0], q = db.transaction(name).objectStore(name).get("db"); q.onsuccess = async () => { db.close(); const h = q.result && (await crypto.subtle.digest("SHA-1", await q.result.arrayBuffer())); ok(h ? [...new Uint8Array(h)].join() : ""); }; }; }));
    await h.page.waitForTimeout(5000); // any write already on its way
    const was = await stored();
    await h.V("soloPlace");
    check("saved in a zone that hangs: the place is on the device", await until(async () => (await stored()) !== was, 60000));
    const land = await h.hold(/\/assets\/burger-[^/]*\.js$/);
    const at = await h.state();
    await h.page.goto(stack.url); await h.title();
    await tap(h.page, /^Single Player/);
    await tap(h.page, /^(Continue|Play)$/); // the character
    await until(() => h.page.evaluate(() => /Playing as/.test(document.querySelector(".vm-root").textContent)), 60000);
    await tap(h.page, /^(Continue|Play)$/); // the world
    const said = await until(h.box, 60000);
    check("saved in a zone that hangs: the world can be left", /Leave this world/.test(said ?? ""), said?.slice(0, 160));
    await until(async () => (await h.lit()) === "Leave this world", 10000);
    await h.press(0);
    check("saved in a zone that hangs: A ends it in words", await until(() => h.page.evaluate(() => /Couldn't load Burger Land/.test(document.querySelector(".vm-root")?.textContent ?? "")), 15000));
    await land.let_();
    await tap(h.page, /^(Continue|Play)$/);
    await until(async () => (await h.state()).mode === "play", 90000);
    const s = await h.state();
    check("it arrives late: the player wakes where they were saved", s.zone === "burger" && Math.hypot(s.x - at.x, s.z - at.z) < 3, `${s.zone} ${Math.round(s.x)} ${Math.round(s.z)}, was ${at.zone} ${Math.round(at.x)} ${Math.round(at.z)}`);
  }),
  models: () => scenario("no model or texture ever arrives", async (h) => {
    const art = await h.hold(/\/(models|textures)\//);
    await h.enter("Ysolt");
    check("no model or texture arrives: the world still opens", (await h.state()).mode === "play", `${art.held.length} left hanging`);
    await h.view("hunt", 10, 122);
    await h.V("travel", "hunt_kennel");
    check("no model or texture arrives: a new place still opens", await until(async () => (await h.state()).zone === "kennel", 60000));
    check("no model or texture arrives: no box over the game", !(await h.box()));
    await h.page.screenshot({ path: `${out}/arrive-models.png` });
  }),
};
const only = arg("only", "");
const queue = Object.entries(scenarios).filter(([k]) => !only || only.split(",").includes(k)).map(([, run]) => run);
// two browsers at once: the software renderer is slow, and more would starve each other
await Promise.all([0, 1].map(async () => { while (queue.length) await queue.shift()(); }));
console.log(`${results.filter(Boolean).length}/${results.length} (simulated controller, software renderer)`);
stack.stop();
process.exit(results.every(Boolean) ? 0 : 1);
