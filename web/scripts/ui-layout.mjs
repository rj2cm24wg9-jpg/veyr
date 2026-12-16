// HUD layout test: nothing on the play HUD overlaps anything else, or leaves the safe area, at any size.
//   node scripts/ui-layout.mjs [--url http://127.0.0.1:4173/] [--out dir] [--only 568x320,390x844]
// Stands by a cache so that the prompt, a hint and the objective are all up, forces every optional
// control on (ember, heal, hold-a-foe, steed, a full hotbar) as the worst case, then compares bounding boxes at
// phone landscape and portrait with notch insets, a small phone, tablets in both orientations, and desktop.
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { arg, open } from "./lib/harness.mjs";

const out = arg("out", "");
const url = arg("url", "http://127.0.0.1:4173/");
// [width, height, touch, insets top right bottom left]
const ALL = [[390, 844, true, [47, 0, 34, 0]], [360, 640, true, [24, 0, 0, 0]], [844, 390, true, [0, 47, 21, 47]], [667, 375, true, [0, 0, 0, 0]], [568, 320, true, [0, 0, 0, 0]], [768, 1024, true, [0, 0, 20, 0]], [1024, 768, true, [0, 0, 0, 0]], [1280, 720, false, [0, 0, 0, 0]], [1920, 1080, false, [0, 0, 0, 0]]];
const only = arg("only", "");
const SIZES = only ? ALL.filter(([w, h]) => only.split(",").includes(`${w}x${h}`)) : ALL;
// each selector is one box; elements that may share space are grouped under one parent box
const BOXES = [".vm-vitals", ".vm-quest", ".vm-compass", ".vm-place", ".vm-nav", ".vm-minimap-button", ".vm-tip", ".vm-toast", ".vm-prompt", ".vm-rail-row", ".vm-build-entry", ".vm-attack", ".vm-dodge", ".vm-block", ".vm-ember", ".vm-heal", ".vm-lock", ".vm-steed", ".vm-stick-ghost"];
let bad = 0;
const ok = (c, m) => { console.log((c ? "ok   " : "FAIL ") + m); if (!c) bad++; };

