// Two real players in one shared realm, on different loops at once: Ash forges the Copper Sword while Bryn runs Old Penn's
// errand, then Ash runs it too. After every step both screens are read: each tracker, gold marker, board and hung keepsake
// must follow its own player only. Uses the multiplayer driver (local realm + relay, one browser context per player).
// --beat castle: Ash and Bryn take Cookie's castle together while Cole, new to the village, runs Old Penn's errand.
// --beat sword: Bryn, new to a world whose castle Ash already stands before, goes from a bare knife to Mara's copper and the sword.
// --beat cap: Bryn, new sword in hand, is sent to Sera and makes and wears a first Leather Cap in sight of Ash.
//   put a VITE_MP_TEST=1 build with the wiring patch applied in scripts/mp/.build/test, then
//   node scripts/first-loop-pair.mjs --out <dir> [--beat castle|sword|cap] [--realm-port 8791] [--web-port 4191]
import { arg } from "./lib/harness.mjs";
import { launch, Player, startStack, until } from "./mp/driver.mjs";

const out = arg("out", "."), t0 = Date.now();
const stack = await startStack({ realmPort: Number(arg("realm-port", 8791)), webPort: Number(arg("web-port", 4191)) });
const browser = await launch();
const session = { browser, stack, players: [], renderEvery: 12, size: [960, 540] };
let bad = 0;
const T = () => `${Math.round((Date.now() - t0) / 1000)}s`;
const check = (what, ok, detail = "") => { if (!ok) bad++; console.log(T(), ok ? "ok  " : "FAIL", what, ok ? "" : JSON.stringify(detail)); };
const nap = (ms) => new Promise((r) => setTimeout(r, ms));

/** What one player has in front of them, from the page and from the scene itself. */
const see = (p) => p.page.evaluate(() => {
  const c = document.querySelector(".vm-loop"), scene = window.__scenes?.find((s) => s.getObjectByName("first-loop-mark"));
  const mark = scene?.getObjectByName("first-loop-mark"), e = mark?.matrixWorld.elements;
  return {
    title: c?.querySelector("b").textContent ?? document.querySelector(".vm-tracker b")?.textContent ?? null, loop: !!c,
    needs: [...(c?.querySelectorAll("em") ?? [])].map((x) => x.textContent).join(", "),
    mark: mark?.visible && Math.hypot(e[0], e[1], e[2]) > 0 ? { x: +e[12].toFixed(1), z: +e[14].toFixed(1) } : null,
    hung: scene?.getObjectByName("noticeboard")?.userData.hung ?? [],
    kept: Object.fromEntries(Object.entries(localStorage).filter(([k]) => k.startsWith("veyrmarch.board.")).map(([k, v]) => [k.split(".").slice(3).join("."), v])),
  };
});
const count = async (p, id) => Number((await p.state()).items.find((s) => s.startsWith(id + ":"))?.split(":")[1] ?? 0);
/** Waits for one player's tracker, then reports both screens. */
async function expect(p, title, needs = null) {
  let s;
  const r = await until(async () => { s = await see(p); return s.title === title && (needs === null || s.needs === needs); }, { timeout: 20000 });
  check(`${p.name} is shown "${title}"${needs ? ` (${needs})` : ""}`, r.ok, s);
  return s;
}
/** Nothing the other did may have moved this player's screen. */
const still = async (p, was, why) => { const now = await see(p); check(`${p.name}'s tracker, record and shelf are untouched ${why}`, now.title === was.title && now.needs === was.needs && JSON.stringify([now.kept, now.hung]) === JSON.stringify([was.kept, was.hung]), { was, now }); };
async function shot(p, name) { await p.V("renderMin", 1); await p.frames(4); await p.page.screenshot({ path: `${out}/pair-${name}-${p.name}.png` }); await p.V("renderMin", 12); }

