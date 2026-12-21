// Local dev-server evidence: node scripts/mining.mjs --quality low --w 960 --h 540
import assert from "node:assert/strict";
import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { arg, open } from "./lib/harness.mjs";

const url = arg("url", "http://127.0.0.1:5173/");
assert.ok(["localhost", "127.0.0.1"].includes(new URL(url).hostname), "use the local Vite dev server only");
const out = arg("out", "scripts/mp/.build/GP-mining");
mkdirSync(out, { recursive: true });
const h = await open({ url, width: +arg("w", 960), height: +arg("h", 540), quality: arg("quality", "low") });
const { V, page } = h;
const legacyRealm = process.argv.includes("--legacy");
const wait = (fn, arg = null) => page.waitForFunction(fn, arg, { timeout: 120000, polling: 100 });
const shot = async (name) => {
  console.log(name);
  await page.screenshot({ path: join(out, name + ".png"), timeout: 120000 });
};
const count = async (def) => (await V("state")).items.reduce((n, s) => s.startsWith(def + ":") ? n + Number(s.split(":")[1]) : n, 0);
const seam = async (id) => (await V("mining")).nodes.find((s) => s.id === id);
const settled = () => wait(() => window.__veyr.state().action === "none");
const move = async (zone, x, z, yaw = 0) => {
  assert.ok(await V("loadZone", zone));
  await V("teleport", x, z, zone);
  await V("face", yaw, 0.29);
  assert.ok(await V("soloPlace"));
  await h.settle(9);
};
const hit = async (id, left) => {
  await settled();
  const s = await seam(id);
  assert.ok(s, id);
  await wait(() => window.__veyr.prompt().startsWith("Mine "));
  await V("interact");
  await wait(([id, left]) => window.__veyr.mining().nodes.some((n) => n.id === id && n.left === left), [id, left]);
  await h.settle(1);
};
const pick = async (id) => {
  // Arrange a pick only; all ore and steel must come from the real interaction and crafting handlers.
  const ch = (await V("net")).char;
  await page.evaluate(async ([char, def]) => {
    const { Realm } = await import("/src/net/realm.ts");
    const solo = await Realm.openSolo();
    if (!solo.solo) throw new Error("not a private world");
    await solo.backend.exec("select vm_add_item($1::uuid, $2, 1)", [char, def]);
    await solo.backend.exec("select vm_equip_def($1::uuid, $2)", [char, def]);
  }, [ch, id]);
  await V("refresh");
  await wait((id) => window.__veyr.state().items.some((s) => s.startsWith(id + ":")), id);
};

const legacy = async () => {
  await move("kingdom", 3134, 59);
  assert.match(await V("prompt"), /Single Player mining/);
  await move("kingdom", 3112.25, 47, -Math.PI / 2);
  assert.equal(await V("prompt"), "Gather Coal");
  const coalBefore = await count("mat_coal");
  await V("interact");
  await wait((expected) => window.__veyr.state().items.some((s) => s === `mat_coal:${expected}`), coalBefore + 1);
  console.log("ok   a realm without vm_mine preserves legacy coal gathering and offers the seam notice only as a fallback");
};

