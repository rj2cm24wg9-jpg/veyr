// Building, crafting and the backpack by SIMULATED controller (Chromium, software renderer): the parts added in
// ui/PadBench, a full hotbar, and hold-RT gathering and mining. It proves the wiring, not a real Xbox. The mining
// hooks need a test build: VITE_MP_TEST=1 npm run build, then vite preview. The pad helpers are those of xbox.mjs.
//   node scripts/xbox-build.mjs --url http://127.0.0.1:4173/ --out xbox-build-out [--size 1920x1080]
import { mkdirSync } from "node:fs";
import { arg, open } from "./lib/harness.mjs";

const url = arg("url", "http://127.0.0.1:4173/"), out = arg("out", "xbox-build-out");
const only = arg("only", ""); // --only cancel | invalid | slow: cancel/rotate/refund, refused placement, or two frames a second; each on a fresh bag
const [width, height] = arg("size", "1920x1080").split("x").map(Number);
mkdirSync(out, { recursive: true });
const results = [];
const check = (name, ok, note = "") => { results.push(!!ok); console.log(`${ok ? "ok  " : "FAIL"} ${name}${note !== "" ? "  " + (typeof note === "string" ? note : JSON.stringify(note)) : ""}`); };

// ?bench=1 adds a read of the placed pieces (and pins the quality tier); it does not change what the buttons do
const h = await open({ url: only ? url + (url.includes("?") ? "&" : "?") + "bench=1" : url, width, height, quality: "low", storage: { "veyrmarch.platform": "xbox" } });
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
  // --only slow: hold every frame back by __slow ms, as on a console that draws a couple of frames a second
  window.__slow = 0;
  const next = window.requestAnimationFrame.bind(window), stop = window.cancelAnimationFrame.bind(window), waiting = new Map();
  let id = 0;
  window.requestAnimationFrame = (cb) => {
    const mine = ++id;
    const ask = () => waiting.set(mine, { frame: next((t) => { waiting.delete(mine); cb(t); }) });
    if (window.__slow) waiting.set(mine, { timer: setTimeout(ask, window.__slow) });
    else ask();
    return mine;
  };
  window.cancelAnimationFrame = (n) => { const w = waiting.get(n); if (!w) return; waiting.delete(n); if (w.timer) clearTimeout(w.timer); else stop(w.frame); };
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

  if (!only) {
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

  // ------------------------------------------------ gathering and mining: hold RT, let go, it stops
  const count = async () => (await V("state")).items.reduce((n, i) => n + Number(i.split(":")[1] || 0), 0);
  const stand = async (n, zone, gap) => {
    const side = zone === "mine" ? Math.sign(n.x - 17004) : 1, x = n.x - side * gap, z = n.z - (zone === "mine" ? 1.1 : 0);
    await V("teleport", x, z, zone); await V("face", Math.atan2(n.x - x, n.z - z), 0.3); await V("soloPlace"); await frames(14); // the realm checks where you stand, and a teleport does not tell it
    return V("prompt");
  };
  let spot = null, prompt = "";
  for (const kind of ["wood", "stone", "fibre", "flint", "copper", "tree", "rock", "herb"]) {
    for (const n of (await V("nodes", kind)).filter((n) => n.left >= 3).slice(0, 6)) {
      prompt = await stand(n, "over", 1.2);
      if (/^(Gather|Mine|Chop|Cut|Dig|Quarry|Harvest)\b/.test(prompt)) { spot = { kind, ...n }; break; }
    }
    if (spot) break;
  }
  check("a gathering node shows its prompt", !!spot, prompt);
  if (spot) {
    const left = async () => (await V("nodes", spot.kind)).find((n) => n.id === spot.id)?.left ?? 0;
    const from = await left(), had = await count();
    await set("RT", true);
    const twice = await until(async () => (await left()) <= from - 2, 60000);
    await shot("6-gather-hold");
    await set("RT", false); await frames(30);
    const after = await left(); await frames(60);
    check("holding RT gathers more than once", twice && (await count()) > had, { prompt, from, after, had, now: await count() });
    check("letting RT go stops the gathering", (await left()) === after, [after, await left()]);
  }

  await V("give", "wpn_iron_pick", 1); await frames(8);
  await press("Up"); await until(() => has(".vm-item"), 5000); await frames(4);
  check("the pick is reached in the backpack", await go(/^Iron Pick/), await at());
  await frames(4); await press("X"); await frames(20);
  await shut();
  await V("loadZone", "mine"); await V("teleport", 17000, 5, "mine"); await frames(30);
  check("this realm mines seams", await until(async () => (await V("mining")).available, 30000));
  const seam = (await V("mining")).nodes.find((n) => n.id === "seam_mine_iron_0") ?? (await V("mining")).nodes[0];
  prompt = seam ? await stand(seam, "mine", 2.3) : "";
  check("an ore seam shows its Mine prompt", /^Mine /.test(prompt), prompt);
  if (seam) {
    const leftOf = async (id) => (await V("mining")).nodes.find((n) => n.id === id).left;
    const left = async () => (await V("mining")).nodes.find((n) => n.id === seam.id).left;
    const from = await left();
    await press("X");
    const byX = await until(async () => (await left()) < from, 30000);
    check("X strikes the seam", byX, [from, await left(), await V("prompt"), await V("state").then((q) => ({ action: q.action, mode: q.mode, x: q.x, z: q.z, hp: q.hp })), await page.evaluate(() => document.querySelector(".vm-toast, .vm-say")?.textContent ?? "")]);
    // RT is an attack while the game says there is a fight (padPlay): wait the fight out as a player would
    // while something is fighting you, RT is an attack and X still works: check that, then clear the gallery
    const fighting = () => page.evaluate(() => [...document.querySelectorAll("*")].some((e) => !e.children.length && e.textContent === "Hold in view"));
    console.log(`     in a fight after X: ${await fighting()}`);
    for (let i = 0; i < 200; i++) {
      const foe = (await V("zoneMobs", "mine")).find((m) => m.alive);
      if (!foe) break;
      await V("hitMob", foe.k, 99999);
    }
    check("the gallery is cleared and the fight ends", await until(async () => !(await fighting()), 30000));
    let twice = false, start = 0, waits = 0, held = seam;
    for (const other of (await V("mining")).nodes.filter((n) => /^(iron|coal)$/.test(n.ore) && n.left >= 3)) {
      if (twice) break;
      waits++; held = other;
      await stand(other, "mine", 2.3);
      start = await leftOf(other.id);
      await set("RT", true);
      twice = await until(async () => (await leftOf(other.id)) <= start - 2, 20000);
      if (!twice) await set("RT", false);
    }
    await shot("7-mine-hold");
    await set("RT", false); await frames(30);
    const after = await leftOf(held.id); await frames(60);
    check("holding RT strikes the seam again and again", twice, { seam: held.id, from: start, after, tried: waits });
    check("letting RT go stops the mining", (await leftOf(held.id)) === after, [after, await leftOf(held.id)]);
  }

  // ------------------------------------------------ backpack: a full hotbar says so and keeps what is on it
  const ids = ["wpn_iron_axe", "wpn_cookie_blade", "wpn_grave_blade", "wpn_horn_recurve", "cons_bread", "cons_draught", "cons_greater_draught", "cons_stew", "cons_home_salve", "cons_home_amethyst_tonic", "wpn_iron_sword", "wpn_steel_sword", "wpn_oak_staff", "wpn_ash_staff", "wpn_hunting_bow", "wpn_oak_longbow", "wpn_stone_pick"];
  await V("loadZone", "over"); await V("teleport", 12.9, -35, "over"); await V("soloPlace"); await frames(20);
  for (const id of ids) await V("give", id, 1);
  await frames(8);
  console.log("     carried:", (await V("state")).items.join(" "));
  await press("Up"); await until(() => has(".vm-item"), 5000); await frames(4);
  const hot = () => page.evaluate(() => [...document.querySelectorAll(".vm-hot-pick-slot")].map((e) => e.getAttribute("aria-label") || e.textContent).join("|"));
  const full = () => page.evaluate(() => /Hotbar full/.test(document.querySelector(".vm-detail-actions")?.textContent ?? ""));
  const filled = () => page.evaluate(() => document.querySelectorAll(".vm-hot-pick-slot.is-filled").length);
  const names = await page.evaluate(() => [...document.querySelectorAll(".vm-item")].map((e) => (e.getAttribute("aria-label") || e.textContent).trim()).filter(Boolean));
  console.log("     bag:", names.join("; "));
  let tried = 0, said = false, most = 0;
  for (const n of [...names, ...names]) { // twice: the slot that fills the bar may be the last item looked at
    if (said) break;
    // a thumb walks back to the grid for each one: A leaves the highlight on the detail's own button
    if (!(await go(new RegExp("^" + n.replace(/[^A-Za-z0-9 ]/g, ".") + "$")))) continue;
    await frames(4); tried++;
    most = Math.max(most, await filled());
    if (await full()) { said = true; break; }
    if ((await has(".vm-detail-actions .vm-sub")) && !(await slotted())) { await press("Y"); await until(async () => !!(await slotted()), 3000); }
    most = Math.max(most, await filled());
  }
  check("a full hotbar says to choose a slot", said, { tried, most, at: await at() });
  const before = await hot(); await press("Y"); await frames(8);
  check("Y then changes nothing", (await hot()) === before);
  await shot("5-bag-full");
  await shut();

  }

  if (only === "invalid") {
  // ------------------------------------------------ building: a placement that is refused says why, and costs nothing
  const pieces = () => V("homesteadPieces");
  const mats = async () => (await V("state")).items.filter((i) => i.startsWith("mat_")).sort().join();
  const status = () => text(".vm-build-status");
  const inBuild = () => has(".vm-builder");
  const enter = async (x, z, yaw) => {
    await goTo(x, z); await V("face", yaw, 0.55); await V("soloPlace"); await frames(10);
    await chord("Y"); await until(inBuild, 8000);
    for (let i = 0; i < 12 && !/^Floor/.test(await text(".vm-build-pricing strong")); i++) await press("RB");
    await frames(10);
  };
  /** the reason as a player on a sofa gets it: its size as a share of the screen, and nothing drawn over it */
  const readable = (sel) => page.evaluate((sel) => {
    const p = document.querySelector(sel); if (!p) return null;
    const range = document.createRange(); range.selectNodeContents(p);
    const r = range.getBoundingClientRect(), px = parseFloat(getComputedStyle(p).fontSize);
    const shown = r.width > 0 && r.top >= 0 && r.left >= 0 && r.bottom <= innerHeight && r.right <= innerWidth &&
      document.elementFromPoint(r.left + 2, r.top + r.height / 2) === p;
    return { shown, px, linePercent: Math.round((r.height / innerHeight) * 1000) / 10, colour: getComputedStyle(p).color };
  }, sel);
  /** one refused case: the reason shows, A builds and spends nothing, B leaves */
  const refused = async (name, want, shotName) => {
    const why = await status(), look = await readable(".vm-build-status");
    await shot(shotName);
    check(`${name}: the reason is on screen`, want.test(why) && !!look?.shown, { why, ...look });
    const n = (await pieces()).length, m = await mats();
    await press("A"); await frames(30); await page.waitForTimeout(1500);
    check(`${name}: A builds nothing and spends nothing`, (await pieces()).length === n && (await mats()) === m && (await inBuild()), { pieces: [n, (await pieces()).length], mats: [m, await mats()] });
    await press("B");
    const left = await until(async () => !(await inBuild()), 5000); await frames(15);
    check(`${name}: B leaves cleanly`, left && (await pieces()).length === n && (await mats()) === m && (await mode()) === "play" && !(await has(".vm-build-status")));
  };
  await V("loadZone", "over");

  await enter(12.9, -35, Math.PI);
  check("short of materials: the panel also says what to fetch", !!(await readable(".vm-build-fetch"))?.shown, await text(".vm-build-fetch"));
  await refused("not enough materials", /^Not enough materials\.$/, "15-invalid-materials");

  await V("give", "mat_wood", 40); await V("give", "mat_stone", 20); await frames(10);
  await enter(12.9, -35, Math.PI);
  await press("A");
  check("a floor goes down to overlap", await until(async () => (await pieces()).length === 1, 15000));
  await frames(20);
  await refused("occupied spot", /occupied/, "16-invalid-occupied");

  // a standing thing in the way: walk up to trees until the ghost lands on one
  let found = "";
  for (const n of (await V("nodes", "wood")).slice(0, 12)) {
    for (const back of [3.1, 4]) {
      await enter(n.x, n.z + back, Math.PI);
      if (/in the way/.test((found = await status()))) break;
      await press("B"); await until(async () => !(await inBuild()), 4000);
    }
    if (/in the way/.test(found)) break;
  }
  await refused("blocked spot", /in the way/, "17-invalid-blocked");

  // out of reach: push the ghost as far as the D-pad will, then turn until the grid snaps it past arm's length
  let far = "";
  for (let k = 0; k < 16 && !/Move closer/.test(far); k++) {
    await enter(12.9, -35, Math.PI + (k * Math.PI) / 8);
    for (let i = 0; i < 9; i++) await press("Up");
    await frames(10);
    far = await status();
    if (!/Move closer/.test(far)) { await press("B"); await until(async () => !(await inBuild()), 4000); }
  }
  await refused("out of range", /Move closer/, "18-invalid-range");
  }

  if (only === "cancel") {
  // ------------------------------------------------ building: B cancels, Y rotates, salvage gives half back
  const bag = async () => Object.fromEntries((await V("state")).items.map((i) => { const [d, n] = i.split(":"); return [d, Number(n)]; }));
  const pieces = () => V("homesteadPieces");
  const mats = async () => { const b = await bag(); return ["mat_wood", "mat_stone", "mat_fibre", "mat_flint"].map((m) => b[m] ?? 0); };
  for (const [id, n] of [["mat_wood", 40], ["mat_fibre", 40], ["mat_flint", 40], ["mat_stone", 20]]) await V("give", id, n);
  const enterBuild = async () => {
    await V("loadZone", "over"); await goTo(12.9, -35); await V("face", Math.PI, 0.55); await V("soloPlace"); await frames(10);
    await chord("Y"); await until(() => has(".vm-builder"), 8000);
    for (let i = 0; i < 12 && !/^Floor/.test(await text(".vm-build-pricing strong")); i++) await press("RB");
    await frames(10);
  };
  await enterBuild();
  const m0 = await mats(), p0 = (await pieces()).length;
  await shot("8-build-preview");
  await press("Y"); await frames(6);
  await shot("9-build-rotated");
  await press("B");
  check("B cancels a placement: build mode closes", await until(async () => !(await has(".vm-builder")), 5000));
  await frames(20);
  check("a cancelled placement places nothing and costs nothing", (await pieces()).length === p0 && (await mats()).join() === m0.join(), { pieces: (await pieces()).length, before: m0, after: await mats() });

  await enterBuild();
  const place = async () => {
    const had = (await pieces()).length;
    await press("A");
    const ok = await until(async () => (await pieces()).length > had, 15000);
    return ok ? (await pieces()).at(-1) : null;
  };
  const salvage = async () => {
    const had = (await pieces()).length;
    await press("X"); await frames(10); await press("A");
    const ok = await until(async () => (await pieces()).length < had, 15000);
    await press("X"); await frames(6);
    return ok;
  };
  const before = await mats();
  const first = await place(); await frames(20);
  const paid = await mats();
  await shot("10-build-placed");
  check("A places the piece and charges for it", !!first && paid.join() !== before.join(), { piece: first, before, paid });
  const cost = before.map((n, i) => n - paid[i]);
  const gone = await salvage(); await frames(20);
  const back = await mats();
  await shot("11-build-salvaged");
  check("salvage removes it and gives half back, rounded down", gone && back.every((n, i) => n - paid[i] === Math.floor(cost[i] / 2)), { cost, refund: back.map((n, i) => n - paid[i]) });
  await press("Y"); await frames(10);
  const turned = await place(); await frames(10);
  await shot("12-build-placed-rotated");
  check("Y turns the piece a quarter before it is placed", !!first && !!turned && turned.turn === (first.turn + 1) % 4, [first?.turn, turned?.turn]);
  await salvage();
  await press("B"); await until(async () => !(await has(".vm-builder")), 5000);

  // ------------------------------------------------ crafting: there is no queue; "Craft N" makes one at a time and B stops it
  const openCraft = async () => {
    await press("Down"); await until(() => has(".vm-craftbook"), 8000); await frames(4);
    for (let i = 0; i < 14 && !(await has(".vm-qty-pad")); i++) { await press(i ? "Down" : "Right"); await frames(3); }
    return has(".vm-qty-pad");
  };
  const settle = async () => { let last = ""; for (let i = 0; i < 40; i++) { const now = JSON.stringify(await bag()); if (now === last) return; last = now; await page.waitForTimeout(700); } };
  const delta = (a, b) => Object.fromEntries([...new Set([...Object.keys(a), ...Object.keys(b)])].map((k) => [k, (b[k] ?? 0) - (a[k] ?? 0)]).filter(([, n]) => n));
  check("a recipe that makes several is reached", await openCraft(), await text(".vm-craft-detail h3"));
  const output = () => text(".vm-qty output");
  const out = "cons_bandage";
  for (let i = 0; i < 8; i++) { const [n, max] = (await output()).split("/").map(Number); if (n === max) break; await press("Y"); await frames(3); }
  const asked = Number((await output()).split("/")[0]);
  await shot("13-craft-batch");
  const c1 = await bag();
  // here a craft takes about a frame, too quick for any thumb: slow the processor so a batch can be interrupted
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 20 });
  // press X, then B the moment the first one lands: timed inside the page, where no round trip can outrun the batch
  const seen = await page.evaluate(([out]) => new Promise((done) => {
    const count = () => Number((window.__veyr.state().items.find((i) => i.startsWith(out + ":")) || ":0").split(":")[1]);
    const press = (i, on) => { window.__pad.buttons[i] = { pressed: on, touched: on, value: on ? 1 : 0 }; };
    const from = count(), log = { frames: 0, madeAtB: null, madeAtClose: null };
    let b = 0;
    press(2, true);
    const tick = () => {
      log.frames++;
      if (log.frames === 3) press(2, false);
      if (!b && count() > from) { press(1, true); b = log.frames; log.madeAtB = count() - from; }
      if (b && log.madeAtClose === null && window.__veyr.state().mode === "play") log.madeAtClose = count() - from;
      if ((b && log.frames > b + 3 && log.madeAtClose !== null) || log.frames > 1200) { press(1, false); press(2, false); return done(log); }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }), [out]);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 });
  console.log(`     ${JSON.stringify(seen)}`);
  await until(async () => (await mode()) === "play", 8000); await settle();
  const got = delta(c1, await bag());
  await shot("14-craft-stopped");
  const one = { mat_fibre: -2, cons_bandage: 1 }; // one bandage's price, as the recipe reads
  const times = (got[out] ?? 0) / one[out];
  check("B during Craft N closes the backpack and stops the rest", (await mode()) === "play" && asked > 1 && times >= 0 && times < asked, { asked, made: times });
  check("only what was made is charged: nothing to refund", Number.isInteger(times) && Object.keys(one).every((k) => (got[k] ?? 0) === one[k] * times), { one, got });
  }
  if (only === "slow") {
  // ------------------------------------------------ two frames a second: a held press acts once, B closes one layer
  for (const [id, n] of [["mat_wood", 40], ["mat_fibre", 40], ["mat_flint", 40], ["mat_stone", 20]]) await V("give", id, n);
  await V("loadZone", "over"); await goTo(12.9, -35); await V("face", Math.PI, 0.55); await V("soloPlace"); await frames(10);
  await page.evaluate(() => { window.__slow = 500; });
  const hold = async (b) => { await set(b, true); await frames(2); await set(b, false); await frames(2); };
  const tap = (...bs) => page.evaluate((is) => { for (const i of is) { window.__pad.buttons[i] = { pressed: true, touched: true, value: 1 }; window.__pad.buttons[i] = { pressed: false, touched: false, value: 0 }; } }, bs.map((b) => B[b]));
  const building = () => has(".vm-builder");
  // both buttons first seen in the same frame
  await page.evaluate((is) => { for (const i of is) window.__pad.buttons[i] = { pressed: true, touched: true, value: 1 }; }, [B.LB, B.Y]);
  await frames(2); await set("Y", false); await set("LB", false); await frames(2);
  check("LB and Y seen in one frame open build mode", await building());
  await tap("B"); await frames(3);
  console.log(`     a B tapped between two frames: ${(await building()) ? "not seen (the pad is read once a frame)" : "seen"}`);
  if (await building()) await hold("B");
  await frames(3);
  check("one held B closes build mode, and only that", !(await building()) && (await mode()) === "play", await mode());

  await hold("Down");
  check("Down opens crafting", await until(() => has(".vm-craftbook"), 8000));
  await frames(4);
  check("the highlight is on a control when it opens", !!(await at()), await at());
  // by name: at this rate the quantity line is drawn late, and walking until it shows can pass onto a locked recipe
  check("the bandage recipe is reached", await reach(/^Bandage/) && (await until(async () => (await text(".vm-craft-detail h3")) === "Bandage", 8000)), await at());
  await frames(3);
  const bag = async () => (await V("state")).items.join();
  const title = () => text(".vm-craft-detail h3"), count = (items) => Number((items.split(",").find((i) => i.startsWith("cons_bandage:")) ?? ":0").split(":")[1]);
  const c0 = count(await bag()), made = await title();
  await hold("X"); await frames(4);
  const c1 = count(await bag());
  check("one held X crafts once", c1 - c0 === 1, { made, before: c0, after: c1 });
  check("the highlight stays on a control after crafting", !!(await at()), await at());
  await hold("B"); await frames(3);
  check("one held B closes crafting, and only that", (await mode()) === "play" && !(await has(".vm-craftbook")), await mode());
  await hold("Down"); await until(() => has(".vm-craftbook"), 8000); await frames(4);
  check("opened again, the highlight is on a control", !!(await at()), await at());
  await hold("B"); await frames(3);
  check("B leaves it again", (await mode()) === "play", await mode());
  // how long a tap must last to be read: the pad is sampled once a frame, so a shorter one is seen only by luck
  const sweep = await page.evaluate(async () => {
    const read = navigator.getGamepads, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    let polled = [], down = false, hit = false;
    navigator.getGamepads = () => { polled.push(performance.now()); hit ||= down; return read.call(navigator); };
    await sleep(3000);
    const gaps = polled.slice(1).map((t, i) => t - polled[i]).sort((a, b) => a - b);
    const out = { frameMs: Math.round(gaps[gaps.length >> 1]), longestMs: Math.round(gaps.at(-1)), seen: {} };
    // B with nothing open does nothing that matters; only whether the poll saw it is counted
    for (const ms of [50, 100, 200, 300, 400, 500, 600, 700]) {
      let n = 0;
      for (let i = 0; i < 12; i++) {
        await sleep(137 + 71 * i); // start at a different point of the frame each time
        hit = false; down = true; window.__pad.buttons[1] = { pressed: true, touched: true, value: 1 };
        await sleep(ms);
        down = false; window.__pad.buttons[1] = { pressed: false, touched: false, value: 0 };
        n += hit ? 1 : 0;
      }
      out.seen[ms] = `${n}/12`;
    }
    navigator.getGamepads = read;
    return out;
  });
  console.log(`     tap sweep ${JSON.stringify(sweep)}`);
  }
} catch (e) {
  check("ran to the end", false, String(e).slice(0, 300));
  await shot("99-stopped").catch(() => {});
}
const errors = h.errors.filter((e) => !/favicon|net::ERR/.test(e));
check("no page errors", errors.length === 0, errors.slice(0, 3));
console.log(`${results.filter(Boolean).length}/${results.length} (simulated controller, not a console)`);
await h.browser.close();
process.exit(results.every(Boolean) ? 0 : 1);
