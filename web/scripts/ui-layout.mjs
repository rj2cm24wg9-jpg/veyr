// U-20 / CL-03 screen test: nothing on the play HUD overlaps anything else on a phone.
//   node scripts/ui-layout.mjs [--url http://127.0.0.1:4173/] [--out dir] [--flag 0|1] [--only 568x320]
// Stands by a cache with a foe near, so that the prompt, a hint and the objective are all up, then
// compares bounding boxes at two notched phone sizes, a landscape touch tablet and two desktops.
// The compact landscape phone also checks progressed, boss and hint HUDs with and without a notch.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { arg, open } from "./lib/harness.mjs";

const out = arg("out", "");
const url = arg("url", "http://127.0.0.1:4173/");
const flag = arg("flag", "1") === "1";
// [width, height, touch, insets top right bottom left]
const ALL = [[390, 844, true, [47, 0, 34, 0]], [844, 390, true, [0, 47, 21, 47]], [568, 320, true, [0, 0, 0, 0]], [480, 280, true, [0, 0, 0, 0]], [1024, 768, true, [0, 0, 0, 0]], [1280, 720, false, [0, 0, 0, 0]], [1920, 1080, false, [0, 0, 0, 0]]];
const only = arg("only", "");
const SIZES = only ? ALL.filter(([w, h]) => only.split(",").includes(`${w}x${h}`)) : ALL;
// the compass and objective need this much width to show the heading and the quest marker
const TOP_MIN = 140;
// each selector is one box; elements that may share space are grouped under one parent box
const BOXES = [".vm-vitals", ".vm-top", ".vm-topright", ".vm-minimap", ".vm-hotbar", ".vm-home-entry", ".vm-tip", ".vm-toast", ".vm-prompt", ".vm-attack", ".vm-dodge", ".vm-block", ".vm-ember", ".vm-lock", ".vm-heal", ".vm-stick-ghost", ".vm-rotate"];
let bad = 0;
const ok = (c, m) => { console.log((c ? "ok   " : "FAIL ") + m); if (!c) bad++; };

async function screenshot(s, tag) {
  if (!out) return;
  const cdp = await s.ctx.newCDPSession(s.page);
  const { data } = await cdp.send("Page.captureScreenshot", { format: "png", fromSurface: true, optimizeForSpeed: true });
  await cdp.detach();
  writeFileSync(join(out, `layout-${tag}${flag ? "" : "-off"}.png`), Buffer.from(data, "base64"));
}

