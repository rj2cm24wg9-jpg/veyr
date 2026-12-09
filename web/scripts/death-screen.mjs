// U-16 screen test: death and respawn screen at 1280×720, 390×844 and 844×390.
//   node scripts/death-screen.mjs [--url http://127.0.0.1:4173/] [--out dir]
// Kills the player via __veyr.takeBlow, checks content, bounding boxes, safe-area fit,
// touch target size, screenshots each size, and verifies keyboard / button respawn.
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { arg, open } from "./lib/harness.mjs";

const out = arg("out", "");
const url = arg("url", "http://127.0.0.1:4173/");
// [width, height, touch, insets top right bottom left, wakeMethod]
const SIZES = [
  [1280, 720, false, [0, 0, 0, 0], "enter"],
  [390, 844, true, [47, 0, 34, 0], "click"],
  [844, 390, true, [0, 47, 21, 47], "keyE"],
];
let bad = 0;
const ok = (c, m) => { console.log((c ? "ok   " : "FAIL ") + m); if (!c) bad++; };

if (out) mkdirSync(out, { recursive: true });
for (const [w, h, touch, ins, wakeMethod] of SIZES) {
  const tag = `${w}x${h}`;
  const s = await open({ url, width: w, height: h, touch, storage: { "veyrmarch.ff.u01": "1", "veyrmarch.ff.u20": "1" } });
  await s.ctx.addInitScript(([t, r, b, l]) => {
    const css = `:root{--sat:${t}px!important;--sar:${r}px!important;--sab:${b}px!important;--sal:${l}px!important}`;
    const add = () => document.head.appendChild(Object.assign(document.createElement("style"), { textContent: css }));
    document.head ? add() : document.addEventListener("DOMContentLoaded", add);
  }, ins);

  await s.enter("Fallen");
  // First blow may end the new-character cold open; if so, wait to wake in Hearthfen and strike again.
  let blow = await s.V("takeBlow", 99999, "wolf");
  if (!blow.dead) {
    await s.page.waitForFunction(() => window.__veyr.state().mode === "play" && window.__veyr.state().hp > 0);
    await s.settle(12);
    blow = await s.V("takeBlow", 99999, "wolf");
  }
  await s.page.waitForSelector(".vm-dead-card");
  await s.page.evaluate(() => document.fonts.ready);
  await s.settle(8);

  const info = await s.page.evaluate(() => {
    const card = document.querySelector(".vm-dead-card");
    const rect = (sel) => {
      const el = document.querySelector(sel);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { sel, l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height, text: el.textContent?.trim() ?? "" };
    };
    const boxes = [".vm-dead-head", '[data-death-box="wake"]', '[data-death-box="kept"]', ".vm-dead-wake"].map(rect).filter(Boolean);
    const rot = document.querySelector(".vm-rotate");
    const rotVis = !!(rot && rot.getBoundingClientRect().width > 0 && getComputedStyle(rot).display !== "none");
    const cr = card ? card.getBoundingClientRect() : null;
    return {
      card: cr ? { l: cr.left, t: cr.top, r: cr.right, b: cr.bottom, w: cr.width, h: cr.height, overX: card.scrollWidth > card.clientWidth + 1, overY: card.scrollHeight > card.clientHeight + 1 } : null,
      title: document.querySelector(".vm-dead-title")?.textContent?.trim() ?? "",
      cause: document.querySelector(".vm-dead-cause")?.textContent?.trim() ?? "",
      wake: document.querySelector('[data-death-box="wake"]')?.textContent?.trim() ?? "",
      kept: document.querySelector('[data-death-box="kept"]')?.textContent?.trim() ?? "",
      rotVis,
      boxes,
    };
  });

  ok(blow.dead && !!info.card, `${tag} death screen renders after lethal blow`);
  ok(/you fell/i.test(info.title), `${tag} shows "You fell" title (${info.title})`);
  ok(info.cause.includes("Forest Wolf"), `${tag} names what felled the player (${info.cause})`);
  ok(info.wake.includes("Hearthfen bedroll") || info.wake.includes("Ruined shrine"), `${tag} shows wake destination (${info.wake})`);
  ok(info.kept.includes("Nothing lost") && info.kept.includes("Much-Buried"), `${tag} shows kept items and Much-Buried progress`);

  if (info.card) {
    const inSafe = info.card.l >= ins[3] - 0.5 && info.card.t >= ins[0] - 0.5 && info.card.r <= w - ins[1] + 0.5 && info.card.b <= h - ins[2] + 0.5;
    ok(inSafe, `${tag} death card fits inside safe area (${Math.round(info.card.l)},${Math.round(info.card.t)}..${Math.round(info.card.r)},${Math.round(info.card.b)})`);
    ok(!info.card.overX && !info.card.overY, `${tag} death card has no clipped overflow (overX=${info.card.overX}, overY=${info.card.overY})`);
  }

  const hits = [];
  for (let i = 0; i < info.boxes.length; i++) {
    for (let j = i + 1; j < info.boxes.length; j++) {
      const a = info.boxes[i], b = info.boxes[j];
      const ox = Math.min(a.r, b.r) - Math.max(a.l, b.l);
      const oy = Math.min(a.b, b.b) - Math.max(a.t, b.t);
      if (ox > 1 && oy > 1) hits.push(`${a.sel}×${b.sel} ${Math.round(ox)}×${Math.round(oy)}px`);
    }
  }
  ok(hits.length === 0, `${tag} no internal death-screen boxes overlap ${hits.join(", ")}`);
  ok(!info.rotVis, `${tag} rotate hint does not cover the death screen`);

  const btn = info.boxes.find((b) => b.sel === ".vm-dead-wake");
  ok(!!btn && btn.h >= 43.5, `${tag} wake button meets 44px touch target (${btn ? Math.round(btn.h) : 0}px)`);

  if (out) await s.page.screenshot({ path: join(out, `death-${tag}.png`) });

  // Verify respawn works via Enter, button click/tap, or E key
  if (wakeMethod === "enter") await s.page.keyboard.press("Enter");
  else if (wakeMethod === "keyE") await s.page.keyboard.press("KeyE");
  else await s.page.evaluate(() => document.querySelector(".vm-dead-wake")?.click());

  await s.page.waitForFunction(() => window.__veyr.state().mode === "play" && window.__veyr.state().hp > 0);
  await s.settle(6);
  const after = await s.V("state");
  const gone = await s.page.evaluate(() => !document.querySelector(".vm-dead"));
  ok(after.mode === "play" && after.hp > 0 && gone, `${tag} respawns into play via ${wakeMethod} (hp=${after.hp})`);
  ok(s.errors.length === 0, `${tag} no page errors ${s.errors.join(" | ")}`);

  await s.browser.close();
}
process.exit(bad ? 1 : 0);