async function mine() {
  await move("kingdom", 3111, 58);
  assert.match(await V("prompt"), /Descend into Lanternvein/);
  await shot("01-quarry-entrance");
  await V("interact");
  await wait(() => window.__veyr.state().zone === "mine" && window.__veyr.state().mode === "play");
  await h.settle(24);
  await shot("02-lanternvein-gallery");
  console.log("ok   real quarry door loads the procedural mine");

  const standAt = async (id) => {
    const s = await seam(id);
    assert.ok(s, id);
    const side = Math.sign(s.x - 17004);
    const x = s.x - side * 2.3;
    await move("mine", x, s.z - 1.1, Math.atan2(s.x - x, 1.1));
    return s;
  };
  const copperId = "seam_mine_copper_0";
  const copper = await standAt(copperId);
  assert.match(await V("prompt"), /Equip tier 2 pick/);
  await V("interact");
  assert.equal((await seam(copperId)).left, copper.hits);
  await pick("wpn_stone_pick");
  await h.settle(5);
  await shot("03-copper-intact");
  await hit(copperId, 3);
  await shot("04-copper-first-cracks");
  await hit(copperId, 2);
  await hit(copperId, 1);
  await shot("05-copper-heavy-cracks");
  assert.equal(await count("mat_copper"), 0);
  await hit(copperId, 0);
  await shot("06-copper-drop");
  assert.equal(await count("mat_copper"), 3);
  assert.equal(await count("mat_stone"), 1);
  console.log("ok   a Stone Pick cracks copper in four hits; ore and stone pay only on break");

  const ironId = "seam_mine_iron_0";
  const iron = await standAt(ironId);
  assert.match(await V("prompt"), /Equip tier 4 pick/);
  await V("interact");
  assert.equal((await seam(ironId)).left, iron.hits);
  await pick("wpn_iron_pick");
  for (const left of [4, 3, 2, 1, 0]) await hit(ironId, left);
  const coalId = "seam_mine_coal_1";
  await standAt(coalId);
  for (const left of [2, 0]) await hit(coalId, left);
  await standAt("seam_mine_graveiron_0");
  assert.match(await V("prompt"), /Equip tier 7 pick/);
  await shot("07-deep-violet-lode");
  assert.equal(await count("mat_iron"), 3);
  assert.equal(await count("mat_coal"), 3);
  console.log("ok   iron and rare deep ore enforce their tiers, a stronger pick chips coal twice as fast");

  const batches = Object.entries(await V("breakdown")).filter(([key]) => key.includes("mining-rock"));
  assert.deepEqual(batches.map(([key, n]) => [key.split(":")[0], n]), [["instanced", 1]]);
  console.log("ok   mine rock faces occupy one instanced mesh (HEADLESS SwiftShader, not device performance)");

  await move("kingdom", 2984, 16, 0);
  await V("press", "bag");
  const recipe = page.locator(".vm-craft").filter({ has: page.getByText("Steel Ingot", { exact: true }) });
  await recipe.getByRole("button", { name: "Craft Steel Ingot" }).evaluate((b) => { if (b.disabled) throw new Error("smelting not available"); b.click(); });
  await wait(() => window.__veyr.state().items.some((s) => s === "mat_steel:1"));
  await recipe.evaluate((e) => e.scrollIntoView({ block: "center" }));
  await shot("08-smelt-at-holts");
  assert.equal(await count("mat_iron"), 1);
  assert.equal(await count("mat_coal"), 2);
  console.log("ok   Holt's existing blacksmith recipe makes steel from the ore and coal we mined");

  await V("press", "close");
  await move("mine", 17000, 4, 0);
  const freshId = "seam_mine_iron_1";
  await standAt(freshId);
  await hit(freshId, 4);
  await V("beat");
  await h.enter("Quarrier");
  await wait(() => window.__veyr.state().zone === "mine" && window.__veyr.mining().available);
  assert.equal((await seam(freshId)).left, 4);
  assert.equal(await count("mat_steel"), 1);
  console.log("ok   reopening the character restores mine position, chipped seam and steel");

  console.log("GP-mining: 6/6 (HEADLESS SwiftShader); screenshots: " + out);
}

try {
  if (legacyRealm) {
    const legacySchema = readFileSync(new URL("../server/schema.sql", import.meta.url), "utf8")
      + "\ndrop function vm_mine(uuid, text, uuid, uuid, text, uuid);\n";
    await page.route((u) => u.pathname === "/server/schema.sql" && u.searchParams.has("raw"), (route) =>
      route.fulfill({ contentType: "text/javascript", body: "export default " + JSON.stringify(legacySchema) + ";" }));
  }
  await h.enter("Quarrier");
  await V("renderMin", 3);
  await wait(() => document.querySelector(".vm-banner")?.textContent.includes("THE MARCH MARKS YOU"));
  await V("god", true);
  await V("setHour", 12);
  if (legacyRealm) {
    await pick("wpn_iron_pick");
    await legacy();
  } else {
    await wait(() => window.__veyr.mining().available);
    await mine();
  }
  assert.deepEqual(h.errors, [], "browser errors");
} finally {
  await h.browser.close();
}
