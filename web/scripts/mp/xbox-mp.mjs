// Multiplayer on the television, on the local realm. The television client is driven ONLY through the Xbox shell's
// own bridge.js (xbox/Veyrmarch/Bridge/bridge.js), with a stand-in for WebView2's window.chrome.webview, and a phone
// client is the other player. It proves the wiring in Chromium, which WebView2 is built on; it is not WebView2, not a
// console and not a real phone, and says nothing about speed or memory there.
//   npm run mp:build && node scripts/mp/xbox-mp.mjs [--out dir] [--bridge path/to/bridge.js]
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { arg, open, tap } from "../lib/harness.mjs";
import { startStack, WEB } from "./driver.mjs";

const out = arg("out", "scripts/mp/out");
mkdirSync(out, { recursive: true });
const shellFile = arg("bridge", join(WEB, "..", "xbox", "Veyrmarch", "Bridge", "bridge.js"));
// until the shell is merged, its bridge is read from its branch
const bridge = (existsSync(shellFile) ? readFileSync(shellFile, "utf8") : execFileSync("git", ["show", "origin/claude/xbox-dev-shell:xbox/Veyrmarch/Bridge/bridge.js"], { cwd: WEB, encoding: "utf8" }))
  .replace("%SHELL%", "test").replace("%MODEL%", "Xbox Series S");

const results = [];
const check = (name, ok, note = "") => { results.push(!!ok); console.log(`${ok ? "ok  " : "FAIL"} ${name}${note !== "" ? "  " + (typeof note === "string" ? note : JSON.stringify(note)) : ""}`); };
const until = async (fn, ms = 40000) => { const t = Date.now(); while (Date.now() - t < ms) { const v = await fn().catch(() => null); if (v) return v; await new Promise((r) => setTimeout(r, 150)); } return null; };

const stack = await startStack({ realmPort: 8798, webPort: 4185 });
const light = () => {
  localStorage.removeItem("veyrmarch.realm");
  window.__draw = false;
  for (const f of ["drawElements", "drawArrays", "drawElementsInstanced", "drawArraysInstanced", "drawRangeElements"]) {
    const real = WebGL2RenderingContext.prototype[f];
    WebGL2RenderingContext.prototype[f] = function (...a) { if (window.__draw) return real.apply(this, a); };
  }
};
const tvh = await open({ url: stack.url, width: 1920, height: 1080, storage: { "veyrmarch.hint": "" } });
const phone = await open({ url: stack.url, width: 844, height: 390, touch: true, storage: { "veyrmarch.platform": "mobile" } });
const page = tvh.page;
await page.addInitScript(light);
await phone.page.addInitScript(light);
// the harness answers "How are you playing?" for desktop; here the shell has to answer it, as on a console
await page.addInitScript(() => {
  if (sessionStorage.getItem("t.fresh")) return;
  sessionStorage.setItem("t.fresh", "1");
  for (const k of ["veyrmarch.platform", "veyrmarch.quality", "veyrmarch.hint"]) localStorage.removeItem(k);
});
await page.addInitScript(() => {
  const listeners = [];
  window.__sent = [];
  window.chrome = window.chrome || {};
  window.chrome.webview = { postMessage: (m) => window.__sent.push(m), addEventListener: (_t, f) => listeners.push(f) };
  window.__shell = (data) => listeners.forEach((f) => f({ data }));
});
await page.addInitScript({ content: bridge });

