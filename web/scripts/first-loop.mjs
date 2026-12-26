// A new character's first loop in the real game: wake, read the board, speak to Tanic, gather, make the knife, go back, done.
// --beat wolves plays the one after it instead, from Sera's first word to the hide by the board (it is handed the knife).
// --beat copper goes on from there: a Stone Pick at the bench, copper out of the creek, Mara, and her lantern by the board.
// --beat sword starts as Mara is paid (handed the pick and her copper): copper again, wood and flint, her forge, and the castle road.
// --beat newcomer is one run with nothing handed over after the knife: the chest at home, Sera's wolves before any pick, then Mara,
//   the sword and the cap. The first-pick trail (ui/ToyLead.tsx) must stand down once her errand asks for the pick.
// --beat cap starts as the sword is made: Sera, a fibre, the bench, and a Leather Cap on the head.
// --beat castle starts armed (handed the sword): the forest road, the brass weight, the rocking horse, Cookie, and the board again.
// --beat penn is Old Penn's errand, picked off the board as soon as Tanic is answered: the hives, four fibre, and the shelf of honey.
// --beat bramble is Captain Bramble's errand, picked off the board: the bridge, and the watch-fire at the board's foot.
// --beat lost is the starter path standing while friends open the castle, ended by the player's own walk there, and put back from the board: Sera, Mara's pick and copper, then the sword.
// Every material is gathered where the gold marker stands; nothing is handed over in the first loop.
//   VITE_MP_TEST=1 npx vite build --outDir <dir>, serve it, then
//   node scripts/first-loop.mjs --url http://127.0.0.1:4173/ --only desktop|mobile|portrait --out <dir> [--before 1]
// --before: the same moments in a build without the loop, for comparison.
import assert from "node:assert/strict";
import { arg, open } from "./lib/harness.mjs";

