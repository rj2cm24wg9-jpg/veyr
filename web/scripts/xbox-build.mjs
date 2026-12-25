// Building, crafting and the backpack by SIMULATED controller (Chromium, software renderer): the parts added in
// ui/PadBench. It proves the wiring, not a real Xbox. The pad helpers are those of xbox.mjs.
//   node scripts/xbox-build.mjs --url http://127.0.0.1:4173/ --out xbox-build-out [--size 1920x1080]
import { mkdirSync } from "node:fs";
import { arg, open } from "./lib/harness.mjs";

const url = arg("url", "http://127.0.0.1:4173/"), out = arg("out", "xbox-build-out");
const [width, height] = arg("size", "1920x1080").split("x").map(Number);
mkdirSync(out, { recursive: true });
const results = [];
const check = (name, ok, note = "") => { results.push(!!ok); console.log(`${ok ? "ok  " : "FAIL"} ${name}${note !== "" ? "  " + (typeof note === "string" ? note : JSON.stringify(note)) : ""}`); };

const h = await open({ url, width, height, quality: "low", storage: { "veyrmarch.platform": "xbox" } });
const { page, V } = h;
await page.addInitScript(() => {
  const pad = { index: 0, id: "Simulated Xbox controller", connected: true, mapping: "standard", timestamp: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })) };
  window.__pad = pad;
  window.__padOn = true;
  // a software renderer draws about one frame a second: draw only for pictures, so everything else runs at speed
  window.__draw = false;
  for (const f of ["drawElements", "drawArrays", "drawElementsInstanced", "drawArraysInstanced", "drawRangeElements"]) {
    const real = WebGL2RenderingContext.prototype[f];
    WebGL2RenderingContext.prototype[f] = function (...a) { if (window.__draw) return real.apply(this, a); };
  }
  navigator.getGamepads = () => (window.__padOn ? [pad] : [null]);
});
const B = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, View: 8, Menu: 9, L3: 10, R3: 11, Up: 12, Down: 13, Left: 14, Right: 15 };
const frames = (n) => page.evaluate((n) => new Promise((r) => { const f = () => (n-- > 0 ? requestAnimationFrame(f) : r()); f(); }), n);
const set = (b, on) => page.evaluate(([i, on]) => { window.__pad.buttons[i] = { pressed: on, touched: on, value: on ? 1 : 0 }; }, [B[b], on]);
const stick = (...a) => page.evaluate((a) => { window.__pad.axes = a; }, a);
const press = async (b, hold = 3) => { await set(b, true); await frames(hold); await set(b, false); await frames(3); };
const chord = async (b) => { await set("LB", true); await frames(2); await press(b); await set("LB", false); await frames(3); };
const at = () => page.evaluate(() => { const e = document.querySelector("[data-pad-focus]"); return e ? (e.getAttribute("aria-label") || e.textContent || e.placeholder || e.tagName).trim().slice(0, 60) : null; });
const mode = async () => (await V("state")).mode;
const until = async (fn, ms = 20000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await fn()) return true; await page.waitForTimeout(120); } return false; };
const shot = async (n) => {
  await page.evaluate(() => { window.__draw = true; });
  await frames(2);
  await page.screenshot({ path: `${out}/${n}.png` });
  await page.evaluate(() => { window.__draw = false; });
};
/** Walks the highlight to a control by moving only as a player would; false if it cannot be reached. */
const reach = async (re) => {
  const src = re.source;
  // the screen that holds it may still be opening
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

const goTo = async (x, z) => {
  for (let i = 0; i < 8; i++) {
    await V("teleport", x, z, "over"); await frames(12);
    const s = await V("state");
    if (Math.hypot(s.x - x, s.z - z) < 1.5) return true;
  }
  return false;
};
const has = (sel) => page.evaluate((s) => !!document.querySelector(s), sel);
const text = (sel) => page.evaluate((s) => document.querySelector(s)?.textContent ?? "", sel);
const shut = async () => { for (let i = 0; i < 12 && (await mode()) !== "play"; i++) { await press("B"); await frames(4); } };

try {
  await h.enter("Bram");
  await page.evaluate(() => { window.__draw = false; });
  await V("god", true);
  await frames(40);

  // ------------------------------------------------ building: what is short, the chosen piece in sight
  await V("give", "mat_wood", 40); await V("give", "mat_fibre", 40); await V("give", "mat_flint", 40); await V("give", "mat_stone", 1); // one stone: a doorway is one short
  await goTo(12.9, -35); await V("face", Math.PI, 0.55); await frames(8);
  await chord("Y"); await until(() => has(".vm-builder"), 5000);
  const chosen = () => text(".vm-build-pricing strong");
  const inSight = () => page.evaluate(() => {
    const on = document.querySelector(".vm-build-picker [aria-pressed=true]"); if (!on) return false;
    const a = on.getBoundingClientRect(), p = document.querySelector(".vm-build-picker").getBoundingClientRect();
    return a.top >= p.top - 1 && a.bottom <= p.bottom + 1 && a.bottom <= innerHeight;
  });
  check("a piece that can be paid for says nothing is short", !(await has(".vm-build-fetch")), await chosen());
  let short = "", hidden = [];
  for (let i = 0; i < 30; i++) {
    await press("RB"); await frames(3);
    if (!short && (await has(".vm-build-fetch"))) { short = `${await chosen()}: ${await text(".vm-build-fetch")}`; await shot("1-build-short"); }
    if (!(await inSight())) hidden.push(await chosen());
  }
  check("a piece that cannot says what is short and where to get it", /more .+: /.test(short), short);
  check("LB and RB keep the chosen piece in sight", hidden.length === 0, hidden);
  await press("LB"); await frames(4); await shot("2-build-wrapped");
  await press("X"); await frames(4);
  check("salvage asks for nothing", !(await has(".vm-build-fetch")));
  await press("X"); await press("B"); await until(async () => !(await has(".vm-builder")), 4000);

  // ------------------------------------------------ crafting: Y for more, X to make
  await press("Down"); await until(() => has(".vm-craftbook"), 5000); await frames(4);
  const qty = () => text(".vm-qty output");
  const many = () => has(".vm-qty-pad");
  for (let i = 0; i < 14 && !(await many()); i++) { await press(i ? "Down" : "Right"); await frames(3); }
  const q0 = await qty(); await press("Y"); await frames(4); const q1 = await qty();
  await shot("3-craft-qty");
  check("Y raises the quantity", q0 !== q1 && !!q0, [await text(".vm-craft-detail h3"), q0, q1]);
  const items0 = (await V("state")).items.join();
  await press("X");
  check("X makes that many", await until(async () => (await V("state")).items.join() !== items0, 6000), (await V("state")).items);
  await shut();

  // ------------------------------------------------ backpack: Y to the hotbar and off it
  await V("give", "cons_bandage", 3);
  await press("Up"); await until(() => has(".vm-item"), 5000);
  const slotted = () => text('.vm-hot-pick-slot.is-here .vm-hot-pick-key');
  check("the bandage is reached", await go(/^Bandage/), await at());
  await frames(4);
  if (await slotted()) { await press("Y"); await until(async () => !(await slotted()), 4000); }
  await press("Y");
  const on = await until(async () => !!(await slotted()), 4000);
  await shot("4-bag-hotbar");
  check("the Y prompt is on screen", await page.evaluate(() => { const p = [...document.querySelectorAll(".vm-detail p")].find((e) => /the hotbar$/.test(e.textContent.trim())); if (!p) return false; const r = p.getBoundingClientRect(); return document.elementFromPoint(r.left + 4, r.top + r.height / 2)?.closest("p") === p; }));
  check("Y puts it on the hotbar", on, await slotted());
  await press("Y");
  check("Y takes it off again", await until(async () => !(await slotted()), 4000));
  await shut();
} catch (e) {
  check("ran to the end", false, String(e).slice(0, 300));
  await shot("99-stopped").catch(() => {});
}
const errors = h.errors.filter((e) => !/favicon|net::ERR/.test(e));
check("no page errors", errors.length === 0, errors.slice(0, 3));
console.log(`${results.filter(Boolean).length}/${results.length} (simulated controller, not a console)`);
await h.browser.close();
process.exit(results.every(Boolean) ? 0 : 1);