async function compactChecks(s, size, promptOnly) {
  const states = promptOnly ? ["stocked"] : ["stocked", "progressed", "boss", "hint"];
  for (const notch of [false, true]) for (const state of states) {
    const tag = `${size}-${state}${notch ? "-notch" : ""}`;
    const result = await s.page.evaluate(({ state, notch, boxes, promptOnly }) => {
      const hud = document.querySelector(".vm-hud");
      const top = hud.querySelector(".vm-top");
      const prompt = document.querySelector(".vm-prompt");
      const cluster = document.querySelector(".vm-cluster");
      const minis = hud.querySelector(".vm-minimap-button");
      const add = (parent, tag, className, html) => {
        const node = Object.assign(document.createElement(tag), { className, innerHTML: html });
        parent.append(node);
        return node;
      };
      const edge = notch ? 47 : 0, bottom = notch ? 21 : 0;
      const fixtures = [add(document.head, "style", "", `
        :root { --sat: 0px !important; --sal: ${edge}px !important; --sar: ${edge}px !important; --sab: ${bottom}px !important; }
        .vm-prompt, .vm-tip, .vm-toast, .vm-place { animation: none !important; }
      `)];
      // Preserve these DOM stand-ins until the screenshot; do not tick game state between states.
      const hide = (element) => {
        if (!element) return;
        element.classList.add("vm-layout-hidden");
        hidden.push(element);
      };
      fixtures[0].textContent += ".vm-layout-hidden { display: none !important; }";
      const hidden = [];
      hide(document.querySelector(".vm-tip"));
      hide(document.querySelector(".vm-toast"));
      hide(top.querySelector(".vm-place"));
      prompt.querySelector("span").textContent = "Talk to the Grave Confessor";
      if (state !== "stocked") {
        const stamina = hud.querySelector(".vm-vbar.stam");
        if (!hud.querySelector(".vm-vbar.mana")) {
          const ember = stamina.cloneNode(true);
          ember.classList.replace("stam", "mana");
          ember.querySelector(".vm-vbar-tag").textContent = "EM";
          stamina.after(ember);
          fixtures.push(ember);
        }
        fixtures.push(add(hud.parentElement, "div", "vm-toast", "Cannot rest while enemies are nearby."));
      }
      if (state !== "stocked" || promptOnly) {
        if (!cluster.querySelector(".vm-ember")) fixtures.push(add(cluster, "button", "vm-btn vm-ember", "✦"));
        if (!cluster.querySelector(".vm-steed")) fixtures.push(add(cluster, "button", "vm-btn vm-steed", "♘"));
      }
      if (state === "progressed") fixtures.push(add(top, "div", "vm-place", "<b>Hearthfen</b><span>The western march</span>"));
      if (state === "boss") {
        hide(top);
        hide(minis);
        fixtures.push(add(hud, "div", "vm-boss", '<div class="vm-boss-name">The Iron Serpent</div><div class="vm-boss-bar"><i style="width:75%"></i></div><div class="vm-boss-phase">Phase Two</div>'));
      }
      if (state === "hint") {
        hide(prompt);
        fixtures.push(add(hud.parentElement, "div", "vm-tip", "<b>Hint</b>Something glints off the road. Caches hold supplies and coin; rune stones tell the land's story."));
      }
      const rect = (el) => el?.getBoundingClientRect();
      const visible = (el) => rect(el)?.width > 0 && getComputedStyle(el).visibility !== "hidden";
      const targets = [".vm-map-opener", ".vm-home-toggle", ".vm-attack", ".vm-dodge", ".vm-block", ".vm-lock", ".vm-heal"];
      const promptHit = state === "hint" || center(prompt, 44);
      if (state !== "stocked" || promptOnly) targets.push(".vm-ember", ".vm-steed");
      const misses = targets.filter(q => !center(document.querySelector(q), 44));
      const slots = [...document.querySelectorAll(".vm-hot-slot")];
      if (slots.length !== 10 || slots.some(el => !center(el, 0))) misses.push("hotbar slots");
      function center(el, min) {
        if (!visible(el)) return false;
        const r = rect(el);
        return r.width >= min && r.height >= 44 && el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
      }
      const checked = promptOnly ? [".vm-prompt", ".vm-stick-ghost", ...targets.slice(2)] : boxes;
      const got = checked.flatMap(q => [...document.querySelectorAll(q)].filter(visible).map(el => ({ q, r: rect(el) })));
      const hits = [];
      for (const [i, a] of got.entries()) for (const b of got.slice(i + 1)) {
        const x = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
        const y = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
        if (x > 1 && y > 1) hits.push(`${a.q}×${b.q} ${Math.round(x)}×${Math.round(y)}px`);
      }
      const outside = got.filter(({ r }) => r.left < edge - .5 || r.right > innerWidth - edge + .5 ||
        r.top < -.5 || r.bottom > innerHeight - bottom + .5).map(({ q }) => q);
      const label = prompt.querySelector("span");
      const promptFits = state === "hint" || (visible(prompt) && label.scrollWidth <= label.clientWidth + 1);
      const missing = [".vm-vitals", ".vm-topright", ".vm-stick-ghost", state === "boss" ? ".vm-boss-bar i" : ".vm-compass",
        ...(state === "progressed" ? [".vm-place"] : []), ...(state === "hint" ? [".vm-tip"] : []),
        ...(state === "stocked" ? [] : [".vm-toast"])].filter(q => !visible(document.querySelector(q)));
      for (const el of hidden) el.dataset.layoutHidden = "";
      for (const el of fixtures) el.dataset.layoutFixture = "";
      return { hits, outside, misses, promptHit, promptFits, missing };
    }, { state, notch, promptOnly, boxes: [...BOXES, ".vm-boss", ".vm-steed"] });
    ok(!result.hits.length, `${tag} no ${promptOnly ? "prompt or control" : "HUD"} overlap (${result.hits.length}) ${result.hits.join(", ")}`);
    if (state !== "hint") ok(result.promptHit, `${tag} the prompt centre is tappable`);
    ok(!result.outside.length, `${tag} every box is inside the safe area ${result.outside.join(", ")}`);
    ok(!result.misses.length, `${tag} all eight slot centres, Map and core controls are tappable ${result.misses.join(", ")}`);
    ok(result.promptFits && !result.missing.length, `${tag} context is visible and the prompt fits ${result.missing.join(", ")}`);
    await screenshot(s, tag);
    await s.page.evaluate(() => {
      document.querySelectorAll("[data-layout-fixture]").forEach(el => el.remove());
      document.querySelectorAll("[data-layout-hidden]").forEach(el => {
        el.classList.remove("vm-layout-hidden");
        delete el.dataset.layoutHidden;
      });
    });
  }
}

