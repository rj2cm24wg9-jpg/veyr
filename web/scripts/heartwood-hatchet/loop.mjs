// The last leg of the Warden's epilogue in the real game on the local realm: the grove, the Green Gate, the Kingsroad,
// Holt's smithy, the hatchet made in the crafting book, held, used on a tree, put on the back, and still there after a reload.
// Needs both seams (scripts/warden-trail/seam.mjs and scripts/thorn-maul/seam.mjs, --write) and the Cookie to Bram missions.
//   npm run mp:build && node scripts/heartwood-hatchet/loop.mjs <folder>     PHONE=1, QUALITY=low|medium|high, PORT_OFFSET=n
// FROM=smith starts at the forge: for pictures on the higher tiers, where a software renderer needs minutes for the grove's few seconds.
// BEFORE=1 films the same walk with the thorn-maul seam left out, so with the plain axe it was drawn as until now.
// Set up, not played: everything before the grove (warden-trail/epilogue.mjs plays that), the smith's iron and wood, and
// the walking (the player is put at each place). The hand, the words, the crafting and the chopping are the game's.
import assert from "node:assert/strict";
import { clean, count, log, run, until } from "../warden-trail/rig.mjs";

const HEARTWOOD = "mat_bram_heartwood", HATCHET = "wpn_heartwood_axe", quality = process.env.QUALITY ?? "low", smith = process.env.FROM === "smith";
await run(process.argv[2] ?? "/tmp/heartwood", async ({ stack, p, has, shot }) => {
  const W = 3000; // Harrenvale stands this far east; the driver takes places from a zone's own origin
  const tapDom = (sel) => p.page.evaluate((q) => { const b = document.querySelector(q); b?.click(); return !!b; }, sel);
  const holding = (id) => async () => (await p.V("perspective")).weapon === id;
  const hand = async () => Object.keys(await p.V("breakdown")).some((k) => /warden-marker/.test(k));
  const banner = () => p.page.evaluate(() => document.querySelector(".vm-banner")?.textContent ?? "");
  const look = async (x, z, side = 0, pitch = 0.05) => { const s = await p.state(), a = Math.atan2(x - s.x, z - s.z); await p.V("face", a + side, pitch, a); };
  const stage = () => p.page.evaluate((c) => localStorage.getItem("veyrmarch.wardenEpilogue." + c), p.char);

  const world = (await p.net()).world;
  await stack.dev("story", { char: p.char, done: ["q_bell", "q_wolves", "q_cookie", "q_gate", "q_chalk_hands", "q_warden_oath"], xp: 1200 });
  for (const flag of ["cookie", "gate", "bram"]) await stack.dev("flag", { world, flag });
  for (const [def, n] of [["wpn_bram_maul", 1], [HEARTWOOD, 1], ["mat_iron", 3], ["mat_wood", 4]]) await stack.dev("give", { char: p.char, def, n, equip: def === "wpn_bram_maul" });
  await p.page.evaluate(([c, q, s]) => { localStorage.setItem("veyrmarch.wardenEpilogue." + c, s); localStorage.setItem("veyrmarch.quality", q); }, [p.char, quality, smith ? "2" : "1"]);
  await p.page.reload();
  await p.enter();
  await p.V("god", true);
  await has("the maul is in hand")(holding("wpn_bram_maul"));

  if (!smith) {
    // the grove, seen again: its own words, then the heartwood's
    await p.teleport("over", 28.4, 111.2);
    await look(40, 114);
    await p.V("renderMin", 2);
    await has("the grove is quiet")(async () => /quiet again/.test(await banner()));
    await has("then the heartwood asks for a smith", 60000)(async () => /A smith could haft a hatchet from it/.test(await banner()));
    await shot("1-heartwood", 11, 1);

    // the way there
    await p.teleport("over", 62, 0);
    await look(106, 0, 0.12, -0.12);
    await has("the hand is over the Green Gate")(hand);
    await shot("2-green-gate");
    await p.teleport("over", 205, 3);
    await look(228, 3, 0.1);
    await has("then over the Kingsroad's end")(hand);
    await p.teleport("kingdom", -46, 2);
    await look(W - 16, 16, 0.1, 0);
    await has("then over the smithy's roof")(hand);
    await shot("3-holt");
  }

  // the smith's book, as a player uses it
  await p.teleport("kingdom", -14.8, 17.2);
  await p.V("press", "bag");
  await has("the crafting book opens")(() => p.page.evaluate(() => { const b = [...document.querySelectorAll(".vm-game-menu button")].find((x) => /^\s*Craft/.test(x.textContent)); b?.click(); return !!b; }));
  await has("the hatchet is in it")(() => p.page.evaluate(() => { const r = [...document.querySelectorAll("button")].find((x) => /Heartwood Hatchet/.test(x.textContent) && !/^Craft /.test(x.getAttribute("aria-label") ?? "")); r?.scrollIntoView({ block: "center" }); r?.click(); return !!r; }));
  await p.page.waitForTimeout(600);
  await shot("4-smiths-book", 11, 1);
  assert.ok(await tapDom(".vm-craft-go:not([disabled])"), "it can be made here");
  await has("the realm has made it")(async () => count(await p.character(), HATCHET) === 1);
  const made = await p.character();
  assert.equal(count(made, HEARTWOOD), 0, "of his heartwood, and only once");
  assert.deepEqual([count(made, "mat_iron"), count(made, "mat_wood")], [1, 2], "at the recipe's price");
  await p.V("renderMin", 2);
  await p.V("press", "close");
  await has("and says so")(async () => /Heartwood Hatchet/.test(await banner()));
  await p.page.screenshot({ path: `${process.argv[2] ?? "/tmp/heartwood"}/5-made.png` });
  assert.equal(await stage(), "3");

  // in hand, from the bag
  await p.V("press", "bag");
  await has("the bag")(() => p.page.evaluate(() => { const b = [...document.querySelectorAll(".vm-game-menu button")].find((x) => /^\s*Backpack/.test(x.textContent)); b?.click(); return !!b; }));
  await has("it is in the bag")(() => tapDom('.vm-item[aria-label*="Heartwood Hatchet"]'));
  await p.page.waitForTimeout(500);
  if (!(await holding(HATCHET)())) assert.ok(await tapDom('button[aria-label="Equip Heartwood Hatchet"]'), "the bag offers to equip it");
  await has("it is in hand")(holding(HATCHET));
  await p.page.waitForTimeout(600);
  await shot("6-in-bag", 11, 1);
  await p.V("press", "close");
  const sera = await p.V("npc", "sera"), at = [sera.x + 3.4, sera.z + 4.6];
  const to = Math.atan2(sera.x - at[0], sera.z - at[1]) + 2.4; // out of the trees, with the sun behind the camera
  await p.teleport("over", ...at);
  assert.ok(!(await hand()), "the hand has gone out");
  await p.V("camDistance", 2.6);
  await p.V("face", to, 0.06, to + Math.PI + 0.55);
  if (process.env.BEFORE !== "1") await has("it is drawn")(async () => (await p.V("heavy", 9000)).some((m) => (quality === "low" ? /^heartwood-hatchet$/ : /heartwood_hatchet/).test(m.name)));
  await shot("7-hand-front");
  await tapDom(".vm-eye");
  await p.V("face", to, 0.02, to);
  await shot("8-first-person");
  await tapDom(".vm-eye");

  // used on a tree, for the wood it was made to cut
  const wood = count(await p.character(), "mat_wood");
  const tree = (await p.V("nodes", "wood"))[0] ?? (await p.V("nodes", "tree"))[0];
  if (tree) {
    await p.teleport("over", tree.x + 1.5, tree.z);
    await has("the tree gives wood", 60000)(async () => { await p.V("aim", tree.x, tree.z); await p.V("interact"); await p.page.waitForTimeout(900); return count(await p.character(), "mat_wood") > wood; });
    await shot("9-chopping");
  } else log("no tree node by that name; chopping not shown");

  // and it is all still so after a reload
  await p.page.reload();
  await p.enter();
  await has("still in hand")(holding(HATCHET));
  assert.equal(await stage(), "3");
  assert.deepEqual(clean(p), [], "no browser errors");
});
