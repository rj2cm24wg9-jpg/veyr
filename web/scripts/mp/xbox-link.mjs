// A character made on a phone, fetched on the television with a code, on the local realm. SIMULATED controller and
// phone: not a real console and not a real phone.  npm run mp:build && node scripts/mp/xbox-link.mjs [--out dir]
import { mkdirSync } from "node:fs";
import { arg, open, tap } from "../lib/harness.mjs";
import { startStack } from "./driver.mjs";

const out = arg("out", "scripts/mp/out");
mkdirSync(out, { recursive: true });
const stack = await startStack({ realmPort: 8798, webPort: 4185 });
const results = [];
const check = (name, ok, note = "") => { results.push(!!ok); console.log(`${ok ? "ok  " : "FAIL"} ${name}${note ? "  " + note : ""}`); };
const until = async (fn, ms = 30000) => { const t = Date.now(); while (Date.now() - t < ms) { const v = await fn().catch(() => null); if (v) return v; await new Promise((r) => setTimeout(r, 150)); } return null; };
const light = (page, pad) => page.addInitScript((pad) => {
  localStorage.removeItem("veyrmarch.realm");
  for (const f of ["drawElements", "drawArrays", "drawElementsInstanced", "drawArraysInstanced"]) WebGL2RenderingContext.prototype[f] = () => {};
  if (!pad) return;
  window.__pad = { index: 0, connected: true, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
  navigator.getGamepads = () => [window.__pad];
}, pad);
const text = (p, s) => p.evaluate((s) => document.querySelector(s)?.textContent ?? "", s);

const tv = await open({ url: stack.url, storage: { "veyrmarch.platform": "xbox" } });
const phone = await open({ url: stack.url, width: 844, height: 390, touch: true, storage: { "veyrmarch.platform": "mobile" } });
try {
  await Promise.all([light(tv.page, true), light(phone.page, false)]);
  // the phone's player, with a character
  await phone.page.goto(stack.url);
  await phone.page.waitForSelector(".vm-title");
  await tap(phone.page, /^Play/);
  const who = await until(() => phone.page.evaluate(() => { const k = JSON.parse(localStorage.getItem("veyrmarch.player") ?? "null"); return k && { p_player: k.id, p_secret: k.secret }; }));
  await stack.rpc("vm_create_character", { ...who, p_name: "Bram", p_look: { body: 1, skin: 1, hair: 0, hairColor: 1, coat: 0, beard: 0 } });
  await phone.page.reload(); await phone.page.waitForSelector(".vm-title"); await tap(phone.page, /^Settings/);

  await tv.page.goto(stack.url);
  await tv.page.waitForSelector(".vm-title"); await tap(tv.page, /^Settings/);
  await tap(tv.page, /^Get my characters here$/);
  const code = await until(() => text(tv.page, ".vm-link-code"));
  check("the television shows a code", /^[A-Z2-9]{4}-[A-Z2-9]{4}$/.test(code ?? ""), code);
  await phone.page.fill('input[aria-label="Code from the other device"]', code.toLowerCase());
  await tap(phone.page, /^Send my characters there$/);
  const a = await until(() => text(tv.page, ".vm-qr .vm-link-digits"));
  const b = await until(() => text(phone.page, ".vm-qr .vm-link-digits"));
  check("both show the same digits", !!a && a === b, `${a} ${b}`);
  await tv.page.screenshot({ path: `${out}/link-tv.png` });
  await phone.page.screenshot({ path: `${out}/link-phone.png` });
  check("nothing has changed on the television yet", !(await tv.page.evaluate(() => localStorage.getItem("veyrmarch.player"))));
  await tap(phone.page, /^The digits match: send$/);
  check("the television says it is done", await until(async () => /now has your characters/.test(await text(tv.page, ".vm-qr"))));
  check("and so does the phone", await until(async () => /now has your characters/.test(await text(phone.page, ".vm-qr"))));
  // B on the controller closes the box and leaves Settings open
  const btn = async (b) => { for (const down of [true, false]) { await tv.page.evaluate(([b, down]) => { window.__pad.buttons[b] = { pressed: down, value: down ? 1 : 0 }; }, [b, down]); await tv.page.waitForTimeout(150); } };
  await btn(1);
  check("B closes it, Settings stays", await until(() => tv.page.evaluate(() => !document.querySelector(".vm-qr") && !!document.querySelector(".vm-settings"))));
  // the session comes back after the console throws the page away
  await tv.page.reload(); await tv.page.waitForSelector(".vm-title");
  await tap(tv.page, /^Play/);
  check("after a reload the television lists the phone's character", await until(async () => /Bram/.test(await text(tv.page, ".vm-select-cards"))));
  // single player: kept in this browser's own database, across a reload
  await tv.page.reload(); await tv.page.waitForSelector(".vm-title");
  await tap(tv.page, /^Single Player/);
  await until(() => tv.page.$(".vm-select"), 90000);
  await tap(tv.page, /^New Character$/);
  await tv.page.waitForSelector(".vm-creator:not(.vm-select) input");
  await tv.page.fill(".vm-creator:not(.vm-select) input", "Wren");
  await tap(tv.page, /^Create$/);
  check("Xbox mode makes a single player character", await until(async () => /Wren/.test(await text(tv.page, ".vm-select-cards")), 90000));
  await tv.page.reload(); await tv.page.waitForSelector(".vm-title"); await tap(tv.page, /^Single Player/);
  check("and it is still there after a reload", await until(async () => /Wren/.test(await text(tv.page, ".vm-select-cards")), 90000));
} catch (e) { check("ran to the end", false, String(e).slice(0, 300)); await tv.page.screenshot({ path: `${out}/tv-stop.png` }).catch(() => {}); }
console.log(`${results.filter(Boolean).length}/${results.length} (simulated controller and phone, local realm)`);
for (const h of [tv, phone]) await h.browser.close();
stack.stop();
process.exit(results.every(Boolean) ? 0 : 1);