// Windows.Gaming.Input.GamepadButtons, as PadBridge.cs sends them
const FLAG = { Menu: 1, View: 2, A: 4, B: 8, X: 16, Y: 32, Up: 64, Down: 128, Left: 256, Right: 512, LB: 1024, RB: 2048, L3: 4096, R3: 8192 };
const held = new Set();
let lt = 0, rt = 0, sticks = [0, 0, 0, 0];
const send = () => page.evaluate((m) => window.__shell(m), { t: "pad", v: 1, i: 0, on: true, b: [...held].reduce((n, k) => n | (FLAG[k] ?? 0), 0), l: lt, r: rt, lx: sticks[0], ly: sticks[1], rx: sticks[2], ry: sticks[3] });
const frames = (n) => page.evaluate((n) => new Promise((r) => { const f = () => (n-- > 0 ? requestAnimationFrame(f) : r()); f(); }), n);
const set = async (b, on) => { if (b === "LT") lt = on ? 1 : 0; else if (b === "RT") rt = on ? 1 : 0; else if (on) held.add(b); else held.delete(b); await send(); };
const press = async (b, hold = 3) => { await set(b, true); await frames(hold); await set(b, false); await frames(3); };
const at = () => page.evaluate(() => { const e = document.querySelector("[data-pad-focus]"); return e ? (e.getAttribute("aria-label") || e.textContent || e.placeholder || e.tagName).trim().slice(0, 60) : null; });
const V = tvh.V;
const mode = async () => (await V("state")).mode;
const shot = async (n) => { await page.evaluate(() => { window.__draw = true; }); await frames(2); await page.screenshot({ path: `${out}/${n}.png` }); await page.evaluate(() => { window.__draw = false; }); };
/** Walks the highlight to a control by moving only as a player would (as scripts/xbox.mjs does). */
const reach = async (re) => {
  const src = re.source;
  await until(() => page.evaluate((src) => { const r = new RegExp(src); return [...document.querySelectorAll("button:not(:disabled), input, summary, [role=button]")].some((e) => r.test((e.getAttribute("aria-label") || e.textContent || e.placeholder || "").trim())); }, src), 8000);
  let waits = 0;
  for (let i = 0; i < 70; i++) {
    const d = await page.evaluate((src) => {
      const r = new RegExp(src), now = document.querySelector("[data-pad-focus]");
      const name = (e) => (e.getAttribute("aria-label") || e.textContent || e.placeholder || "").trim();
      if (!now) return "wait";
      if (r.test(name(now))) return "here";
      const want = [...document.querySelectorAll("button:not(:disabled), input, summary, [role=button]")].filter((e) => r.test(name(e)) && e.getBoundingClientRect().width).pop();
      if (!want) return "none";
      const a = now.getBoundingClientRect(), b = want.getBoundingClientRect();
      const dy = b.top + b.height / 2 - a.top - a.height / 2, dx = b.left + b.width / 2 - a.left - a.width / 2;
      return Math.abs(dy) > Math.max(12, a.height / 2) ? (dy > 0 ? "Down" : "Up") : dx > 0 ? "Right" : "Left";
    }, src);
    if (d === "here") return true;
    if (d === "none") return false;
    if (d === "wait") { if (waits++ > 40) return false; await frames(3); i--; continue; }
    const was = await at();
    await press(d);
    if ((await at()) === was) await press(d === "Down" || d === "Up" ? "Right" : "Down");
  }
  return false;
};
const go = async (re) => { const ok = await reach(re); if (!ok) console.log(`     could not reach ${re}; highlight on: ${await at()}`); if (ok) await press("A"); return ok; };
const type = async (field, text) => {
  if (!(await reach(field))) return false;
  await press("A");
  if (!(await until(() => page.evaluate(() => !!document.querySelector(".vm-osk")), 4000))) return false;
  let ok = true;
  for (const c of text) ok = (await go(new RegExp(`^(${c}|${c.toLowerCase()})$`))) && ok;
  await press("B");
  return ok;
};
const goTo = async (x, z) => { for (let i = 0; i < 8; i++) { await V("teleport", x, z, "over"); await frames(12); const s = await V("state"); if (Math.hypot(s.x - x, s.z - z) < 1.5) return true; } return false; };
const closeAll = async () => { for (let i = 0; i < 12 && (await mode()) !== "play"; i++) { await press("B"); await frames(4); } return (await mode()) === "play"; };

