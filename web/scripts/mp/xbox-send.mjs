// A save sent from the television to a phone, using only the controller on the television: the code is typed on
// the on-screen keyboard, got wrong, cancelled from both ends and retried, and the phone's own save must come to
// no harm. SIMULATED controller and phone, local realm as the relay: not a real console and not a real phone.
//   npm run mp:build && node scripts/mp/xbox-send.mjs [--out dir]
import { mkdirSync } from "node:fs";
import { arg, open, tap } from "../lib/harness.mjs";
import { startStack } from "./driver.mjs";

const out = arg("out", "scripts/mp/out");
mkdirSync(out, { recursive: true });
const stack = await startStack({ realmPort: 8800, webPort: 4187 });
const results = [];
const check = (name, ok, note = "") => { results.push(!!ok); console.log(`${ok ? "ok  " : "FAIL"} ${name}${note ? "  " + note : ""}`); };
const until = async (fn, ms = 90000) => { const t = Date.now(); while (Date.now() - t < ms) { const v = await fn().catch(() => null); if (v) return v; await new Promise((r) => setTimeout(r, 200)); } return null; };
const light = (page, pad) => page.addInitScript((pad) => {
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
/** Whether a save is waiting to replace this device's own at its next start. */
const waiting = (p) => p.evaluate(() => new Promise((ok) => {
  const open = indexedDB.open("veyrmarch-restore", 1);
  open.onupgradeneeded = () => open.result.createObjectStore("s");
  open.onsuccess = () => {
    const get = open.result.transaction("s").objectStore("s").get("next");
    get.onsuccess = () => { open.result.close(); ok(!!get.result); };
  };
}));

const tv = await open({ url: stack.url, storage: { "veyrmarch.platform": "xbox" } });
const phone = await open({ url: stack.url, width: 844, height: 390, touch: true, storage: { "veyrmarch.platform": "mobile" } });

// ---- the controller, and nothing else, on the television ----
const press = async (b) => { for (const down of [true, false]) { await tv.page.evaluate(([b, down]) => { window.__pad.buttons[b] = { pressed: down, value: down ? 1 : 0 }; }, [b, down]); await tv.page.waitForTimeout(90); } };
const [A, B, X] = [0, 1, 2];
const [UP, DOWN, LEFT, RIGHT] = [12, 13, 14, 15];
/** Steers the highlight to a control with the d-pad. */
const reach = async (selector, label = "") => {
  const look = () => tv.page.evaluate(([selector, label]) => {
    const to = [...document.querySelectorAll(selector)].find((e) => !label || new RegExp(label, "i").test((e.textContent || "").trim()));
    const at = document.querySelector("[data-pad-focus]");
    if (!to || !at) return null;
    const mid = (e) => { const r = e.getBoundingClientRect(); return [(r.left + r.right) / 2, (r.top + r.bottom) / 2, r.height]; };
    const [a, b] = [mid(at), mid(to)];
    return { there: at === to, dx: b[0] - a[0], dy: b[1] - a[1], h: a[2], key: a.join() };
  }, [selector, label]);
  let stuck = false;
  for (let i = 0; i < 60; i++) {
    const s = await look();
    if (!s) { await tv.page.waitForTimeout(200); continue; }
    if (s.there) return true;
    const vertical = Math.abs(s.dy) > s.h * 0.6;
    await press(vertical !== stuck ? (s.dy > 0 ? DOWN : UP) : s.dx > 0 ? RIGHT : LEFT);
    stuck = (await look())?.key === s.key && !stuck;
  }
  throw new Error(`the controller cannot reach ${selector} ${label}`);
};
const use = async (selector, label) => { await reach(selector, label); await press(A); };
const FIELD = 'input[aria-label="Code for sending your save"]';
const field = () => tv.page.evaluate((s) => document.querySelector(s)?.value ?? null, FIELD);
const type = async (chars) => { for (const c of chars) await use(".vm-osk-key", c === "-" ? "^-$" : `^${c}$`); };
const enter = async (chars, rub = 0) => {
  await use(FIELD);
  await until(() => tv.page.$(".vm-osk"), 5000);
  for (let i = 0; i < rub; i++) await press(X);
  await type(chars);
  await press(B);
  await until(async () => !(await tv.page.$(".vm-osk")), 5000);
};
const send = () => use(".vm-savefile button", "^Send my save there$");
const dialog = () => text(tv.page, ".vm-qr");
const digits = async () => { const a = await until(() => text(tv.page, ".vm-qr .vm-link-digits"), 20000); const b = await until(() => text(phone.page, ".vm-qr .vm-link-digits"), 20000); return a && a === b; };
const receiverCode = async () => {
  await tap(phone.page, /^Get a save$/);
  await tap(phone.page, /^Replace with another device's save$/);
  return until(() => text(phone.page, ".vm-link-code"));
};

try {
  await Promise.all([light(tv.page, true), light(phone.page, false)]);
  await phone.page.goto(stack.url); await single(phone.page);
  check("the phone has a character worth keeping", await make(phone.page, "Bram"));
  await tv.page.goto(stack.url); await single(tv.page);

  await enter("ab");
  check("an empty television will not send, and says why", await until(async () => /no characters on this device to send/.test(await text(tv.page, ".vm-savefile")), 5000));
  check("the television makes its own character", await make(tv.page, "Wren"));
  const code = await receiverCode();
  check("the phone shows a code", /^[A-Z2-9]{4}-[A-Z2-9]{4}$/.test(code ?? ""), code);
  const plain = code.replace("-", "");

  await enter("o", 9);
  check("a character no code has is pointed out", /never use/.test(await text(tv.page, ".vm-savefile")));
  // every character right but the last
  const wrong = plain.slice(0, 7) + (plain[7] === "A" ? "B" : "A");
  await enter(wrong, 9);
  check("the code is typed with the controller alone", (await field()) === wrong, await field());
  await send();
  check("a wrong code finds nobody", await until(async () => /Looking for the other device/.test(await dialog()), 5000));
  await tv.page.waitForTimeout(3000);
  check("and nothing reaches the phone", !(await text(phone.page, ".vm-qr .vm-link-digits")));
  await tv.page.screenshot({ path: `${out}/send-wrong-code.png` });
  await press(B);
  check("B cancels, stays on the screen and keeps the code", await until(async () => !(await tv.page.$(".vm-qr")) && !!(await tv.page.$(".vm-select-cards")) && (await field()) === wrong, 5000), await field());

  await enter(plain[7], 1);
  check("one character is put right", (await field()) === plain, await field());
  await send();
  check("both show the same digits", await digits());
  await press(B);
  check("B before sending: the phone goes back to waiting on the same code", await until(async () => /Waiting for the other device/.test(await text(phone.page, ".vm-qr")), 10000) && (await text(phone.page, ".vm-link-code")) === code);
  await send();
  check("the next try needs one press, no typing", await digits());

  await tap(phone.page, /^Cancel$/);
  check("the television hears that the phone closed", await until(async () => /closed the code/.test(await dialog()), 10000));
  await tv.page.screenshot({ path: `${out}/send-phone-closed.png` });
  await press(B);
  check("B closes that too", await until(async () => !(await tv.page.$(".vm-qr")) && !!(await tv.page.$(".vm-select-cards")), 5000));
  check("after all that nothing is waiting to replace the phone's save", !(await waiting(phone.page)));

  // cancelled while the parts are going over
  const second = await receiverCode();
  await enter(second.replace("-", ""), 9);
  await send();
  check("paired again with a new code", await digits());
  await use(".vm-qr button", "^The digits match");
  check("parts are arriving", await until(async () => /Receiving/.test(await text(phone.page, ".vm-qr")), 20000));
  await press(B);
  check("B half way: the phone keeps its own save", await until(async () => /Waiting for the other device/.test(await text(phone.page, ".vm-qr")), 10000) && !(await waiting(phone.page)));

  await send();
  check("sent again on the same code", await digits());
  await use(".vm-qr button", "^The digits match");
  check("the save arrives", await until(async () => /Restart to play it/.test(await text(phone.page, ".vm-qr")), 170000));
  check("and the television is told", await until(async () => /has a copy of your save/.test(await dialog())));
  await tv.page.screenshot({ path: `${out}/send-done.png` });
  await press(B);
  check("once delivered the code is cleared", await until(async () => (await field()) === "", 5000));
  await tap(phone.page, /^Restart now$/);
  await phone.page.waitForSelector(".vm-title"); await single(phone.page);
  check("the phone now has the television's character", await until(async () => { const t = await text(phone.page, ".vm-select-cards"); return /Wren/.test(t) && !/Bram/.test(t); }));
  check("and the television still has it too", /Wren/.test(await text(tv.page, ".vm-select-cards")));
} catch (e) { check("ran to the end", false, String(e).slice(0, 300)); await tv.page.screenshot({ path: `${out}/tv-stop.png` }).catch(() => {}); await phone.page.screenshot({ path: `${out}/phone-stop.png` }).catch(() => {}); }
console.log(`${results.filter(Boolean).length}/${results.length} (simulated controller and phone, local realm)`);
for (const h of [tv, phone]) await h.browser.close();
stack.stop();
process.exit(results.every(Boolean) ? 0 : 1);
