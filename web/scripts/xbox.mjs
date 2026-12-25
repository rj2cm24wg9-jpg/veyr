// Xbox mode end to end with a SIMULATED controller (navigator.getGamepads is replaced; Chromium, software renderer).
// It proves the wiring: every step below is done with controller input alone. It says nothing about a real Xbox:
// Edge's own controller handling, speed, memory and the television's edges need the console itself.
// Parts: "start" (first visit, settings, character, world) "play" (from inside the world), "save" (quit and come back), "bag" (items and hotbar),
// "places" (stall, skills, chest), "falling" (earthworks, death), "arms" (sprint, heal, bow, staff), "bosses" (Bram, Stevie),
// "mining" (digging, putting back, levelling, climbing out).
//   node scripts/xbox.mjs --url http://127.0.0.1:4173/ --out xbox-out --part start|play|save|bag|places|falling|arms|bosses|mining [--size 1920x1080]
import { mkdirSync } from "node:fs";
import { arg, open } from "./lib/harness.mjs";

const url = arg("url", "http://127.0.0.1:4173/"), out = arg("out", "xbox-out");
const part = arg("part", "start");
const [width, height] = arg("size", "1920x1080").split("x").map(Number);
mkdirSync(out, { recursive: true });
const results = [];
const check = (name, ok, note = "") => { results.push(!!ok); console.log(`${ok ? "ok  " : "FAIL"} ${name}${note !== "" ? "  " + (typeof note === "string" ? note : JSON.stringify(note)) : ""}`); };

const h = await open({ url, width, height, quality: "low", query: { falling: "?w02=1", mining: "?bench=1&weather=zone&tier=low" }[part] ?? "", storage: part === "start" ? { "veyrmarch.platform": "ask", "veyrmarch.hint": "" } : { "veyrmarch.platform": "xbox" } });
const { page, V, settle } = h;
await page.addInitScript(() => {
  const pad = { index: 0, id: "Simulated Xbox controller", connected: true, mapping: "standard", timestamp: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })) };
  // a motor that only writes down what it was told to do
  window.__felt = [];
  pad.vibrationActuator = { playEffect: (kind, how) => { window.__felt.push(how); return Promise.resolve("complete"); } };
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

/** The opening scene and a fall both put the player somewhere else a moment later: goes again until it holds. */
const goTo = async (x, z) => {
  for (let i = 0; i < 8; i++) {
    await V("teleport", x, z, "over"); await frames(12);
    const s = await V("state");
    if (Math.hypot(s.x - x, s.z - z) < 1.5) return true;
  }
  return false;
};

async function start() {
  // ------------------------------------------------ first visit
  await page.addInitScript(() => localStorage.removeItem("veyrmarch.hint"));
  await page.goto(url);
  await page.waitForSelector(".vm-platform");
  await frames(5);
  await shot("01-platform");
  await press("Left");
  check("first visit asks how you play", true);
  check("Xbox can be chosen", await go(/^Play on Xbox/));
  check("console can be chosen", await go(/^Series S/));
  await frames(5);
  check("the choice is kept", await page.evaluate(() => localStorage.getItem("veyrmarch.platform") === "xbox" && document.documentElement.dataset.platform === "xbox" && !document.querySelector(".vm-platform")));
  await V("state");
  await page.evaluate(() => localStorage.setItem("veyrmarch.quality", "low"));
  await shot("02-title");

  // ------------------------------------------------ settings, by controller
  check("title: Settings", await go(/^Settings/));
  await page.waitForSelector(".vm-settings");
  check("settings: graphics to Low", await go(/^Low$/));
  check("settings: a slider moves", await (async () => { if (!(await reach(/^Interface size$/))) return false; const v = () => page.evaluate(() => JSON.parse(localStorage.getItem("veyrmarch.tv")).size); const a = await v(); await press("Right"); const b = await v(); await press("Left"); return b > a && (await v()) === a; })());
  await shot("03-settings");
  check("the highlight stays out of folded sections", await (async () => {
    for (let i = 0; i < 26; i++) { await press("Down"); if (await page.evaluate(() => { const e = document.querySelector("[data-pad-focus]"); return !e || (e.tagName !== "SUMMARY" && !!e.closest("details:not([open])")); })) return false; }
    return true;
  })(), await at());
  check("settings: rebinding by controller", await (async () => {
    if (!(await go(/^Controller buttons$/)) || !(await go(/^Change Target lock/))) return false;
    await frames(4); await press("B"); await frames(4);
    const got = await page.evaluate(() => localStorage.getItem("veyrmarch.padBindings"));
    await shot("04-bindings");
    const ok = JSON.parse(got).dodge === 0 && JSON.parse(got).lock === 1;
    return ok && (await go(/^Reset controller$/)) && (await page.evaluate(() => localStorage.getItem("veyrmarch.padBindings"))) === "{}";
  })());
  await press("B");
  check("B leaves Settings", await until(() => page.evaluate(() => !document.querySelector(".vm-settings")), 5000));

  // ------------------------------------------------ a character, named with the on-screen keys
  check("title: Single Player", await go(/^Single Player/));
  await page.waitForSelector(".vm-select");
  check("New Character", await go(/^New Character$/));
  await page.waitForSelector(".vm-creator:not(.vm-select)");
  await frames(4);
  check("name field opens the keyboard", (await reach(/^Name your character$/)) && (await press("A"), await until(() => page.evaluate(() => !!document.querySelector(".vm-osk")), 4000)));
  let typed = true;
  for (const c of ["B", "r", "a", "m"]) typed = (await go(new RegExp(`^${c}$`))) && typed;
  await shot("05-keyboard");
  await press("B");
  check("the name is typed", typed && (await page.evaluate(() => document.querySelector("#vm-creator-name").value === "Bram")));
  check("look: Bearded", await go(/^Bearded$/));
  await shot("06-creator");
  check("Create", await go(/^Create$/));
  await page.waitForSelector(".vm-select");
  check("Play", await go(/^Play$/));
  check("New World", await go(/^New World$/));
  check("Create world", await go(/^Create$/));
  check("in the world with the controller alone", await until(async () => (await mode()) === "play", 120000));
  await settle(3);
  check("the first hint names the controller's buttons", await until(() => page.evaluate(() => !!document.querySelector(".vm-hint-pad .vm-pad-b")), 5000));
  await shot("07-hint");
  await press("A");
  await frames(4);
  check("any button closes the first hint", await page.evaluate(() => !document.querySelector(".vm-hint-overlay")));
}

