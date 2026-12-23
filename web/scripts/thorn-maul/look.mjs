// Bram's Thorn Maul in the real game on the local realm: the bag, the hand, the back, first person and Bram's grip.
// Needs seam.mjs --write first (without it this pictures the plain mace, for the comparison: BEFORE=1 skips the checks).
//   npm run mp:build && node scripts/thorn-maul/look.mjs <screenshot folder>     PHONE=1, QUALITY=low|medium|high, PORT_OFFSET=n
import assert from "node:assert/strict";
import { join } from "node:path";
import { newPlayer } from "../mp/driver.mjs";
import { clean, helpers, log, run, until } from "../warden-trail/rig.mjs";

const MAUL = "wpn_bram_maul", quality = process.env.QUALITY ?? "medium", before = !!process.env.BEFORE;
const NAME = quality === "low" ? /^thorn-maul$/ : /^thorn-maul-full$|^thorn_maul/;
const out = process.argv[2] ?? "/tmp/thorn-maul";
await run(out, async ({ stack, session, p, has, shot }) => {
  const tier = async (who) => {
    await who.page.evaluate((q) => localStorage.setItem("veyrmarch.quality", q), quality);
    await who.page.reload();
    await who.enter();
    await who.V("god", true);
  };
  // Bram holds one too, a zone away or not, so the player's own is the second
  const mauls = async (who) => (await who.V("heavy", 9000)).filter((m) => NAME.test(m.name));
  const seen = async (what) => {
    if (before) return;
    let h;
    await has(what, 30000)(async () => (h = await mauls(p)).length === 2);
    log(what, h[0].tris, "triangles each,", h.length, "in the world");
  };
  const tapDom = (sel) => p.page.evaluate((q) => { const b = document.querySelector(q); b?.click(); return !!b; }, sel);
  const holding = (id) => async () => (await p.V("perspective")).weapon === id;

  await stack.dev("story", { char: p.char, done: ["q_bell", "q_wolves", "q_cookie", "q_chalk_hands"], at: { q_warden_oath: 0 }, xp: 1200 });
  await stack.dev("give", { char: p.char, def: "wpn_iron_sword", n: 1 });
  await stack.dev("give", { char: p.char, def: MAUL, n: 1, equip: true });
  await tier(p);
  await has("the maul is in hand")(holding(MAUL));

  // the bag, and the hotbar under it
  await p.V("press", "bag");
  await has("the maul is in the bag")(() => tapDom('.vm-item[aria-label*="Thorn Maul"]'));
  await p.page.waitForTimeout(600);
  await shot("1-bag");
  await p.V("press", "close");
  await has("the bag closes")(async () => (await p.state()).mode === "play");

  // in the hand on the grove path, close, from the front
  await p.teleport("over", 22.4, 109.9);
  await p.V("camDistance", 2.6);
  await p.V("face", -Math.PI / 2 - 0.55, 0.06, Math.PI / 2);
  await seen("the maul is drawn in the hand");
  await shot("2-hand-front");

  // first person
  await tapDom(".vm-eye");
  await has("first person")(async () => (await p.V("perspective")).atEye);
  await p.V("face", Math.PI / 2, 0.02, Math.PI / 2);
  await shot("4-first-person");
  await tapDom(".vm-eye");
  await has("third person")(async () => !(await p.V("perspective")).atEye);

  // by the village gate, out of the wolves' way, from behind as it is mostly seen
  const gate = await p.V("npc", "sera");
  const [gx, gz] = [gate.x + 3.4, gate.z + 4.6], to = Math.atan2(gate.x - gx, gate.z - gz) + 2.4; // with the sun behind the camera
  await p.teleport("over", gx, gz);
  await p.V("face", to + 0.5, 0.06, to);
  await shot("3-hand-behind");

  // a friend's screen
  const late = await newPlayer({ ...session, renderEvery: 30 }, "Late", { code: (await p.net()).code });
  await tier(late);
  await p.V("face", to + Math.PI, 0.1, to + Math.PI);
  // two and a half metres in front of them, the sun behind, through the friend's own eyes
  await late.teleport("over", gx - 2.5 * Math.sin(to), gz - 2.5 * Math.cos(to));
  await late.page.evaluate(() => document.querySelector(".vm-eye")?.click());
  await late.V("face", to, 0.05, to);
  await has("the friend sees them", 40000)(async () => (await late.V("online")).peers.some((x) => x.visible));
  // KNOWN GAP, not this work's: remote players' hands are empty whatever they hold, because makeMeshyPlayer (models.ts)
  // looks for "mixamorig:RightHand" and three's loader drops the colon. Reported here, not checked. See THORN-MAUL.md.
  await late.page.waitForTimeout(3000);
  log("mauls in the friend's world (1 is Bram's own, 2 would be the player's as well):", (await mauls(late)).length);
  await helpers(late, out, {}).shot("5-friend");
  assert.deepEqual(clean(late), [], "no errors for the friend");
  await late.ctx.close();

  // put away: the sword in hand, the maul on the back
  await has("the sword is drawn")(async () => {
    if (await holding("wpn_iron_sword")()) return true;
    await tapDom('.vm-hotbar button[aria-label*="Iron Sword"]');
    return false;
  });
  await p.V("face", to + 0.35, 0.06, to);
  await seen("the maul is on the back");
  await shot("6-back");

  // and Bram, who carried it first
  await p.V("camDistance", 3);
  await p.teleport("over", 37, 109);
  await has("Bram wakes", 40000)(async () => { const b = await p.V("bossState", "bram"); return b && !["dormant", "intro"].includes(b.st); });
  const b = await p.V("bossState", "bram");
  await p.teleport("over", b.x - 3.5, b.z + 2); // clear of his tree
  await p.V("aim", b.x, b.z);
  await tapDom(".vm-eye");
  await shot("7-bram", 11, 2);
  assert.deepEqual(clean(p), [], "no browser errors");
});