async function talk(p, who) {
  let side = 1;
  const r = await until(async () => {
    if ((await p.state()).mode === "talk") return true;
    if ((await p.state()).mode === "bag") { await p.V("press", "bag"); side = -side; } // a station was the nearer thing: come up on the other side
    const n = await p.V("npc", who); await p.teleport("over", n.x + 1.2 * side, n.z); await p.V("face", -side * Math.PI / 2); await p.frames(2); await p.V("interact"); await nap(150);
    return (await p.state()).mode === "talk";
  }, { timeout: 40000, every: 100 });
  check(`${who} answers ${p.name}`, r.ok);
  await hush(p); await nap(800); await hush(p);
}
async function toNode(p, kind) {
  const s = await p.state(), n = (await p.V("nodes", kind)).filter((x) => x.left > 0 && !x.id.startsWith("oak")).sort((a, b) => Math.hypot(a.x - s.x, a.z - s.z) - Math.hypot(b.x - s.x, b.z - s.z))[0];
  if (n) { await p.teleport("over", n.x + 1, n.z); await p.V("face", -Math.PI / 2); await p.frames(2); }
  return n;
}
async function gather(p, kind, id, n) {
  const r = await until(async () => { if ((await count(p, id)) >= n) return true; await toNode(p, kind); await p.V("interact"); await nap(700); return false; }, { timeout: 90000, every: 50 });
  check(`${p.name} gathers ${n} ${id}`, r.ok, await count(p, id));
}
const BOARD = { x: -2.1, z: -15.3 }, FX = Math.sin(Math.PI - 0.5), FZ = Math.cos(Math.PI - 0.5);
/** A giver's thanks can open a moment after the talk that earned it. */
const hush = (p) => until(async () => { if ((await p.state()).mode !== "talk") return true; const t = await p.V("talkView"); if (t?.choices.length && !t.more) await p.V("choose", t.choices.at(-1).i); else await p.V("press", "talk"); return false; }, { timeout: 20000, every: 150 });
async function before(p, d) { await hush(p); await p.teleport("over", BOARD.x + FX * d, BOARD.z + FZ * d); await p.V("face", Math.atan2(-FX, -FZ)); await p.V("renderMin", 1); await p.frames(5); }
/** What the game's own HUD says when the board's button does not come up. */
const why = async (p) => ({ state: await p.state(), hud: await p.page.evaluate(() => {
  const r = document.querySelector(".vm-tracker, .vm-loop"); let f = r && r[Object.keys(r).find((k) => k.startsWith("__reactFiber"))];
  while (f && !f.memoizedProps?.hud) f = f.return;
  const h = f?.memoizedProps.hud; return h && { prompt: h.prompt, combat: h.combat, building: h.home?.building, chest: h.home?.chest, zone: h.zone, online: !!h.online, first: h.view.first };
}), eye: (await p.V("perspective")).eye });
async function openBoard(p) {
  await before(p, 1.9);
  // the button shows only while the board has just been drawn, and three software clients draw about once a second: seen and pressed in one go
  const press = () => { if (document.querySelector(".vm-nb")) return true; document.querySelector(".vm-nb-cluster button")?.click(); return false; };
  const ok = await p.page.waitForFunction(press, null, { polling: 100, timeout: 60000 }).then(() => true, () => false);
  check(`${p.name} can read the board`, ok, ok ? "" : await why(p));
  await p.V("renderMin", 12); await nap(300);
}
const closeBoard = async (p) => { await p.page.evaluate(() => document.querySelector(".vm-nb [aria-label=Close]").click()); await p.page.waitForSelector(".vm-nb", { state: "detached" }); };
const pick = (p, title) => p.page.evaluate((t) => { const n = [...document.querySelectorAll(".vm-nb-note")].find((x) => new RegExp(t, "i").test(x.textContent)); [...n.querySelectorAll("button")].find((b) => /objective line/.test(b.textContent)).click(); }, title.source);
const pickPenn = (p) => pick(p, /Smoke and Bees/i);
const near = (m, x, z, d) => !!m && Math.hypot(m.x - x, m.z - z) < d;
const quests = async (p) => (await p.character()).quests ?? (await p.character()).character?.quests;

const join = async (name, code) => {
    const p = new Player(session, name); await p.open(); session.players.push(p);
    // three announces its scenes to devtools: that is how the marker and the shelf are read
    await p.ctx.addInitScript(() => { window.__scenes = []; const d = new EventTarget(); d.addEventListener("observe", (e) => e.detail?.isScene && window.__scenes.push(e.detail)); window.__THREE_DEVTOOLS__ = d; });
    await p.enter(code ? { code } : { create: true }); return p;
  };