const screens = { desktop: [1280, 720], mobile: [844, 390], portrait: [390, 844] };
const only = arg("only", "desktop"), out = arg("out", "."), before = !!arg("before", ""), beat = arg("beat", ""), wolves = beat === "wolves", copper = beat === "copper", sword = beat === "sword", cap = beat === "cap", penn = beat === "penn", castle = beat === "castle", bramble = beat === "bramble", lost = beat === "lost";
const [width, height] = screens[only];
const h = await open({
  url: arg("url", "http://127.0.0.1:4173/"), width, height, touch: only !== "desktop", dpr: Number(arg("dpr", 1)), seed: 41, serviceWorkers: "block",
  query: "?bench=1&tier=low&seed=41&fixed=1&hold=1&batchSteps=1",
});
const { page } = h, t0 = Date.now();
const note = (...a) => console.log(only, `${Math.round((Date.now() - t0) / 1000)}s`, ...a);
/** `step` only counts down in play: with a panel or a talk open, or if a step stalls, wait for the page instead. */
const V = async (fn, ...a) => {
  if (fn !== "step") return h.V(fn, ...a);
  if ((await h.V("state")).mode !== "play") return page.waitForTimeout(80);
  await Promise.race([h.V("step", ...a), new Promise((r) => setTimeout(r, 8000))]);
};
await page.addInitScript(() => { const t = setInterval(() => { if (window.__veyr) { window.__veyr.renderMin(12); clearInterval(t); } }, 50); });
const shot = async (n) => {
  // a place's name has the tracker's slot on a phone for its first seconds
  for (let i = 0; i < 80 && await page.locator(".vm-place").count(); i++) { await V("step", 2); await page.waitForTimeout(100); }
  await V("renderMin", 1); await V("step", 5); await page.waitForTimeout(250);
  await page.screenshot({ path: `${out}/${only}-${before ? "before" : beat || "loop"}-${n}.png` });
  const p = await h.V("perf"); note(n, `calls ${p.calls} tris ${p.tris}`);
  await V("renderMin", 12);
};
const card = () => page.evaluate(() => {
  const c = document.querySelector(".vm-loop");
  return c && { title: c.querySelector("b").textContent, step: c.querySelectorAll(".vm-loop-pips .is-past").length + (c.classList.contains("is-done") ? 0 : 1), needs: [...c.querySelectorAll("em")].map((e) => e.textContent) };
});
async function expect(title, step, needs = []) {
  if (before) { await V("step", 8); return; }
  let c;
  // a phone on its side folds the card and keeps the count on that line: a tap has the whole list back
  const unfold = () => page.evaluate(() => { const head = document.querySelector(".vm-loop.is-collapsed .vm-tracker-head"); if (head) head.click(); });
  for (let i = 0; i < 60; i++) { if (needs.length) await unfold(); c = await card(); if (c?.title === title && c.needs.join() === needs.join()) break; await V("step", 4); await page.waitForTimeout(80); }
  assert.deepEqual(c, { title, step, needs });
  // on screen, and clear of the thumb stick and the minimap
  const overlaps = () => page.evaluate(() => {
    const b = (s) => document.querySelector(s)?.getBoundingClientRect(), c = b(".vm-loop"), bad = [];
    if (c.left < 0 || c.right > innerWidth || c.top < 0 || c.bottom > innerHeight) bad.push("off screen");
    for (const s of [".vm-stick", ".vm-minimap-button", ".vm-eye", ".vm-topright", ".vm-meal", ".vm-toy"]) { const o = b(s); if (o && c.left < o.right && o.left < c.right && c.top < o.bottom && o.top < c.bottom) bad.push("over " + s); }
    return bad;
  });
  // a new bar in the vitals pushes the card down as it arrives: judge where it comes to rest
  let bad = await overlaps();
  for (let i = 0; i < 20 && bad.length; i++) { await V("step", 4); await page.waitForTimeout(100); bad = await overlaps(); }
  assert.deepEqual(bad, [], title);
  note("ok:", title, needs.join(", "));
}
const BOARD = { x: -2.1, z: -15.3 }, FRONT = { x: Math.sin(Math.PI - 0.5), z: Math.cos(Math.PI - 0.5) };
/** The game's own HUD state, as the interface was last handed it. */
const hudNow = () => page.evaluate(() => {
  const r = document.querySelector(".vm-tracker"); let f = r && r[Object.keys(r).find((k) => k.startsWith("__reactFiber"))];
  while (f && !f.memoizedProps?.hud) f = f.return;
  const u = f?.memoizedProps.hud; return u && { prompt: u.prompt, combat: u.combat, building: u.home?.building, chest: u.home?.chest, zone: u.zone, online: !!u.online, first: u.view.first, now: performance.now() };
});
async function readBoard() {
  await V("teleport", BOARD.x + FRONT.x * 1.9, BOARD.z + FRONT.z * 1.9, "over"); await V("face", Math.atan2(-FRONT.x, -FRONT.z));
  await V("step", 12); await V("renderMin", 1); await V("step", 3);
  const b = page.locator(".vm-nb-cluster button");
  for (let i = 0; i < 40 && !(await b.count()); i++) { await V("step", 3); await page.waitForTimeout(100); }
  if (!(await b.count())) note("no board button:", JSON.stringify(await hudNow()), JSON.stringify((await V("perspective")).eye));
  await b.click({ force: true }); // it bobs, so it is never "stable"
  await page.waitForSelector(".vm-nb");
  const banner = await page.evaluate(() => { const b = document.querySelector(".vm-banner"); return b && getComputedStyle(b).visibility; });
  if (banner) { assert.equal(banner, "hidden", "a quest banner never lies across the notices"); note("ok: the board tucks a quest banner away"); }
  await V("renderMin", 12); await page.waitForTimeout(350);
}
/** The card's own button: big enough for a thumb, on screen, and it works. */
async function tapCard(label) {
  const b = page.locator(".vm-loop-act", { hasText: label }), box = await b.boundingBox();
  assert.ok(box.height >= 40 && box.x >= 0 && box.x + box.width <= width, `${label} is a full-size target`);
  await b.click();
}
const closeBoard = async () => { await page.locator(".vm-nb [aria-label=Close]").click(); await page.waitForSelector(".vm-nb", { state: "detached" }); };
async function talkTo(who) {
  let side = 1;
  const t0 = Date.now(); // a hand-in refused for coming too far in one stride is held off for some seconds before it is asked again
  for (let i = 0; (i < 30 || Date.now() - t0 < 20000) && (await V("state")).mode !== "talk"; i++) {
    if ((await V("state")).mode === "bag") { await V("press", "bag"); side = -side; i = 0; } // her forge was the nearer thing: come up on the other side
    if (i % 6 === 0) { const n = await V("npc", who); await V("teleport", n.x + 1.2 * side, n.z, "over"); await V("face", -side * Math.PI / 2); await V("step", 2); await V("beat"); } // the realm checks the last place it was told of
    await V("step", 5); await V("interact"); await page.waitForTimeout(60);
  }
  { const p = await V("state"); assert.equal(p.mode, "talk", `${who} answers: prompt ${JSON.stringify(await V("prompt"))}, player ${p.x.toFixed(1)},${p.z.toFixed(1)}, ${who} ${JSON.stringify(await V("npc", who))}`); }
  for (let i = 0; i < 60 && (await V("state")).mode === "talk"; i++) { await onward(); await V("step", 4); await page.waitForTimeout(60); }
}
/** On to the next line; where the villager waits for a reply, take the last one, which is the goodbye. */
async function onward() { const t = await V("talkView"); if (t?.choices.length && !t.more) await V("choose", t.choices.at(-1).i); else await V("press", "talk"); }
const count = async (id) => Number((await V("state")).items.find((s) => s.startsWith(id + ":"))?.split(":")[1] ?? 0);
/** To the nearest spot that still has something, `d` metres short of it, facing it. */
async function toSpot(kind, d) {
  const p = await V("state"), left = (await V("nodes", kind)).filter((n) => n.left > 0 && !n.id.startsWith("oak"));
  const n = left.sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0];
  await V("teleport", n.x + d, n.z, "over"); await V("face", -Math.PI / 2); await V("step", 10);
}
async function gather(kind, id, n) {
  for (let i = 0; i < 25 && (await count(id)) < n; i++) { await toSpot(kind, 1); await V("interact"); await V("step", 60); await page.waitForTimeout(200); }
  assert.ok((await count(id)) >= n, `${id} gathered`);
}
const wild = async (key) => (await V("wild", "over")).filter((m) => m.k === "wolf" && (!key || m.key === key));
/** The nearest wolf: struck down, then knelt by and dressed. */
async function takeWolf(seen = async () => {}, down = async () => {}) {
  let w;
  await until(async () => {
    const p = await V("state"), up = (await wild()).filter((m) => m.alive);
    w = up.sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0];
    return !!w;
  }, "a wolf is about");
  await seen(w);
  await V("teleport", w.x, w.z - 2, "over"); await V("face", 0); await V("step", 3);
  await until(async () => { if (!(await wild(w.key))[0].alive) return true; await V("hitMob", "wolf", 40); return false; }, "it falls");
  await until(async () => (await wild(w.key))[0].carcass, "it lies there to be dressed");
  w = (await wild(w.key))[0];
  await V("teleport", w.x, w.z - 1, "over"); await V("face", 0);
  await down();
  await until(async () => { if (!(await wild(w.key))[0]?.carcass) return true; await V("interact"); return false; }, "it is dressed", 20);
}
/** A knife found or handed over, not made: it lands in the bag, and the hands stay empty. Only once the realm has answered Tanic's talk, or that answer empties the bag again. */
async function handKnife() {
  await until(async () => !/Speak to Tanic/.test((await V("objective")).text ?? ""), "Tanic's work is taken");
  await V("give", "wpn_stone_knife", 1);
}
/** Every wolf by the game's own rules: struck down, then knelt by and dressed. */
async function playWolves(atHome = async () => {}) {
  await V("god", true);
  await talkTo("tanic"); await handKnife();
  if (!before) { await expect("Equip your weapon", 4); await quiet(); await shot("w0-equip"); await tapCard("Equip it"); }
  await expect("Return to Tanic", 5);
  await talkTo("tanic");
  await until(async () => /Sera/.test((await V("objective")).text ?? ""), "Sera's work is next");
  await atHome();
  if (!before) { await readBoard(); await closeBoard(); } // Tanic's good news is acknowledged
  await V("teleport", 1.5, 2, "over"); await V("face", 0); await V("step", 10);
  await expect("Speak to Sera", 1); await quiet(); await shot("w1-speak");
  await talkTo("sera");
  await expect("Thin the wolves", 2, ["Wolves 0/5"]);
  await V("teleport", 6, 46, "over"); await V("step", 30);
  for (let n = 0; n < 5; n++) {
    await takeWolf(async (w) => { if (n === 0) { await V("teleport", w.x, w.z - 14, "over"); await V("face", 0); await V("step", 6); await quiet(); await shot("w2-hunt"); } },
      async () => { if (n === 2) { await expect("Skin the wolf", 2, ["Wolves 2/5"]); await quiet(); await shot("w3-dress"); } });
    if (n < 4) await expect("Thin the wolves", 2, [`Wolves ${n + 1}/5`]);
  }
  await expect("Return to Sera", 3);
  await V("teleport", 1.5, 2, "over"); await V("face", 0); await V("step", 10); await quiet(); await shot("w4-return");
  await talkTo("sera");
  await expect("Second notice done", 3);
  await V("teleport", BOARD.x + FRONT.x * 3.4, BOARD.z + FRONT.z * 3.4, "over"); await V("face", Math.atan2(-FRONT.x, -FRONT.z)); await V("step", 20); await page.waitForTimeout(700);
  await expect("Second notice done", 3); await quiet(); await shot("w5-done");
  if (before) return;
  await readBoard();
  assert.match(await page.locator(".vm-nb-won").innerText(), /Second notice answered/);
  await page.screenshot({ path: `${out}/${only}-wolves-w6-board.png` });
  await closeBoard();
  await expect("Gather flint", 1, ["Flint 0/3", `Wood ${await count("mat_wood")}/2`, `Fibre ${await count("mat_fibre") ? 1 : 0}/1`]); // the next beat takes over at once
}
/** As far as Sera's thanks. */
async function untilSera() {
  await V("god", true);
  await talkTo("tanic"); await handKnife(); if (!before) await tapCard("Equip it");
  await expect("Return to Tanic", 5); await talkTo("tanic");
  await until(async () => /Sera/.test((await V("objective")).text ?? ""), "Sera's work is next");
  await talkTo("sera"); await V("teleport", 6, 46, "over"); await V("step", 30);
  for (let n = 0; n < 5; n++) await takeWolf();
  await until(async () => /Tell Sera/.test((await V("objective")).text ?? ""), "the pack is thinned");
  await talkTo("sera"); await expect("Second notice done", 3);
}
/** By way of the crafting page: the card's own button, or the bag as anyone would without it. */
async function craft(name, id) {
  if (before) { await V("press", "bag"); await page.waitForSelector(".vm-panel.bag"); await page.evaluate(() => [...document.querySelectorAll(".vm-panel.bag button")].find((b) => /^Craft/.test(b.textContent.trim()) && !b.classList.contains("vm-mbtn"))?.click()); }
  else await tapCard("Open crafting");
  await page.waitForSelector(`button[aria-label^="Craft ${name}"]:not([disabled])`);
  // the realm believes nobody who crosses the map in an instant: ask again until it has caught up with where we stand
  for (let i = 0; i < 100 && !(await count(id)); i++) {
    if (i % 10 === 0) await page.evaluate((n) => document.querySelector(`button[aria-label^="Craft ${n}"]:not([disabled])`)?.click(), name);
    await page.waitForTimeout(150);
  }
  await V("press", "bag");
}
/** From Mara's thanks to the castle road. */
async function playSword() {
  await untilSera();
  await V("give", "wpn_stone_pick", 1); await V("give", "mat_copper", 4); await V("give", "mat_flint", 1); // a flint left over must not cut the good news short
  await until(async () => /Speak to Mara/.test((await V("objective")).text ?? ""), "Mara's work is next");
  await talkTo("mara"); await until(async () => /four copper/.test((await V("objective")).text ?? ""), "it is taken");
  await talkTo("mara"); await expect("Third notice done", 5); await V("step", 60); await expect("Third notice done", 5);
  await swordOn();
}
/** The road on from Mara paid: copper again, wood and flint, her forge. */
async function swordOn() {
  const needs = async () => [`Copper ${Math.min(5, await count("mat_copper"))}/5`, `Wood ${Math.min(1, await count("mat_wood"))}/1`, `Flint ${Math.min(1, await count("mat_flint"))}/1`];
  if (!before) {
    await readBoard();
    const words = await page.locator(".vm-nb-note.is-now").innerText();
    assert.match(words, /Caller Cookie/i); assert.match(words, /Make a Copper Sword/); assert.match(words, /Copper 0\/5/); assert.match(words, /Find Cookie's Castle/);
    await page.locator(".vm-nb-note.is-now").scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${out}/${only}-sword-s0-board.png` });
    await closeBoard();
  }
  await toSpot("copper", 5); await expect("Gather copper", 1, await needs()); await quiet(); await shot("s1-gather");
  await gather("copper", "mat_copper", 5); await expect("Gather wood", 1, await needs());
  await gather("wood", "mat_wood", 1);
  if (!(await count("mat_flint"))) { await expect("Gather flint", 1, await needs()); await gather("flint", "mat_flint", 1); }
  await expect("Make a Copper Sword", 2, await needs());
  await V("teleport", 5, 0, "over"); await V("face", 0.7); await V("step", 10); await quiet(); await shot("s2-forge");
  await V("teleport", 8.4, 4.4, "over"); await V("step", 10);
  await craft("Copper Sword", "wpn_copper_sword");
  await until(async () => /Castle/.test((await V("objective")).text ?? ""), "the road is next");
  await expect("Armed for the road", 3);
  await V("teleport", 1.5, 4, "over"); await V("face", 0); await V("step", 10); await quiet(); await shot("s3-armed");
  // the new sword shown off over Mara's anvil, seen from the lane
  await V("teleport", 9.4, 3.2, "over"); await V("face", 0.2); await V("camDistance", 5); await V("step", 30); await page.waitForTimeout(700); await shot("s3-fitting");
  await V("camDistance", null); await V("step", 10);
  if (before) return;
  await readBoard();
  assert.match(await page.locator(".vm-nb-won").innerText(), /Armed for the road\..*Next: Caller Cookie/);
  assert.match(await page.locator(".vm-nb-note.is-now").innerText(), /Find Cookie's Castle/);
  assert.doesNotMatch(await page.locator(".vm-nb-note.is-now").innerText(), /Make a Copper Sword/);
  await page.screenshot({ path: `${out}/${only}-sword-s4-board.png` });
  await closeBoard();
  await expect("Speak to Sera", 1); // the first armour takes over at once
}
/** From a sword just made to a Leather Cap on the head: Sera's word, one fibre, the bench. */
async function playCap() {
  await untilSera();
  for (const [id, n] of [["wpn_stone_pick", 1], ["mat_copper", 4], ["mat_leather", 2]]) await V("give", id, n); // the hides are Sera's pay for the wolves
  await until(async () => /Speak to Mara/.test((await V("objective")).text ?? ""), "Mara's work is next");
  await talkTo("mara"); await until(async () => /four copper/.test((await V("objective")).text ?? ""), "it is taken"); await talkTo("mara");
  await until(async () => /Copper Sword/.test((await V("objective")).text ?? ""), "the sword is next");
  if (!before) { await readBoard(); await closeBoard(); }
  for (const [id, n] of [["mat_copper", 5], ["mat_wood", 1], ["mat_flint", 1]]) await V("give", id, n);
  await V("teleport", 8.4, 4.4, "over"); await V("step", 10); await craft("Copper Sword", "wpn_copper_sword");
  await until(async () => /Castle/.test((await V("objective")).text ?? ""), "the road is next");
  if (!before) {
    await expect("Armed for the road", 3); assert.match(await page.locator(".vm-loop").innerText(), /Next: Speak to Sera/);
    await readBoard();
    const slip = page.locator(".vm-nb-note", { hasText: /Caller Cookie/i }), words = await slip.innerText();
    assert.match(words, /Make a Leather Cap/); assert.match(words, /Leather 2\/2/); assert.match(words, /Put it back/i);
    await slip.scrollIntoViewIfNeeded(); await page.screenshot({ path: `${out}/${only}-cap-h0-board.png` });
    // it can be put back, and taken up again
    await slip.locator("button", { hasText: "Put it back" }).click(); await closeBoard(); await expect("Find Cookie's Castle", 1);
    await readBoard(); await slip.locator("button", { hasText: "Show on objective line" }).click(); await closeBoard();
  }
  await capOn();
}
/** From Sera having hides to talk about to the cap on the head. */
async function capOn(at = {}) {
  await V("teleport", 0, 14, "over"); await V("face", 0); await V("step", 10); await expect("Speak to Sera", 1); await quiet(); await shot("h1-speak");
  const said = [];
  for (let i = 0; i < 60 && (await V("state")).mode !== "talk"; i++) { if (i % 6 === 0) { const n = await V("npc", "sera"); await V("teleport", n.x + 1.2, n.z, "over"); await V("face", -Math.PI / 2); await V("step", 2); } await V("step", 5); await V("interact"); await page.waitForTimeout(60); }
  for (let i = 0; i < 20 && (await V("state")).mode === "talk"; i++) {
    const t = await page.locator(".vm-talk p").getAttribute("aria-label").catch(() => null); if (t && !said.includes(t)) { said.push(t); await page.waitForTimeout(1800); if (said.length === 1) await page.screenshot({ path: `${out}/${only}-${before ? "before" : "cap"}-h2-sera.png` }); }
    await onward(); await page.waitForTimeout(250);
  }
  note("Sera says:", said.join(" / "));
  if (!before) assert.match(said.join(" "), /cover your head.*Those hides I paid you/);
  if (!(await count("mat_fibre"))) {
    if (!before) await expect("Gather fibre", 2, ["Leather 2/2", "Fibre 0/1"]);
    await toSpot("fibre", 5); await V("step", 10); await quiet(); await shot("h3-fibre");
    await gather("fibre", "mat_fibre", 1);
  }
  await expect("Make a Leather Cap", 3, ["Leather 2/2", "Fibre 1/1"]);
  await V("teleport", 5, 6, "over"); await V("face", 0.2); await V("step", 10); await quiet(); await shot("h4-bench");
  await V("teleport", 7.6, 13, "over"); await V("step", 10);
  if (before) { await V("teleport", 1.5, 4, "over"); await V("face", 0); await V("step", 10); await quiet(); await tipless(); await shot("h6-dressed"); return; }
  await at.before?.();
  if (only === "portrait") { // one that was found instead: it waits in the bag for a tap
    await V("give", "arm_leather_head", 1); await expect("Put on your armour", 3); await quiet(); await shot("h5-wear"); await tapCard("Put it on");
  } else { await shot("h5-make"); await craft("Leather Cap", "arm_leather_head"); }
  await expect("Dressed for the road", 3); assert.match(await page.locator(".vm-loop").innerText(), /Leather Cap: \+2 defence/);
  await V("teleport", 1.5, 4, "over"); await V("face", 0); await V("step", 10); await quiet(); await tipless(); await shot("h6-dressed");
  // the new cap shown off over the workbench
  await V("teleport", 6.6, 11.4, "over"); await V("face", 0); await V("camDistance", 5); await V("step", 30); await page.waitForTimeout(900); await V("step", 3); await shot("h6-fitting");
  // a passing hint never lies across the supper card: force both on screen and measure
  const clash = await page.evaluate(() => {
    const m = document.querySelector(".vm-meal");
    if (!m) return "no supper card";
    const t = document.querySelector(".vm-tip") ?? m.parentElement.appendChild(Object.assign(document.createElement("div"), { className: "vm-tip", innerHTML: "<b>Hint</b>Each level raises health and stamina. The journal lists your quests, bestiary and deeds." }));
    const shown = (e) => getComputedStyle(e).visibility !== "hidden" && getComputedStyle(e).display !== "none";
    const a = t.getBoundingClientRect(), b = m.getBoundingClientRect();
    const over = shown(t) && shown(m) && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
    if (t.innerHTML.startsWith("<b>Hint</b>Each")) t.remove();
    return over ? `hint ${JSON.stringify(a)} over supper ${JSON.stringify(b)}` : "clear";
  });
  note("hint and supper:", clash); assert.equal(clash, "clear");
  await V("camDistance", null); await V("step", 10);
  await readBoard(); assert.match(await page.locator(".vm-nb-won").innerText(), /Dressed for the road\..*Next: Caller Cookie/);
  assert.doesNotMatch(await page.locator(".vm-nb").innerText(), /Leather Cap/); await closeBoard();
  await expect("Find Cookie's Castle", 1);
}
/** The castle road. The walk is skipped and Cookie's blows are not felt; every step is ended by the game's own rules. */
async function playCastle() {
  await V("god", true);
  await talkTo("tanic"); await handKnife(); if (!before) await tapCard("Equip it");
  await expect("Return to Tanic", 5); await talkTo("tanic");
  await until(async () => /Sera/.test((await V("objective")).text ?? ""), "Sera's work is next");
  await V("give", "wpn_copper_sword", 1); // armed: the starter path has nothing more to ask
  await until(async () => /Castle/.test((await V("objective")).text ?? ""), "the road is next");
  if (!before) {
    await readBoard();
    assert.match(await page.locator(".vm-nb-note.is-now, .vm-nb-note", { hasText: /Caller Cookie/i }).first().innerText(), /Find Cookie's Castle/);
    await page.screenshot({ path: `${out}/${only}-castle-k0-board.png` });
    await closeBoard();
  }
  const door = (await V("anchors")).castleDoor;
  await V("teleport", door.x, door.z - 26, "over"); await V("face", 0); await V("step", 12);
  await expect("Find Cookie's Castle", 1); await quiet(); await shot("k1-road");
  await V("loadZone", "castle"); const OX = 1200, d = (await V("anchors")).dun; // the castle stands 1200 m east of everything else
  await V("teleport", OX, d.weightHome.z - 6, "castle"); await V("aim", d.weightHome.x, d.weightHome.z); await V("soloPlace"); await V("step", 12);
  await expect("Move the brass weight", 2); await quiet(); await shot("k2-weight");
  for (let i = 0; i < 40 && !(await V("state")).flags.slab; i++) { // 1.6 m along its rails at every heave
    const x = d.weightHome.x + Math.min(9, 1.6 * (i % 7));
    await V("teleport", x, d.weightHome.z - 1.9, "castle"); await V("aim", x, d.weightHome.z); await V("step", 4);
    if (/Heave/.test(await V("prompt"))) { await V("interact"); await V("step", 8); }
  }
  await expect("Silence the horse", 3);
  const horse = async () => (await V("zoneMobs", "castle")).find((m) => m.k === "horse");
  { const m = await horse(); await V("teleport", m.x, m.z - 8, "castle"); await V("face", 0); await V("step", 6); await quiet(); await shot("k3-horse"); }
  await until(async () => { const m = await horse(); if (!m?.alive) return true; await V("teleport", m.x, m.z - 1.6, "castle"); await V("step", 2); await V("hitMob", "horse", 40); return false; }, "the horse is still");
  await until(async () => { if ((await V("state")).flags.nursery) return true; await V("teleport", d.nurseryDoor.x, d.nurseryDoor.z - 1.5, "castle"); await V("aim", d.nurseryDoor.x, d.nurseryDoor.z); await V("soloPlace"); await V("step", 3); await V("interact"); return false; }, "the painted door opens");
  await expect("Defeat Cookie", 4); // from here the game puts the boss's own bar in the tracker's place until it is over
  await V("teleport", OX, 96, "castle"); await V("face", 0); await V("soloPlace"); await V("step", 10);
  await until(async () => !["intro", "dormant"].includes((await V("bossState", "cookie"))?.st), "Cookie is up"); await quiet(); await shot("k4-cookie");
  for (let i = 0; i < 260 && !(await V("state")).flags.cookie; i++) {
    const b = await V("bossState", "cookie");
    if (b && !["intro", "phase", "climb", "dying", "dead"].includes(b.st)) await V("strike", "cookie", 40);
    await V("step", 14); await page.waitForTimeout(150); // the realm takes a blow only every quarter second
  }
  assert.ok((await V("state")).flags.cookie, "Cookie falls");
  await until(async () => { const m = (await V("state")).mode; if (m === "play") return true; if (m === "reward") await V("press", "rewardClose"); return false; }, "the reward is put away");
  await expect("Cookie is beaten", 4); await quiet(); await shot("k5-beaten");
  await V("teleport", BOARD.x + FRONT.x * 3.4, BOARD.z + FRONT.z * 3.4, "over"); await V("face", Math.atan2(-FRONT.x, -FRONT.z)); await V("step", 20); await page.waitForTimeout(700);
  await quiet(); await expect("Cookie is beaten", 4); await shot("k6-board-road");
  if (before) return;
  await readBoard();
  assert.match(await page.locator(".vm-nb-won").innerText(), /The castle is quiet/);
  await page.screenshot({ path: `${out}/${only}-castle-k7-board.png` });
  await closeBoard();
  await until(async () => !(await card())?.title.includes("Cookie"), "the good news gives way");
}
/** Off the starter path by the player's own choice, and back onto it. */
async function playPenn() {
  await V("god", true);
  await talkTo("tanic"); await handKnife(); if (!before) await tapCard("Equip it");
  await expect("Return to Tanic", 5); await talkTo("tanic");
  await until(async () => /Sera/.test((await V("objective")).text ?? ""), "Sera's work is next");
  if (!before) {
    await readBoard();
    const n = page.locator(".vm-nb-note", { hasText: /Smoke and Bees/i });
    await n.locator("button", { hasText: "Show on objective line" }).click();
    assert.match(await n.innerText(), /Picked/i); assert.match(await n.innerText(), /Speak to Old Penn/);
    await n.scrollIntoViewIfNeeded(); await page.waitForTimeout(250);
    await page.screenshot({ path: `${out}/${only}-penn-p0-board.png` });
    // and it can be put back, and picked again
    await n.locator("button", { hasText: "Put it back" }).click(); await n.locator("button", { hasText: "Show on objective line" }).click();
    await closeBoard();
  }
  await V("teleport", 6, -12, "over"); await V("face", 1.3); await V("step", 10);
  await expect("Speak to Old Penn", 1); await quiet(); await shot("p1-speak");
  await talkTo("penn");
  await expect("Gather fibre", 2, ["Fibre 0/4"]);
  if (!before) assert.match((await V("objective")).text, /four fibre/, "the game's own objective follows it too");
  await toSpot("fibre", 5); await quiet(); await shot("p2-gather");
  await gather("fibre", "mat_fibre", 4);
  await expect("Return to Old Penn", 3, ["Fibre 4/4"]);
  await V("teleport", 6, -12, "over"); await V("face", 1.3); await V("step", 10); await quiet(); await shot("p3-return");
  await talkTo("penn"); await expect("Penn's notice done", 3);
  await V("teleport", BOARD.x + FRONT.x * 3.4, BOARD.z + FRONT.z * 3.4, "over"); await V("face", Math.atan2(-FRONT.x, -FRONT.z)); await V("step", 20); await page.waitForTimeout(700);
  await quiet(); await expect("Penn's notice done", 3); await shot("p4-done");
  if (before) return;
  await readBoard();
  assert.match(await page.locator(".vm-nb-won").innerText(), /Smoke and Bees answered/);
  await page.screenshot({ path: `${out}/${only}-penn-p5-board.png` });
  await closeBoard();
  await expect("Speak to Sera", 1); // the starter path has its place back
}
/** From Sera's thanks to Mara's: nothing is handed over, and each step waits for the card to ask for it. */
async function playBramble() {
  await V("god", true);
  await talkTo("tanic"); await handKnife(); if (!before) await tapCard("Equip it");
  await expect("Return to Tanic", 5); await talkTo("tanic");
  await until(async () => /Sera/.test((await V("objective")).text ?? ""), "Sera's work is next");
  for (let i = 0; i < 6 && !/Lv\s*[2-9]/i.test(await page.locator(".vm-vitals").innerText()); i++) await takeWolf(); // Bramble asks for level 2
  await until(async () => /Lv\s*[2-9]/i.test(await page.locator(".vm-vitals").innerText()), "level 2");
  const slip = page.locator(".vm-nb-note", { hasText: /Timber over Stone/i });
  if (!before) {
    await readBoard();
    // one errand at a time: picking Bramble's puts Penn's back
    const penn = page.locator(".vm-nb-note", { hasText: /Smoke and Bees/i });
    await penn.locator("button", { hasText: "Show on objective line" }).click(); assert.match(await penn.innerText(), /Picked/i);
    await slip.locator("button", { hasText: "Show on objective line" }).click();
    assert.doesNotMatch(await penn.innerText(), /Picked/i);
    assert.match(await slip.innerText(), /Picked/i);
    await slip.scrollIntoViewIfNeeded(); await page.waitForTimeout(250);
    await page.screenshot({ path: `${out}/${only}-bramble-t0-board.png` });
    await closeBoard();
  }
  await V("teleport", 6, -14, "over"); await V("face", 0.6); await V("step", 10);
  await expect("Speak to Bramble", 1); await quiet(); await shot("t1-speak");
  await talkTo("bramble");
  await expect("Inspect the bridge", 2);
  if (!before) assert.match((await V("objective")).text, /timber patch/, "the game's own objective follows it too");
  await V("teleport", 62, 0, "over"); await V("face", Math.PI / 2); await V("step", 12); await quiet(); await shot("t2-bridge");
  await V("teleport", 80, 0, "over"); await V("step", 12);
  await expect("Report to Bramble", 3); await quiet(); await shot("t3-on-the-bridge");
  for (const x of [55, 28, 8]) { await V("teleport", x, 0, "over"); await V("step", 6); await V("beat"); await page.waitForTimeout(3500); } // the realm lets nobody cross 80 m in one stride
  await talkTo("bramble"); await expect("Bramble's notice done", 3);
  await V("teleport", BOARD.x + FRONT.x * 3.4, BOARD.z + FRONT.z * 3.4, "over"); await V("face", Math.atan2(-FRONT.x, -FRONT.z)); await V("step", 20); await page.waitForTimeout(700);
  await until(async () => !(await page.locator(".vm-tip").count()), "the level's hint has gone").catch(() => {}); await quiet(); await expect("Bramble's notice done", 3); await shot("t4-done");
  if (before) return;
  await readBoard();
  assert.match(await page.locator(".vm-nb-won").innerText(), /Timber over Stone answered/);
  await page.screenshot({ path: `${out}/${only}-bramble-t5-board.png` });
  await closeBoard();
  await expect("Speak to Sera", 1); // the starter path has its place back
}
async function playLost() {
  await V("god", true);
  await talkTo("tanic"); await handKnife(); if (!before) await tapCard("Equip it");
  await expect("Return to Tanic", 5); await talkTo("tanic");
  await until(async () => /Sera/.test((await V("objective")).text ?? ""), "Sera's work is next");
  // standing in the castle moves the main road on, as a friend moving the weight in a shared world does
  await V("loadZone", "castle"); const d = (await V("anchors")).dun;
  await V("teleport", 1200, d.weightHome.z - 6, "castle"); await V("soloPlace"); await V("step", 12);
  await until(async () => { await V("beat"); return ((await V("objective")).quests?.q_cookie?.s ?? 0) > 0; }, "the realm has the step", 20);
  await V("teleport", BOARD.x + FRONT.x * 3.4, BOARD.z + FRONT.z * 3.4, "over"); await V("face", Math.atan2(-FRONT.x, -FRONT.z)); await V("soloPlace"); await V("step", 20);
  if (!before) {
    await V("step", 20); assert.match((await V("objective")).text, /Sera/, "friends' progress leaves the starter path where it was"); await quiet(); await shot("l0-friends");
    await V("travel", "over_castle"); await until(async () => { await V("step", 4); return (await V("state")).zone === "castle"; }, "through the castle door", 60); await V("step", 20);
    await V("teleport", BOARD.x + FRONT.x * 3.4, BOARD.z + FRONT.z * 3.4, "over"); await V("face", Math.atan2(-FRONT.x, -FRONT.z)); await V("soloPlace"); await V("step", 20);
  }
  await until(async () => /brass weight/.test((await V("objective")).text ?? ""), "the castle has the objective line"); await quiet(); await shot("l0-lost");
  if (before) return;
  const pick = async (title, name) => {
    await readBoard(); const slip = page.locator(".vm-nb-note", { hasText: title });
    await slip.locator("button", { hasText: "Show on objective line" }).click(); assert.match(await slip.innerText(), /Picked/i);
    await slip.scrollIntoViewIfNeeded(); await page.waitForTimeout(250); await page.screenshot({ path: `${out}/${only}-lost-${name}.png` }); await closeBoard();
  };
  await pick(/Wolves at Dusk/i, "l1-board");
  await V("teleport", 0, 14, "over"); await V("face", 0); await V("step", 10);
  await expect("Speak to Sera", 1); await quiet(); await shot("l2-speak");
  await talkTo("sera"); await expect("Thin the wolves", 2, ["Wolves 0/5"]);
  assert.match((await V("objective")).text, /wolves/i, "the game's own objective follows it too");
  for (let i = 0; i < 5; i++) await takeWolf();
  await expect("Return to Sera", 3); await talkTo("sera"); await expect("Second notice done", 3);
  await pick(/Copper for Mara/i, "l3-board");
  await expect("Gather flint", 1, ["Flint 0/3", "Wood 0/2", "Fibre 0/1"]); await V("teleport", 0, 0, "over"); await V("step", 6); await quiet(); await shot("l4-pick");
  await V("give", "wpn_stone_pick", 1); await expect("Speak to Mara", 3); await talkTo("mara"); await expect("Mine copper", 4, ["Copper 0/4"]);
  await V("give", "mat_copper", 4); await expect("Return to Mara", 5, ["Copper 4/4"]); await talkTo("mara"); await expect("Third notice done", 5);
  await quiet(); await pick(/Caller Cookie/i, "l5-board");
  await expect("Gather copper", 1, ["Copper 0/5", "Wood 0/1", "Flint 0/1"]);
  for (const [id, n] of [["mat_copper", 5], ["mat_wood", 1], ["mat_flint", 1]]) await V("give", id, n);
  await V("teleport", 0, 0, "over"); await V("face", 0.9); await V("step", 10);
  await expect("Make a Copper Sword", 2, ["Copper 5/5", "Wood 1/1", "Flint 1/1"]); await quiet(); await shot("l6-forge");
}
async function playCopper() {
  await untilSera();
  await errand();
}
/** From Sera paid to Mara paid: the pick, the creek, her forge. */
async function errand() {
  if (!before) {
    await readBoard();
    const top = page.locator(".vm-nb-note.is-now"), words = await top.innerText();
    assert.match(words, /Copper for Mara/i); assert.match(words, /Make a Stone Pick/); assert.match(words, /Flint 0\/3/);
    await page.screenshot({ path: `${out}/${only}-copper-c0-board.png` });
    await closeBoard();
  }
  const needs = async () => [`Flint ${Math.min(3, await count("mat_flint"))}/3`, `Wood ${Math.min(2, await count("mat_wood"))}/2`, `Fibre ${Math.min(1, await count("mat_fibre"))}/1`];
  await toSpot("flint", 6); await expect("Gather flint", 1, await needs()); await quiet(); await shot("c1-gather");
  await gather("flint", "mat_flint", 3); await expect("Gather wood", 1, await needs());
  await gather("wood", "mat_wood", 2);
  if (!(await count("mat_fibre"))) { await expect("Gather fibre", 1, await needs()); await gather("fibre", "mat_fibre", 1); } // the chest may have covered it
  await V("teleport", 6.6, 7, "over"); await V("face", 0); await V("step", 10); await expect("Make a Stone Pick", 2, await needs()); await shot("c2-bench");
  await V("teleport", 6.6, 12.4, "over"); await V("step", 10);
  await craft("Stone Pick", "wpn_stone_pick");
  await expect("Speak to Mara", 3); await talkTo("mara");
  await expect("Mine copper", 4, ["Copper 0/4"]); await toSpot("copper", 5); await quiet(); await shot("c3-mine");
  await gather("copper", "mat_copper", 4);
  await expect("Return to Mara", 5, ["Copper 4/4"]);
  await V("teleport", 2, -4, "over"); await V("face", 0.6); await V("step", 10); await quiet(); await shot("c4-return");
  await talkTo("mara"); await expect("Third notice done", 5);
  await V("teleport", BOARD.x + FRONT.x * 3.4, BOARD.z + FRONT.z * 3.4, "over"); await V("face", Math.atan2(-FRONT.x, -FRONT.z)); await V("step", 20); await page.waitForTimeout(700);
  await quiet(); await expect("Third notice done", 5); await shot("c5-done");
  await V("setHour", 20.5); await V("step", 10); await shot("c6-dusk");
  if (before) return;
  await readBoard();
  assert.match(await page.locator(".vm-nb-won").innerText(), /Third notice answered/);
  await page.screenshot({ path: `${out}/${only}-copper-c7-board.png` });
  await closeBoard();
  assert.equal((await card())?.step, 1, "the sword takes over at once");
}
/** Let a banner pass, so a picture shows the game under it. */
const quiet = () => until(async () => !(await page.locator(".vm-banner").count()), "the banner passes");
const tipless = () => until(async () => !(await page.locator(".vm-tip").count()), "the tip passes", 30);
async function until(ok, what, steps = 8) {
  for (let i = 0; i < 90; i++) { if (await ok()) return; await V("step", steps); await page.waitForTimeout(90); }
  assert.fail(what);
}
const FIRE = { x: -11, z: 53 };
const trail = () => page.evaluate(() => [...document.querySelectorAll(".vm-toy")].map((c) => c.textContent).join(" "));
/** A player who opens the chest, leaves the pick for later and goes after the wolves first. */
async function playNewcomer() {
  // supper waits for the armour: note any sight of its card until the cap is on
  await page.evaluate(() => new MutationObserver(() => { if (document.querySelector(".vm-meal")) window.__supper = true; const t = document.querySelector(".vm-loop b")?.textContent ?? ""; if (/wolves|wolf|Return to Sera/i.test(t) && document.querySelector(".vm-toy b")?.textContent === "A stone pick") window.__twoAsks = t; }).observe(document.body, { childList: true, subtree: true }));
  await playWolves(async () => {
    await V("teleport", -7, -14.3, "over"); await V("face", -Math.PI / 2 - 0.5); await V("step", 40);
    await until(async () => (await V("prompt")) === "Open your chest", "the chest can be opened", 30);
    await page.waitForTimeout(6000); await V("step", 10); await V("interact"); await V("step", 10);
    await until(async () => (await count("mat_fibre")) === 2, "the chest is opened", 30);
    await until(async () => /A stone pick/.test(await trail()), "the pick trail starts", 60); note("ok: pick trail started");
  });
  assert.equal(await page.evaluate(() => window.__twoAsks ?? ""), "", "no pick card while the wolves are in hand");
  await until(async () => /Stone Pick/.test((await V("objective")).text ?? ""), "Mara's errand asks for the pick");
  await until(async () => !/pick/i.test(await trail()), "the trail stands down", 30);
  assert.equal(await page.locator(".vm-loop").count(), 1); await quiet(); await shot("n1-one-ask"); note("ok: one ask for the pick");
  await errand();
  assert.doesNotMatch(await trail(), /pick/i, "no detour to stone afterwards");
  await swordOn();
  await capOn({ before: async () => { assert.ok((await count("mat_meat")) > 0, "there is meat for supper"); assert.equal(await page.evaluate(() => !!window.__supper), false, "no supper card before the armour"); note("ok: no supper card up to the cap"); } });
  await until(async () => (await page.locator(".vm-meal").count()) === 1, "supper is put to them once dressed", 30);
  await quiet(); await shot("n2-supper"); note("ok: supper once dressed", await page.locator(".vm-meal").innerText());
  await supper();
  // eaten by day: the road ahead is the next step, and no dawn until a night has been
  for (let i = 0; i < 30; i++) { await V("step", 4); await page.waitForTimeout(60); }
  assert.equal(await page.evaluate(() => document.querySelector(".vm-loop b")?.textContent), "Find Cookie's Castle", "supper by day does not bring the dawn");
  note("ok: supper by day, the castle is next"); await shot("s1-by-day");
  await fireside();
  // the waymarks up the north road, as someone walking it meets them
  for (const [i, [x, z]] of [[3.8, 37], [-5.2, 65]].entries()) { await V("teleport", x, z, "over"); await V("face", i ? 0.3 : 0.28); await V("step", 30); await page.waitForTimeout(500); await shot(`m${i + 1}-waymark`); }
  await firstDawn();
}
/** The supper step by step, then the night and the morning after (systems/first-dawn.ts). */
async function supper() {
  const meal = (t) => until(async () => (await page.evaluate(() => document.querySelector(".vm-meal-title")?.textContent)) === t, `supper says "${t}"`, 8).then(() => note("ok:", t));
  if (!(await count("mat_wood"))) await gather("wood", "mat_wood", 1);
  if ((await V("state")).mode === "bag") await V("press", "bag");
  const atFire = async () => { await V("teleport", FIRE.x - 1.7, FIRE.z - 1.6, "over"); await V("face", 0.35); await V("step", 30); };
  await meal("Stir up the hunters' fire"); await atFire(); await V("interact"); await V("step", 30);
  // the chest's bandages and Mara's fill the pouch: nothing more to carry until one is used on a wound
  await meal("Make room for the roast"); await shot("d0-full");
  await V("god", false);
  // any lost health will do: armoured and fed, a bite is small and soon mends, so look after every few steps
  let bitten = false;
  for (let i = 0; i < 60 && !bitten; i++) {
    const w = (await wild()).find((m) => m.alive); assert.ok(w, "a wolf is about");
    await V("teleport", w.x, w.z - 1.5, "over");
    for (let k = 0; k < 9 && !bitten; k++) { await V("step", 10); const p = await V("hungerTest"); bitten = p.hp < p.maxHp; }
    await page.waitForTimeout(150);
  }
  assert.ok(bitten, `a wolf has bitten ${JSON.stringify(await V("hungerTest"))}`);
  await V("god", true);
  const bandages = await count("cons_bandage");
  await V("press", "heal"); await V("step", 20);
  await until(async () => (await count("cons_bandage")) === bandages - 1, "a bandage is used", 20);
  await atFire(); await meal("Roast the meat"); await V("interact"); await page.waitForSelector(".vm-panel.bag");
  const tab = (re) => page.evaluate((r) => [...document.querySelectorAll(".vm-panel.bag button, .vm-tabs button")].find((b) => new RegExp(r).test(b.textContent.trim()))?.click(), re);
  await tab("^Craft");
  const cook = 'button[aria-label^="Craft Roast Meat"]:not([disabled])';
  await page.waitForSelector(cook, { timeout: 60000 });
  // as in craft(): the realm is slow to believe a jump across the map, so ask again until it has
  for (let i = 0; i < 100 && !(await count("cons_roast")); i++) { if (i % 10 === 0) await page.evaluate((q) => document.querySelector(q)?.click(), cook); await page.waitForTimeout(150); }
  assert.equal(await count("cons_roast"), 1, "the roast is cooked");
  await V("press", "bag"); await V("step", 10); await meal("Eat while it's hot");
  await V("press", "bag"); await page.waitForSelector(".vm-panel.bag"); await tab("^Backpack$");
  await page.getByRole("button", { name: "Roast Meat", exact: true }).first().evaluate((e) => e.click());
  await page.evaluate(() => [...document.querySelectorAll(".vm-panel.bag button")].find((b) => b.textContent.trim() === "Eat")?.click());
  await until(async () => (await count("cons_roast")) === 0, "the roast is eaten");
  await V("press", "bag"); await V("step", 10);
  await until(async () => (await page.locator(".vm-meal").count()) === 0, "the supper card leaves once eaten");
}
/** Every guide card on screen: there should only ever be the one. */
const cards = () => page.evaluate(() => [".vm-loop", ".vm-meal", ".vm-toy"].filter((q) => [...document.querySelectorAll(q)].some((e) => e.getClientRects().length)));
/** The first night by the fire: a wolf prowls past the light and hunting wolves leave you be inside it, not outside. */
async function fireside() {
  const health = async () => { const p = await V("hungerTest"); return p.maxHp - p.hp; };
  const heard = async (re) => { for (let i = 0; i < 40 && !(await page.getByText(re).count()); i++) { await V("step", 6); await page.waitForTimeout(60); } assert.ok(await page.getByText(re).count(), String(re)); };
  await V("teleport", FIRE.x - 1.7, FIRE.z - 1.6, "over"); await V("face", 0.35); await V("camDistance", 9);
  await heard(/wolf prowls past the firelight/); note("ok: told of the prowler");
  await V("god", false); await V("spawnTest", "wolf", 2);
  for (let i = 0; i < 60; i++) { await V("step", 10); assert.equal(await health(), 0, `no bite inside the firelight (look ${i})`); if (i % 10 === 0) await page.waitForTimeout(120); }
  note("ok: two hunting wolves, ten seconds by the fire, no bite"); await shot("f1-fireside");
  await V("teleport", FIRE.x - 14, FIRE.z - 4, "over"); await heard(/wolves are bold again/);
  let bitten = false;
  for (let i = 0; i < 90 && !bitten; i++) { await V("step", 10); bitten = (await health()) > 0; if (i % 10 === 0) await page.waitForTimeout(120); }
  assert.ok(bitten, "out of the light the wolves bite"); note("ok: bitten out of the light"); await shot("f2-outside");
  await V("god", true); await V("camDistance", 6);
}
async function firstDawn() {
  const title = () => page.evaluate(() => document.querySelector(".vm-loop b")?.textContent ?? "");
  const says = async (t) => { for (let i = 0; i < 150 && (await title()) !== t; i++) { await V("step", 4); await page.waitForTimeout(80); } assert.equal(await title(), t); note("ok:", t); };
  // the realm owns the clock and puts its own hour back within seconds, so the night is laid on again at each look
  for (let i = 0; i < 60 && (await title()) !== "Sleep till first light"; i++) { await V("setHour", 22); await V("step", 4); await page.waitForTimeout(60); }
  await says("Sleep till first light"); await V("setHour", 22); assert.deepEqual(await cards(), [".vm-loop"], "one card at night"); await shot("d1-night");
  await V("teleport", -7.4, -10.9, "over"); await V("face", Math.PI); await V("step", 20);
  assert.match(await V("prompt"), /bedroll/); await V("interact");
  await until(async () => (await page.locator(".vm-panel").count()) > 0 || (await title()) === "First dawn", "the night passes", 30);
  await V("step", 40); await page.waitForTimeout(1200);
  if (await page.locator(".vm-panel").count()) { await V("press", "close"); await V("step", 10); }
  await says("First dawn"); await V("setHour", 6.6); await V("teleport", 1.5, -30, "over"); await V("face", 0); await V("step", 40); assert.deepEqual(await cards(), [".vm-loop"], "one card at dawn"); await shot("d2-dawn");
  await V("teleport", BOARD.x + FRONT.x * 1.9, BOARD.z + FRONT.z * 1.9, "over"); await V("face", Math.atan2(-FRONT.x, -FRONT.z)); await V("step", 12); await V("renderMin", 1); await V("step", 3);
  const read = page.locator(".vm-nb-cluster button");
  await until(async () => (await read.count()) > 0, "the board can be read"); await read.evaluate((e) => e.click());
  await page.waitForSelector(".vm-nb .is-fresh");
  assert.match(await page.locator(".vm-nb .is-fresh").innerText(), /New this morning/i);
  assert.match(await page.locator(".vm-nb .is-fresh").innerText(), /Caller Cookie/i);
  await page.waitForTimeout(700);
  const seen = await page.locator(".vm-nb-take").evaluate((e) => { const a = e.getBoundingClientRect(), o = e.closest(".vm-scroll").getBoundingClientRect(); return a.top >= o.top && a.bottom <= o.bottom + 1 && a.height >= 40; });
  assert.ok(seen, "the take button is on screen");
  await page.screenshot({ path: `${out}/${only}-newcomer-d3-board.png` }); note("ok: the castle notice is new");
  await V("renderMin", 12);
  await page.locator(".vm-nb-take").evaluate((e) => e.click()); await V("step", 10);
  await says("The castle road is yours"); assert.deepEqual(await cards(), [".vm-loop"], "one card once taken"); await page.waitForTimeout(900);
  assert.equal(await page.locator(".vm-dawn-won").count(), 1);
  assert.ok(await page.evaluate(() => {
    const n = document.querySelector(".vm-rotate") ?? document.querySelector(".vm-dawn-won").appendChild(Object.assign(document.createElement("div"), { className: "vm-rotate" }));
    return getComputedStyle(n).visibility === "hidden" || getComputedStyle(n).display === "none";
  }), "nothing prints across the first-dawn news");
  await page.screenshot({ path: `${out}/${only}-newcomer-d4-taken.png` });
  await page.waitForTimeout(10_000); await V("step", 10);
  await says("Find Cookie's Castle"); assert.deepEqual(await cards(), [".vm-loop"], "one card on the castle road");
  assert.match((await V("objective")).text, /Castle/);
}
/** The Second Bell's opening, played: the toll, the cut rope, the second bowl, three knocks, the laid stone, the Journal. */
async function playBell() {
  const bell = () => V("secondBell");
  const lived = async (b) => (await bell()).lived.includes(b);
  const words = () => page.evaluate(() => [...document.querySelectorAll(".vm-toast, .vm-say, .vm-talk, .vm-banner, .vm-tip")].map((e) => e.innerText.replace(/\s+/g, " ")).join(" | "));
  const look = async (n) => { await V("renderMin", 1); await V("step", 2); await page.waitForTimeout(250); await page.screenshot({ path: `${out}/${only}-bell-${n}.png` }); note(n, await words()); await V("renderMin", 12); };
  const stand = async (x, z, tx, tz, steps = 30) => { await V("teleport", x, z, "over"); await V("face", Math.atan2(tx - x, tz - z)); await V("step", steps); };
  const talkThrough = async (n) => {
    for (let i = 0; i < 6 && (await V("state")).mode === "talk"; i++) { await look(`${n}-${i + 1}`); await onward(); await V("step", 4); await page.waitForTimeout(120); }
  };
  const press = async (n) => {
    for (let i = 0; i < 30 && (await V("state")).mode !== "talk"; i++) { await V("step", 3); await V("interact"); await page.waitForTimeout(80); }
    assert.equal((await V("state")).mode, "talk", `${n}: ${JSON.stringify(await V("prompt"))}`);
    await talkThrough(n);
  };
  // the ruts are safe ground for someone who can be hurt: a fresh newcomer stands in them a long while
  {
    const r = (await bell()).ruts, hp = async () => (await V("state")).hp;
    await V("teleport", r.x, r.z, "over"); await V("step", 30);
    const was = await hp();
    for (let i = 0; i < 40; i++) await V("step", 30);
    const near = (await wild()).filter((m) => m.alive).map((m) => Math.hypot(m.x - r.x, m.z - r.z)).sort((a, b) => a - b)[0];
    note("at the ruts: health", was, "->", await hp(), "nearest wolf", near?.toFixed(1));
    assert.ok(was > 0 && (await hp()) === was, "nothing reaches a newcomer in the ruts");
  }
  await V("god", true);
  await stand(-4.5, -6, -4.5, 3);
  await look("0-before");
  for (let i = 0; i < 400 && !(await lived("bell")); i++) await V("step", 6);
  assert.ok(await lived("bell"), "the bell sounds for a new character");
  await look("1-toll");
  await stand(-4.5, 0.4, -4.5, 3); note("prompt", JSON.stringify(await V("prompt")));
  await look("2-at-bell"); await press("3-rope");
  // her table: two bowls, then one
  { const b = (await bell()).bowl; await stand(b.x + 3, b.z + 1.8, b.x, b.z + 0.9); await look("4-table"); }
  for (let i = 0; i < 300 && ((await bell()).since ?? 0) < 11; i++) await V("step", 6);
  await look("5-quiet");
  { const w = await V("npc", "miners_wife"); await stand(w.x + 1.6, w.z, w.x, w.z); }
  note("prompt", JSON.stringify(await V("prompt"))); await look("6-wife"); await press("7-wife");
  // copper gives way and something answers
  await V("give", "wpn_stone_pick", 1); await V("setHour", 11); await V("step", 30);
  await toSpot("copper", 1.4); await look("8-copper");
  for (let i = 0; i < 40 && (await bell()).knocking < 0 && !(await lived("knocks")); i++) { await V("interact"); await V("step", 30); await page.waitForTimeout(80); }
  for (let i = 0; i < 200 && (await bell()).knocking >= 0 && (await bell()).knocking < 2.0; i++) await V("step", 3);
  await look("9-knock");
  for (let i = 0; i < 400 && !(await lived("knocks")); i++) await V("step", 6);
  await look("10-slip");
  assert.ok((await bell()).beacon, "a light stands over the slipped bank");
  const journal = async (n) => {
    await page.locator('[aria-label*="ournal" i]').first().click(); await V("renderMin", 1); await page.waitForTimeout(400);
    await page.locator(".vm-quest.story").last().scrollIntoViewIfNeeded(); await page.waitForTimeout(150);
    await page.screenshot({ path: `${out}/${only}-bell-${n}.png` }); note(n, (await page.locator(".vm-quest.story").allInnerTexts()).join(" / ").replace(/\s+/g, " "));
    await page.keyboard.press("Escape"); await V("renderMin", 12); await V("step", 10);
  };
  await journal("11-journal");
  const [x, z] = (await bell()).stone;
  await stand(x + 9, z + 3.5, x, z); await look("12-from-bridge"); await wayTo("Follow the light to the slipped bank");
  await stand(x + 2.6, z - 2, x, z); await look("13-digging");
  await stand(x + 1.3, z - 1, x, z); note("prompt", JSON.stringify(await V("prompt"))); await press("14-stone");
  await look("15-after");
  assert.ok(await lived("lunch"), "the laid stone is remembered");
  // the missing tin: the light moves to the ruts; stand in them and the lid comes up
  const at = async () => (await bell()).lead;
  const ruts = (await bell()).ruts;
  assert.deepEqual(await at(), { x: ruts.x, z: ruts.z }, "the light moves to the ruts");
  await stand(ruts.x + 3.2, ruts.z + 2.2, ruts.x, ruts.z); await look("15b-ruts"); await wayTo("Follow the light to the wheel ruts");
  if (beat === "chase") return chased(bell, lived, look, ruts);
  await V("teleport", ruts.x + 1.2, ruts.z + 0.4, "over"); await V("face", Math.atan2(-1.2, -0.4)); await V("step", 12); await look("15c-searching");
  for (let i = 0; i < 300 && !(await lived("lid")); i++) await V("step", 6);
  assert.ok((await bell()).held, "the lid is held up to be seen");
  await V("step", 40); await look("15d-found");
  await journal("15e-journal");
  // and again: nothing more to find, nothing stuck
  await wayTo("Take the lid to the miner's wife, by the light");
  await stand(x + 1.3, z - 1, x, z); await V("teleport", ruts.x, ruts.z, "over"); await V("step", 200);
  assert.ok(!(await bell()).held, "searched ruts give nothing twice");
  { const w = await V("npc", "miners_wife"); await stand(w.x + 11, w.z + 5, w.x, w.z); await look("15e2-way-home"); await wayTo("Take the lid to the miner's wife, by the light"); await stand(w.x + 1.9, w.z + 0.9, w.x, w.z); }
  await wayTo("");
  assert.ok(await lived("home"), "she has the lid");
  assert.ok((await bell()).lid && !(await bell()).beacon, "it lies on his stool, and the light is out");
  await look("15f-home");
  await press("16-wife");
  await journal("17-journal");
  note("lived", (await bell()).lived.join(","));
}
/** --beat chase: the same, but mortal, with wolves fetched from across the creek and at the searcher's heels. */
async function chased(bell, lived, look, ruts) {
  await V("god", false);
  const hp = async () => (await V("state")).hp, pack = async () => (await wild()).filter((m) => m.alive);
  const far = (m, p) => Math.hypot(m.x - p.x, m.z - p.z);
  // fetch each in turn, then lead them back a few metres at a time
  for (const key of ["w2", "w1"]) {
    const w = (await wild(key))[0];
    if (!w?.alive) continue;
    const from = await V("state");
    for (let i = 1; i <= 6; i++) { await V("teleport", from.x + (w.x - 5 - from.x) * i / 6, from.z + (w.z - 5 - from.z) * i / 6, "over"); await V("step", 12); }
    for (let i = 8; i >= 2; i--) { await V("teleport", ruts.x + (w.x - 5 - ruts.x) * i / 9, ruts.z + (w.z - 5 - ruts.z) * i / 9, "over"); await V("step", 30); }
  }
  await V("teleport", ruts.x + 0.5, ruts.z, "over"); await V("face", -Math.PI / 2); await V("step", 2);
  const start = await hp(), at = (await pack()).map((m) => `${m.key}:${far(m, ruts).toFixed(1)}:${m.st}`).join(" ");
  note("chase begins: health", start, at);
  let best = 0, resets = 0, last = 0, ticks = 0, shots = 0;
  for (; ticks < 150 && !(await lived("lid")) && (await hp()) > 0; ticks++) {
    await V("step", 6);
    // once, part way, carried clean out of the ring as a pounce or a dodge does it: nothing turned over is lost
    if (ticks === 2) {
      const had = (await bell()).sought;
      await V("teleport", ruts.x + 3.6, ruts.z + 1, "over"); await V("step", 12); await look("c0-knocked-out");
      assert.ok(had > 0 && (await bell()).sought >= had, `progress is kept: ${had} then ${(await bell()).sought}`);
      await V("teleport", ruts.x + 0.5, ruts.z, "over"); await V("face", -Math.PI / 2);
    }
    const b = await bell(), p = await V("state");
    if (b.sought < last - 0.05) resets++;
    last = b.sought; best = Math.max(best, b.sought);
    if (ticks % 12 === 4 && shots < 3) await look(`c${++shots}-chased`);
    // a player knocked out of the ruts walks back in
    if (far(p, ruts) > 1.5 && ticks % 4 === 3) { await V("teleport", ruts.x + 0.5, ruts.z, "over"); }
  }
  note("chase ends: found", await lived("lid"), "after", ticks, "looks, health", start, "->", await hp(), "resets", resets, "best", best.toFixed(2), (await pack()).map((m) => `${m.key}:${far(m, ruts).toFixed(1)}:${m.st}`).join(" "));
  await look("c4-end");
}
/** --beat edge: the knife shown to Tanic, his line about the hill, and the lead it leaves in the Journal. */
async function playEdge() {
  const litWay = page.locator(".vm-lit-way:visible");
  const lived = async () => (await V("secondBell")).lived;
  const shot = async (n) => { await V("renderMin", 1); await V("step", 2); await page.waitForTimeout(300); await page.screenshot({ path: `${out}/${only}-edge-${n}.png` }); await V("renderMin", 12); };
  await V("god", true);
  await talkTo("tanic");
  assert.ok(!(await lived()).includes("edge"), "nothing to remember before the knife");
  await hand("wpn_stone_knife");
  for (let i = 0; i < 40 && (await V("state")).mode !== "talk"; i++) { const n = await V("npc", "tanic"); await V("teleport", n.x + 1.2, n.z, "over"); await V("face", -Math.PI / 2); await V("step", 4); await V("interact"); await page.waitForTimeout(60); }
  const said = [];
  for (let i = 0; i < 12 && (await V("state")).mode === "talk"; i++) {
    await page.waitForTimeout(2600); // the words type themselves out
    const line = (await page.locator(".vm-talk").first().innerText()).replace(/\s+/g, " ");
    if (/sharp edge/.test(line)) await shot("1-tanic");
    said.push(line); await onward(); await V("step", 4); await page.waitForTimeout(150);
  }
  assert.ok(said.some((l) => /A sharp edge first/.test(l)), said.join(" / "));
  for (let i = 0; i < 100 && !(await lived()).includes("edge"); i++) { await V("step", 6); await page.waitForTimeout(40); }
  assert.ok((await lived()).includes("edge"), "the lead is remembered");
  await shot("2-remembered");
  await page.locator('[aria-label*="ournal" i]').first().click(); await V("renderMin", 1); await page.waitForTimeout(400);
  await page.locator(".vm-quest.story").first().scrollIntoViewIfNeeded(); await page.waitForTimeout(150);
  await page.screenshot({ path: `${out}/${only}-edge-3-journal.png` });
  note("journal", (await page.locator(".vm-quest.story").allInnerTexts()).join(" / ").replace(/\s+/g, " "));
  await page.keyboard.press("Escape"); await V("renderMin", 12); await V("step", 10);
  // the lead followed by eye: no light without a pick, one over a real copper rock with it, gone when the knocks come
  const bell = () => V("secondBell");
  assert.ok(!(await bell()).beacon, "no light before there is a pick");
  assert.equal(await litWay.count(), 0, "and no word of one");
  await hand("wpn_stone_pick"); await V("setHour", 11); await V("step", 30); await page.waitForTimeout(200); await V("step", 10);
  const rock = (await V("nodes", "copper")).find((n) => n.id === "copper_0"), lead = (await bell()).lead;
  assert.ok((await bell()).beacon && Math.hypot(rock.x - lead.x, rock.z - lead.z) < 0.6, `the light stands over copper_0: ${JSON.stringify([rock, lead])}`);
  // out of the north gate, facing it: no card lies over the middle of the screen, and the objective still says what is next
  for (const [n, z] of [["3b-in-the-gate", 27], ["3c-out-of-the-gate", 31.5]]) {
    await V("teleport", rock.x, z, "over"); await V("face", 0); await V("step", 40); await shot(n);
    const over = await page.evaluate(() => [...document.querySelectorAll(".vm-tracker, .vm-toy, .vm-lit-way")].filter((e) => getComputedStyle(e).display !== "none" && getComputedStyle(e).visibility !== "hidden")
      .map((e) => ({ r: e.getBoundingClientRect(), t: e.innerText.replace(/\s+/g, " ") })).map(({ r, t }) => ({ l: Math.round(r.left), r: Math.round(r.right), w: innerWidth, h: innerHeight, t })));
    note(n, JSON.stringify(over));
    assert.ok(over.some((c) => /Next/.test(c.t)), "the objective line still names the next step");
    const way = over.find((c) => c.t === "Follow the light to the copper");
    assert.ok(way, "and the way to the copper is under it");
    assert.ok(way.r < way.w * 0.48, `clear of the light: ${JSON.stringify(way)}`);
    assert.ok(await page.evaluate(() => [...document.querySelectorAll(".vm-tracker-head b")].every((b) => b.scrollWidth <= b.clientWidth + 1)), "its title is not cut short");
    if (only === "portrait") for (const c of over) assert.ok(c.r < c.w * 0.44 || c.l > c.w * 0.56, `clear of the light: ${JSON.stringify(c)}`);
  }
  // from the village side of the creek, as a newcomer first sees it
  for (const [n, dx, dz] of [["4-from-village", -2, -26], ["4b-nearer", -3, -12], ["4c-beside", 8, -5]]) {
    await V("teleport", rock.x + dx, rock.z + dz, "over"); await V("face", Math.atan2(-dx, -dz)); await V("step", 40); await shot(n);
  }
  await V("teleport", rock.x + 1.4, rock.z, "over"); await V("face", -Math.PI / 2); await V("step", 10); await shot("5-at-rock");
  for (let i = 0; i < 40 && (await bell()).knocking < 0 && !(await lived()).includes("knocks"); i++) { await V("interact"); await V("step", 30); await page.waitForTimeout(80); }
  await V("step", 10);
  const now = (await bell()).lead;
  assert.ok(!(await bell()).beacon || Math.hypot(rock.x - now.x, rock.z - now.z) > 3, "gone from the copper as the knocking starts");
  assert.equal(await litWay.count(), 0, "the line goes with the light");
  await shot("6-knocking");
  for (let i = 0; i < 400 && !(await lived()).includes("knocks"); i++) await V("step", 6);
  assert.ok((await lived()).includes("knocks"));
  note("after the knocks: light", JSON.stringify([(await bell()).beacon, (await bell()).lead]));
}
/** Hand something over and wait until it stays in the bag: a realm reply already on its way can take it out again for a moment. */
async function hand(id) {
  await V("give", id, 1);
  let held = 0;
  for (let i = 0; i < 150 && held < 15; i++) { await V("step", 4); await page.waitForTimeout(60); held = (await count(id)) > 0 ? held + 1 : 0; }
  assert.ok(held >= 15, `${id} stays in the bag`);
}
/** The line under the objective: the one expected and no other, clear of the light in the middle of the screen. */
async function wayTo(words) {
  await page.waitForFunction(() => !document.querySelector(".vm-toast"), null, { timeout: 15000 }); // it waits for the news to go
  const seen = await page.evaluate(() => [...document.querySelectorAll(".vm-lit-way")].map((e) => ({ t: e.innerText.replace(/\s+/g, " "), r: Math.round(e.getBoundingClientRect().right), w: innerWidth, on: getComputedStyle(e).display !== "none" })).filter((e) => e.on));
  note("way", JSON.stringify(seen));
  assert.deepEqual(seen.map((e) => e.t), words ? [words] : []);
  if (words) assert.ok(seen[0].r < seen[0].w * 0.49, "clear of the light");
}
let ok = false;
try {
  if (beat === "edge") await page.evaluate(() => { document.body.dataset.bellLight = "copper"; }); // as if the last character left with the light up
  await h.enter("Newcomer");
  page.setDefaultTimeout(30000);
  await V("setHour", 11); await V("step", 20);
  if (beat) { await (beat === "edge" ? playEdge() : beat === "bell" || beat === "chase" ? playBell() : beat === "newcomer" ? playNewcomer() : cap ? playCap() : lost ? playLost() : bramble ? playBramble() : castle ? playCastle() : penn ? playPenn() : sword ? playSword() : copper ? playCopper() : playWolves()); assert.deepEqual(h.errors, []); throw null; }
  await expect("Read the noticeboard", 1); await shot("1-wake");
  if (!before) {
    await readBoard();
    assert.equal(await page.locator(".vm-nb-won").count(), 0);
    await page.screenshot({ path: `${out}/${only}-loop-2-board.png` });
    await closeBoard();
    await expect("Speak to Tanic", 2);
  }
  await talkTo("tanic");
  await expect("Gather flint", 3, ["Flint 0/2", "Wood 0/1"]);
  await toSpot("flint", 6); await shot("3-gather-flint");
  await gather("flint", "mat_flint", 1);
  if ((await count("mat_flint")) === 1) await expect("Gather flint", 3, ["Flint 1/2", "Wood 0/1"]);
  await gather("flint", "mat_flint", 2);
  await expect("Gather wood", 3, ["Flint 2/2", "Wood 0/1"]);
  await toSpot("wood", 6); await shot("4-gather-wood");
  await gather("wood", "mat_wood", 1);
  await expect("Make a Stone Knife", 4, ["Flint 2/2", "Wood 1/1"]);
  if (before) {
    await V("press", "bag"); await page.waitForSelector(".vm-panel.bag");
    await page.evaluate(() => [...document.querySelectorAll(".vm-panel.bag button")].find((b) => /^Craft/.test(b.textContent.trim()) && !b.classList.contains("vm-mbtn"))?.click());
  } else { await shot("4b-make"); await tapCard("Open crafting"); }
  await page.waitForSelector('button[aria-label^="Craft Stone Knife"]:not([disabled])');
  await page.evaluate(() => document.querySelector('button[aria-label^="Craft Stone Knife"]').click());
  for (let i = 0; i < 60 && !(await count("wpn_stone_knife")); i++) await page.waitForTimeout(100);
  await V("press", "bag");
  await expect("Return to Tanic", 5);
  { const n = await V("npc", "tanic"); await V("teleport", n.x + 3.2, n.z, "over"); await V("face", -Math.PI / 2); await V("step", 10); }
  await shot("5-return");
  await talkTo("tanic");
  for (let i = 0; i < 40 && await page.locator(".vm-banner").count(); i++) { await V("step", 10); await page.waitForTimeout(200); }
  await expect("First notice done", 5);
  await V("teleport", 1.5, -22, "over"); await V("face", 0); await V("step", 10); await shot("6-done");
  if (!before) {
    await readBoard();
    assert.match(await page.locator(".vm-nb-won").innerText(), /Next: Wolves at Dusk, for Sera/);
    assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll(".vm-nb-stamp")].slice(0, 2).map((e) => e.textContent)), ["Done", "Start here"]);
    await page.screenshot({ path: `${out}/${only}-loop-7-board-done.png` });
    await closeBoard();
    await expect("Speak to Sera", 1); // the next beat takes over at once: nothing to go looking for
  }
  assert.deepEqual(h.errors, []);
  ok = true; note("passed");
} catch (e) {
  if (e === null) { ok = true; note("passed"); } else {
  note("FAIL", e.message.slice(0, 700), JSON.stringify(await card().catch(() => null)));
  await page.screenshot({ path: `${out}/${only}-${before ? "before" : "loop"}-fail.png` }).catch(() => {});
  }
}
await h.browser.close();
process.exit(ok ? 0 : 1);
