// A loading screen that never ends must not be the end: the realm is made silent, and the player (SIMULATED
// controller, not a real console) is told where it stopped and can go on: the realm or save that never answers, a game
// file that never arrives, a store or database that stops answering, and no WebGL at all.
//   npm run mp:build && node scripts/xbox-stall.mjs [--out dir]
import { mkdirSync } from "node:fs";
import { arg, open, tap } from "./lib/harness.mjs";
import { startStack } from "./mp/driver.mjs";

const out = arg("out", "scripts/mp/out");
mkdirSync(out, { recursive: true });
const stack = await startStack({ realmPort: 8801, webPort: 4188 });
const results = [];
const check = (name, ok, note = "") => { results.push(!!ok); console.log(`${ok ? "ok  " : "FAIL"} ${name}${note ? "  " + note : ""}`); };
const until = async (fn, ms = 60000) => { const t = Date.now(); while (Date.now() - t < ms) { const v = await fn().catch(() => null); if (v) return v; await new Promise((r) => setTimeout(r, 200)); } return null; };

const tv = await open({ url: stack.url, storage: { "veyrmarch.platform": "xbox", "veyrmarch.realm": "local" } });
try {
  await tv.page.addInitScript(() => {
    window.__veyrStallMs = 6000;
    window.__veyrXbox = { shell: "0.1.6.0", model: "Xbox Series X (simulated)" };
    window.__pad = { index: 0, connected: true, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
    navigator.getGamepads = () => [window.__pad];
    // the save's tab lock is never answered: Single Player waits for ever
    Object.defineProperty(navigator, "locks", { value: { request: () => new Promise(() => {}) } });
  });
  await tv.page.goto(stack.url); await tv.page.waitForSelector(".vm-title");
  await tap(tv.page, /^Single Player/);
  check("single player is left waiting", await until(async () => !!(await tv.page.$(".vm-wait"))));
  const box = () => tv.page.evaluate(() => document.querySelector('.vm-qr[aria-label="Loading is taking too long"]')?.textContent ?? "");
  const said = await until(box, 30000);
  check("after a while it says so, and where", /Opening your worlds.*frames\/s.*shell 0\.1\.6\.0/.test(said ?? ""), said?.slice(-160));
  await tv.page.screenshot({ path: `${out}/stall.png` });
  const press = async (b) => { for (const down of [true, false]) { await tv.page.evaluate(([b, down]) => { window.__pad.buttons[b] = { pressed: down, value: down ? 1 : 0 }; }, [b, down]); await tv.page.waitForTimeout(600); } };
  await press(1);
  check("B keeps waiting, on the same screen", !(await box()) && !!(await tv.page.$(".vm-wait")));
  check("and it asks again later", await until(box, 30000));
  await tv.page.evaluate(() => (window.__before = true));
  await press(0).catch(() => {}); // the page reloads under the button
  check("A starts the game again", await until(() => tv.page.evaluate(() => !window.__before && !!document.querySelector(".vm-title"))));
} catch (e) { check("ran to the end", false, String(e).slice(0, 300)); await tv.page.screenshot({ path: `${out}/stall-stop.png` }).catch(() => {}); }
await tv.browser.close();

/** A fresh console with a SIMULATED controller, on this machine's software renderer. `rig` breaks something in it. */
async function console_(rig) {
  const h = await open({ url: stack.url, storage: { "veyrmarch.platform": "xbox", "veyrmarch.realm": "local" }, serviceWorkers: "block" });
  await h.page.addInitScript(() => {
    window.__veyrStallMs = 6000;
    window.__pad = { index: 0, connected: true, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
    navigator.getGamepads = () => [window.__pad];
  });
  if (rig) await h.page.addInitScript(rig);
  const press = async (b) => { for (const down of [true, false]) { await h.page.evaluate(([b, down]) => { window.__pad.buttons[b] = { pressed: down, value: down ? 1 : 0 }; }, [b, down]).catch(() => {}); await h.page.waitForTimeout(600); } };
  const says = () => h.page.evaluate(() => document.querySelector('.vm-qr[aria-label="Loading is taking too long"]')?.textContent ?? "");
  const restarts = async () => { await h.page.evaluate(() => (window.__before = true)); await press(0); return until(() => h.page.evaluate(() => !window.__before)); };
  return { ...h, press, says, restarts };
}
const scenario = async (name, rig, fn) => {
  const h = await console_(rig);
  try { await fn(h); } catch (e) { check(`${name}: ran to the end`, false, String(e).slice(0, 300)); }
  await h.browser.close();
};

await scenario("game file never arrives", null, async (h) => {
  await h.page.route(/\/assets\/Game-[^/]*\.js$/, () => {});
  await h.page.goto(stack.url, { waitUntil: "commit" });
  const said = await until(h.says, 40000);
  check("game file never arrives: it says so before there is any game", /Loading Hearthfen/.test(said ?? ""), said?.slice(0, 200));
  check("game file never arrives: A starts again", await h.restarts());
});

await scenario("save write never finishes", null, async (h) => {
  await h.page.goto(stack.url); await h.page.waitForSelector(".vm-title");
  await tap(h.page, /^Single Player/);
  await until(() => h.page.evaluate(() => [...document.querySelectorAll("button")].some((b) => /New Character/.test(b.textContent))), 120000);
  await tap(h.page, /New Character/);
  await h.page.fill(".vm-creator input", "Ysolt");
  // from here the device's store never answers
  await h.page.evaluate(() => (indexedDB.open = () => ({})));
  await tap(h.page, /^(Create|Wake in Hearthfen)$/);
  const said = await until(h.says, 60000);
  check("save write never finishes: making a character is not an endless wait", /Making your character/.test(said ?? ""), said?.slice(0, 200));
  check("save write never finishes: A starts again", await h.restarts());
});

await scenario("no WebGL", () => {
  const real = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (kind, ...rest) { return /webgl/.test(kind) ? null : real.call(this, kind, ...rest); };
}, async (h) => {
  await h.page.goto(stack.url);
  check("no WebGL: says so", await until(() => h.page.evaluate(() => /could not start WebGL/.test(document.querySelector(".vm-error")?.textContent ?? "")), 30000));
  await h.page.screenshot({ path: `${out}/no-webgl.png` });
  check("no WebGL: A starts again", await h.restarts());
});
/** The device with a save on it: one character, `name`, in Single Player. */
async function withSave(h, name) {
  await h.page.goto(stack.url); await h.page.waitForSelector(".vm-title");
  await tap(h.page, /^Single Player/);
  await until(() => h.page.evaluate(() => [...document.querySelectorAll("button")].some((b) => /New Character/.test(b.textContent))), 120000);
  await tap(h.page, /New Character/);
  await h.page.fill(".vm-creator input", name);
  await tap(h.page, /^(Create|Wake in Hearthfen)$/);
  if (!(await until(() => h.page.evaluate((n) => [...document.querySelectorAll(".vm-card b")].some((b) => b.textContent === n), name), 120000))) throw new Error("the character was not made");
}
const text = (h, sel) => h.page.evaluate((s) => document.querySelector(s)?.textContent ?? "", sel);

await scenario("store stops answering", () => {
  window.__veyrStallMs = 600_000;
  if (!sessionStorage.getItem("mute")) return;
  window.__veyrStoreMs = 4000;
  const real = indexedDB.open.bind(indexedDB);
  indexedDB.open = (name, v) => (window.__heard || name !== "veyrmarch-solo-snapshot" ? real(name, v) : {});
}, async (h) => {
  await withSave(h, "Ysolt");
  await h.page.evaluate(() => sessionStorage.setItem("mute", "1"));
  await h.page.reload(); await h.page.waitForSelector(".vm-title");
  await tap(h.page, /^Single Player/);
  const said = await until(async () => /did not answer/.test(await text(h, ".vm-root")) && (await text(h, ".vm-panel-screen")), 60000);
  check("store stops answering: it ends in words, not a wait", said, said?.slice(0, 200));
  check("store stops answering: no empty character list is shown in its place", !/No characters yet/.test(said ?? ""));
  await h.page.screenshot({ path: `${out}/store-silent.png` });
  await h.page.evaluate(() => (window.__heard = true));
  await h.page.waitForTimeout(1500);
  const lit = () => h.page.evaluate(() => [...document.querySelectorAll("button")].filter((b) => [...b.attributes].some((a) => /^data-pad(?!-first)/.test(a.name))).map((b) => b.textContent.trim()).join());
  check("store answers again: the controller is on Try again, not the ✕", await until(async () => (await lit()) === "Try again", 20000), await lit());
  await h.press(0);
  check("store answers again: A on Try again brings back the same character", await until(async () => /Ysolt/.test(await text(h, ".vm-cards")), 120000));
});

await scenario("database stops answering", () => {
  window.__veyrStallMs = 600_000;
  const real = Worker.prototype.postMessage;
  Worker.prototype.postMessage = function (m, ...rest) { if (window.__mute && m?.op === "query") return; return real.call(this, m, ...rest); };
}, async (h) => {
  await withSave(h, "Ysolt");
  await tap(h.page, /New Character/);
  await h.page.fill(".vm-creator input", "Brannoc");
  await h.page.evaluate(() => (window.__mute = true));
  await tap(h.page, /^(Create|Wake in Hearthfen)$/);
  const said = await until(async () => /did not answer/.test(await text(h, ".vm-creator .vm-err")) && (await text(h, ".vm-creator .vm-err")), 90000);
  check("database stops answering: making a character ends in words", said, said);
  await h.press(1);
  check("database stops answering: B leaves the creator", await until(() => h.page.evaluate(() => !document.querySelector(".vm-creator input")), 30000));
});
console.log(`${results.filter(Boolean).length}/${results.length} (simulated controller, local realm)`);
stack.stop();
process.exit(results.every(Boolean) ? 0 : 1);