async function loops() {
  const A = await join("Ash"), B = await join("Bryn", A.code);
  console.log(T(), "both in", A.code);
  // start each where the loop begins: Ash paid by Mara, Bryn just answered by Tanic
  await A.closeTab(); await B.closeTab();
  await stack.dev("story", { char: A.char, done: ["q_bell", "q_wolves", "q_mara"], xp: 340 });
  await stack.dev("story", { char: B.char, done: ["q_bell"], xp: 80 });
  for (const d of ["wpn_stone_knife", "wpn_stone_pick"]) await stack.dev("give", { char: A.char, def: d, n: 1, equip: d === "wpn_stone_knife" });
  await stack.dev("give", { char: B.char, def: "wpn_stone_knife", n: 1, equip: true });
  await A.reopen(); await B.reopen();
  for (const p of [A, B]) { await p.V("god", true); await p.V("setHour", 11); }
  await expect(A, "Gather copper", "Copper 0/5, Wood 0/1, Flint 0/1"); await expect(B, "Speak to Sera");

  // Bryn picks Penn's errand off the board; Ash's board and tracker know nothing of it
  let a = await see(A);
  await openBoard(B); await pickPenn(B); await closeBoard(B);
  await before(B, 6); let b = await expect(B, "Speak to Old Penn"); b = await see(B);
  check("Bryn's marker stands over the hives", near(b.mark, 16.6, -8.8, 1), b.mark);
  await still(A, a, "when Bryn picks Penn's errand");
  await openBoard(A);
  check("Ash's own board still offers it", /Show on objective line/i.test(await A.page.locator(".vm-nb").innerText())); await closeBoard(A);
  await talk(B, "penn"); await expect(B, "Gather fibre", "Fibre 0/4"); await expect(A, "Gather copper");

  // both gather, each their own list; the marker of each stands over a spot of its own kind
  b = await see(B);
  await toNode(A, "copper"); await A.V("renderMin", 1); await A.frames(4); a = await see(A);
  const ore = await A.V("nodes", "copper"); check("Ash's marker stands over copper", ore.some((n) => near(a.mark, n.x, n.z, 1)), a.mark); await A.V("renderMin", 12);
  await gather(A, "copper", "mat_copper", 5); await still(B, b, "while Ash mines");
  await gather(A, "flint", "mat_flint", 1); await gather(A, "wood", "mat_wood", 1); await expect(A, "Make a Copper Sword", "Copper 5/5, Wood 1/1, Flint 1/1");

  // the same nettle bed, side by side: what Ash takes is Ash's, and Bryn's marker leaves a spent spot
  const bed = await toNode(B, "fibre"); await A.teleport("over", bed.x - 1, bed.z); await A.V("face", Math.PI / 2); await nap(1500);
  const met = await until(async () => (await A.net()).peers !== 0, { timeout: 5000 }); if (met.ok) await shot(B, "1-same-nettles");
  a = await see(A); b = await see(B);
  const had = await count(B, "mat_fibre"); await gather(A, "fibre", "mat_fibre", 1); await nap(800);
  check("fibre Ash picks is not counted for Bryn", (await count(B, "mat_fibre")) === had && (await see(B)).needs === b.needs, await see(B));
  await gather(B, "fibre", "mat_fibre", 4); await still(A, a, "while Bryn gathers");
  await expect(B, "Return to Old Penn", "Fibre 4/4");
  await B.V("renderMin", 1); await B.frames(4);

  // Ash forges as Bryn is paid
  await A.teleport("over", 8.4, 4.4); await until(async () => (await A.page.locator(".vm-loop-act").count()) > 0, { timeout: 15000 });
  const forge = (async () => {
    await A.page.evaluate(() => document.querySelector(".vm-loop-act").click()); await A.page.waitForSelector('button[aria-label^="Craft Copper Sword"]:not([disabled])');
    await until(async () => { if (await count(A, "wpn_copper_sword")) return true; await A.page.evaluate(() => document.querySelector('button[aria-label^="Craft Copper Sword"]:not([disabled])')?.click()); return false; }, { timeout: 20000, every: 900 });
    await A.V("press", "bag");
  })();
  await Promise.all([forge, talk(B, "penn")]);
  a = await expect(A, "Armed for the road"); b = await expect(B, "Penn's notice done");
  check("the sword is Ash's alone", (await count(A, "wpn_copper_sword")) === 1 && (await count(B, "wpn_copper_sword")) === 0);
  check("each record holds only its own loops", !("Ash.penn" in a.kept) && !("Bryn.sword" in b.kept) && b.kept["Bryn.penn"] === "done" && a.kept["Ash.sword"] === "done"
    && Object.keys(a.kept).every((k) => k.startsWith("Ash")) && Object.keys(b.kept).every((k) => k.startsWith("Bryn")), { a: a.kept, b: b.kept });

  // the reward: Bryn's shelf, at the same board, at the same moment (good news lasts a minute, so the boards are read first)
  await Promise.all([before(A, 1.9), before(B, 4.6)]);
  await until(async () => near((await see(B)).mark, BOARD.x, BOARD.z, 1), { timeout: 8000 });
  a = await see(A); b = await see(B);
  check("Bryn's marker stands over the board while Ash's points to Sera", near(b.mark, BOARD.x, BOARD.z, 1) && near(a.mark, 0, 31, 3), [a.mark, b.mark]);
  await Promise.all([openBoard(A), openBoard(B)]);
  const won = (p) => p.page.locator(".vm-nb-won").innerText({ timeout: 4000 }).catch(() => "no news");
  const [wa, wb] = await Promise.all([won(A), won(B)]);
  check("Ash's board says armed, and nothing of bees", /Armed for the road/.test(wa) && !/Bees/.test(wa), wa); check("Bryn's board says Smoke and Bees, and nothing of a sword", /Smoke and Bees answered/.test(wb) && !/Armed/.test(wb), wb);
  await closeBoard(A); await closeBoard(B);
  await Promise.all([before(A, 3.4), before(B, 4.6)]);
  await until(async () => (await see(B)).hung.includes("honey"), { timeout: 15000 });
  a = await see(A); b = await see(B);
  check("Bryn sees the honey shelf", b.hung.includes("honey"), b.hung); check("Ash, who has not earned it, does not", !a.hung.includes("honey"), a.hung);
  await shot(A, "2-board"); await shot(B, "2-board");

  // now Ash runs it too, with Bryn long done
  await openBoard(A); await pickPenn(A); await closeBoard(A);
  await expect(A, "Speak to Old Penn"); await expect(B, "Speak to Sera"); b = await see(B);
  await talk(A, "penn"); await gather(A, "fibre", "mat_fibre", 4); await expect(A, "Return to Old Penn", "Fibre 4/4"); await talk(A, "penn"); await expect(A, "Penn's notice done");
  await before(A, 3.4); await until(async () => (await see(A)).hung.includes("honey"), { timeout: 15000 });
  check("Ash has the shelf now", (await see(A)).hung.includes("honey")); await still(B, b, "while Ash earns the same shelf"); await shot(A, "3-both-earned");

  // what the realm saved, and what a reload brings back
  const qa = await quests(A), qb = await quests(B);
  check("the realm saved each player's own quests", qa.q_penn?.done && qb.q_penn?.done && !qb.q_mara && !qb.q_wolves?.done && qa.q_mara?.done, { qa, qb });
  await B.closeTab(); await B.reopen(); await expect(B, "Speak to Sera"); await until(async () => (await see(B)).hung.includes("honey"), { timeout: 20000 });
  check("Bryn's shelf is there after a reload", (await see(B)).hung.includes("honey"), await see(B));
  finish([A, B]);
}
/** Crafting from the tracker's own button, at the station it sends you to. */
async function craft(p, name, id) {
  await until(async () => (await p.page.locator(".vm-loop-act").count()) > 0, { timeout: 15000 });
  await p.page.evaluate(() => document.querySelector(".vm-loop-act").click());
  const r = await until(async () => { if (await count(p, id)) return true; await p.page.evaluate((n) => document.querySelector(`button[aria-label^="Craft ${n}"]:not([disabled])`)?.click(), name); return false; }, { timeout: 30000, every: 900 });
  await p.V("press", "bag"); check(`${p.name} makes a ${name}`, r.ok);
}
/** Mara's copper and the sword, for a newcomer whose friend's world already stands open at Cookie's door. */
async function craftBeat() {
  const A = await join("Ash"), B = await join("Bryn", A.code);
  console.log(T(), "both in", A.code);
  await A.closeTab(); await B.closeTab();
  await stack.dev("story", { char: A.char, done: ["q_bell", "q_wolves", "q_mara"], xp: 340 }); await stack.dev("give", { char: A.char, def: "wpn_copper_sword", n: 1, equip: true }); await stack.dev("give", { char: A.char, def: "wpn_stone_pick", n: 1 });
  await stack.dev("story", { char: B.char, done: ["q_bell", "q_wolves"], xp: 200 }); await stack.dev("give", { char: B.char, def: "wpn_stone_knife", n: 1, equip: true });
  for (const flag of ["slab", "nursery"]) await stack.dev("flag", { world: A.world, flag });
  await A.reopen(); await B.reopen();
  for (const p of [A, B]) { await p.V("god", true); await p.V("setHour", 11); }
  await expect(B, "Gather flint"); await expect(A, "Defeat Cookie"); const a0 = await see(A);
  const own = async (why) => { const n = await see(A); check(`Ash's tracker, record and shelf are untouched ${why}`, n.title === a0.title && n.needs === a0.needs && n.hung.join() === a0.hung.join() && !Object.keys(n.kept).some((k) => /^Bryn/.test(k)), n); };
  const over = async (what, x, z) => { await B.V("renderMin", 1); await B.frames(4); const m = (await see(B)).mark; check(`Bryn's marker stands over ${what}`, near(m, x, z, 1.5), m); await B.V("renderMin", 12); };

  // the pick, from nothing: Ash's castle has not moved Bryn off the starter path
  await expect(B, "Gather flint", "Flint 0/3, Wood 0/2, Fibre 0/1"); await shot(B, "s1-still-on-path");
  await gather(B, "flint", "mat_flint", 3); await gather(B, "wood", "mat_wood", 2); await gather(B, "fibre", "mat_fibre", 1);
  await expect(B, "Make a Stone Pick"); await B.teleport("over", 6, 6); await over("the workbench", 6.6, 14.3);
  await B.teleport("over", 7.6, 13); await craft(B, "Stone Pick", "wpn_stone_pick");
  await expect(B, "Speak to Mara"); await B.teleport("over", 0, 0); await over("Mara's forge", 9.4, 7.4); await own("while Bryn makes a pick");

  // the same creek, side by side
  await talk(B, "mara"); await expect(B, "Mine copper", "Copper 0/4"); check("the realm has Bryn's work and not Ash's", !!(await quests(B)).q_mara && (await quests(A)).q_mara?.done === true);
  const rock = await toNode(B, "copper"); await A.teleport("over", rock.x - 1, rock.z); await A.V("face", Math.PI / 2); await nap(1500); await shot(B, "s2-same-copper");
  await gather(A, "copper", "mat_copper", 1); await nap(800); check("copper Ash mines is not counted for Bryn", (await count(B, "mat_copper")) === 0 && (await see(B)).needs === "Copper 0/4", await see(B));
  await gather(B, "copper", "mat_copper", 4); await expect(B, "Return to Mara"); await talk(B, "mara"); await expect(B, "Third notice done"); await own("when Mara pays Bryn");
  check("Mara's lantern hangs for Bryn", (await until(async () => (await see(B)).hung.includes("lantern"), { timeout: 15000 })).ok, await see(B));

  // the sword comes next by itself
  await openBoard(B); check("the castle's notice asks for the sword first", /Make a Copper Sword/.test(await B.page.locator(".vm-nb-note", { hasText: /Caller Cookie/i }).innerText()));
  await B.page.evaluate(() => [...document.querySelectorAll(".vm-nb-note")].find((n) => /Caller Cookie/.test(n.textContent)).scrollIntoView({ block: "center" })); await shot(B, "s3-sword-notice"); await closeBoard(B);
  await expect(B, "Gather copper"); await B.closeTab(); await B.reopen(); await B.V("god", true); await B.V("setHour", 11);
  await expect(B, "Gather copper"); // and outlives a reload
  await gather(B, "copper", "mat_copper", 5); if (!(await count(B, "mat_wood"))) await gather(B, "wood", "mat_wood", 1); if (!(await count(B, "mat_flint"))) await gather(B, "flint", "mat_flint", 1);
  await expect(B, "Make a Copper Sword", "Copper 5/5, Wood 1/1, Flint 1/1"); await B.teleport("over", 0, 0); await over("Mara's forge again", 9.4, 7.4);
  await B.teleport("over", 8.4, 4.4); await craft(B, "Copper Sword", "wpn_copper_sword"); await expect(B, "Armed for the road"); await shot(B, "s4-armed");
  check("the sword is Bryn's own, and Ash still has just the one", (await count(B, "wpn_copper_sword")) === 1 && (await count(A, "wpn_copper_sword")) === 1); await own("when Bryn is armed");
  await openBoard(B); const won = await B.page.locator(".vm-nb-won").innerText({ timeout: 4000 }).catch(() => "no news"); check("Bryn's board says armed", /Armed for the road/.test(won), won);
  check("and no longer asks for a sword", !/Make a Copper Sword/.test(await B.page.locator(".vm-nb").innerText())); await closeBoard(B); await expect(B, "Speak to Sera");

  const [qa, qb] = await Promise.all([A, B].map(quests)); check("the realm saved each player's own quests", qb.q_mara?.done && !qb.q_cookie?.done && !qa.q_penn, { qa, qb });
  await B.closeTab(); await B.reopen(); await until(async () => (await see(B)).hung.includes("lantern"), { timeout: 20000 });
  const b = await see(B); check("after a reload Bryn has the sword, the lantern and Sera to see", b.hung.includes("lantern") && b.title === "Speak to Sera" && (await count(B, "wpn_copper_sword")) === 1, b);
  finish([A, B]);
}
/** The first armour: Bryn is taken from a new sword to a Leather Cap, in sight of Ash, who is on the castle road. */
async function capBeat() {
  const A = await join("Ash"), B = await join("Bryn", A.code);
  console.log(T(), "both in", A.code);
  await A.closeTab(); await B.closeTab();
  const give = async (p, list) => { for (const [def, n] of list) await stack.dev("give", { char: p.char, def, n, equip: /^wpn_(copper_sword|stone_knife)$/.test(def) }); };
  for (const p of [A, B]) await stack.dev("story", { char: p.char, done: ["q_bell", "q_wolves", "q_mara"], xp: 340 });
  await give(A, [["wpn_copper_sword", 1], ["wpn_stone_pick", 1], ["mat_leather", 2]]);
  await give(B, [["wpn_stone_knife", 1], ["wpn_stone_pick", 1], ["mat_copper", 5], ["mat_wood", 1], ["mat_flint", 1], ["mat_leather", 2]]);
  await A.reopen(); await B.reopen();
  for (const p of [A, B]) { await p.V("god", true); await p.V("setHour", 11); }
  await expect(A, "Find Cookie's Castle"); await expect(B, "Make a Copper Sword"); const a0 = await see(A), bag0 = [...(await A.state()).items].sort().join();
  const own = async (why) => { const n = await see(A); check(`Ash's tracker, record, shelf and bag are untouched ${why}`, n.title === a0.title && n.needs === a0.needs && JSON.stringify([n.hung, n.kept]) === JSON.stringify([a0.hung, a0.kept]) && [...(await A.state()).items].sort().join() === bag0, n); };
  const over = async (what, x, z) => { await B.V("renderMin", 1); await B.frames(4); const m = (await see(B)).mark; check(`Bryn's marker stands over ${what}`, near(m, x, z, 1.5), m); await B.V("renderMin", 12); };

  await B.teleport("over", 8.4, 4.4); await craft(B, "Copper Sword", "wpn_copper_sword"); await expect(B, "Armed for the road");
  await openBoard(B); check("the castle's notice asks Bryn for a cap", /Make a Leather Cap/.test(await B.page.locator(".vm-nb-note", { hasText: /Caller Cookie/i }).innerText())); await closeBoard(B);
  await expect(B, "Speak to Sera"); await B.teleport("over", 0, 14); await over("Sera's round", 0, 31);
  await talk(B, "sera"); await expect(B, "Gather fibre", "Leather 2/2, Fibre 0/1"); await own("while Bryn hears Sera out");
  await B.closeTab(); await B.reopen(); await B.V("god", true); await B.V("setHour", 11); await expect(B, "Gather fibre", "Leather 2/2, Fibre 0/1"); // half way, over a reload
  await gather(B, "fibre", "mat_fibre", 1); await expect(B, "Make a Leather Cap"); await B.teleport("over", 6, 6); await over("the workbench", 6.6, 14.3);
  // side by side at the bench, before and after: what Ash sees of Bryn
  await B.teleport("over", 7.6, 13); await A.teleport("over", 6.9, 10.9); await A.V("face", -0.25); await nap(2500); console.log(T(), "tiers", ...await Promise.all([A, B].map((p) => p.page.evaluate(() => localStorage.getItem("veyrmarch.quality"))))); await shot(A, "h1-bare-head");
  await craft(B, "Leather Cap", "arm_leather_head"); await expect(B, "Dressed for the road"); await nap(2500); await shot(A, "h2-cap-on"); await shot(B, "h2-cap-on");
  const worn = async (p) => p.page.evaluate(() => { const r = document.querySelector(".vm-tracker, .vm-loop"); let f = r[Object.keys(r).find((k) => k.startsWith("__reactFiber"))]; while (f && !f.memoizedProps?.hud) f = f.return; return f.memoizedProps.hud.items.filter((i) => i.equipped).map((i) => i.id).sort().join(); });
  check("Bryn wears the cap, and Ash does not", /arm_leather_head/.test(await worn(B)) && !/arm_leather/.test(await worn(A)), [await worn(A), await worn(B)]); await own("when Bryn is dressed");
  await openBoard(B); const won = await B.page.locator(".vm-nb-won").innerText({ timeout: 4000 }).catch(() => "no news"); check("Bryn's board says dressed", /Dressed for the road/.test(won), won); await closeBoard(B);
  await expect(B, "Find Cookie's Castle");
  await B.closeTab(); await B.reopen(); await expect(B, "Find Cookie's Castle"); check("after a reload the cap is still on", /arm_leather_head/.test(await worn(B)), await worn(B));
  await A.closeTab(); await A.reopen(); await expect(A, "Find Cookie's Castle"); await own("over Ash's own reload");
  const [qa, qb] = await Promise.all([A, B].map(quests)); check("the realm saved each player's own quests", !qa.q_cookie?.done && !qb.q_cookie?.done && qa.q_mara?.done && qb.q_mara?.done, { qa, qb });
  finish([A, B]);
}
function finish(all) {
  for (const p of all) {
    const fails = p.rpcFails.filter((f) => f.error !== "network");
    console.log(T(), p.name, "realm refusals:", JSON.stringify(fails.map((f) => `${f.fn}: ${f.error}`)));
    check(`${p.name}: no page errors`, p.errors.filter((e) => !/status of 400|Failed to load resource/.test(e)).length === 0, p.errors.slice(0, 4));
  }
}
/** The castle together, and an errand apart: what is shared by the realm (doors, Cookie) must not move the third player's guidance. */
async function castle() {
  const A = await join("Ash"), B = await join("Bryn", A.code), C = await join("Cole", A.code), OX = 1200;
  console.log(T(), "all in", A.code);
  for (const p of [A, B, C]) await p.closeTab();
  for (const p of [A, B]) { await stack.dev("story", { char: p.char, done: ["q_bell", "q_wolves", "q_mara"], xp: 340 }); await stack.dev("give", { char: p.char, def: "wpn_copper_sword", n: 1, equip: true }); }
  await stack.dev("story", { char: C.char, done: ["q_bell"], xp: 120 }); await stack.dev("give", { char: C.char, def: "wpn_stone_knife", n: 1, equip: true });
  for (const p of [A, B, C]) await p.reopen();
  for (const p of [A, B, C]) { await p.V("god", true); await p.V("setHour", 11); }
  await expect(A, "Find Cookie's Castle"); await expect(B, "Find Cookie's Castle"); await expect(C, "Speak to Sera");

  // Bramble's errand is not offered in a shared realm yet, so the board there must not promise it
  await openBoard(C); check("a shared world's board leaves Bramble's notice out", !/Timber over Stone/i.test(await C.page.locator(".vm-nb").innerText())); await pickPenn(C); await closeBoard(C);
  await expect(C, "Speak to Old Penn"); await talk(C, "penn"); await expect(C, "Gather fibre", "Fibre 0/4"); const c0 = await see(C);
  const own = async (why) => { const n = await see(C); check(`Cole's errand and shelf are untouched ${why}`, n.title === c0.title && n.needs === c0.needs && !n.hung.length, n); };

  // Ash and Bryn go in
  const g = (await A.V("anchors")).castleDoor;
  for (const p of [A, B]) { await p.teleport("over", g.x, g.z - 6); await p.teleport("castle", 0, 4); }
  await expect(A, "Move the brass weight"); await expect(B, "Move the brass weight");
  const d = (await A.V("anchors")).dun, flag = async (p, f) => (await p.net()).flags[f] === true;
  const heave = await until(async () => {
    if (await flag(A, "slab")) return true;
    for (let i = 0; i < 7; i++) { const x = d.weightHome.x + 1.6 * i; await A.V("teleport", x, d.weightHome.z - 1.9, "castle"); await A.V("aim", x, d.weightHome.z); await A.frames(2); if (/Heave/.test((await A.V("prompt")) ?? "")) { await A.V("interact"); await nap(500); } }
    return false;
  }, { timeout: 60000 });
  check("Ash moves the weight", heave.ok); await expect(A, "Silence the horse"); await expect(B, "Silence the horse"); await own("when Ash moves the weight");
  const still1 = await until(async () => { const m = (await A.V("zoneMobs", "castle")).find((x) => x.k === "horse"); if (!m?.alive) return true; await A.V("teleport", m.x, m.z - 1.6, "castle"); await A.frames(1); await A.V("hitMob", "horse", 40); await nap(300); return false; }, { timeout: 60000, every: 100 });
  const open = await until(async () => { if (await flag(A, "nursery")) return true; await A.V("teleport", d.nurseryDoor.x, d.nurseryDoor.z - 1.5, "castle"); await A.V("aim", d.nurseryDoor.x, d.nurseryDoor.z); await A.frames(2); await A.V("interact"); await nap(500); return false; }, { timeout: 40000 });
  check("the horse is stilled and the painted door opens", still1.ok && open.ok); await until(() => flag(C, "nursery"), { timeout: 15000 }); await nap(6000); await own("when the painted door opens");

  // Cole's errand, while the other two stand before Cookie
  const walk = (async () => { await gather(C, "fibre", "mat_fibre", 4); await expect(C, "Return to Old Penn", "Fibre 4/4"); await talk(C, "penn"); return expect(C, "Penn's notice done"); })();
  await A.teleport("castle", -3, 100); await B.teleport("castle", 3, 100);
  const up = await until(async () => (await Promise.all([A, B].map((p) => p.V("bossState", "cookie")))).every((b) => b && !["intro", "dormant"].includes(b.st)), { timeout: 45000 });
  check("Cookie is up for both", up.ok); await shot(B, "c1-cookie");
  await until(async () => { for (const p of [A, B]) await p.V("strike", "cookie", 40); return (await flag(A, "cookie")); }, { timeout: 90000, every: 300 });
  for (const p of [A, B]) await until(async () => { const m = (await p.state()).mode; if (m === "play") return true; if (m === "reward") await p.V("press", "rewardClose"); return false; }, { timeout: 20000 });
  await walk; await expect(A, "Cookie is beaten"); await expect(B, "Cookie is beaten");
  const c = await see(C); check("Cole's own errand is what is marked answered, not the castle", !["done", "over"].includes(c.kept["Cole.castle"]) && c.kept["Cole.penn"] === "done", c);

  // the prize can still be on its way: it opens over anything. Good news lasts a minute, so the boards are read first
  for (const p of [A, B]) await until(async () => { const m = (await p.state()).mode; if (m === "reward") await p.V("press", "rewardClose"); return m === "play"; }, { timeout: 15000 });
  await Promise.all([openBoard(A), openBoard(C)]);
  const [wa, wc] = await Promise.all([A, C].map((p) => p.page.locator(".vm-nb-won").innerText({ timeout: 4000 }).catch(() => "no news")));
  check("Ash's board says the castle is quiet", /The castle is quiet/.test(wa), wa); check("Cole's board says Penn, and nothing of Cookie", /Smoke and Bees answered/.test(wc) && !/Cookie is beaten/.test(wc), wc);
  await Promise.all([closeBoard(A), closeBoard(C)]);
  // at the board together: each sees what they earned
  await Promise.all([before(A, 3.4), before(B, 4.6), before(C, 4)]);
  await until(async () => (await Promise.all([see(A), see(B), see(C)])).every((s, i) => s.hung.includes(i < 2 ? "hat" : "honey")), { timeout: 15000 });
  const hung = (await Promise.all([see(A), see(B), see(C)])).map((s) => [...s.hung].sort().join());
  check("the hat hangs for Ash (who read the board, so with Sera's hide and Mara's lantern, long earned) and Bryn, only the shelf for Cole", hung[0] === "hat,hide,lantern" && hung[1] === "hat" && hung[2] === "honey", hung);
  await shot(A, "c2-board"); await shot(C, "c2-board");
  // the realm's shared doors move Cole's quest on, but not the starter path: Cole has not been to the castle (systems/starter.ts)
  await A.teleport("over", 6, -8); await B.teleport("over", 8, -8); // out of Cole's way
  await expect(C, "Speak to Sera"); await talk(C, "sera"); await expect(C, "Thin the wolves", "Wolves 0/5");
  check("Ash's and Bryn's trackers do not move for Cole's work", !(await see(A)).kept["Ash.wolves"]?.match(/new|read/) && !/wolves|Sera/i.test((await see(B)).title ?? ""), [await see(A), await see(B)]);

  const [qa, qb, qc] = await Promise.all([A, B, C].map(quests));
  check("the realm saved each player's own quests", qa.q_cookie?.done && qb.q_cookie?.done && !qc.q_cookie?.done && qc.q_penn?.done && !qa.q_penn && !qb.q_penn, { qa, qb, qc });
  await Promise.all([A, C].map(async (p) => { await p.closeTab(); await p.reopen(); }));
  await until(async () => (await see(A)).hung.length && (await see(C)).hung.length, { timeout: 20000 });
  const back = (await Promise.all([see(A), see(C)])).map((s) => [...s.hung].sort().join()); check("after a reload Ash has all three and Cole only the shelf", back[0] === "hat,hide,lantern" && back[1] === "honey", back);
  await expect(C, "Thin the wolves", "Wolves 0/5");
  // a late comer, with Cookie already down in this world: walking in is enough for the road, and the prize stays with those who fought
  await C.teleport("castle", 0, 90);
  check("Cole walks in where Cookie fell, and the road goes on", (await until(async () => (await quests(C)).q_cookie?.done, { timeout: 40000 })).ok, (await quests(C)).q_cookie);
  check("but Cookie's prize is not Cole's", (await count(C, "wpn_cookie_blade")) === 0 && (await count(C, "key_cookie_core")) === 0);
  await shot(C, "c3-late");
  finish([A, B, C]);
}
try { await (arg("beat", "") === "castle" ? castle() : arg("beat", "") === "cap" ? capBeat() : arg("beat", "") === "sword" ? craftBeat() : loops());
} catch (e) { bad++; console.log(T(), "FAIL", e.message.slice(0, 600)); for (const p of session.players) { console.log(p.name, JSON.stringify(await see(p).catch(() => null))); await p.page.screenshot({ path: `${out}/pair-fail-${p.name}.png` }).catch(() => {}); } }
console.log(T(), bad ? `${bad} FAILED` : "passed");
await browser.close(); stack.stop(); process.exit(bad ? 1 : 0);