async function playing() {
  await h.enter("Bram");
  await V("god", true);
  await page.evaluate(() => { window.__draw = false; });
  // ------------------------------------------------ moving, looking
  const st = () => page.evaluate(() => ({ x: window.__veyr.state().x, z: window.__veyr.state().z, yaw: window.__veyr.lock().camYaw }));
  const s0 = await st();
  await stick(0, -1, 0, 0); await frames(25);
  const s1 = await st();
  await stick(0, 0, 1, 0); await frames(12); await stick(0, 0, 0, 0); await frames(3);
  const s2 = await st();
  check("left stick walks", Math.hypot(s1.x - s0.x, s1.z - s0.z) > 0.3, { from: s0, to: s1 });
  check("right stick turns the view", Math.abs(s2.yaw - s1.yaw) > 0.05, [s1.yaw, s2.yaw]);
  check("touch controls are hidden", await page.evaluate(() => [...document.querySelectorAll(".vm-attack, .vm-dodge, .vm-stick, .vm-eye, .vm-topright")].every((e) => !e.getClientRects().length)));
  await shot("08-play");
  const view = async () => (await V("perspective")).first === true;
  await press("R3"); const first = await view(); await settle(4); await shot("09-first-person"); await press("R3");
  check("R3 switches perspective and back", first && !(await view()));
  await set("LB", true); await frames(4); await shot("10-lb-layer");
  check("holding LB shows the second layer", await page.evaluate(() => !!document.querySelector(".vm-pad-layer")));
  await set("LB", false); await frames(3);

  // ------------------------------------------------ menus from play
  for (const [b, name, sel, tab] of [["Up", "backpack", ".vm-pack .vm-grid", "bag"], ["Down", "crafting", ".vm-craftbook", "craft"], ["View", "equipment", ".vm-gear-tab", "gear"], ["Left", "journal", "[aria-label=Journal].vm-panel", "journal"], ["Right", "map", ".vm-map-panel", "map"], ["Menu", "menu", "[aria-label=Paused]", "pause"]]) {
    await press(b);
    const up = await until(() => page.evaluate((s) => !!document.querySelector(s), sel), 6000);
    await frames(6);
    const lit = await at();
    await shot(`11-${tab}`);
    if (b === "Menu") await press("Menu"); else await press("B");
    let shut = await until(async () => (await mode()) === "play", 3000);
    if (!shut) { await press("B"); shut = await until(async () => (await mode()) === "play", 3000); }
    check(`${name}: opens, has a highlight, closes`, up && !!lit && shut, lit);
  }

  // ------------------------------------------------ the work of the game
  const bag = async (id) => (await V("state")).items.filter((i) => i.startsWith(id + ":")).reduce((n, i) => n + Number(i.split(":")[1]), 0);
  for (const [kind, id] of [["wood", "mat_wood"], ["stone", "mat_stone"]]) {
    // some stand beside something else that is offered first
    for (const n of (await V("nodes", kind)).filter((n) => n.left > 0).slice(0, 12)) {
      await goTo(n.x + 1, n.z);
      // with a foe about, RT is the sword: the button column says which it is
      if ((await until(async () => /^Gather/.test(await V("prompt")), 1200)) &&
        (await until(() => page.evaluate(() => /Hold: gather/.test(document.querySelector(".vm-pad-hints")?.textContent)), 4000))) break;
    }
    const before = await bag(id), prompt = await V("prompt");
    if (kind === "wood") await shot("13-gather");
    await set("RT", true);
    const got = await until(async () => (await bag(id)) > before, 12000);
    await set("RT", false);
    check(`hold RT gathers ${kind}`, got, prompt);
  }
  const at0 = await page.evaluate(() => { for (const id of ["sera", "tanic"]) { const n = window.__veyr.npc(id); if (n) return { id, ...n }; } return null; });
  if (at0) {
    await goTo(at0.x + 1.2, at0.z); await frames(6);
    const said = await V("prompt");
    await press("X");
    const up = await until(async () => (await mode()) === "talk", 5000);
    await frames(8); await shot("14-talk");
    for (let i = 0; i < 12 && (await mode()) === "talk"; i++) { await press("A"); await frames(6); if (i > 6) await press("B"); }
    check("X speaks, A continues, talk ends", up && (await mode()) !== "talk", said);
    while ((await mode()) !== "play") { await press("B"); await frames(4); }
  } else check("someone to speak to", false);
  await V("give", "mat_wood", 60); await V("give", "mat_stone", 60); await V("give", "mat_flint", 20); await V("give", "mat_fibre", 20);
  await goTo(12.9, -35); await V("face", Math.PI, 0.55); await frames(8);
  await chord("Y");
  const site = () => page.evaluate(() => { const b = document.querySelector(".vm-builder"); return b && { n: Number(b.dataset.pieceCount), ok: b.dataset.valid === "true", kind: document.querySelector(".vm-build-pricing strong")?.textContent, why: document.querySelector(".vm-build-status")?.textContent }; });
  check("LB + Y opens building", await until(async () => !!(await site()), 5000), await site());
  const k0 = (await site()).kind; await press("RB"); const k1 = (await site()).kind; await press("LB"); await frames(4);
  check("RB and LB change the piece", k0 !== k1 && (await site()).kind === k0, [k0, k1, (await site()).kind]);
  for (let i = 0; i < 6 && !(await site()).ok; i++) { await press(i % 2 ? "Up" : "Down"); await frames(4); }
  await shot("15-build");
  const n0 = (await site()).n; await press("A");
  check("A places it", await until(async () => (await site()).n === n0 + 1, 6000), await site());
  await frames(6); await press("Y"); await press("B");
  check("B leaves building", await until(async () => !(await site()), 4000));
  await press("Down"); await until(() => page.evaluate(() => !!document.querySelector(".vm-craftbook")), 5000);
  const items0 = (await V("state")).items.join();
  await frames(4);
  // the first recipe that can be made with what is carried
  let canCraft = false;
  for (let i = 0; i < 12 && !canCraft; i++) { await press(i ? "Down" : "Right"); await frames(3); canCraft = await page.evaluate(() => !!document.querySelector(".vm-craft-go:not(:disabled)")); }
  await shot("17-craft");
  if (canCraft) await press("X");
  check("X crafts what can be crafted", canCraft && await until(async () => (await V("state")).items.join() !== items0, 6000));
  while ((await mode()) !== "play") { await press("B"); await frames(4); }
  const foe = (await V("mobs"))[0];
  if (foe) {
    await V("teleport", foe.x + 1.6, foe.z, "over"); await V("aim", foe.x, foe.z); await frames(4);
    const hp = () => page.evaluate(([k]) => window.__veyr.mobs().filter((m) => m.k === k).reduce((n, m) => n + m.hp, 0), [foe.k]);
    const h0 = await hp(); await press("A"); await shot("16-fight");
    let hurt = false;
    for (let i = 0; i < 14 && !hurt; i++) { await V("aim", foe.x, foe.z); await press("RT"); await frames(20); hurt = (await hp()) < h0; }
    check("RT strikes a foe", hurt, foe.k);
    await set("LT", true); await frames(6); const guard = (await V("state")).block; await set("LT", false); await frames(4);
    check("LT blocks", guard === true);
    await stick(0, 1, 0, 0); await press("B"); const roll = (await V("state")).action; await stick(0, 0, 0, 0);
    check("B dodges", /dodge|roll/.test(roll), roll);
  } else check("a foe to fight", false);

  // ------------------------------------------------ B as the browser's Back, and a lost controller
  await page.evaluate(() => history.back()); await page.waitForTimeout(400);
  check("the browser's Back does not leave the game", (await mode()) === "play");
  await set("RT", true); await frames(4);
  await page.evaluate(() => { window.__padOn = false; }); await frames(6);
  check("a lost controller pauses and says so", (await mode()) === "pause" && await page.evaluate(() => !!document.querySelector(".vm-pad-lost")));
  await shot("12-lost");
  await set("RT", false);
  await page.evaluate(() => { window.__padOn = true; }); await frames(3); await press("B"); 
  check("it carries on when the controller is back", await until(async () => (await mode()) === "play" && page.evaluate(() => !document.querySelector(".vm-pad-lost")), 4000));

  // ------------------------------------------------ prompts follow the device in hand
  await page.keyboard.press("Shift"); await frames(4);
  const keys = await page.evaluate(() => !document.querySelector(".vm-pad-hints"));
  await press("L3"); await frames(3);
  check("prompts follow keyboard, then controller", keys && await page.evaluate(() => !!document.querySelector(".vm-pad-hints")));
}