if (out) mkdirSync(out, { recursive: true });
for (const [w, h, touch, ins] of SIZES) {
  const compact = w === 568 || w === 480;
  const s = await open({ url, width: w, height: h, touch, storage: flag ? { "veyrmarch.ff.u20": "1" } : {},
    query: compact ? "?bench=1&tier=low&fixed=1&hold=1&batchSteps=1&seed=31" : "" });
  await s.ctx.addInitScript((every) => {
    let api;
    Object.defineProperty(window, "__veyr", { configurable: true, get: () => api, set: value => {
      api = value;
      api?.renderMin?.(every);
    } });
  }, compact ? 90 : 12);
  await s.ctx.addInitScript(([t, r, b, l]) => {
    const css = `:root{--sat:${t}px!important;--sar:${r}px!important;--sab:${b}px!important;--sal:${l}px!important}`;
    const add = () => document.head.appendChild(Object.assign(document.createElement("style"), { textContent: css }));
    document.head ? add() : document.addEventListener("DOMContentLoaded", add);
  }, ins);
  await s.enter("Layout");
  const cache = (await s.V("finds")).find((f) => f.id === "c_over_mill");
  await s.V("teleport", cache.at.x + 1.2, cache.at.z + 1.2, "over");
  // a fresh character carries no hotbar items, so stock the bar the way play does: an equipped
  // weapon, a tool and a healing consumable, then let the HUD settle on them
  await s.V("wield", "wpn_iron_sword");
  await s.V("give", "wpn_stone_pick", 1);
  await s.V("give", "cons_bandage", 3);
  if (compact) {
    await s.V("step", 90);
    await compactChecks(s, `${w}x${h}`, w === 480);
    ok(s.errors.length === 0, `${w}x${h} no page errors ${s.errors.join(" | ")}`);
    await s.browser.close();
    continue;
  }
  await s.settle(4);
  if (!touch || h > 480) {
    await s.page.waitForFunction(() => !!document.querySelector(".vm-tip") || performance.now() > 60000, null, { timeout: 0 }).catch(() => {});
  }
  await s.settle(6);
  // the longest prompt the game can show must still fit
  await s.page.evaluate(() => { const p = document.querySelector(".vm-prompt span"); if (p) p.textContent = "Talk to the Grave Confessor"; });
  // Ember is unlocked later in the story; a new character has no button, so stand one in with the game's own class
  await s.page.evaluate(({ phone, tablet }) => {
    const c = document.querySelector(".vm-cluster");
    if (c && !c.querySelector(".vm-ember")) c.appendChild(Object.assign(document.createElement("button"), { className: "vm-btn vm-ember" }));
    if (phone) {
      if (!document.querySelector(".vm-toast")) {
        const message = Object.assign(document.createElement("div"), { className: "vm-toast", textContent: "Cannot rest while enemies are nearby." });
        message.style.animationDelay = "-0.5s";
        document.querySelector(".vm-hud")?.after(message);
      }
      const stamina = document.querySelector(".vm-vitals .vm-vbar.stam");
      if (stamina && !document.querySelector(".vm-vitals .vm-vbar.mana")) {
        const ember = stamina.cloneNode(true);
        ember.classList.replace("stam", "mana");
        ember.querySelector(".vm-vbar-tag").textContent = "EM";
        stamina.after(ember);
      }
    }
    if ((phone || tablet) && !document.querySelector(".vm-top .vm-place")) {
      const place = Object.assign(document.createElement("div"), { className: "vm-place" });
      place.append(
        Object.assign(document.createElement("b"), { textContent: "Hearthfen" }),
        Object.assign(document.createElement("span"), { textContent: "The western march" }),
      );
      document.querySelector(".vm-top")?.append(place);
    }
  }, { phone: w === 844, tablet: w === 1024 });
  const got = await s.page.evaluate((sel) => sel.map((q) => { const e = document.querySelector(q); if (!e) return null; const r = e.getBoundingClientRect(); const c = getComputedStyle(e); return r.width && c.visibility !== "hidden" && c.display !== "none" ? { q, l: r.left, t: r.top, r: r.right, b: r.bottom } : null; }).filter(Boolean), BOXES);
  const tag = `${w}x${h}`;
  const have = got.map((g) => g.q);
  if (touch) ok(have.includes(".vm-prompt") && have.includes(".vm-attack"), `${tag} the prompt and the attack cluster are up (${have.length} boxes)`);
  ok(have.includes(".vm-vitals") && have.includes(".vm-top"), `${tag} vitals and objective are up`);
  ok(have.includes(".vm-hotbar"), `${tag} the hotbar is up`);
  if (w === 1024) {
    ok(await s.page.locator(".vm-objective span").isVisible(), `${tag} the objective sublabel is up`);
    ok(await s.page.locator(".vm-top .vm-place").isVisible(), `${tag} the region title is up`);
  }
  if (w === 844) {
    ok(have.includes(".vm-toast"), `${tag} the toast is up alongside the prompt`);
    ok(await s.page.locator(".vm-vitals .vm-vbar.mana").isVisible(), `${tag} the Ember row is up`);
    ok(await s.page.locator(".vm-top .vm-place").isVisible(), `${tag} the region title is up`);
  }
  const top = got.find((g) => g.q === ".vm-top");
  if (top) ok(top.r - top.l >= TOP_MIN, `${tag} the compass is at least ${TOP_MIN}px wide (${Math.round(top.r - top.l)}px)`);
  const hits = [];
  for (let i = 0; i < got.length; i++) for (let j = i + 1; j < got.length; j++) {
    const a = got[i], b = got[j];
    const x = Math.min(a.r, b.r) - Math.max(a.l, b.l), y = Math.min(a.b, b.b) - Math.max(a.t, b.t);
    if (x > 1 && y > 1) hits.push(`${a.q}×${b.q} ${Math.round(x)}×${Math.round(y)}px`);
  }
  ok(hits.length === 0, `${tag} no two HUD boxes overlap ${hits.join(", ")}`);
  const promptFits = await s.page.locator(".vm-prompt span").evaluateAll((labels) =>
    labels.every((label) => label.scrollWidth <= label.clientWidth + 1));
  if (tag === "844x390") ok(promptFits, `${tag} the interaction prompt fits without truncation`);
  const outside = got.filter((g) => g.l < ins[3] - 0.5 || g.t < ins[0] - 0.5 || g.r > w - ins[1] + 0.5 || g.b > h - ins[2] + 0.5).map((g) => g.q);
  ok(outside.length === 0, `${tag} every box is inside the safe area ${outside.join(", ")}`);
  ok(s.errors.length === 0, `${tag} no page errors ${s.errors.join(" | ")}`);
  if (w === 1024) {
    await s.page.setViewportSize({ width: 600, height: 480 });
    const hit = await s.page.evaluate(() => {
      const nav = document.querySelector(".vm-topright");
      if (!nav) return false;
      const existing = nav.querySelector('[aria-label="Journal"]');
      const journal = existing ?? document.createElement("button");
      if (!existing) {
        journal.className = "vm-icon vm-layout-test-journal";
        journal.setAttribute("aria-label", "Journal");
        nav.querySelector('[aria-label="Bag"]')?.before(journal);
      }
      const slots = [...document.querySelectorAll(".vm-hot-slot")];
      const navBox = nav.getBoundingClientRect();
      const clear = journal.isConnected && slots.length === 10 && slots.every(slot => {
        const r = slot.getBoundingClientRect();
        const outsideNav = r.right <= navBox.left || r.left >= navBox.right ||
          r.bottom <= navBox.top || r.top >= navBox.bottom;
        return outsideNav && slot.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
      });
      return clear;
    });
    ok(hit, "600x480 touch navigation leaves all ten slot centres tappable");
    await s.page.setViewportSize({ width: 480, height: 470 });
    const bossClear = await s.page.evaluate(() => {
      const top = document.querySelector(".vm-top");
      if (!top) return false;
      const boss = document.createElement("div");
      boss.className = "vm-boss";
      boss.innerHTML = '<div class="vm-boss-name">The Iron Serpent</div><div class="vm-boss-bar"><i></i></div><div class="vm-boss-phase">Phase Two</div>';
      top.replaceWith(boss);
      const box = boss.getBoundingClientRect();
      const clear = [".vm-hotbar", ".vm-topright"].every(selector => {
        const other = document.querySelector(selector)?.getBoundingClientRect();
        return other && (box.bottom <= other.top || box.top >= other.bottom ||
          box.right <= other.left || box.left >= other.right);
      });
      boss.replaceWith(top);
      document.querySelector(".vm-layout-test-journal")?.remove();
      return clear;
    });
    ok(bossClear, "480x470 touch boss HUD clears the hotbar and navigation");
    await s.page.setViewportSize({ width: w, height: h });
  }
  await screenshot(s, tag);
  if (touch && Math.min(w, h) <= 460) {
    // building: the stick, the pieces and the three actions are all up, apart from each other, and leave the middle clear
    await s.page.evaluate(() => { document.querySelectorAll(".vm-toast, .vm-place").forEach((e) => { e.style.visibility = "hidden"; }); /* React owns them: hidden, never removed */ document.querySelector(".vm-home-toggle").click(); });
    await s.page.waitForSelector(".vm-builder");
    await s.settle(4);
    const built = await s.page.evaluate(() => {
      const parts = [".vm-vitals", ".vm-top", ".vm-topright", ".vm-eye", ".vm-stick-ghost", ".vm-build-picker", ".vm-build-read", ".vm-builder header button", ...[1, 2, 3].map((n) => `.vm-build-actions button:nth-child(${n})`), ".vm-tip"]; // a hint comes and goes, but never sits on a control
      const got = parts.map((q) => ({ q, r: document.querySelector(q)?.getBoundingClientRect() }));
      const missing = got.filter((g) => !g.r?.width && g.q !== ".vm-tip").map((g) => g.q), up = got.filter((g) => g.r?.width), hits = [];
      up.forEach((a, i) => up.slice(i + 1).forEach((b) => {
        const x = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left), y = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
        if (x > 1 && y > 1) hits.push(`${a.q}×${b.q} ${Math.round(x)}×${Math.round(y)}px`);
      }));
      const mid = { l: innerWidth * 0.35, r: innerWidth * 0.65, t: innerHeight * 0.3, b: innerHeight * 0.65 };
      const over = up.filter(({ q, r }) => q !== ".vm-tip" && q !== ".vm-top" /* the compass keeps its own lane upright */ && r.left < mid.r && r.right > mid.l && r.top < mid.b && r.bottom > mid.t).map((g) => g.q);
      return { missing, hits, over };
    });
    ok(!built.missing.length, `${tag} build mode has the stick and every control ${built.missing.join(", ")}`);
    ok(!built.hits.length, `${tag} no two build controls overlap ${built.hits.join(", ")}`);
    ok(!built.over.length, `${tag} the middle of the screen is clear while building ${built.over.join(", ")}`);
    await screenshot(s, `${tag}-build`);
  }
  await s.browser.close();
}
process.exit(bad ? 1 : 0);
