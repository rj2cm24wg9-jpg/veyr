// DISC-02 browser check (HEADLESS SwiftShader): the Archer Discipline is open; its Techniques open with arrows
// landed (Deadeye) and the level; the journal takes them into focus; and Steady Draw changes a real shot: a full
// draw at a foe 14 m off falls short without it and lands with it. Quick Nock needs a roll through a real attack,
// which no hook stages; its rules are covered by systems/techniques.test.ts.
// Needs a server with the test hooks (the Vite dev server, or a preview build).
//   node scripts/archer-discipline.mjs --url http://127.0.0.1:5173/ --out archer-shots
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { arg, open } from "./lib/harness.mjs";

const out = arg("out", process.env.HOME + "/archer-shots");
mkdirSync(out, { recursive: true });
const url = arg("url", "http://127.0.0.1:5173/");
const { browser, page, V, settle, enter, errors } = await open({ url, width: 1280, height: 720, query: "?bench=1&tier=low&seed=42", seed: 42 });
page.setDefaultTimeout(60000);
const shot = (name) => page.screenshot({ path: join(out, name + ".png"), timeout: 120000 });
const tech = () => V("techniques");
const pressTechnique = (name) => page.locator(".vm-technique", { hasText: name }).evaluate((e) => e.click());
const openDisciplines = async () => {
  if (!(await page.locator(".vm-technique").count())) {
    await page.getByRole("button", { name: "Journal", exact: true }).evaluate((e) => e.click());
    await page.getByRole("button", { name: /^Disciplines/ }).evaluate((e) => e.click());
  }
  await page.locator(".vm-technique").first().waitFor();
};
const closePanel = async () => { await page.keyboard.press("Escape"); await page.waitForTimeout(300); };

/** Stand `dist` metres from the nearest foe, aim at it, loose a full draw; return the health it lost. */
async function fullDrawAt(dist) {
  const mobs = await V("mobs");
  assert.ok(mobs.length, "a foe in this zone");
  const st = await V("state");
  const m = mobs.sort((a, b) => Math.hypot(a.x - st.x, a.z - st.z) - Math.hypot(b.x - st.x, b.z - st.z))[0];
  // approach from the side of the foe that faces the zone's middle, so the spot is open ground
  const l = Math.hypot(m.x, m.z) || 1;
  await V("teleport", m.x - (m.x / l) * dist, m.z - (m.z / l) * dist);
  await page.waitForTimeout(400);
  const now = (await V("mobs")).find((q) => Math.hypot(q.x - m.x, q.z - m.z) < 1.5) ?? m;
  await V("aim", now.x, now.z);
  const me = await V("state");
  const gap = Math.hypot(now.x - me.x, now.z - me.z);
  await V("swing", true);
  await page.waitForTimeout(1200);
  const after = (await V("mobs")).find((q) => Math.hypot(q.x - now.x, q.z - now.z) < 3);
  return { gap, lost: now.hp - (after?.hp ?? 0), kind: now.k };
}

try {
  await enter("Archer Check");
  await V("god", true);
  await settle(20);

  // 1. Arrows landed without the level open nothing; with the level, both Archer Techniques open
  await V("tally", "bo", 160);
  assert.deepEqual((await tech()).open, [], "Deadeye without the level");
  await V("setLevel", 20);
  let t = await tech();
  assert.deepEqual(t.open.filter((id) => id === "steadydraw" || id === "quicknock").sort(), ["quicknock", "steadydraw"]);
  console.log("HEADLESS: 160 arrows landed (Deadeye II) + level 20 opens Steady Draw and Quick Nock");

  // 2. the journal shows the Archer Discipline open and takes both into focus (two slots at level 20)
  await openDisciplines();
  await pressTechnique("Steady Draw");
  await pressTechnique("Quick Nock");
  await page.waitForFunction(() => window.__veyr.techniques().focus.length === 2);
  assert.deepEqual((await tech()).focus, ["steadydraw", "quicknock"]);
  await page.locator(".vm-technique", { hasText: "Steady Draw" }).scrollIntoViewIfNeeded();
  await shot("01-archer-discipline-in-focus");
  console.log("HEADLESS: Steady Draw and Quick Nock in focus from the journal");
  await closePanel();

  // 3. a full draw at 14 m: beyond a Hunting Bow's 12 m without Steady Draw, inside its 16 m with it
  await V("give", "wpn_hunting_bow", 1);
  await V("wield", "wpn_hunting_bow");
  await settle(4);
  const withDraw = await fullDrawAt(14);
  console.log(`HEADLESS: with Steady Draw, a full draw at ${withDraw.gap.toFixed(1)} m took ${withDraw.lost} from a ${withDraw.kind}`);
  await shot("02-steady-draw-lands");
  await openDisciplines();
  await pressTechnique("Steady Draw");
  await page.waitForFunction(() => window.__veyr.techniques().focus.length === 1);
  await closePanel();
  const without = await fullDrawAt(14);
  console.log(`HEADLESS: without it, a full draw at ${without.gap.toFixed(1)} m took ${without.lost}`);
  assert.ok(withDraw.lost > 0, "Steady Draw carries a full draw to 14 m");
  assert.equal(without.lost, 0, "a Hunting Bow's full draw does not reach 14 m on its own");

  const bad = errors.filter((e) => !/favicon|fonts\.|ERR_FAILED|net::/.test(e));
  assert.deepEqual(bad, [], "no page errors");
  console.log("DISC-02 browser check passed. Shots in " + out);
} catch (e) {
  await shot("zz-failure").catch(() => {});
  console.error(e);
  console.error("page errors:", errors.slice(0, 10));
  process.exitCode = 1;
} finally {
  await browser.close();
}
