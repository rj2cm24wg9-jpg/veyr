// The hero picker's turntable with real input: drag turns, wheel and pinch zoom, daylight and dusk.
//   node scripts/hero-turntable.mjs --url http://127.0.0.1:4173/ --out DIR [--phone 1]
import { mkdirSync } from "node:fs";
import { arg, open, tap } from "./lib/harness.mjs";

const out = arg("out", "/tmp/hero-turntable"); mkdirSync(out, { recursive: true });
const phone = !!arg("phone", "");
const h = await open({ url: arg("url", "http://127.0.0.1:4173/"), width: phone ? 844 : 1280, height: phone ? 390 : 720, quality: arg("quality", "low"), touch: phone });
const p = h.page, tag = phone ? "phone" : "desktop";
let failed = 0;
const check = (ok, what) => { console.log((ok ? "ok   " : "FAIL ") + tag + ": " + what); if (!ok) failed++; };
const shot = async (n) => { await h.settle(5); await p.screenshot({ path: `${out}/${tag}-${n}.png` }); };
const press = (sel, text) => p.evaluate(([s, t]) => [...document.querySelectorAll(s)].find((b) => b.textContent.trim() === t || b.getAttribute("aria-label") === t).click(), [sel, text]);
const closeUp = () => p.evaluate(() => document.querySelector(".vm-hero-zoom").getAttribute("aria-pressed") === "true");
try {
  await p.waitForSelector(".vm-title", { timeout: 60000 }).catch(async () => { await p.goto(arg("url", "http://127.0.0.1:4173/")); await p.waitForSelector(".vm-title"); });
  await tap(p, /^Single Player/); await tap(p, /^New Character/); await p.waitForSelector(".vm-heroes");
  const light = (l) => press(".vm-hero-light button", l);
  await p.waitForTimeout(3000); await press(".vm-heroes button", "Cloak colour 4"); await p.waitForTimeout(2000);
  await shot("aldric-day"); await light("Dusk"); await shot("aldric-dusk"); await light("Daylight");
  await press(".vm-hero-roster button span", "Unmarked"); await press(".vm-heroes button", "Coat colour 3"); await press(".vm-heroes button", "skin 4");
  await p.waitForTimeout(3000); await shot("day");
  await light("Dusk"); await shot("dusk");
  check(await p.evaluate(() => document.querySelector(".vm-hero-light [aria-pressed=true]").textContent === "Dusk"), "dusk is chosen");
  const [cx, cy] = phone ? [600, 230] : [840, 420];
  if (phone) {
    const cdp = await p.context().newCDPSession(p);
    const touch = (type, pts) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
    await touch("touchStart", [[cx, cy]]);
    for (let i = 1; i <= 6; i++) await touch("touchMove", [[cx + i * 20, cy]]);
    await touch("touchEnd", []); await shot("turned");
    await touch("touchStart", [[cx - 30, cy], [cx + 30, cy]]);
    for (let i = 1; i <= 6; i++) await touch("touchMove", [[cx - 30 - i * 5, cy], [cx + 30 + i * 5, cy]]);
    await touch("touchEnd", []); check(await closeUp(), "a pinch out comes in close"); await shot("close");
    await touch("touchStart", [[cx - 70, cy], [cx + 70, cy]]);
    for (let i = 1; i <= 6; i++) await touch("touchMove", [[cx - 70 + i * 8, cy], [cx + 70 - i * 8, cy]]);
    await touch("touchEnd", []); check(!(await closeUp()), "a pinch in goes back to the whole figure");
  } else {
    await p.mouse.move(cx, cy); await p.mouse.down(); await p.mouse.move(cx + 120, cy, { steps: 6 }); await p.mouse.up(); await shot("turned");
    await p.mouse.wheel(0, -700); await p.waitForTimeout(300); check(await closeUp(), "the wheel comes in close"); await shot("close");
    await light("Daylight"); await shot("close-day");
    await p.mouse.wheel(0, 900); await p.waitForTimeout(300); check(!(await closeUp()), "the wheel goes back to the whole figure");
  }
  const clash = await p.evaluate(() => {
    const els = [...document.querySelectorAll(".vm-hero-light button, .vm-hero-zoom, .vm-hero-arrow, .vm-hero-panel, .vm-hero-hint")].map((e) => [e.className || e.textContent, e.getBoundingClientRect()]);
    const bad = els.filter(([, r]) => r.left < 0 || r.right > innerWidth || r.top < 0 || r.bottom > innerHeight).map(([n]) => n + " off screen");
    els.forEach(([a, r], i) => els.slice(i + 1).forEach(([b, q]) => { if (Math.min(r.right, q.right) - Math.max(r.left, q.left) > 1.5 && Math.min(r.bottom, q.bottom) - Math.max(r.top, q.top) > 1.5) bad.push(`${a} over ${b}`); }));
    return bad;
  });
  check(clash.length === 0, `controls are on screen and clear of each other (${clash.join("; ")})`);
  check(h.errors.length === 0, `no page errors (${h.errors.slice(0, 3).join(" | ")})`);
} finally { await h.browser.close(); }
process.exit(failed ? 1 : 0);
