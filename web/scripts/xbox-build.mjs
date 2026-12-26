// Building, crafting and the backpack by SIMULATED controller (Chromium, software renderer): the parts added in
// ui/PadBench, a full hotbar, and hold-RT gathering and mining. It proves the wiring, not a real Xbox. The mining
// hooks need a test build: VITE_MP_TEST=1 npm run build, then vite preview. The pad helpers are those of xbox.mjs.
//   node scripts/xbox-build.mjs --url http://127.0.0.1:4173/ --out xbox-build-out [--size 1920x1080] [--ui 135] [--only <part>] [--cpu 4]
import { mkdirSync } from "node:fs";
import { arg, open } from "./lib/harness.mjs";

const url = arg("url", "http://127.0.0.1:4173/"), out = arg("out", "xbox-build-out");
// each part is a run of its own on a fresh bag, so several can go at once: panels (what is short, quantity, hotbar), work (holding RT
// to gather and mine), cancel (cancel, rotate, refund), invalid (refused placement), and at two frames a second slow-build,
// slow-craft and slow-taps. Without --only it runs panels and work. Holding frames back leaves the processor idle in
// between, which a struggling console is not: --cpu 4 also makes the page's own work four times slower. --ui is the player's HUD size
const only = arg("only", ""), slow = only.startsWith("slow-"), cpu = Number(arg("cpu", "1")), ui = arg("ui", "");
const plain = !only || only === "panels" || only === "work", panels = !only || only === "panels", work = !only || only === "work";
if (!plain && !["cancel", "invalid", "slow-build", "slow-craft", "slow-taps"].includes(only)) throw new Error(`no such part: --only ${only}`);
const [width, height] = arg("size", "1920x1080").split("x").map(Number);
mkdirSync(out, { recursive: true });
const results = [];
/** A fault that is written up and belongs to another lane: said every run, not counted, and it says so once it is gone. */
const known = (name, there, note = "") => console.log(`${there ? "KNOWN" : "gone "} ${name}  ${JSON.stringify(note)}`);
const check = (name, ok, note = "") => { results.push(!!ok); console.log(`${ok ? "ok  " : "FAIL"} ${name}${note !== "" ? "  " + (typeof note === "string" ? note : JSON.stringify(note)) : ""}`); };

// ?bench=1 adds a read of the placed pieces (and pins the quality tier); it does not change what the buttons do
const h = await open({ url: plain ? url : url + (url.includes("?") ? "&" : "?") + "bench=1", width, height, quality: "low", storage: { "veyrmarch.platform": "xbox", ...(ui ? { "veyrmarch.tv": JSON.stringify({ size: Number(ui) }) } : {}),
  ...(slow ? { "veyrmarch.padSettings": '{"vibration":false}' } : {}) } }); // a shake reads the pad too, and would be counted as a frame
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
  window.__reads = []; // when the game read the pad, for the slow parts: a press is held until it has been read twice
  navigator.getGamepads = () => { window.__reads.push(performance.now()); return window.__padOn ? [pad] : [null]; };
  // the slow parts hold every frame back by __slow ms, as on a console that draws a couple of frames a second
  window.__slow = 0;
  // __frame tells the page that every frame took exactly that long, however slow this machine is
  window.__frame = 0;
  let clock = 0, seen = 0;
  const told = (t) => { if (!window.__frame) { clock = 0; return (seen = t); } if (t !== seen) { clock = (clock || seen) + window.__frame; seen = t; } return clock || t; };
  const next = window.requestAnimationFrame.bind(window), stop = window.cancelAnimationFrame.bind(window), waiting = new Map();
  let id = 0;
  window.requestAnimationFrame = (cb) => {
    const mine = ++id;
    const ask = () => waiting.set(mine, { frame: next((t) => { waiting.delete(mine); cb(told(t)); }) });
    if (window.__slow) waiting.set(mine, { timer: setTimeout(ask, window.__slow) });
    else ask();
    return mine;
  };
  window.cancelAnimationFrame = (n) => { const w = waiting.get(n); if (!w) return; waiting.delete(n); if (w.timer) clearTimeout(w.timer); else stop(w.frame); };
  // what can be seen of the list of pieces: the box that cuts it off, or its own when nothing does
  window.__listBox = () => {
    const list = document.querySelector(".vm-build-picker"); let e = list;
    while (e && !e.matches(".vm-builder") && getComputedStyle(e).overflowY === "visible") e = e.parentElement;
    return (e?.matches(".vm-builder") ? list : e)?.getBoundingClientRect();
  };
  // and slow-craft makes the save's own database answer late, so that a batch lasts long enough to be stopped
  window.__dbLag = 0;
  const RealWorker = window.Worker;
  window.Worker = class extends RealWorker {
    constructor(url, options) { super(url, options); this.isDb = options?.name === "veyrmarch-solo-db"; }
    postMessage(...a) { if (this.isDb && window.__dbLag) setTimeout(() => super.postMessage(...a), window.__dbLag); else super.postMessage(...a); }
  };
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
/** the highlighted recipe's place in its own column, top to bottom */
const row = () => page.evaluate(() => {
  const all = [...document.querySelectorAll(".vm-craft-pick")].map((e) => ({ e, r: e.getBoundingClientRect() })), on = all.find((x) => x.e.matches("[data-pad-focus]"));
  if (!on) return null;
  const col = all.filter((x) => Math.abs(x.r.left - on.r.left) < 4).sort((a, b) => a.r.top - b.r.top);
  return { at: col.indexOf(on), of: col.length, name: on.e.querySelector("b").textContent };
});
const openedPast = async () => { const r = await row(); known("the Down that opens crafting also moves the highlight past the first recipe (input/padMenu.ts)", r?.at !== 0, r?.name ?? (await at())); };

