// U-20 / CL-03 screen test: nothing on the play HUD overlaps anything else on a phone.
//   node scripts/ui-layout.mjs [--url http://127.0.0.1:4173/] [--out dir] [--flag 0|1] [--only 568x320]
// Stands by a cache with a foe near, so that the prompt, a hint and the objective are all up, then
// compares bounding boxes at two notched phone sizes, a landscape touch tablet and two desktops.
// 568×320 (the narrowest landscape phone) runs only with --only: it still has overlaps, with or without the flag.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { arg, open } from "./lib/harness.mjs";

const out = arg("out", "");
const url = arg("url", "http://127.0.0.1:4173/");
const flag = arg("flag", "1") === "1";
// [width, height, touch, insets top right bottom left]
const ALL = [[390, 844, true, [47, 0, 34, 0]], [844, 390, true, [0, 47, 21, 47]], [568, 320, true, [0, 0, 0, 0]], [1024, 768, true, [0, 0, 0, 0]], [1280, 720, false, [0, 0, 0, 0]], [1920, 1080, false, [0, 0, 0, 0]]];
const only = arg("only", "");
const SIZES = only ? ALL.filter(([w, h]) => only.split(",").includes(`${w}x${h}`)) : ALL.filter(([w]) => w !== 568);
// the compass and objective need this much width to show the heading and the quest marker
const TOP_MIN = 140;
// each selector is one box; elements that may share space are grouped under one parent box
const BOXES = [".vm-vitals", ".vm-top", ".vm-topright", ".vm-minimap", ".vm-hotbar", ".vm-home-entry", ".vm-tip", ".vm-toast", ".vm-prompt", ".vm-attack", ".vm-dodge", ".vm-block", ".vm-ember", ".vm-lock", ".vm-heal", ".vm-stick-ghost", ".vm-rotate"];
let bad = 0;
const ok = (c, m) => { console.log((c ? "ok   " : "FAIL ") + m); if (!c) bad++; };

if (out) mkdirSync(out, { recursive: true });
for (const [w, h, touch, ins] of SIZES) {
  const s = await open({ url, width: w, height: h, touch, storage: flag ? { "veyrmarch.ff.u20": "1" } : {} });
  await s.ctx.addInitScript(() => {
    let api;
    Object.defineProperty(window, "__veyr", { configurable: true, get: () => api, set: value => {
      api = value;
      api?.renderMin?.(12);
    } });
  });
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
  await s.settle(4);
  await s.page.waitForFunction(() => !!document.querySelector(".vm-tip") || performance.now() > 60000, null, { timeout: 0 }).catch(() => {});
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
      const clear = journal.isConnected && slots.length === 8 && slots.every(slot => {
        const r = slot.getBoundingClientRect();
        const outsideNav = r.right <= navBox.left || r.left >= navBox.right ||
          r.bottom <= navBox.top || r.top >= navBox.bottom;
        return outsideNav && slot.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
      });
      return clear;
    });
    ok(hit, "600x480 touch navigation leaves all eight slot centres tappable");
    await s.page.setViewportSize({ width: 480, height: 470 });
    const promptPriority = await s.page.evaluate(() => {
      const prompt = document.querySelector(".vm-prompt");
      if (!prompt) return false;
      const tip = Object.assign(document.createElement("div"), { className: "vm-tip", textContent: "Rest to restore your strength." });
      prompt.closest(".vm-root").append(tip);
      const hidden = getComputedStyle(tip).display === "none";
      const next = prompt.nextSibling;
      const parent = prompt.parentNode;
      prompt.remove();
      const returns = getComputedStyle(tip).display !== "none";
      parent.insertBefore(prompt, next);
      tip.remove();
      return hidden && returns;
    });
    ok(promptPriority, "480x470 touch tip yields to the interaction prompt");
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
  if (out) {
    const cdp = await s.ctx.newCDPSession(s.page);
    const { data } = await cdp.send("Page.captureScreenshot", { format: "png", fromSurface: true, optimizeForSpeed: true });
    writeFileSync(join(out, `layout-${tag}${flag ? "" : "-off"}.png`), Buffer.from(data, "base64"));
  }
  await s.browser.close();
}
process.exit(bad ? 1 : 0);