if (out) mkdirSync(out, { recursive: true });
// one game session per input kind (opening the single player save takes a while); each size resizes the same page
for (const touch of [true, false]) {
  const group = SIZES.filter((z) => z[2] === touch);
  if (!group.length) continue;
  const s = await open({ url, width: group[0][0], height: group[0][1], touch });
  await s.enter("Layout");
  const cache = (await s.V("finds")).find((f) => f.id === "c_over_mill");
  await s.V("teleport", cache.at.x + 1.2, cache.at.z + 1.2, "over");
  await s.settle(6);
  for (const [w, h, , ins] of group) {
  await s.page.setViewportSize({ width: w, height: h });
  await s.page.evaluate(([t, r, b, l]) => { for (const [k, v] of [["--sat", t], ["--sar", r], ["--sab", b], ["--sal", l]]) document.documentElement.style.setProperty(k, v + "px", "important"); }, ins);
  await s.settle(3);
  // the longest prompt the game can show must still fit
  await s.page.evaluate(() => { const p = document.querySelector(".vm-prompt span"); if (p) p.textContent = "Talk to the Grave Confessor"; });
  // the optional controls are unlocked later in the story, and notices come and go: stand each in with the game's own classes, so the layout is tested at its fullest
  await s.page.evaluate(() => {
    const ui = document.querySelector(".vm-ui");
    const add = (parent, cls, html, tag = "div") => { if (parent && !parent.querySelector("." + cls.split(" ")[0])) parent.appendChild(Object.assign(document.createElement(tag), { className: cls, innerHTML: html })); };
    const c = document.querySelector(".vm-cluster");
    for (const [slot, name] of [["3", "ember"], ["4", "heal"], ["5", "lock"], ["6", "steed"]]) add(c, `vm-btn vm-slot-${slot} vm-${name}`, "", "button");
    add(document.querySelector(".vm-dock-row"), "vm-rail", '<div class="vm-rail-row">' + [1, 2, 3, 4, 5, 6, 7, 8].map((i) => `<button class="vm-hot-slot${i === 1 ? " is-selected is-shown" : ""}"></button>`).join("") + "</div>");
    add(document.querySelector(".vm-top"), "vm-place", "<b>Hearthfen</b><span>The ash village</span>");
    add(ui?.parentElement, "vm-tip", "<b>Hint</b>Hold the strike button for a heavy blow");
    add(ui?.parentElement, "vm-toast", "Picked up Flint");
    add(document.querySelector(".vm-left"), "vm-realm", '<button class="vm-realm-chip">ZML7LY <em>2</em></button>');
    for (const el of document.querySelectorAll(".vm-tip, .vm-toast, .vm-place")) el.style.animation = "none";
  });
  await s.settle(2);
  const got = await s.page.evaluate((sel) => sel.map((q) => { const e = document.querySelector(q); if (!e) return null; const r = e.getBoundingClientRect(); const c = getComputedStyle(e); return r.width && c.visibility !== "hidden" && c.display !== "none" ? { q, l: r.left, t: r.top, r: r.right, b: r.bottom } : null; }).filter(Boolean), BOXES);
  const tag = `${w}x${h}`;
  const have = got.map((g) => g.q);
  ok(have.includes(".vm-prompt") && have.includes(".vm-attack"), `${tag} the prompt and the attack cluster are up (${have.length} boxes)`);
  ok(have.includes(".vm-vitals") && have.includes(".vm-nav") && have.includes(".vm-minimap-button"), `${tag} vitals, menus and minimap are up`);
  // every button is a comfortable target
  const small = await s.page.evaluate(() => [...document.querySelectorAll(".vm-ui button")].filter((b) => { const r = b.getBoundingClientRect(); return r.width && (r.width < 38 || r.height < 38) && !b.classList.contains("vm-rail-step"); }).map((b) => (b.className || b.getAttribute("aria-label")) + " " + Math.round(b.getBoundingClientRect().width) + "x" + Math.round(b.getBoundingClientRect().height)));
  ok(small.length === 0, `${tag} no HUD button is under 38px ${small.join(", ")}`);
  const hits = [];
  for (let i = 0; i < got.length; i++) for (let j = i + 1; j < got.length; j++) {
    const a = got[i], b = got[j];
    // round-ish buttons on the thumb arc: compare centres and radii, not corners
    const arc = (q) => /^\.vm-(attack|dodge|block|ember|heal|lock|steed)$/.test(q);
    if (arc(a.q) && arc(b.q)) { const d = Math.hypot((a.l + a.r - b.l - b.r) / 2, (a.t + a.b - b.t - b.b) / 2); if (d < (a.r - a.l + b.r - b.l) / 2 - 1) hits.push(`${a.q}×${b.q} centres ${Math.round(d)}px`); continue; }
    const x = Math.min(a.r, b.r) - Math.max(a.l, b.l), y = Math.min(a.b, b.b) - Math.max(a.t, b.t);
    if (x > 1 && y > 1) hits.push(`${a.q}×${b.q} ${Math.round(x)}×${Math.round(y)}px`);
  }
  ok(hits.length === 0, `${tag} no two HUD boxes overlap ${hits.join(", ")}`);
  const outside = got.filter((g) => g.l < ins[3] - 0.5 || g.t < ins[0] - 0.5 || g.r > w - ins[1] + 0.5 || g.b > h - ins[2] + 0.5).map((g) => g.q);
  ok(outside.length === 0, `${tag} every box is inside the safe area ${outside.join(", ")}`);
  ok(s.errors.length === 0, `${tag} no page errors ${s.errors.join(" | ")}`);
  if (out) await s.page.screenshot({ path: join(out, `layout-${tag}.png`) });
  }
  await s.browser.close();
}
process.exit(bad ? 1 : 0);
