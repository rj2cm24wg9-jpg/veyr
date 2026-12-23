// Cookie's Blade and Pickaxe in the real game on the local realm: in the bag, in the hand, in first person, and the pick
// breaking iron. Needs scripts/thorn-maul/seam.mjs --write. Set up, not played: having won them.
//   npm run mp:build && node scripts/cookie-gifts/look.mjs <folder>     PHONE=1, QUALITY=low|medium|high, BEFORE=1 (seam left out)
import assert from "node:assert/strict";
import { clean, count, run } from "../warden-trail/rig.mjs";

const quality = process.env.QUALITY ?? "low";
await run(process.argv[2] ?? "/tmp/cookie", async ({ stack, p, has, shot }) => {
  const tapDom = (sel) => p.page.evaluate((q) => { const b = document.querySelector(q); b?.click(); return !!b; }, sel);
  const holding = (id) => async () => (await p.V("perspective")).weapon === id;
  await stack.dev("story", { char: p.char, done: ["q_bell", "q_wolves", "q_cookie"], xp: 1200 });
  await stack.dev("flag", { world: (await p.net()).world, flag: "cookie" }); // his fall unseals the iron
  await stack.dev("give", { char: p.char, def: "wpn_cookie_pick", n: 1 });
  await stack.dev("give", { char: p.char, def: "wpn_cookie_blade", n: 1, equip: true });
  await p.page.evaluate((q) => localStorage.setItem("veyrmarch.quality", q), quality);
  await p.page.reload();
  await p.enter();
  await p.V("god", true);
  await has("the blade is in hand")(holding("wpn_cookie_blade"));
  const sera = await p.V("npc", "sera"), to = Math.atan2(-3.4, -4.6) + 2.4; // clear of the trees, the sun behind the camera
  await p.teleport("over", sera.x + 3.4, sera.z + 4.6);
  await p.V("camDistance", 2.6);

  const views = async (n, name, id) => {
    if (process.env.BEFORE !== "1") await has(`${name} is drawn`)(async () => (await p.V("heavy", 9000)).some((m) => (quality === "low" ? name : name.replace("-", "_")) === m.name));
    await p.V("face", to, 0.06, to + Math.PI + 0.55);
    await shot(`${n}-${name}-front`);
    await tapDom(".vm-eye");
    await p.V("face", to, 0.02, to);
    await shot(`${n}-${name}-first-person`);
    await tapDom(".vm-eye");
  };
  await views(1, "cookie-blade");
  await p.V("press", "bag");
  await has("the pick is in the bag")(() => tapDom('.vm-item[aria-label*="Cookie\'s Pickaxe"]'));
  await p.page.waitForTimeout(500);
  await shot("2-bag", 11, 1);
  assert.ok(await tapDom('button[aria-label="Equip Cookie\'s Pickaxe"]'), "the bag offers to equip it");
  await has("the pick is in hand")(holding("wpn_cookie_pick"));
  await p.V("press", "close");
  await views(3, "cookie-pick");

  // "It breaks iron."
  const iron = (await p.V("nodes", "iron")).find((n) => n.left > 0), was = count(await p.character(), "mat_iron");
  assert.ok(iron, "there is iron to break");
  await p.teleport("over", iron.x + 1.5, iron.z + 1);
  await has("it breaks iron", 60000)(async () => { await p.V("aim", iron.x, iron.z); await p.V("interact"); await p.page.waitForTimeout(700); return count(await p.character(), "mat_iron") > was; });
  await p.V("aim", iron.x, iron.z);
  await p.V("interact");
  await shot("4-iron", 11, 1);
  assert.deepEqual(clean(p), [], "no browser errors");
});
