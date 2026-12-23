// Two real players in one shared realm, on different loops at once: Ash forges the Copper Sword while Bryn runs Old Penn's
// errand, then Ash runs it too. After every step both screens are read: each tracker, gold marker, board and hung keepsake
// must follow its own player only. Uses the multiplayer driver (local realm + relay, one browser context per player).
//   put a VITE_MP_TEST=1 build with the wiring patch applied in scripts/mp/.build/test, then
//   node scripts/first-loop-pair.mjs --out <dir> [--realm-port 8791] [--web-port 4191]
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
    hung: ["hide", "lantern", "honey"].filter((k) => scene?.getObjectByName("noticeboard-" + k)?.visible),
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
  const r = await until(async () => {
    if ((await p.state()).mode === "talk") return true;
    const n = await p.V("npc", who); await p.teleport("over", n.x + 1.2, n.z); await p.V("face", -Math.PI / 2); await p.frames(2); await p.V("interact"); await nap(150);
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
const hush = (p) => until(async () => { if ((await p.state()).mode !== "talk") return true; await p.V("press", "talk"); return false; }, { timeout: 20000, every: 150 });
async function before(p, d) { await hush(p); await p.teleport("over", BOARD.x + FX * d, BOARD.z + FZ * d); await p.V("face", Math.atan2(-FX, -FZ)); await p.V("renderMin", 1); await p.frames(5); }
/** What the game's own HUD says when the board's button does not come up. */
const why = async (p) => ({ state: await p.state(), hud: await p.page.evaluate(() => {
  const r = document.querySelector(".vm-tracker, .vm-loop"); let f = r && r[Object.keys(r).find((k) => k.startsWith("__reactFiber"))];
  while (f && !f.memoizedProps?.hud) f = f.return;
  const h = f?.memoizedProps.hud; return h && { prompt: h.prompt, combat: h.combat, building: h.home?.building, chest: h.home?.chest, zone: h.zone, online: !!h.online, first: h.view.first };
}), eye: (await p.V("perspective")).eye });
async function openBoard(p) {
  await before(p, 1.9);
  const b = p.page.locator(".vm-nb-cluster button");
  const can = (await until(() => b.count(), { timeout: 15000 })).ok;
  check(`${p.name} can read the board`, can, can ? "" : await why(p));
  await b.evaluate((x) => x.click()); await p.page.waitForSelector(".vm-nb"); await p.V("renderMin", 12); await nap(300);
}
const closeBoard = async (p) => { await p.page.evaluate(() => document.querySelector(".vm-nb [aria-label=Close]").click()); await p.page.waitForSelector(".vm-nb", { state: "detached" }); };
const pickPenn = (p) => p.page.evaluate(() => { const n = [...document.querySelectorAll(".vm-nb-note")].find((x) => /Smoke and Bees/i.test(x.textContent)); [...n.querySelectorAll("button")].find((b) => /objective line/.test(b.textContent)).click(); });
const near = (m, x, z, d) => !!m && Math.hypot(m.x - x, m.z - z) < d;
const quests = async (p) => (await p.character()).quests ?? (await p.character()).character?.quests;

try {
  const join = async (name, code) => {
    const p = new Player(session, name); await p.open(); session.players.push(p);
    // three announces its scenes to devtools: that is how the marker and the shelf are read
    await p.ctx.addInitScript(() => { window.__scenes = []; const d = new EventTarget(); d.addEventListener("observe", (e) => e.detail?.isScene && window.__scenes.push(e.detail)); window.__THREE_DEVTOOLS__ = d; });
    await p.enter(code ? { code } : { create: true }); return p;
  };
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
  check("Bryn's marker stands over the board while Ash's points up the castle road", near(b.mark, BOARD.x, BOARD.z, 1) && a.mark?.z > 100, [a.mark, b.mark]);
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
  for (const p of [A, B]) {
    const fails = p.rpcFails.filter((f) => f.error !== "network");
    console.log(T(), p.name, "realm refusals:", JSON.stringify(fails.map((f) => `${f.fn}: ${f.error}`)));
    check(`${p.name}: no page errors`, p.errors.filter((e) => !/status of 400|Failed to load resource/.test(e)).length === 0, p.errors.slice(0, 4));
  }
} catch (e) { bad++; console.log(T(), "FAIL", e.message.slice(0, 600)); for (const p of session.players) { console.log(p.name, JSON.stringify(await see(p).catch(() => null))); await p.page.screenshot({ path: `${out}/pair-fail-${p.name}.png` }).catch(() => {}); } }
console.log(T(), bad ? `${bad} FAILED` : "passed");
await browser.close(); stack.stop(); process.exit(bad ? 1 : 0);
