// PROG-02 browser check: seams sleep until their boss falls, the realm refuses them, and the woken ores read apart.
//   node --experimental-strip-types scripts/prog02-check.mjs --url http://127.0.0.1:4173/ --out /tmp/prog02
import { mkdirSync } from "node:fs";
import { arg, open, OX } from "./lib/harness.mjs";
import { SEAMS, mineCenter } from "../src/game/data/mining.ts";

const out = arg("out", "/tmp/prog02"); mkdirSync(out, { recursive: true });
const h = await open({ url: arg("url", "http://127.0.0.1:4173/"), width: 1280, height: 720, quality: arg("quality", "medium") });
let failed = 0;
const step = (w) => console.log("..  " + w);
const check = (ok, what) => { console.log((ok ? "ok   " : "FAIL ") + what); if (!ok) failed++; };
/** Waits for a line of the HUD (a toast is plain text on screen) and returns it, or "" after a minute. */
const line = (re) => h.page.waitForFunction((r) => document.body.innerText.split("\n").find((l) => new RegExp(r, "i").test(l)) ?? false, re.source, { timeout: 60000, polling: 250 }).then((j) => j.jsonValue(), () => "");
const seam = (ore, zone = "mine") => SEAMS.find((s) => s.ore === ore && s.zone === zone);
/** Stand beside a seam and face it, the way scripts/mining.mjs does: load the zone first, then place the player. */
async function stand(s, back = 2.3, side = 1.1) {
  const x = OX[s.zone] + s.x, z = s.z;
  // mine seams sit on a tunnel wall: step in from the wall toward the tunnel's middle
  const sx = s.zone === "mine" ? Math.sign(s.x - mineCenter(s.z)) || 1 : -1;
  const px = x - sx * back, pz = z - side;
  if (!(await h.V("loadZone", s.zone))) throw new Error("zone did not load: " + s.zone);
  // entering a zone sets the player at its arrival point a few frames later, so teleport again once it has
  await h.V("teleport", px, pz, s.zone);
  await h.settle(8);
  await h.V("teleport", px, pz, s.zone);
  await h.V("face", Math.atan2(x - px, z - pz), 0.29);
  await h.V("soloPlace");
  await h.settle(12);
  const st = await h.V("state");
  step(`at ${st.zone} ${st.x.toFixed(1)},${st.z.toFixed(1)} y ${st.y?.toFixed?.(1)} for ${s.id} (${x.toFixed(1)},${z.toFixed(1)}) prompt "${await h.V("prompt")}"`);
}
const promptLike = (re) => h.page.waitForFunction((r) => new RegExp(r).test(window.__veyr.prompt()), re.source, { timeout: 90000, polling: 250 }).then(() => true, () => false);
/** The harness's 1.5 s press loop can outrun the solo realm's first load on a software renderer; this waits 5 s a press and logs each screen. */
async function enter(name) {
  await h.page.goto(arg("url", "http://127.0.0.1:4173/"));
  await h.page.waitForSelector(".vm-title");
  await h.click("^Single Player");
  for (let i = 0; i < 60; i++) {
    await h.page.waitForTimeout(5000);
    const mode = await h.page.evaluate(() => window.__veyr?.state?.().mode).catch(() => null);
    if (mode === "play") return h.settle(4);
    if (await h.page.$(".vm-creator:not(.vm-select)")) { await h.page.fill(".vm-creator:not(.vm-select) input", name).catch(() => {}); await h.click("^(Create|Wake in Hearthfen)$"); }
    else (await h.click("^(Continue|Play)$")) || (await h.click("^(New Character|New World|Create)"));
    step(`screen ${i}: ${(await h.page.evaluate(() => document.body.innerText.slice(0, 100).replace(/\n/g, " | "))).trim()}`);
  }
  throw new Error("never reached play");
}
try {
  step("enter");
  await enter("Prospector");
  step("in");
  await h.V("god", true);
  await h.V("wield", "wpn_lanternglass_pick");
  await h.V("setLevel", 20);
  await h.V("setHour", 12);
  // a fresh character: iron sleeps until Cookie falls
  step("to iron");
  const iron = seam("iron");
  await stand(iron);
  await promptLike(/Dormant/);
  const p1 = await h.V("prompt");
  check(/Dormant until .*Cookie falls/.test(p1), `iron seam reads dormant (${p1})`);
  await h.V("interact");
  const t1 = await line(/lies dormant/);
  check(/Iron lies dormant\. It wakes when .*Cookie falls/.test(t1), `striking it is refused with the boss named (${t1.slice(0, 140)})`);
  await h.page.screenshot({ path: `${out}/01-iron-dormant.png` });
  // the deepest stretch, still asleep: lanternglass and veyrite without their crystals
  const ly = seam("lanternglass");
  await stand(ly);
  await h.settle(20);
  await h.page.screenshot({ path: `${out}/02-depths-dormant.png` });
  // the client believes the bosses fell (codex); the realm has no grant, so it must still refuse a strike
  for (const b of ["cookie", "boe", "finlay", "grave_king"]) await h.V("noteKill", "boss_" + b);
  await h.settle(30);
  await h.page.screenshot({ path: `${out}/03-depths-woken.png` });
  // realm refreshes (item sync, marks) take back the test-only pick, so hand it over again before reading the prompt
  await h.V("wield", "wpn_lanternglass_pick");
  await promptLike(/^Mine (?!.*Dormant)/);
  const p2 = await h.V("prompt");
  check(/^Mine /.test(p2) && !/Dormant/.test(p2), `the woken lanternglass seam offers mining (${p2})`);
  await stand(seam("veyrite"));
  await promptLike(/^Mine (?!.*Dormant)/);
  await h.settle(20);
  await h.page.screenshot({ path: `${out}/04-veyrite.png` });
  // clear the lode's wolves first: a blow mid-swing cancels the strike before it lands, even in god mode
  for (let k = 0; k < 12; k++) {
    const near = (await h.V("mobs")).filter((m) => Math.hypot(m.x - (OX.mine + seam("veyrite").x), m.z - seam("veyrite").z) < 14);
    if (!near.length) break;
    for (const m of near) await h.V("hitMob", m.k, 99999);
    await h.settle(4);
  }
  step(`crowns drawn: ${JSON.stringify((await h.V("heavy", 400)).filter((m) => /crown/.test(m.name)).map((m) => m.name + "×" + m.inst))}`);
  // The client now believes every boss fell (codex) and holds a pick only the client knows of (wield is a test hook).
  // The realm checks position, pick and boss itself, in that order, so the strike must land nowhere: no hit, no ore.
  // A production build has no hook to put the pick in the realm's own bag, so the realm stops at the pick here; its
  // boss refusal is covered by the PROG-02 cases in server/rpc.test.mjs. The point here: nothing the client claims gets ore.
  await h.V("wield", "wpn_lanternglass_pick");
  await promptLike(/^Mine Veyrite/);
  let swung = false;
  const provokedFrom = h.errors.length;
  for (let i = 0; i < 6 && !swung; i++) {
    await h.V("wield", "wpn_lanternglass_pick"); // a realm bag refresh can take the test-only pick back at any time
    await h.V("soloPlace"); // the realm trusts a position only for 10 s; a software-rendered frame is slow
    await h.V("interact");
    await h.settle(3);
    swung = (await h.V("state")).action === "gather";
  }
  check(swung, "the client swings at the woken veyrite");
  await h.page.waitForFunction(() => window.__veyr.state().action === "none", null, { timeout: 60000 }).catch(() => {});
  await h.page.waitForTimeout(8000);
  const st2 = await h.V("state");
  const p3 = await h.V("prompt");
  // the realm's answer can come long after the swing on a software renderer: wait for it before closing the window
  for (let w = 0; w < 120 && h.errors.length === provokedFrom; w++) await h.page.waitForTimeout(500);
  const refusal = h.errors.splice(provokedFrom).map((e) => e.split("\n")[0]).join(" | ");
  step(`the realm's refusal: ${refusal || "none logged"}`);
  const said = (await h.page.evaluate(() => document.body.innerText.split("\n").filter((l) => /pick|dormant|realm|seam/i.test(l) && !/^Mine |·/.test(l)).join(" / "))).slice(0, 200);
  check(!st2.items.some((i) => i.startsWith("mat_veyrite")) && !/^Mine Veyrite Ore · [1-9]/.test(p3), `the realm records no strike and pays no veyrite (${p3}; said: ${said || "nothing"})`);
  // the other woken ores, each with its own crown (the realm's refresh took the client-only pick back)
  await h.V("wield", "wpn_lanternglass_pick");
  for (const [ore, zone] of [["mirecrystal", "mine"], ["emberstone", "mine"], ["sapphire", "mine"], ["amethyst", "mine"], ["emberstone", "hunt"], ["lanternglass", "waste"]]) {
    await stand(seam(ore, zone));
    await h.settle(24);
    await h.page.screenshot({ path: `${out}/05-${ore}-${zone}.png` });
  }
  // the journal opens on the stage card
  await h.page.evaluate(() => document.querySelector('button[aria-label="Journal"]')?.click());
  const j = await h.page.waitForSelector(".vm-stage", { timeout: 60000 }).then((e) => e.textContent(), () => "");
  check(/Under the Throne/.test(j) && /Stage 5 of 5/.test(j), `journal stage card (${j.slice(0, 120)})`);
  await h.page.screenshot({ path: `${out}/06-journal.png` });
  check(h.errors.length === 0, `no page errors (${h.errors.slice(0, 3).join(" | ")})`);
} finally { await h.browser.close(); }
process.exit(failed ? 1 : 0);