async function save() {
  await h.enter("Bram");
  await page.evaluate(() => { window.__draw = false; });
  await V("god", true);
  await frames(60);
  await V("give", "mat_wood", 20); await goTo(12.9, -35); await V("face", Math.PI, 0.55); await frames(8);
  await chord("Y"); await until(() => page.evaluate(() => document.querySelector(".vm-builder")?.dataset.valid === "true"), 5000);
  await press("A");
  const placed = () => page.evaluate(() => Number(document.querySelector(".vm-builder")?.dataset.pieceCount));
  check("a floor is placed", await until(async () => (await placed()) === 1, 5000));
  await press("B"); await frames(4);
  const before = (await V("state")).items.join();
  await press("Menu"); await until(async () => (await mode()) === "pause", 4000);
  check("Save and quit", await go(/^Save and quit$/i) && await until(async () => !["pause", "play"].includes(await mode())));
  check("back in: Play, Play", (await go(/^Play$/)) && (await until(() => page.evaluate(() => !!document.querySelector(".vm-online .vm-card")))) && (await go(/^Play$/)));
  check("in the world again", await until(async () => (await mode()) === "play", 60000));
  await frames(10);
  check("the backpack is as it was", (await V("state")).items.join() === before, before);
  await goTo(12.9, -35); await frames(6); await chord("Y"); 
  check("so is what was built", await until(async () => (await placed()) === 1, 6000), await placed());
}

