// Prep C: preview-runnable mining regression — the small named version of
// mining.mjs for CI. mining.mjs needs the Vite dev server (its pick setup
// imports /src/net/realm.ts); this runs against a preview build instead:
// the pick is arranged with the production `give` hook (mirrored into the
// solo realm) and equipped through the real bag UI, so vm_equip syncs it
// and the server-side vm_mine tier check sees it exactly as a player's.
//   node scripts/mining-flow.mjs [--url http://127.0.0.1:4173/] [--out dir]
// Flow: enter solo → stand at the first copper seam in Lanternvein →
// interact without a pick changes nothing → equip a Stone Pick via the
// bag → four real hits crack the seam, ore pays only on break.
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { arg, open } from "./lib/harness.mjs";
import { createFlow, itemCount } from "./lib/flow.mjs";

const url = arg("url", "http://127.0.0.1:4173/");
const out = arg("out", "");
if (out) mkdirSync(out, { recursive: true });
const h = await open({ url, width: 960, height: 540, quality: "low" });
const { V, page } = h;
const flow = createFlow();
const check = flow.check;
const shot = (name) => (out ? page.screenshot({ path: join(out, `mining-flow-${name}.png`), timeout: 60000 }).catch(() => null) : null);
const wait = (fn, a = null) => page.waitForFunction(fn, a, { timeout: 120000, polling: 100 });
const seam = async (id) => (await V("mining")).nodes.find((s) => s.id === id);
const count = async (def) => itemCount((await V("state")).items, def);

try {
  await h.enter("MineFlow");
  await V("god", true);
  await wait(() => window.__veyr.mining().available);
  check(true, "mining-flow: solo realm reports mining available");

  // Stand at the copper seam the way mining.mjs proves works.
  await V("loadZone", "mine");
  await V("teleport", 17000, 4, "mine");
  await h.settle(9);
  const id = "seam_mine_copper_0";
  const s0 = await seam(id);
  check(!!s0, `mining-flow: copper seam present (${id})`);
  const side = Math.sign(s0.x - 17004) || 1;
  const x = s0.x - side * 2.3;
  await V("teleport", x, s0.z - 1.1, "mine");
  await V("face", Math.atan2(s0.x - x, 1.1), 0.29);
  check(await V("soloPlace"), "mining-flow: position written for the server distance check");
  await h.settle(9);

  const prompt0 = await V("prompt");
  check(/Equip tier 2 pick/.test(prompt0), `mining-flow: seam asks for a tier 2 pick before equipping (${prompt0})`);
  await V("interact");
  await h.settle(4);
  check((await seam(id)).left === s0.hits, "mining-flow: interacting without a pick leaves the seam intact");
  check((await count("mat_copper")) === 0, "mining-flow: no copper before mining");

  // Arrange the pick only; equip through the bag UI like a player.
  await V("give", "wpn_stone_pick", 1);
  await wait(() => window.__veyr.state().items.some((s) => s.startsWith("wpn_stone_pick:")));
  await V("press", "bag");
  await page.waitForSelector('button[aria-label^="Stone Pick"]', { timeout: 60000 });
  await page.evaluate(() => document.querySelector('button[aria-label^="Stone Pick"]').click());
  await page.waitForSelector('button[aria-label="Equip Stone Pick"]', { timeout: 60000 });
  await page.evaluate(() => document.querySelector('button[aria-label="Equip Stone Pick"]').click());
  await page.waitForTimeout(2000); // vm_equip round-trip into the solo realm
  await V("press", "close");
  await h.settle(4);
  await V("face", Math.atan2(s0.x - x, 1.1), 0.29);
  await wait(() => window.__veyr.prompt().startsWith("Mine "));
  check(true, `mining-flow: equipped Stone Pick turns the prompt to Mine (${await V("prompt")})`);
  await shot("at-seam");

  for (const left of [3, 2, 1]) {
    await wait(() => window.__veyr.state().action === "none");
    await V("interact");
    await wait(([i, l]) => window.__veyr.mining().nodes.some((n) => n.id === i && n.left === l), [id, left]);
    check((await count("mat_copper")) === 0, `mining-flow: hit to ${left} left pays no ore yet`);
  }
  await wait(() => window.__veyr.state().action === "none");
  await V("interact");
  await wait(([i]) => window.__veyr.mining().nodes.some((n) => n.id === i && n.left === 0), [id]);
  check(true, "mining-flow: fourth hit breaks the seam");
  check((await count("mat_copper")) === 3, `mining-flow: break pays 3 copper (got ${await count("mat_copper")})`);
  check((await count("mat_stone")) === 1, `mining-flow: break pays 1 stone (got ${await count("mat_stone")})`);
  await shot("broken");
} catch (e) { flow.fail("mining-flow harness: " + e.message); }
flow.pageErrors(h.errors, h.blocked);
await h.browser.close();
process.exit(flow.exitCode);