/** The other player's nameplate on the television: shown, inside the edge kept clear, and under no part of the HUD. */
const plate = () => page.evaluate(() => {
  const p = [...document.querySelectorAll(".vm-plate")].find((e) => e.style.display !== "none" && /Wren/.test(e.textContent));
  if (!p) return { shown: false };
  const r = p.getBoundingClientRect(), mx = innerWidth * 0.05 - 2, my = innerHeight * 0.05 - 2;
  const over = [".vm-vitals", ".vm-minimap", ".vm-tracker", ".vm-hotbar"].filter((q) => { const h = document.querySelector(q)?.getBoundingClientRect(); return h?.width && Math.min(r.right, h.right) - Math.max(r.left, h.left) > 1 && Math.min(r.bottom, h.bottom) - Math.max(r.top, h.top) > 1; });
  return { shown: true, inside: r.left >= mx && r.right <= innerWidth - mx && r.top >= my && r.bottom <= innerHeight - my, over, box: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)] };
});
const sees = (p, n) => until(() => p.evaluate((n) => (window.__veyr.online()?.peers ?? []).some((x) => x.name === n && x.live), n), 30000);

try {
  // ------------------------------------------------ the phone makes the world
  await phone.page.goto(stack.url);
  await tap(phone.page, /^Play/);
  const phoneIn = await until(async () => {
    if ((await phone.page.evaluate(() => window.__veyr?.state?.().mode)) === "play") return true;
    if (await phone.page.$(".vm-creator:not(.vm-select) input")) { await phone.page.fill(".vm-creator:not(.vm-select) input", "Wren", { timeout: 3000 }).catch(() => {}); await tap(phone.page, /^Create$/, { optional: true }); }
    else if (await phone.page.$(".vm-select")) (await tap(phone.page, /^Play$/, { optional: true })) || (await tap(phone.page, /^New Character$/, { optional: true }));
    else (await tap(phone.page, /^Enter World$/, { optional: true })) || (await tap(phone.page, /^Play$/, { optional: true })) || (await tap(phone.page, /^(New World|Create)/, { optional: true }));
    await phone.page.waitForTimeout(500);
    return false;
  }, 120000);
  const code = await until(() => phone.page.evaluate(() => window.__veyr.online()?.code ?? null), 10000);
  check("phone: a new online world", !!phoneIn && !!code);

  // ------------------------------------------------ the television joins it by controller alone
  await page.goto(stack.url);
  await page.waitForSelector(".vm-title");
  await frames(3);
  check("the shell bridge loaded and said it is ready", await page.evaluate(() => !!window.__veyrXbox && window.__sent.some((m) => m.t === "ready")));
  check("the shell chose Xbox mode (no first-visit question)", await page.evaluate(() => document.documentElement.dataset.platform === "xbox" && !document.querySelector(".vm-platform")));
  await send();
  await frames(5);
  check("title: Play", await go(/^Play/));
  await page.waitForSelector(".vm-select, .vm-creator", { timeout: 30000 });
  if (await page.$(".vm-select")) check("New Character", await go(/^New Character$/));
  await page.waitForSelector(".vm-creator:not(.vm-select)");
  await frames(4);
  check("a name typed on the on-screen keys", await type(/^Name your character$/, "Bram"));
  check("Create", await go(/^Create$/));
  await page.waitForSelector(".vm-select");
  check("Play", await go(/^Play$/));
  await until(() => page.evaluate(() => !!document.querySelector(".vm-codein") || [...document.querySelectorAll("button")].some((b) => /^Join/.test(b.textContent.trim()))), 20000);
  if (!(await page.$(".vm-codein"))) check("Join World", await go(/^Join/));
  await page.waitForSelector(".vm-codein");
  await frames(4);
  check("the world code typed on the on-screen keys", await type(/^K7X4P2$/, code), await at());
  await shot("mp-01-code");
  check("Join", await go(/^Join( World)?$/));
  check("television: in the phone's world", await until(async () => (await mode()) === "play", 120000));
  await frames(10);
  if (await page.$(".vm-hint-overlay")) await press("A");
  await V("god", true);
  await phone.V("god", true);

  // ------------------------------------------------ presence
  check("each sees the other", (await sees(page, "Wren")) && (await sees(phone.page, "Bram")));
  const home = await V("state");
  await phone.V("teleport", home.x, home.z + 6, "over");
  await V("face", 0);
  await V("aim", home.x, home.z + 6);
  await frames(60);
  let p = await until(async () => { const r = await plate(); return r.shown ? r : null; }, 20000);
  check("third person: the other player's nameplate is shown", !!p, p ?? "");
  check("third person: inside the television's edge and clear of the HUD", !!p && p.inside && !p.over.length, p ?? "");
  await shot("mp-02-third-person");

  // ------------------------------------------------ first and third person
  const first = async () => (await V("perspective")).first;
  await press("R3"); await frames(30);
  check("R3 goes to first person", await first());
  p = await until(async () => { const r = await plate(); return r.shown ? r : null; }, 20000);
  check("first person: nameplate shown, inside the edge, clear of the HUD", !!p && p.inside && !p.over.length, p ?? "");
  await shot("mp-03-first-person");
  const before = await phone.page.evaluate(() => window.__veyr.online().peers.find((x) => x.name === "Bram"));
  sticks = [0, 1, 0, 0]; await send(); await frames(45); sticks = [0, 0, 0, 0]; await send();
  check("first person: walking is seen by the phone", await until(() => phone.page.evaluate((b) => { const n = window.__veyr.online().peers.find((x) => x.name === "Bram"); return n && Math.hypot(n.x - b.x, n.z - b.z) > 1; }, before), 10000));
  await press("R3"); await frames(20);
  check("R3 goes back to third person", !(await first()));

  // ------------------------------------------------ trading with a stall, on the realm
  // (players have no trading screen yet: the realm calls exist, switched off, with no interface)
  await V("give", "mat_leather", 4).catch(() => {});
  await stack.rpc("vm_profile", await page.evaluate(() => { const k = JSON.parse(localStorage.getItem("veyrmarch.player")); return { p_player: k.id, p_secret: k.secret }; }))
    .then((pr) => stack.dev("give", { char: pr.characters[0].id, def: "mat_leather", n: 4 }));
  await goTo(4.6, -2.8); await V("aim", 4.6, -4.2); await frames(6);
  for (let i = 0; i < 3 && /^Pick up/.test(await V("prompt")); i++) { await press("X"); await until(async () => !/^Pick up/.test(await V("prompt")), 5000); }
  await until(async () => /^Talk/.test(await V("prompt")), 8000);
  await press("X");
  for (let i = 0; i < 8 && (await mode()) === "talk"; i++) { if (await reach(/wares|trade|buy|shop|stall/i).catch(() => false)) { await press("A"); await frames(6); break; } await press("A"); await frames(4); }
  check("X opens a stall", await until(async () => (await mode()) === "shop", 8000), await V("prompt"));
  const leather = async () => Number((await V("state")).items.find((x) => x.startsWith("mat_leather:"))?.split(":")[1] ?? 0);
  await press("RB"); await frames(6);
  const l0 = await leather();
  check("a sale goes through the realm", (await go(/^Sell one /)) && !!(await until(async () => (await leather()) < l0, 8000)), [l0, await leather()]);
  await shot("mp-04-shop");
  check("B leaves the stall", await closeAll());

  // ------------------------------------------------ one boss fight, two players
  await V("setLevel", 20).catch(() => {}); await V("wield", "wpn_steel_sword").catch(() => {});
  for (const c of [V, phone.V]) { await c("loadZone", "over"); await c("teleport", 40, 108, "over"); }
  await frames(40);
  let b = await V("bossState", "bram");
  check("Bram is there on both", !!b && !!(await phone.V("bossState", "bram")));
  await V("teleport", b.x, b.z - 5, "over"); await phone.V("teleport", b.x + 2, b.z - 5, "over"); await frames(60);
  const hp0 = (await V("bossState", "bram")).hp;
  let locked = false, hit = false;
  for (let i = 0; i < 40 && !hit; i++) {
    if ((await mode()) !== "play") { await press("A"); await frames(8); continue; }
    b = await V("bossState", "bram"); await V("teleport", b.x, b.z - 2.6, "over"); await V("aim", b.x, b.z); await frames(2);
    if (!locked) { await press("A"); locked = !!(await V("lock")).at; }
    await press("RT"); await frames(22); hit = (await V("bossState", "bram")).hp < hp0;
  }
  check("A holds Bram in view", locked);
  check("RT lands on the shared boss", hit, [hp0, (await V("bossState", "bram")).hp]);
  const same = await until(async () => { const a = await V("bossState", "bram"), c = await phone.V("bossState", "bram"); return a.hp < hp0 && a.hp === c.hp ? [a.hp, c.hp] : null; }, 15000);
  check("both see the same boss health", !!same, same ?? [(await V("bossState", "bram")).hp, (await phone.V("bossState", "bram")).hp]);
  await shot("mp-05-boss");
  check("still in each other's world after the fight", (await sees(page, "Wren")) && (await sees(phone.page, "Bram")));

  // ------------------------------------------------ diagnostics, and the console putting the app away
  await page.evaluate(() => console.warn("probe: apikey=abc123 sb_publishable_zzzz"));
  await set("View", true); await set("Menu", true); await page.waitForTimeout(2600); await frames(3); await set("View", false); await set("Menu", false);
  const report = await until(() => page.evaluate(() => document.querySelector(".vm-diag pre")?.textContent), 8000);
  check("View + Menu held shows diagnostics", !!report);
  check("it names the shell, the graphics and the multiplayer state", /shell: test on Xbox Series S/.test(report ?? "") && /gpu: /.test(report ?? "") && /online: in a world, 1 others live/.test(report ?? ""));
  check("with a code to scan", await page.evaluate(() => !!document.querySelector(".vm-diag-code svg path")));
  check("no key, id or world code in it", !!report && !report.includes("abc123") && !report.includes("zzzz") && !report.includes(code) && !/[0-9a-f]{8}-[0-9a-f]{4}-/i.test(report));
  await shot("mp-06-diagnostics");
  console.log((report ?? "").split("\n").slice(0, 24).map((l) => "     | " + l.slice(0, 170)).join("\n"));
  await press("B"); await frames(4);
  check("B closes diagnostics", await page.evaluate(() => !document.querySelector(".vm-diag")));
  await closeAll();
  await page.evaluate(() => window.__shell({ t: "suspend" }));
  check("suspend rests the controller and records it", await page.evaluate(() => JSON.parse(localStorage.getItem("veyrmarch.diag")).now.ended === true));
  await page.waitForTimeout(6000); await send(); await frames(5);
  check("after resume the run counts as running again", await page.evaluate(() => JSON.parse(localStorage.getItem("veyrmarch.diag")).now.ended === false));
  check("after resume both are still together", (await sees(page, "Wren")) && (await sees(phone.page, "Bram")));
} catch (e) {
  check("ran to the end", false, String(e).slice(0, 300));
  await shot("mp-stop").catch(() => {});
}
for (const [who, h] of [["television", tvh], ["phone", phone]]) check(`${who}: no page errors`, h.errors.filter((e) => !/probe:/.test(e)).length === 0, h.errors.filter((e) => !/probe:/.test(e)).slice(0, 4));
console.log(`${results.filter(Boolean).length}/${results.length} (simulated shell and phone, local realm, Chromium)`);
for (const h of [tvh, phone]) await h.browser.close();
stack.stop();
process.exit(results.every(Boolean) ? 0 : 1);
