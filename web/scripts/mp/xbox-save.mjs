// The single player save on a console: sent from a phone with a code (no files), then damaged and cleared on purpose.
// SIMULATED controller and phone, local realm as the relay: not a real console and not a real phone.
//   npm run mp:build && node scripts/mp/xbox-save.mjs [--out dir]
import { mkdirSync } from "node:fs";
import { arg, open, tap } from "../lib/harness.mjs";
import { startStack } from "./driver.mjs";

const out = arg("out", "scripts/mp/out");
mkdirSync(out, { recursive: true });
const stack = await startStack({ realmPort: 8799, webPort: 4186 });
const results = [];
const check = (name, ok, note = "") => { results.push(!!ok); console.log(`${ok ? "ok  " : "FAIL"} ${name}${note ? "  " + note : ""}`); };
const until = async (fn, ms = 90000) => { const t = Date.now(); while (Date.now() - t < ms) { const v = await fn().catch(() => null); if (v) return v; await new Promise((r) => setTimeout(r, 200)); } return null; };
const light = (page, pad) => page.addInitScript((pad) => {
  // the local realm carries the two devices' messages
  localStorage.setItem("veyrmarch.realm", "local");
  for (const f of ["drawElements", "drawArrays", "drawElementsInstanced", "drawArraysInstanced"]) WebGL2RenderingContext.prototype[f] = () => {};
  if (!pad) return;
  window.__pad = { index: 0, connected: true, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
  navigator.getGamepads = () => [window.__pad];
}, pad);
const text = (p, s) => p.evaluate((s) => document.querySelector(s)?.textContent ?? "", s);
const single = async (p) => { await p.reload(); await p.waitForSelector(".vm-title"); await tap(p, /^Single Player/); await until(() => p.$(".vm-select")); };
const make = async (p, name) => {
  await tap(p, /^New Character$/);
  await p.waitForSelector(".vm-creator:not(.vm-select) input");
  await p.fill(".vm-creator:not(.vm-select) input", name);
  await tap(p, /^Create$/);
  return until(async () => new RegExp(name).test(await text(p, ".vm-select-cards")));
};
/** Overwrites snapshots in the browser's own database, or removes them: run from the title screen, before the save opens. */
const harm = async (p, keys, value) => {
  await p.reload(); await p.waitForSelector(".vm-title");
  await p.evaluate(([keys, value]) => new Promise((ok, no) => {
    const open = indexedDB.open("veyrmarch-solo-snapshot", 1);
    open.onsuccess = () => {
      const tx = open.result.transaction("s", "readwrite");
      for (const k of keys) value === null ? tx.objectStore("s").delete(k) : tx.objectStore("s").put(new Blob([value]), k);
      tx.oncomplete = () => { open.result.close(); ok(); };
      tx.onerror = () => no(tx.error);
    };
  }), [keys, value]);
};

const tv = await open({ url: stack.url, storage: { "veyrmarch.platform": "xbox" } });
const phone = await open({ url: stack.url, width: 844, height: 390, touch: true, storage: { "veyrmarch.platform": "mobile" } });
try {
  await Promise.all([light(tv.page, true), light(phone.page, false)]);
  await phone.page.goto(stack.url); await single(phone.page);
  check("the phone makes a single player character", await make(phone.page, "Bram"));
  await tv.page.goto(stack.url); await single(tv.page);
  check("the television has its own", await make(tv.page, "Wren"));
  check("and is asked to keep a copy of it", await until(async () => /no copy of this save/.test(await text(tv.page, ".vm-select-panel")), 5000));

  await tap(tv.page, /^Get a save$/);
  await tap(tv.page, /^Replace with another device's save$/);
  await tv.page.evaluate(() => dispatchEvent(new KeyboardEvent("keydown", { code: "Escape", bubbles: true })));
  await tv.page.waitForTimeout(800);
  check("B closes the dialog and stays on the character screen", !(await tv.page.$(".vm-qr")) && !!(await tv.page.$(".vm-select-cards")));
  await tap(tv.page, /^Get a save$/);
  await tap(tv.page, /^Replace with another device's save$/);
  const code = await until(() => text(tv.page, ".vm-link-code"));
  check("the television shows a code", /^[A-Z2-9]{4}-[A-Z2-9]{4}$/.test(code ?? ""), code);
  await phone.page.fill('input[aria-label="Code for sending your save"]', code);
  await tap(phone.page, /^Send my save there$/);
  const a = await until(() => text(tv.page, ".vm-qr .vm-link-digits"));
  const b = await until(() => text(phone.page, ".vm-qr .vm-link-digits"));
  check("both show the same digits", !!a && a === b, `${a} ${b}`);
  const t0 = Date.now();
  await tap(phone.page, /^The digits match: send$/);
  check("the save arrives", await until(async () => /Restart to play it/.test(await text(tv.page, ".vm-qr")), 170000), `${((Date.now() - t0) / 1000).toFixed(0)} s`);
  check("and the phone is told", await until(async () => /has a copy of your save/.test(await text(phone.page, ".vm-qr"))));
  await tv.page.screenshot({ path: `${out}/save-arrived.png` });
  // Escape as the pad's B sends it: neither this dialog nor the screen under it may close
  await tv.page.evaluate(() => dispatchEvent(new KeyboardEvent("keydown", { code: "Escape", bubbles: true })));
  await tv.page.waitForTimeout(800);
  check("the only way on is to restart", (await tv.page.evaluate(() => [...document.querySelectorAll(".vm-qr button")].map((b) => b.textContent).join())) === "Restart now");
  await phone.page.screenshot({ path: `${out}/save-phone.png` });
  await tap(phone.page, /^Close$/);
  await phone.page.screenshot({ path: `${out}/save-phone-list.png` });
  await tap(tv.page, /^Restart now$/);
  await tv.page.waitForSelector(".vm-title"); await single(tv.page);
  check("the television now has the phone's character", await until(async () => { const t = await text(tv.page, ".vm-select-cards"); return /Bram/.test(t) && !/Wren/.test(t); }));
  await tv.page.screenshot({ path: `${out}/save-tv.png` });

  await single(tv.page); // a second good opening: the fallback copy is now this save
  await harm(tv.page, ["db"], "not a save"); await single(tv.page);
  check("a damaged save gives way to the one before, and says so", await until(async () => /Bram/.test(await text(tv.page, ".vm-select-cards")) && /could not be opened, so this is the one before/.test(await text(tv.page, ".vm-select-panel"))));
  await tv.page.screenshot({ path: `${out}/save-recovered.png` });
  await tv.page.waitForTimeout(2500);
  await harm(tv.page, ["db", "prev"], "not a save"); await single(tv.page);
  check("with nothing readable it says so and writes nothing", await until(async () => /could not be read/.test(await text(tv.page, ".vm-select-panel"))));
  await tv.page.screenshot({ path: `${out}/save-unreadable.png` });
  await tap(tv.page, /^Start a new save$/);
  await tap(tv.page, /^Really start a new save$/);
  await tv.page.waitForSelector(".vm-title"); await single(tv.page);
  check("a new save can be started", await until(async () => !/could not be read/.test(await text(tv.page, ".vm-select-panel")) && !!(await tv.page.$(".vm-select-cards"))));
  await tv.page.waitForTimeout(2500);
  await harm(tv.page, ["db", "prev"], null); await single(tv.page);
  check("a cleared save is reported", await until(async () => /the browser has cleared it/.test(await text(tv.page, ".vm-select-panel"))));
} catch (e) { check("ran to the end", false, String(e).slice(0, 300)); await tv.page.screenshot({ path: `${out}/tv-stop.png` }).catch(() => {}); await phone.page.screenshot({ path: `${out}/phone-stop.png` }).catch(() => {}); }
console.log(`${results.filter(Boolean).length}/${results.length} (simulated controller and phone, local realm)`);
for (const h of [tv, phone]) await h.browser.close();
stack.stop();
process.exit(results.every(Boolean) ? 0 : 1);
