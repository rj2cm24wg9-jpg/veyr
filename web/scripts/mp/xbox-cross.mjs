// One character on two devices, on the local realm: made in Xbox mode with a SIMULATED controller, carried to a phone
// by the code on the screen, then both platforms in one world. Not a real console and not a real phone.
//   npm run mp:build && node scripts/mp/xbox-cross.mjs [--out dir]
import { mkdirSync } from "node:fs";
import { arg, open, tap } from "../lib/harness.mjs";
import { startStack } from "./driver.mjs";

const out = arg("out", "scripts/mp/out");
mkdirSync(out, { recursive: true });
const stack = await startStack({ realmPort: 8797, webPort: 4184 });
const results = [];
const check = (name, ok, note = "") => { results.push(!!ok); console.log(`${ok ? "ok  " : "FAIL"} ${name}${note ? "  " + note : ""}`); };
const until = async (fn, ms = 40000) => { const t = Date.now(); while (Date.now() - t < ms) { const v = await fn().catch(() => null); if (v) return v; await new Promise((r) => setTimeout(r, 150)); } return null; };
const light = (page, pad) => page.addInitScript((pad) => {
  localStorage.removeItem("veyrmarch.realm");
  for (const f of ["drawElements", "drawArrays", "drawElementsInstanced", "drawArraysInstanced"]) WebGL2RenderingContext.prototype[f] = () => {};
  if (!pad) return;
  window.__pad = { index: 0, connected: true, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
  navigator.getGamepads = () => [window.__pad];
}, pad);
const mode = (p) => p.evaluate(() => window.__veyr?.state?.().mode);
const enterWorld = async (p, name, code) => {
  await tap(p, /^Play/);
  const done = await until(async () => {
    if ((await mode(p)) === "play") return true;
    const f = await p.$(".vm-creator:not(.vm-select) input");
    if (f) { await p.fill(".vm-creator:not(.vm-select) input", name, { timeout: 3000 }).catch(() => {}); await tap(p, /^Create$/, { optional: true }); }
    else if (code && await p.$(".vm-codein")) { await p.fill(".vm-codein", code, { timeout: 3000 }).catch(() => {}); await tap(p, /^Join$/, { optional: true }); }
    else if (await p.$(".vm-select")) (await tap(p, /^Play$/, { optional: true })) || (await tap(p, /^New Character$/, { optional: true }));
    else (code && await tap(p, /^Join World$/, { optional: true })) || (!code && await tap(p, /^Enter World$/, { optional: true })) || (await tap(p, /^Play$/, { optional: true })) || (await tap(p, /^(Enter World|New World|Create)/, { optional: true }));
    await p.waitForTimeout(500);
    return false;
  }, 90000);
  return !!done;
};

const tv = await open({ url: stack.url, storage: { "veyrmarch.platform": "xbox" } });
const phone = await open({ url: stack.url, width: 844, height: 390, touch: true, storage: { "veyrmarch.platform": "mobile" } });
const friend = await open({ url: stack.url, width: 844, height: 390, touch: true, storage: { "veyrmarch.platform": "mobile" } });
try {
  await Promise.all([light(tv.page, true), light(phone.page, false), light(friend.page, false)]);
  await tv.page.goto(stack.url);
  check("Xbox mode: a character enters an online world", await enterWorld(tv.page, "Bram"));
  const code = await until(() => tv.page.evaluate(() => window.__veyr.online()?.code ?? null), 8000);
  await friend.page.goto(stack.url);
  check("a phone joins the same world", await enterWorld(friend.page, "Wren", code), `code ${code}`);
  const sees = (p, n) => until(() => p.evaluate((n) => (window.__veyr.online()?.peers ?? []).some((x) => x.name === n && x.live), n), 20000);
  check("each sees the other", (await sees(tv.page, "Wren")) && (await sees(friend.page, "Bram")));
  const who = await tv.page.evaluate(() => { const k = JSON.parse(localStorage.getItem("veyrmarch.player")); return { p_player: k.id, p_secret: k.secret }; });
  const char = (await stack.rpc("vm_profile", who)).characters[0].id;
  await stack.dev("give", { char, def: "mat_wood", n: 7 });

  // the code on the television
  const btn = async (b) => { await tv.page.evaluate((b) => { window.__pad.buttons[b] = { pressed: true, value: 1 }; }, b); await tv.page.waitForTimeout(120); await tv.page.evaluate((b) => { window.__pad.buttons[b] = { pressed: false, value: 0 }; }, b); await tv.page.waitForTimeout(150); };
  await tv.page.evaluate(() => window.__veyr.press("title"));
  await until(async () => (await mode(tv.page)) !== "play", 10000);
  await tv.page.reload(); await tv.page.waitForSelector(".vm-title"); await tap(tv.page, /^Settings/);
  await tap(tv.page, /^Show code to scan$/);
  check("the code is drawn over the whole screen", await until(() => tv.page.evaluate(() => { const s = document.querySelector(".vm-qr svg path"); const r = document.querySelector(".vm-qr")?.getBoundingClientRect(); return !!s && r.width >= innerWidth - 2 && r.height >= innerHeight - 2; }), 8000));
  await tv.page.waitForTimeout(500); await tv.page.screenshot({ path: `${out}/xbox-code.png` });
  await btn(1);
  check("B closes it", await until(() => tv.page.evaluate(() => !document.querySelector(".vm-qr")), 4000));
  check("and leaves Settings open", await tv.page.evaluate(() => !!document.querySelector(".vm-settings")));
  const key = await tv.page.evaluate(() => { const k = JSON.parse(localStorage.getItem("veyrmarch.player")); return `VM1.${k.id}.${k.secret}`; });

  await phone.page.goto(`${stack.url}#key=${key}`);
  await phone.page.waitForSelector(".vm-settings");
  check("the scanned key leaves the address bar at once", !(await phone.page.evaluate(() => location.href)).includes("VM1."));
  check("nothing switches until the player agrees", await until(() => phone.page.evaluate(() => /ready below/.test(document.body.textContent)), 8000));
  await tap(phone.page, /^Use this key$/);
  await until(() => phone.page.evaluate(() => /now plays as that key/.test(document.body.textContent)), 8000);
  await tap(phone.page, /^(Back|Close)/, { optional: true });
  await until(() => phone.page.$(".vm-title .vm-menu"), 5000);
  await tap(phone.page, /^Play/);
  check("the phone lists the Xbox character", await until(() => phone.page.evaluate(() => /Bram/.test(document.querySelector(".vm-select-cards")?.textContent ?? "")), 15000));
  check("and plays it in the same world", await (async () => { await tap(phone.page, /^Play$/); await phone.page.waitForTimeout(800); await until(() => phone.page.evaluate(() => !!document.querySelector(".vm-online .vm-card")), 15000); await tap(phone.page, /^Play$/); return until(async () => (await mode(phone.page)) === "play", 60000); })());
  const wood = await phone.page.evaluate(() => window.__veyr.state().items.filter((i) => i.startsWith("mat_wood:")).join());
  check("with what it carried", wood === "mat_wood:7", wood);
  check("the friend on the other phone sees it", await sees(friend.page, "Bram"));
} catch (e) { check("ran to the end", false, String(e).slice(0, 300)); await tv.page.screenshot({ path: `${out}/tv-stop.png` }).catch(() => {}); await phone.page.screenshot({ path: `${out}/phone-stop.png` }).catch(() => {}); }
console.log(`${results.filter(Boolean).length}/${results.length} (simulated controller and phone, local realm)`);
for (const h of [tv, phone, friend]) await h.browser.close();
stack.stop();
process.exit(results.every(Boolean) ? 0 : 1);