try {
  if (only === "slow-taps") {
    // how long a button must be down to count, on the title menu: the D-pad between its first two controls, let go at a different
    // point of the frame each time. The same loop reads the pad there and in play
    await page.goto(url); await page.waitForSelector(".vm-title [data-pad-focus]");
    await page.evaluate(() => { window.__slow = 500; }); await page.waitForTimeout(2000);
    const sweep = await page.evaluate(async ([UP, DOWN]) => {
      const sleep = (ms) => new Promise((r) => setTimeout(r, ms)), at = () => document.querySelector("[data-pad-focus]");
      const button = (i, on) => { window.__pad.buttons[i] = { pressed: on, touched: on, value: on ? 1 : 0 }; };
      const press = async (i, ms) => {
        const was = at(), from = performance.now(); button(i, true); await sleep(ms); button(i, false); const to = performance.now(), n = window.__reads.length;
        while (window.__reads.length < n + 2) await sleep(10);
        return { read: window.__reads.some((t) => t >= from && t <= to), moved: at() !== was, to: at() };
      };
      const first = at(), second = (await press(DOWN, 1200)).to, back = (await press(UP, 1200)).to, lengths = [50, 200, 400, 800], tries = 8, table = {}, wrong = [];
      window.__reads = [];
      for (const ms of lengths) table[ms] = 0;
      for (let i = 0; i < tries; i++) for (const [k, ms] of lengths.entries()) {
        await sleep((i * 197 + k * 61) % 500);
        const from = at(), r = await press(from === first ? DOWN : UP, ms);
        table[ms] += r.moved;
        if (r.moved !== r.read || (r.moved && r.to !== (from === first ? second : first))) wrong.push([ms, r.read, r.moved]);
      }
      const gaps = window.__reads.slice(1).map((t, i) => t - window.__reads[i]).sort((a, b) => a - b);
      return { ways: first !== second && back === first, tries, moved: table, wrong, frameMs: Math.round(gaps[gaps.length >> 1]), longestMs: Math.round(gaps.at(-1)) };
    }, [B.Up, B.Down]);
    console.log(`     ${JSON.stringify(sweep)}`);
    check("a press that a frame read moves the highlight as a long press does, and one that none read does nothing", sweep.ways && !sweep.wrong.length, sweep.wrong);
    check("a press longer than the longest frame always counts", sweep.longestMs < 800 && sweep.moved[800] === sweep.tries, [sweep.longestMs, sweep.moved]);
  } else {
  await h.enter("Bram");
  await page.evaluate(() => { window.__draw = false; });
  await V("god", true);
  await frames(40);

  const slotted = () => text('.vm-hot-pick-slot.is-here .vm-hot-pick-key');
  if (panels) {
  // ------------------------------------------------ building: what is short, the chosen piece in sight
  await V("give", "mat_wood", 40); await V("give", "mat_fibre", 40); await V("give", "mat_flint", 40); await V("give", "mat_stone", 1); // one stone: a doorway is one short
  await goTo(12.9, -35); await V("face", Math.PI, 0.55); await frames(8);
  await chord("Y"); await until(() => has(".vm-builder"), 5000);
  const chosen = () => text(".vm-build-pricing strong");
  const inSight = () => page.evaluate(() => {
    const on = document.querySelector(".vm-build-picker [aria-pressed=true]"); if (!on) return false;
    const a = on.getBoundingClientRect(), p = window.__listBox();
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
  await press("Down"); await until(() => has(".vm-craftbook"), 5000); await until(async () => !!(await at()), 5000); await frames(4);
  await openedPast();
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

  }
  if (work) {
  // ------------------------------------------------ gathering and mining: hold RT, let go, it stops
  const count = async () => (await V("state")).items.reduce((n, i) => n + Number(i.split(":")[1] || 0), 0);
  const stand = async (n, zone, gap) => {
    const side = zone === "mine" ? Math.sign(n.x - 17004) : 1, x = n.x - side * gap, z = n.z - (zone === "mine" ? 1.1 : 0);
    await V("teleport", x, z, zone); await V("face", Math.atan2(n.x - x, n.z - z), 0.3); await V("soloPlace"); await frames(14); // the realm checks where you stand, and a teleport does not tell it
    return V("prompt");
  };
  const pace = (frame, slow) => page.evaluate(([f, s]) => { window.__frame = f; window.__slow = s; }, [frame, slow]);
  let prompt = "";
  // RT asks again every quarter of a second, so what it does hangs on how long a frame is: both ends are set, not left to this machine
  const gather = async (secs, frame, slow) => {
    let spot = null;
    for (const kind of ["wood", "stone", "fibre", "flint"]) {
      for (const n of (await V("nodes", kind)).filter((n) => n.left >= 3).slice(0, 6)) {
        for (const foe of (await V("zoneMobs", "over")).filter((m) => m.alive)) await V("hitMob", foe.k, 99999);
        prompt = await stand(n, "over", 1.2);
        if (/^Gather /.test(prompt) && (await until(async () => /Hold: gather/.test(await text(".vm-pad-hints")), 4000))) { spot = { kind, ...n }; break; }
      }
      if (spot) break;
    }
    if (!spot) return null;
    const left = async () => (await V("nodes", spot.kind)).find((n) => n.id === spot.id)?.left ?? 0;
    const from = await left(), had = await count();
    await pace(frame, slow); await set("RT", true); await frames(Math.round(secs * 1000 / frame));
    const held = await left(); await shot(`6-gather-hold-${Math.round(1000 / frame)}`);
    await set("RT", false); await pace(0, 0); await frames(30);
    const after = await left(); await frames(60);
    return { prompt, from, held, after, later: await left(), more: (await count()) - had };
  };
  const slowly = await gather(4, 100, 90), briefly = await gather(0.6, 100, 90), fast = await gather(4, 1000 / 60, 0);
  check("a gathering node shows its prompt", !!slowly && !!briefly && !!fast, prompt);
  check("holding RT gathers more than once at ten frames a second", slowly?.from - slowly?.held >= 2 && slowly.more >= 2, slowly);
  check("letting RT go stops the gathering with some still there", briefly && briefly.after < briefly.from && briefly.after > 0 && briefly.later === briefly.after, briefly);
  known("at 60 frames a second, holding RT starts the swing again before it lands and gathers nothing in four seconds (input/padPlay.ts, game/Game.ts gather)", fast?.from - fast?.held < 2, fast);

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
      await pace(1000 / 60, 0); await set("RT", true);
      twice = await until(async () => (await leftOf(other.id)) <= start - 2, 20000);
      if (!twice) await set("RT", false);
    }
    await shot("7-mine-hold");
    await set("RT", false); await pace(0, 0); await frames(30);
    const after = await leftOf(held.id); await frames(60);
    check("holding RT strikes the seam again and again at 60 frames a second", twice, { seam: held.id, from: start, after, tried: waits });
    check("letting RT go stops the mining", (await leftOf(held.id)) === after, [after, await leftOf(held.id)]);
  }

  }
  if (panels) {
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

  // one of each material makes every piece known, and the list longer than a television has room for
  for (const id of ["mat_wood", "mat_stone", "mat_iron", "mat_copper", "mat_coal", "mat_fibre", "mat_bone", "mat_plank", "mat_brick", "mat_glass", "mat_steel", "mat_bronze_bar", "herb_marigold", "gem_amethyst"]) await V("give", id, 1);
  await enter(12.9, -35, Math.PI);
  await press("LB"); await frames(6); // the piece before the first is the last
  const all = await page.evaluate(() => {
    const box = (s) => document.querySelector(s)?.getBoundingClientRect(), within = (a, b) => !!a && !!b && a.top >= b.top - 1 && a.bottom <= b.bottom + 1, panel = box(".vm-builder");
    return { known: document.querySelectorAll(".vm-build-picker button").length, chosen: within(box(".vm-build-picker [aria-pressed=true]"), window.__listBox()),
      lines: [".vm-build-pricing", ".vm-build-status", ".vm-build-fetch"].map((s) => within(box(s), panel)), panel: panel.bottom <= innerHeight, slid: document.querySelector(".vm-root").scrollTop };
  });
  await shot("19-build-all-known");
  check("every piece known: the last one, its price, the reason and what to fetch are on screen, and the picture has not slid", all.known > 25 && all.chosen && all.lines.every(Boolean) && all.panel && all.slid === 0, all);
  await press("RB"); await frames(6);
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
  if (slow) {
  // ------------------------------------------------ two frames a second. Every press below is read down in two frames at
  // least, then read up, so "acts once" means once although the button was still down in a later frame.
  const SLOW = 500;
  const reads = (n) => page.evaluate((n) => new Promise((done) => { const to = window.__reads.length + n; const t = setInterval(() => { if (window.__reads.length >= to) { clearInterval(t); done(); } }, 10); }), n);
  const down = (on, ...bs) => page.evaluate(([is, on]) => { for (const i of is) window.__pad.buttons[i] = { pressed: on, touched: on, value: on ? 1 : 0 }; }, [bs.map((b) => B[b]), on]);
  const hold = async (...bs) => { await down(true, ...bs); await reads(2); await down(false, ...bs); await reads(1); await page.waitForTimeout(80); };
  const items = async () => (await V("state")).items.map((i) => i.split(":")).reduce((all, [id, n]) => ({ ...all, [id]: (all[id] ?? 0) + Number(n) }), {});
  /** what changed in the bag: { mat_wood: -2 } */
  const change = (a, b) => Object.fromEntries([...new Set([...Object.keys(a), ...Object.keys(b)])].map((k) => [k, (b[k] ?? 0) - (a[k] ?? 0)]).filter(([, n]) => n));
  const same = (a, b) => JSON.stringify(Object.entries(a).sort()) === JSON.stringify(Object.entries(b).sort());
  /** back in play, and the press that closed the screen did not also reach the player (B in play is Dodge, nine slow frames long) */
  const onlyClosed = async () => { await reads(2); const st = await V("state"); return [st.mode, st.action]; };
  const start = async () => {
    await page.evaluate((ms) => { window.__slow = ms; }, SLOW);
    if (cpu > 1) await (await page.context().newCDPSession(page)).send("Emulation.setCPUThrottlingRate", { rate: cpu });
    await reads(2);
  };

  if (only === "slow-build") {
  for (const [id, n] of [["mat_wood", 40], ["mat_fibre", 40], ["mat_flint", 40], ["mat_stone", 20]]) await V("give", id, n);
  await V("loadZone", "over"); await goTo(12.9, -35); await V("face", Math.PI, 0.55); await V("soloPlace"); await frames(10);
  await start();
  const building = () => has(".vm-builder"), title = () => text(".vm-build-pricing strong"), placed = () => V("homesteadPieces");
  const pick = () => page.evaluate(() => { const all = [...document.querySelectorAll(".vm-build-picker button")]; return { at: all.findIndex((b) => b.getAttribute("aria-pressed") === "true"), of: all.length }; });
  const ready = () => until(() => page.evaluate(() => document.querySelector(".vm-builder")?.dataset.valid === "true"), 10000);
  /** one A: what it put down or took up, and what it did to the bag. A stays down until the piece has landed and `also` is done; that
   *  puts something else A could act on in the sight and says so, because a button that repeated would act on it */
  const act = async (also) => {
    const was = await placed(), bag = await items(); await ready();
    await down(true, "A"); await until(async () => (await placed()).length !== was.length, 15000);
    const next = also ? await also() : null; await reads(3);
    await down(false, "A"); await reads(2);
    const now = await placed(), key = (p) => [p.kind, p.i, p.j, p.turn].join();
    return { added: now.filter((p) => !was.some((q) => key(q) === key(p))), gone: was.filter((p) => !now.some((q) => key(q) === key(p))), bag: change(bag, await items()), next };
  };
  const PRICE = { floor: 2, wall: 4 }; // wood, as the pieces' own table has it; salvage gives half
  const put = (r, kind) => r.added.length === 1 && !r.gone.length && r.added[0].kind === kind && same(r.bag, { mat_wood: -PRICE[kind] });
  const took = (r) => r.gone.length === 1 && !r.added.length && same(r.bag, { mat_wood: PRICE[r.gone[0].kind] / 2 });

  await hold("LB", "Y");
  check("LB and Y first read in the same frame open build mode", await building());
  for (let i = 0; i < 14 && !/^Floor/.test(await title()); i++) await hold("RB");
  const p0 = await pick(); await hold("RB"); const p1 = await pick(); await hold("LB"); const p2 = await pick();
  check("one held RB is one piece on, one held LB one piece back", /^Floor/.test(await title()) && p0.of > 2 && p1.at === (p0.at + 1) % p0.of && p2.at === p0.at, { from: p0.at, RB: p1.at, LB: p2.at, of: p0.of });

  const floor = await act(async () => { await hold("RB"); return ready(); }); // on to the wall, which fits on that floor
  check("one held A places one piece and charges for it once, with the next one ready to go down", put(floor, "floor") && floor.next, floor);
  const wall = await act();
  check("a second A places the wall", put(wall, "wall"), wall);
  await hold("X"); await ready();
  check("one held X turns to salvage", /^Salvage/.test(await title()), await title());
  const lift1 = await act(ready), lift2 = await act();
  check("one held A salvages one piece and gives half back once, with the other in the sight", took(lift1) && lift1.next, lift1);
  check("a second A salvages the other", took(lift2) && lift2.gone[0].kind !== lift1.gone[0]?.kind, lift2);
  await hold("X");
  check("one held X turns back to placing", /^Wall/.test(await title()), await title());

  await hold("LB"); await hold("Y"); const turned = await act();
  check("one held Y turns the piece one quarter", put(turned, "floor") && turned.added[0].turn === (floor.added[0]?.turn + 1) % 4, [floor.added[0]?.turn, turned.added[0]?.turn]);
  /** B with something in the sight that an A would have acted on: build mode closes, and nothing else happens */
  const leave = async (want) => {
    const sight = (await ready()) && want.test(await title()), n = (await placed()).length, bag = await items();
    await hold("B"); const then = await onlyClosed(), closed = !(await building()), pieces = [n, (await placed()).length], spent = change(bag, await items());
    return { ok: sight && closed && pieces[0] === pieces[1] && !Object.keys(spent).length && then.join() === "play,none", sight, closed, pieces, spent, then };
  };
  await hold("X"); const out1 = await leave(/^Salvage/);
  check("one held B leaves salvage: nothing is taken, build mode closes, and the player does not dodge", out1.ok, out1);
  await hold("LB", "Y");
  check("opened again, it places rather than salvages", /^Floor/.test(await title()), await title());
  await hold("X"); const lift3 = await act(); await hold("X"); await hold("Y"); const out2 = await leave(/^Floor/);
  check("one held B after turning a piece: nothing is placed or spent, build mode closes, and the player does not dodge", took(lift3) && out2.ok, [lift3.gone.length, out2]);
  }

  if (only === "slow-craft") {
  await V("give", "mat_wood", 40); await V("give", "mat_fibre", 40); await V("soloPlace");
  await start();
  const book = () => has(".vm-craftbook"), card = () => text(".vm-craft-detail h3"), qty = async () => (await text(".vm-qty output")).split("/").map(Number);
  const openBook = async () => { await hold("Down"); return (await until(book, 8000)) && until(async () => !!(await at()), 8000); };

  check("one held Down opens crafting with the highlight on a control", await openBook(), await at());
  await openedPast();
  check("the bandage recipe is reached", (await reach(/^Bandage/)) && (await until(async () => (await card()) === "Bandage", 8000)), await at());
  const r0 = await row(); await hold("Down"); const r1 = await row(), c1 = await card(); await hold("Up"); const r2 = await row();
  check("one held Down is one recipe on, one held Up one back, and the card follows", !!r0 && r0.of > 2 && r1?.at === r0.at + 1 && c1 === r1.name && r2?.at === r0.at, { from: r0, Down: r1, card: c1, Up: r2 });

  const b0 = await items(); await hold("X"); await until(async () => !same(b0, await items()), 10000); await reads(4);
  check("one held X makes one and charges for one", same(change(b0, await items()), { cons_bandage: 1, mat_fibre: -2 }), change(b0, await items()));
  check("the highlight is still on a control", !!(await at()), await at());
  const q0 = await qty(); await hold("Y"); const q1 = await qty();
  check("one held Y asks for one more", q0[0] === 1 && q0[1] > 2 && q1.join() === [2, q0[1]].join(), [q0, q1]);

  // a batch stopped: everything asked of the save goes 2.5 s late, so the first is still being made when B is read
  for (let i = 0; i < 8; i++) { const [n, max] = await qty(); if (n === max) break; await hold("Y"); }
  const [asked] = await qty(), b3 = await items();
  await page.evaluate(() => {
    const made = () => Number((window.__veyr.state().items.find((i) => i.startsWith("cons_bandage:")) ?? ":0").split(":")[1]);
    window.__dbLag = 2500; window.__madeAtClose = null;
    const t = setInterval(() => { if (window.__veyr.state().mode !== "bag") { window.__madeAtClose = made(); clearInterval(t); } }, 20);
  });
  await hold("X"); const busy = (await text(".vm-craft-go")) === "Crafting…";
  await hold("B"); const shut = await onlyClosed(), open3 = await book();
  // the one on its way is still late; anything asked for after it is answered at once, so what was not stopped shows quickly
  await page.evaluate(() => { window.__dbLag = 0; });
  await until(async () => ((await items()).cons_bandage ?? 0) > (b3.cons_bandage ?? 0), 15000);
  await page.waitForTimeout(4000);
  const got = change(b3, await items()), made = got.cons_bandage ?? 0, atClose = (await page.evaluate(() => window.__madeAtClose)) - (b3.cons_bandage ?? 0);
  check("one held B during a batch closes crafting, and the player does not dodge", busy && !open3 && shut.join() === "play,none", { busy, then: shut });
  check("only the one on its way is still made after B, and only what was made is charged", asked > 2 && made > 0 && made < asked && made <= atClose + 1 && got.mat_fibre === -2 * made && Object.keys(got).length === 2, { asked, atClose, got });
  check("opened again, the highlight is on a control", await openBook(), await at());
  await hold("B"); const shut2 = await onlyClosed();
  check("one held B closes it again, and the player does not dodge", !(await book()) && shut2.join() === "play,none", shut2);
  }
  }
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