async function bagging() {
  await h.enter("Bram");
  await page.evaluate(() => { window.__draw = false; });
  await V("god", true);
  await frames(40);
  const hud = () => page.evaluate(() => ({ weapon: document.querySelector(".vm-weapon")?.textContent, slots: [...document.querySelectorAll(".vm-hotbar .vm-hot-slot")].map((e) => (e.getAttribute("aria-label") ?? "") + (/is-(sel|equipped|on)/.test(e.className) ? "*" : "")) }));
  await V("give", "wpn_stone_knife", 1); await V("give", "wpn_stone_pick", 1); await V("give", "cons_bandage", 3);
  await press("Up"); await until(() => page.evaluate(() => !!document.querySelector(".vm-item")), 5000);
  check("an item is reached and shown", (await go(/^Stone Pick/)) && (await page.evaluate(() => /Stone Pick/.test(document.querySelector(".vm-detail")?.textContent ?? ""))));
  await shot("22-bag");
  await press("X");
  check("X equips it", await until(async () => /Stone Pick/.test((await hud()).weapon ?? ""), 5000), await hud());
  // picked-up gear goes on the bar by itself; this moves the bandage to a slot of the player's choosing
  const put = (await reach(/^Bandage/)) && (await press("A"), await go(/^Put Bandage in hotbar slot 5/)) && (await until(() => page.evaluate(() => !!document.querySelector('[aria-label^="Remove Bandage from hotbar slot 5"]')), 4000));
  await shot("23-assign");
  check("items go to hotbar slots without dragging", put);
  while ((await mode()) !== "play") { await press("B"); await frames(4); }
  const a = (await hud()).weapon; await press("Y"); await frames(8); const b = (await hud()).weapon; await press("Y"); await frames(8); const c = (await hud()).weapon;
  check("Y switches between weapon and tool, passing the bandage", a !== b && c === a, [a, b, c]);
  const before = (await hud()).slots.join(); await press("RB"); await frames(6); await shot("24-hotbar"); const r = await hud();
  check("RB steps along the hotbar", r.weapon !== c || r.slots.join() !== before, r);
}

