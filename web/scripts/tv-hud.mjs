// The television profile measured at 720p, 1080p, 1440p and 4K (Chromium, software renderer; simulated controller).
// Checks layout only: the screen's safe edge, overlaps, text size and that character creation fits.
//   node scripts/tv-hud.mjs --url http://127.0.0.1:4173/ --out tv-out [--sizes 1920x1080,3840x2160]
import { mkdirSync } from "node:fs";
import { arg, open } from "./lib/harness.mjs";

const url = arg("url", "http://127.0.0.1:4173/"), out = arg("out", "tv-out");
const sizes = arg("sizes", "1280x720,1920x1080,2560x1440,3840x2160").split(",").map((s) => s.split("x").map(Number));
mkdirSync(out, { recursive: true });
let failed = 0;
const check = (name, ok, note = "") => { if (!ok) failed++; console.log(`${ok ? "ok  " : "FAIL"} ${name}${note ? "  " + note : ""}`); };

for (const [width, height] of sizes) {
  console.log(`== ${width}x${height}`);
  const h = await open({ url, width, height, quality: "low", storage: { "veyrmarch.platform": "xbox" } });
  const { page, V } = h;
  await page.addInitScript(() => {
    localStorage.setItem("veyrmarch.platform", "xbox");
    window.__draw = false;
    for (const f of ["drawElements", "drawArrays", "drawElementsInstanced", "drawArraysInstanced", "drawRangeElements"]) {
      const real = WebGL2RenderingContext.prototype[f];
      WebGL2RenderingContext.prototype[f] = function (...a) { if (window.__draw) return real.apply(this, a); };
    }
    const pad = { index: 0, id: "Simulated Xbox controller", connected: true, mapping: "standard", timestamp: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })) };
    window.__pad = pad;
    navigator.getGamepads = () => [pad];
  });
  const frames = (n) => page.evaluate((n) => new Promise((r) => { const f = () => (n-- > 0 ? requestAnimationFrame(f) : r()); f(); }), n);
  const shot = async (n) => {
    await page.evaluate(() => { window.__draw = true; });
    await frames(2);
    await page.screenshot({ path: `${out}/${width}x${height}-${n}.png` });
    await page.evaluate(() => { window.__draw = false; });
  };
  const press = async (i) => { for (const on of [true, false]) { await page.evaluate(([i, on]) => { window.__pad.buttons[i] = { pressed: on, value: on ? 1 : 0 }; }, [i, on]); await frames(3); } };
  /** Boxes of what is on screen, checked against the 3% safe edge and each other. */
  const layout = (names) => page.evaluate((names) => {
    const mx = innerWidth * 0.029, my = innerHeight * 0.029, boxes = [], bad = [];
    for (const q of names) {
      const r = document.querySelector(q)?.getBoundingClientRect();
      if (!r?.width) continue;
      if (r.left < mx || r.right > innerWidth - mx || r.top < my || r.bottom > innerHeight - my) bad.push(`${q} outside the safe edge`);
      for (const [o, b] of boxes) if (Math.min(r.right, b.right) - Math.max(r.left, b.left) > 2 && Math.min(r.bottom, b.bottom) - Math.max(r.top, b.top) > 2) bad.push(`${q} over ${o}`);
      boxes.push([q, r]);
    }
    return { seen: boxes.map(([q]) => q), bad };
  }, names);
  const measure = async (name, names, need) => {
    const l = await layout(names);
    const missing = need.filter((q) => !l.seen.includes(q));
    check(`${name}: shown, inside the edge, no overlap`, !l.bad.length && !missing.length, [...l.bad, ...missing.map((q) => q + " missing")].join("; "));
  };
  /** Height on screen of a piece of text, as it would be on a 1080p picture. */
  const size = (q) => page.evaluate((q) => { const e = document.querySelector(q); if (!e) return 0; const z = e.currentCSSZoom ?? 1; return (parseFloat(getComputedStyle(e).fontSize) * z * 1080) / innerHeight; }, q);
  const readable = async (name, q, least) => { const s = await size(q); check(`${name} is readable`, s >= least, `${s.toFixed(1)}px at 1080p, needs ${least}`); };
  const click = (re) => page.evaluate((s) => { const r = new RegExp(s); const b = [...document.querySelectorAll("button")].find((x) => !x.disabled && r.test(x.textContent.trim())); b?.click(); return !!b; }, re);

  // character creation, then the world
  await page.goto(url);
  await page.waitForSelector(".vm-title");
  await click("^Single Player");
  await page.waitForSelector(".vm-select, .vm-creator");
  await frames(20);
  if (!(await page.$(".vm-creator:not(.vm-select)"))) await click("^New Character");
  await page.waitForSelector(".vm-creator:not(.vm-select)");
  await frames(6);
  const fit = await page.evaluate(() => { const p = document.querySelector(".vm-creator:not(.vm-select) .vm-creator-panel"); return [p.scrollHeight, p.clientHeight]; });
  check("character creation fits without scrolling", fit[0] <= fit[1] + 1, `${fit[0]} in ${fit[1]}`);
  await shot("creator");
  await h.enter("Sofa");
  await V("god", true);
  await frames(20);
  await V("give", "cons_bandage", 2);
  await frames(10);
  await measure("play", [".vm-vitals", ".vm-compass", ".vm-minimap", ".vm-hotbar", ".vm-pad-hints", ".vm-tracker", ".vm-toast"], [".vm-vitals", ".vm-hotbar", ".vm-pad-hints"]);
  check("health, stamina and hunger are up", (await page.evaluate(() => document.querySelectorAll(".vm-vitals .vm-vbar").length)) >= 3);
  check("no touch controls", await page.evaluate(() => [...document.querySelectorAll(".vm-attack, .vm-dodge, .vm-stick, .vm-eye, .vm-topright, .vm-block, .vm-lock")].every((e) => !e.getClientRects().length)));
  await readable("vitals text", ".vm-vitals", 20);
  await shot("play");

  // someone speaking
  const n = await page.evaluate(() => window.__veyr.npc("sera") ?? window.__veyr.npc("tanic"));
  // the opening scene puts the player somewhere else a moment later: goes again until the talk opens
  for (let i = 0; i < 6 && !(await page.$(".vm-talk")); i++) {
    await V("teleport", n.x + 1.2, n.z, "over"); await frames(15);
    await press(2);
    await page.waitForSelector(".vm-talk", { timeout: 8000 }).catch(() => {});
  }
  await frames(20);
  await measure("talk", [".vm-talk", ".vm-pad-hints"], [".vm-talk", ".vm-pad-hints"]);
  await readable("dialogue", ".vm-talk p", 30);
  await shot("talk");
  // B finishes a line; a talk waiting on an answer is answered with its last reply, by D-pad and A
  for (let k = 0; k < 20 && (await V("state")).mode !== "play"; k++) {
    if (await page.$(".vm-reply")) { for (let d = 0; d < 4; d++) await press(13); await press(0); }
    else await press(1);
    await frames(8);
  }
  check("the talk can be answered and left by controller", (await V("state")).mode === "play");

  // a boss, its bar and what it says
  await V("setLevel", 20);
  const b = await V("bossState", "bram");
  await V("teleport", b.x, b.z - 5, "over");
  await page.waitForSelector(".vm-boss", { timeout: 60000 }).catch(() => {});
  await frames(10);
  // a subtitle stood in the boss's own line, so it can be measured whenever the fight happens to speak
  await page.evaluate(() => { if (!document.querySelector(".vm-bossline")) { const d = document.createElement("div"); d.className = "vm-bossline"; d.textContent = "“You walk among roots older than your name. Turn back.”"; d.style.animation = "none"; document.querySelector(".vm-root").append(d); } });
  await measure("boss", [".vm-vitals", ".vm-boss", ".vm-minimap", ".vm-bossline", ".vm-hotbar", ".vm-pad-hints"], [".vm-boss", ".vm-bossline"]);
  await readable("boss subtitle", ".vm-bossline", 30);
  await shot("boss");

  const errors = h.errors.filter((e) => !/favicon|net::ERR/.test(e));
  check("no page errors", !errors.length, errors.slice(0, 2).join("; "));
  await h.browser.close();
}
console.log(failed ? `${failed} failed` : "all passed (simulated controller, software renderer: not a console or a television)");
process.exit(failed ? 1 : 0);
