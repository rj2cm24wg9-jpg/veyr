// The television profile measured at 720p, 1080p, 1440p and 4K (Chromium, software renderer; simulated controller).
// Checks layout only: the screen's safe edge, overlaps, text size and that character creation fits; and in each menu
// (settings, pause, inventory, crafting, equipment, map, journal) clipping, wording, and a D-pad walk to every control.
//   node scripts/tv-hud.mjs --url http://127.0.0.1:4173/ --out tv-out [--sizes 1920x1080,3840x2160]
import { mkdirSync } from "node:fs";
import { arg, open } from "./lib/harness.mjs";

const url = arg("url", "http://127.0.0.1:4173/"), out = arg("out", "tv-out");
const sizes = arg("sizes", "1280x720,1920x1080,2560x1440,3840x2160").split(",").map((s) => s.split("x").map(Number));
mkdirSync(out, { recursive: true });
let failed = 0;
const check = (name, ok, note = "") => { if (!ok) failed++; console.log(`${ok ? "ok  " : "FAIL"} ${name}${note ? "  " + note : ""}`); };

const only = arg("only", "all"); // "menus" skips the play, talk and boss scenes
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
  /** An open menu: inside the safe edge, nothing cut off, nothing said about touching, and text big enough. */
  const screen = async (name, { walk = true } = {}) => {
    await frames(10);
    await shot(name);
    const r = await page.evaluate(() => {
      const panel = [...document.querySelectorAll(".vm-panel, .vm-settings-modal")].filter((e) => e.getClientRects().length).pop();
      if (!panel) return null;
      const p = panel.getBoundingClientRect(), mx = innerWidth * 0.029, my = innerHeight * 0.029, out = [];
      if (p.left < mx || p.right > innerWidth - mx || p.top < my || p.bottom > innerHeight - my) out.push(`panel outside the safe edge ${[p.left, p.top, innerWidth - p.right, innerHeight - p.bottom].map(Math.round)}`);
      const hints = document.querySelector(".vm-pad-hints")?.getBoundingClientRect();
      if (hints?.width && hints.top < p.bottom - 2 && hints.bottom > p.top && hints.left < p.right && hints.right > p.left) out.push(`button row over the panel by ${Math.round(p.bottom - hints.top)}px`);
      const label = (e) => `${e.tagName.toLowerCase()}.${[...e.classList].join(".")} "${(e.textContent || "").trim().slice(0, 30)}"`;
      let small = 99, smallest = "";
      for (const e of panel.querySelectorAll("*")) {
        const b = e.getBoundingClientRect();
        if (!b.width || e.closest("details:not([open]) > :not(summary), svg")) continue;
        const cs = getComputedStyle(e);
        // sideways only: a list that scrolls down is meant to
        if (e.scrollWidth > e.clientWidth + 2 && cs.overflowX !== "visible" && e.clientWidth > 1) out.push(`cut off sideways: ${label(e)} ${e.scrollWidth}/${e.clientWidth}`);
        if ([...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim().length > 1)) {
          const px = (parseFloat(cs.fontSize) * (e.currentCSSZoom ?? 1) * 1080) / innerHeight;
          if (px < small) { small = px; smallest = label(e); }
        }
      }
      const said = panel.innerText.match(/[^.\n]*\b(tap|taps|click|swipe|drag|mouse|thumb|touchscreens?|press Esc|keyboard)\b[^.\n]*/gi);
      if (said) out.push(`wording: ${[...new Set(said)].join(" / ")}`);
      return { out: [...new Set(out)], small, smallest };
    });
    check(`${name}: inside the edge, nothing cut off, controller wording`, r && !r.out.length, r ? r.out.join("; ") : "no panel");
    if (r) check(`${name}: smallest text`, r.small >= 20, `${r.small.toFixed(1)}px at 1080p, needs 20 (${r.smallest})`);
    if (walk) await tour(name);
  };
  /**
   * Tries all four directions (and A on an item, which only moves) from every control the highlight can get to, so what is never reached is truly out of
   * reach of the D-pad, and looks at each stop to see that the ring round it is not cut off.
   */
  const tour = async (name) => {
    const here = () => page.evaluate(() => {
      const root = [...document.querySelectorAll(".vm-panel")].filter((e) => e.getClientRects().length).pop();
      const label = (e) => (e.getAttribute("aria-label") || e.textContent || e.tagName).trim().replace(/\s+/g, " ").slice(0, 44);
      const all = [...(root?.querySelectorAll("button:not(:disabled), input:not(:disabled):not([type=file]), summary, [role=button][tabindex='0']") ?? [])]
        .filter((e) => e.getBoundingClientRect().width && !(e.tagName !== "SUMMARY" && e.closest("details:not([open])")) && !(e.matches("[role=button]") && e.querySelector("button")));
      // two controls may share a name: the order on the page tells them apart
      const key = (e) => `${label(e)}#${all.filter((o) => label(o) === label(e)).indexOf(e)}`;
      const e = document.querySelector("[data-pad-focus]");
      if (!e) return { at: null, all: all.map(key) };
      const b = e.getBoundingClientRect();
      let l = 0, t = 0, r = innerWidth, d = innerHeight;
      for (let a = e.parentElement; a; a = a.parentElement) {
        const cs = getComputedStyle(a);
        if (cs.overflowY !== "visible" || cs.overflowX !== "visible") { const c = a.getBoundingClientRect(); l = Math.max(l, c.left); t = Math.max(t, c.top); r = Math.min(r, c.right); d = Math.min(d, c.bottom); }
      }
      // how far outside the control its ring reaches; a couple of pixels either way is rounding
      const ring = getComputedStyle(e), g = Math.max(0, parseFloat(ring.outlineOffset) + parseFloat(ring.outlineWidth)) * (e.currentCSSZoom ?? 1) - 2;
      const cut = Math.max(l - (b.left - g), t - (b.top - g), b.right + g - r, b.bottom + g - d);
      return { at: key(e), all: all.map(key), cut: cut > 1 ? Math.round(cut) : 0, slider: e.type === "range", item: e.matches(".vm-item, .vm-craft-pick") };
    });
    const edges = new Map(), seen = new Set(), unseen = new Map(), wanted = new Set();
    let h = await here();
    for (let k = 0; k < 450 && h.at; k++) {
      seen.add(h.at);
      for (const a of h.all) wanted.add(a);
      if (h.cut) unseen.set(h.at, h.cut);
      // on an item or a recipe, A goes to its buttons: that is a move, not a use
      if (!edges.has(h.at)) edges.set(h.at, new Map((h.slider ? [12, 13] : h.item ? [0, 12, 13, 14, 15] : [12, 13, 14, 15]).map((d) => [d, null])));
      // the nearest control, over moves already made, that still has a direction to try
      const open = (n) => [...(edges.get(n) ?? [])].find(([, to]) => to === null)?.[0];
      let dir = open(h.at);
      if (dir === undefined) {
        const queue = [[h.at, undefined]], been = new Set([h.at]);
        while (queue.length && dir === undefined) {
          const [n, first] = queue.shift();
          for (const [d, to] of edges.get(n) ?? []) {
            if (!to || been.has(to)) continue;
            been.add(to);
            if (open(to) !== undefined) { dir = first ?? d; break; }
            queue.push([to, first ?? d]);
          }
        }
      }
      if (dir === undefined) break;
      const from = h.at;
      await press(dir);
      h = await here();
      edges.get(from).set(dir, h.at ?? from);
    }
    // a button that belongs to the chosen item comes and goes with it: only what is still there has to be reached
    const end = (await here()).all;
    const missed = end.filter((a) => !seen.has(a));
    check(`${name}: every control reached by D-pad (${seen.size})`, seen.size > 0 && !missed.length, missed.join(" | "));
    check(`${name}: the highlight is never cut off`, !unseen.size, [...unseen].slice(0, 6).map(([n, c]) => `${n} by ${c}px`).join(" | "));
  };
  const click = (re) => page.evaluate((s) => { const r = new RegExp(s); const b = [...document.querySelectorAll("button")].find((x) => !x.disabled && r.test(x.textContent.trim())); b?.click(); return !!b; }, re);

  // character creation, then the world
  await page.goto(url);
  await page.waitForSelector(".vm-title");
  await click("^Settings");
  await page.waitForSelector(".vm-settings");
  await screen("title-settings");
  for (let k = 0; k < 4 && (await page.$(".vm-settings")); k++) { await press(1); await frames(8); }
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
  if (only !== "menus") {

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

  }

  // the menus, opened by their buttons; RB walks the journal's sections
  const shut = async () => { for (let k = 0; k < 6 && (await V("state")).mode !== "play"; k++) { await press(1); await frames(8); } };
  await V("give", "mat_wood", 30); await V("give", "mat_stone", 30); await V("give", "mat_flint", 10); await V("give", "mat_fibre", 10);
  for (const [button, name] of [[9, "pause"], [12, "inventory"], [13, "crafting"], [8, "equipment"], [15, "map"], [14, "quests"]]) {
    await shut(); await frames(8);
    await press(button);
    await page.waitForSelector(".vm-panel", { timeout: 15000 }).catch(() => {});
    await screen(name);
    if (name === "quests")
      for (let t = 1; t < 9; t++) {
        await press(5); await frames(6);
        const tab = await page.evaluate(() => document.querySelector(".vm-tabs button.on")?.textContent.replace(/[^A-Za-z]/g, "").toLowerCase());
        if (!tab || tab === "quests") break;
        await screen(`journal-${tab}`, { walk: tab === "talents" });
      }
  }
  await shut();

  if (only !== "menus") {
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
  }

  const errors = h.errors.filter((e) => !/favicon|net::ERR/.test(e));
  check("no page errors", !errors.length, errors.slice(0, 2).join("; "));
  await h.browser.close();
}
console.log(failed ? `${failed} failed` : "all passed (simulated controller, software renderer: not a console or a television)");
process.exit(failed ? 1 : 0);