const closeAll = async () => { for (let i = 0; i < 12 && (await mode()) !== "play"; i++) { await press("B"); await frames(4); } return (await mode()) === "play"; };
const has = (sel) => page.evaluate((s) => !!document.querySelector(s), sel);
const count = async (id) => { const i = (await V("state")).items.find((x) => x.startsWith(id + ":")); return i ? Number(i.split(":")[1]) : 0; };
const enter = async () => { await h.enter("Bram"); await page.evaluate(() => { window.__draw = false; }); await V("god", true); await frames(40); };

async function places() {
  await enter();
  // ------------------------------------------------ trading
  await V("give", "mat_leather", 4);
  await goTo(4.6, -2.8); await V("aim", 4.6, -4.2); await frames(6);
  // the market's windfall lies in front of the stall until someone takes it
  for (let i = 0; i < 3 && /^Pick up/.test(await V("prompt")); i++) { await press("X"); await until(async () => !/^Pick up/.test(await V("prompt")), 5000); }
  await until(async () => /^Talk/.test(await V("prompt")), 8000);
  const said = await V("prompt"); await press("X");
  for (let i = 0; i < 8 && (await mode()) === "talk"; i++) { if (await reach(/wares|trade|buy|shop|stall/i).catch(() => false)) { await press("A"); await frames(6); break; } await press("A"); await frames(4); }
  check("X opens a stall", await until(async () => (await mode()) === "shop", 5000), said);
  await shot("30-shop");
  const l0 = await count("mat_leather");
  await press("RB"); await frames(6);
  check("goods sell with A", (await go(/^Sell one /)) && await until(async () => (await count("mat_leather")) < l0, 6000), await at());
  await go(/^Sell all .*Leather/); await frames(12);
  await press("LB"); await frames(6);
  check("the highlight is still in the shop", !!(await at()), await at());
  check("B leaves the shop", await closeAll());

  // ------------------------------------------------ skills
  await V("soloXp", 6); await frames(8);
  await press("Up"); await until(() => has(".vm-tabs"), 5000);
  for (let i = 0; i < 6 && (await mode()) === "bag"; i++) { await press("RB"); await frames(5); }
  check("RB reaches Skills from the backpack", (await mode()) === "journal", await mode());
  const free = (await V("talents")).free;
  await shot("31-skills");
  check("a talent is learned", free > 0 && (await go(/Learn/)) && await until(async () => (await V("talents")).free < free, 5000), { free, at: await at() });
  await shot("32-skills-after"); await closeAll();

  // ------------------------------------------------ a chest, built and used
  await V("give", "mat_wood", 60); await V("give", "mat_fibre", 40); await V("give", "mat_stone", 40); await V("give", "mat_leather", 20); await V("give", "mat_iron", 6);
  const building = () => page.evaluate(() => ({ ...document.querySelector(".vm-builder")?.dataset, on: document.querySelector(".vm-builder [aria-pressed=true]")?.textContent }));
  const put = async (re, x, z) => {
    await goTo(x, z); await V("face", Math.PI, 0.55); await frames(8);
    await chord("Y"); await until(() => has(".vm-builder"), 4000);
    for (let i = 0; i < 30 && !re.test((await building()).on ?? ""); i++) { await press("RB"); await frames(2); }
    const n = Number((await building()).pieceCount); await until(async () => (await building()).valid === "true", 5000); await press("A");
    const ok = await until(async () => Number((await building()).pieceCount) > n, 5000); if (!ok) console.log("     not placed", await building(), await page.evaluate(() => document.querySelector(".vm-builder")?.textContent.slice(-120)));
    await press("B"); await frames(4); return ok;
  };
  check("a camp and a chest are built", (await put(/Bedroll/, 12.9, -35)) && (await put(/Campfire/, 17, -35)) && (await put(/Chest/, 21, -35)));
  let chest = false;
  for (const dz of [1, 1.6, 2.2, 0.5]) { await V("teleport", 21, -35 - dz, "over"); await frames(5); if (/chest/i.test(await V("prompt"))) { await press("X"); chest = await until(() => has(".vm-storage"), 3000); break; } }
  await shot("33-chest");
  check("X opens the chest", chest, await V("prompt"));
  check("the highlight starts on something to move", /^Store /.test((await at()) ?? ""), await at());
  const w0 = await count("mat_wood");
  check("an item goes in", (await go(/^Store Wood/)) && await until(async () => (await count("mat_wood")) < w0, 6000));
  await frames(10);
  check("and comes out", (await go(/^Take Wood/)) && await until(async () => (await count("mat_wood")) === w0, 6000), await at());
  await frames(6); check("taking the last one does not leave the highlight on Close", !/^Close/.test((await at()) ?? "Close"), await at());
  await press("B"); await frames(6);
  check("B closes the chest", !(await has(".vm-storage")) && (await mode()) === "play");
}

async function falling() {
  await enter();
  // ------------------------------------------------ earthworks, by the starter cut
  await V("give", "wpn_stone_pick", 1);
  // still behind its switch (?w02=1) in the game itself
  await goTo(-68, 20); await frames(6);
  const entry = await has(".earth-entry");
  if (entry) {
    await chord("Down"); await frames(6);
    check("LB and D-pad down open earthworks", await has(".earth-panel"));
    check("the tools are reached", (await go(/^Flatten$/)) && await page.evaluate(() => /Flatten/.test(document.querySelector(".earth-tools [aria-pressed=true]")?.textContent)), await at());
    check("a cell is chosen", (await reach(/^Cell /)), await at()); await press("A");
    await shot("40-earth"); await press("B"); await frames(6);
    check("B closes earthworks", !(await has(".earth-panel")) && (await mode()) === "play");
  } else check("earthworks are offered at the starter cut", false);

  // ------------------------------------------------ falling and waking
  await goTo(12.9, -30); await V("god", false); await frames(4);
  await set("RT", true); await frames(2); await V("takeBlow", 9999); await set("RT", false);
  check("the fall screen opens", await until(async () => (await mode()) === "dead", 15000), await mode());
  await frames(10); await shot("41-dead");
  check("Wake is highlighted", /Wake/.test((await at()) ?? ""), await at());
  await press("B"); await frames(4);
  check("B does not skip it", (await mode()) === "dead");
  await press("A");
  check("A wakes the player", await until(async () => (await mode()) === "play" && (await V("state")).hp > 0, 20000), await mode());
  const p0 = await V("state"); await stick(0, -1, 0, 0); await frames(40); await stick(0, 0, 0, 0); const p1 = await V("state");
  check("and they can walk again", Math.hypot(p1.x - p0.x, p1.z - p0.z) > 0.5);
}

async function arms() {
  await enter(); await V("setLevel", 12);
  await goTo(12.9, -30);
  // ------------------------------------------------ sprint, heal, steed
  const run = async () => { const a = await V("state"); await stick(0, -0.85, 0, 0); await frames(40); const b = await V("state"); await stick(0, 0, 0, 0); await frames(6); return Math.hypot(b.x - a.x, b.z - a.z) / (b.time - a.time); };
  const walk = await run(); await goTo(12.9, -30);
  await stick(0, -0.85, 0, 0); await press("L3"); const b0 = await V("state"); await frames(40); const b1 = await V("state"); await stick(0, 0, 0, 0); await frames(6);
  const fast = Math.hypot(b1.x - b0.x, b1.z - b0.z) / (b1.time - b0.time);
  check("L3 sprints", fast > walk * 1.15, { walk, fast });
  await V("give", "cons_bandage", 3); await V("god", false); await V("takeBlow", 40); await V("god", true);
  const hp0 = (await V("state")).hp, n0 = await count("cons_bandage"); await chord("B");
  check("LB and B heal", await until(async () => (await V("state")).hp > hp0 + 5 && (await count("cons_bandage")) < n0, 8000), { hp0, hp: (await V("state")).hp });

  // ------------------------------------------------ each kind of weapon
  const foe = async () => (await V("mobs"))[0];
  const total = (k) => page.evaluate((k) => window.__veyr.mobs().filter((m) => m.k === k).reduce((n, m) => n + m.hp, 0), k);
  for (const [id, name, far] of [["wpn_hunting_bow", "a bow", 6], ["wpn_ash_staff", "a staff", 6], ...(process.env.EXTRA ? JSON.parse(process.env.EXTRA) : [])]) {
    await V("heal"); await V("wield", id); await V("give", "ammo_arrow", 20).catch(() => {}); await frames(10);
    const f = await foe(); if (!f) { check(`${name}: a foe`, false); continue; }
    let hurt = false;
    for (let i = 0; i < 12 && !hurt; i++) {
      const now = (await V("mobs")).filter((m) => m.k === f.k)[0]; if (!now) break;
      const h0 = await total(f.k); await V("teleport", now.x + far, now.z, "over"); await V("aim", now.x, now.z); await frames(2);
      await set("LT", true); await frames(6); await set("RT", true); await frames(24); await set("RT", false); await frames(4); await set("LT", false); await frames(30);
      hurt = (await total(f.k)) < h0; await V("heal");
    }
    await shot(`50-${id}`); check(`${name} hits by controller`, hurt, f.k);
  }
}

async function bosses() {
  await enter(); await V("setLevel", 20); await V("wield", "wpn_steel_sword");
  for (const [id, zone, x, z] of [["bram", "over", 40, 114], ["stevie", "burger", 0, 72]]) {
    await V("loadZone", zone); await V("teleport", x, z - 6, zone); await frames(30);
    // zones sit side by side in the world, so the fight is found where the boss says it is
    let b = await V("bossState", id); if (!b) { check(`${id} is there`, false); continue; }
    await V("teleport", b.x, b.z - 5, zone); await frames(60);
    b = await V("bossState", id);
    const hp0 = b.hp; let hit = false, locked = false;
    for (let i = 0; i < 40 && !hit; i++) {
      if ((await mode()) !== "play") { await press("A"); await frames(8); continue; }
      b = await V("bossState", id); await V("teleport", b.x, b.z - 2.6, zone); await V("aim", b.x, b.z); await V("soloPlace"); await frames(2);
      if (!locked) { await press("A"); locked = !!(await V("lock")).at; }
      await press("RT"); await frames(22); hit = (await V("bossState", id)).hp < hp0; await V("heal");
    }
    await shot(`60-${id}`);
    check(`${id}: A holds it in view`, locked); check(`${id}: RT lands`, hit, await V("bossState", id));
    const clear = await page.evaluate(() => {
      const at = (q) => { const r = document.querySelector(q)?.getBoundingClientRect(); return r?.width ? r : null; };
      const bar = at(".vm-boss"), over = (r) => r && bar && Math.min(bar.right, r.right) - Math.max(bar.left, r.left) > 1 && Math.min(bar.bottom, r.bottom) - Math.max(bar.top, r.top) > 1;
      return bar ? [".vm-vitals", ".vm-minimap", ".vm-tracker"].filter((q) => over(at(q))).join() || "clear" : "no bar";
    });
    check(`${id}: the boss bar is up and covers nothing`, clear === "clear", clear);
    const s0 = await V("state"); await stick(0, 1, 0, 0); await press("B"); const roll = (await V("state")).action; await stick(0, 0, 0, 0);
    check(`${id}: B dodges`, /dodge|roll/.test(roll), roll); void s0;
  }
}

async function mining() {
  await enter();
  const dug = () => V("dug"), blocks = async () => (await dug()).blocks.length, prompt = async () => String(await V("prompt") ?? "");
  /** Tips the right stick until the prompt fits, as a player would. */
  const look = async (re, way) => {
    for (let i = 0; i < 60; i++) { if (re.test(await prompt())) return true; await stick(0, 0, 0, way); await frames(2); await stick(0, 0, 0, 0); await frames(3); }
    return false;
  };
  const down = async () => { await stick(0, 0, 0, 1); await frames(50); await stick(0, 0, 0, 0); await frames(6); };
  /** One button held down until `n` more blocks have changed. */
  const hold = async (b, n) => { const from = await blocks(); await set(b, true); const ok = await until(async () => (await blocks()) >= from + n, 25000); await set(b, false); await frames(6); return ok; };
  const kinds = async () => (await V("state")).items.filter((i) => /^mat_(soil|sand|clay|gravel|stone)/.test(i)).reduce((n, i) => n + Number(i.split(":")[1]), 0);

  // ------------------------------------------------ by hand, then with a pick
  check("a place to dig", await goTo(-70, 10));
  check("the right stick looks down at ground that can be dug", await look(/^Dig /, 1), await prompt());
  await shot("70-dig");
  await down();
  check("X held digs block after block by hand", await hold("X", 2), await prompt());
  // into the save, not only the screen: every block dug brings the bag back from there
  await V("homesteadTestFund", [["wpn_iron_pick", 1]]); await frames(10); await press("Y"); await frames(10);
  check("Y takes the pick in hand", await until(() => page.evaluate(() => /Iron Pick/.test(document.querySelector(".vm-vitals")?.textContent ?? "")), 8000));
  await page.evaluate(() => { window.__felt.length = 0; });
  check("RT held digs on with a pick", await hold("RT", 3), await prompt());
  const felt = await page.evaluate(() => window.__felt.filter((e) => e.strongMagnitude > 0 && e.weakMagnitude > 0 && e.duration < 100).length);
  check("the blows are felt in the hands, each a short one", felt >= 3, felt);
  await set("X", true); await frames(4); await set("RT", true); await frames(4); await set("X", false); await frames(4);
  const both = await blocks();
  check("with one of two held buttons let go, the pick goes on", await until(async () => (await blocks()) > both, 25000), await prompt());
  await set("RT", false); await frames(6);
  const at = await dug();
  check("the way down is dug", at.under && at.hud?.canClimb, at.hud);
  await shot("71-below");

  // ------------------------------------------------ what LB does down there
  const words = (sel) => page.evaluate((s) => [...document.querySelectorAll(s)].filter((e) => e.checkVisibility({ visibilityProperty: true })).map((e) => e.textContent).join(" | "), sel);
  const list = await words(".vm-mining > span");
  check("the buttons are named where the ground is worked", ["Put back", "Change", "Level the ground", "Climb out"].every((w) => list.includes(w)), list);
  await set("LB", true); await frames(4);
  const held = await words(".vm-pad-layer > span");
  check("holding LB says all of it, and nothing twice", /Climb out/.test(held) && /Put back/.test(held) && (await words(".vm-mining")) === "", held);
  await shot("72-lb"); await set("LB", false); await frames(3);
  const was = (await dug()).hud?.choice?.name;
  await chord("Right"); await frames(4);
  check("LB and D-pad right change what goes back", (await dug()).hud?.choice?.name !== was, [was, (await dug()).hud?.choice?.name]);
  await chord("Up"); await frames(4);
  const levels = (await dug()).hud?.level; await chord("Up"); await frames(4);
  check("LB and D-pad up level, and stop", levels === true && !(await dug()).hud?.level);
  const [n0, k0] = [await blocks(), await kinds()];
  await set("LB", true); await frames(2); await set("Left", true); await frames(2); await set("LB", false);
  const laid = await until(async () => (await kinds()) < k0, 15000);
  await set("Left", false); await frames(4);
  check("LB and D-pad left put it back", laid, { blocks: [n0, await blocks()], carried: [k0, await kinds()] });
  const box = (q) => page.evaluate((q) => { const r = document.querySelector(q)?.getBoundingClientRect(); return r?.width ? [r.left, r.top, r.right, r.bottom].map(Math.round) : null; }, q);
  await stick(0, 0, 0, -1); await frames(60); await stick(0, 0, 0, 0); await frames(4);
  await set("LB", true); await frames(3); await press("Left"); await until(async () => !!(await box(".vm-toast")), 4000); await frames(12);
  const [said, row] = [await box(".vm-toast"), await box(".vm-pad-layer")];
  check("what the game says about it stands clear of LB's list", said && row && said[3] <= row[1], { said, row });
  await shot("74-said"); await set("LB", false); await frames(3);

  // ------------------------------------------------ a menu lets go; the way out
  await set("RT", true); await frames(6); await press("Up"); await until(async () => (await mode()) === "bag", 6000);
  const still = await blocks(); await frames(40);
  check("a menu stops the pick", (await mode()) === "bag" && (await blocks()) - still <= 1);
  await set("RT", false); await press("B"); await until(async () => (await mode()) === "play", 4000); await frames(20);
  const quiet = await blocks(); await frames(40);
  check("and it does not start again by itself", (await blocks()) === quiet);
  await chord("A");
  check("LB and A climb out", await until(async () => !(await dug()).under, 15000), (await dug()).hud);
  await frames(10);
  check("no steed was called", !(await V("state")).riding);
  await shot("73-out");
  check("back to the village", await goTo(0, 22)); await down();
  const [ask, words2] = [await box(".vm-prompt"), await box(".vm-prompt span:not(.vm-pad-b)")];
  check("a long refusal stays inside its button", /Hearthfen stands/.test(await prompt()) && ask && words2 && words2[0] >= ask[0] && words2[2] <= ask[2] && words2[3] <= ask[3], { prompt: await prompt(), ask, words2 });
  await shot("75-refused");
}

try {
  await ({ places, falling, arms, bosses, mining, bag: bagging, start, play: playing, save })[part]();
} catch (e) {
  check("ran to the end", false, String(e).slice(0, 300) + ` (highlight: ${await at().catch(() => "?")})`);
  await shot("99-stopped").catch(() => {});
}
const errors = h.errors.filter((e) => !/favicon|net::ERR/.test(e));
check("no page errors", errors.length === 0, errors.slice(0, 3));
console.log(`${results.filter(Boolean).length}/${results.length} (simulated controller, not a console)`);
await h.browser.close();
process.exit(results.every(Boolean) ? 0 : 1);
