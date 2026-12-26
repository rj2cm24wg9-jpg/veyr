// CP-05, Maren's Name, played on the local realm by a real client: Holt offers it once the Black Keep is done, the
// objective leads to Maren Holt's grave behind Caldus's camp, two skeletons of her row are laid to rest, and Holt is told.
// The character starts with Chapter I done (the local server's /dev/story helper); talking, fighting and steps are the game's own.
//   npm run mp:build && node scripts/marens-name-flow.mjs [--shots dir] [--size 844x390]
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { launch, newPlayer, startStack, until as untilRaw } from "./mp/driver.mjs";
import { ZONES } from "../src/game/data/zones.ts";
import { QUESTS } from "../src/game/data/quests.ts";

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const shots = arg("shots", "");
const size = arg("size", "844x390").split("x").map(Number);
if (shots) mkdirSync(shots, { recursive: true });
const log = (...a) => console.error("MAREN", ...a);
const until = async (fn, o) => { const r = await untilRaw(fn, o); return r.ok ? r.value : false; };
const quest = QUESTS.find((q) => q.id === "q_marens_name");
const CH2 = new Set(["q_wasteland", "q_last_rites", ...QUESTS.filter((q) => q.chapter === 2).map((q) => q.id)]);
const stack = await startStack();
const browser = await launch();
let failed = false;
try {
  const session = { browser, stack, players: [], renderEvery: 30, size };
  const p = await newPlayer(session, "Wellwisher");
  const obj = () => p.V("objective");
  const shot = async (name) => { if (shots) { await p.frames(30); await p.page.screenshot({ path: `${shots}/${name}-${size.join("x")}.png` }); } };
  const talkThrough = async (name) => {
    let first = true;
    await until(async () => {
      if ((await p.state()).mode !== "talk") return true;
      if (first) { first = false; await shot(name); }
      await p.V("press", "talk");
      return false;
    }, { timeout: 30000, every: 150 });
  };
  const atHolt = async () => {
    // Holt is built with Harrenvale: go to his smithy (kingdom_npcs.ts) first, then stand by him wherever his work has him
    await p.teleport("kingdom", -16.38 + 1.5, 15.99);
    const holt = await until(() => p.V("npc", "holt"), { timeout: 30000, every: 300 });
    assert.ok(holt, "Holt is in Harrenvale");
    // his forge is the nearer thing to use from most sides: stand by him on each side in turn, facing him, until it is Holt who answers
    let opened = false;
    for (const [dx, dz] of [[1.1, 0], [-1.1, 0], [0, 1.1], [0, -1.1]]) {
      if ((await p.state()).mode === "bag") await p.V("press", "bag");
      await p.teleport("kingdom", holt.x - ZONES.kingdom.ox + dx, holt.z + dz);
      // Holt works under the smithy roof: bring the camera in under it, or it looks down through the thatch
      await p.V("face", Math.atan2(-dx, -dz), 0.12);
      await p.V("camDistance", 2.2);
      opened = await until(async () => {
        // his forge station may have answered instead: close it (the bag toggles) and face him again
        const m = (await p.state()).mode;
        if (m === "bag") await p.V("press", "bag");
        else if (m !== "play" && m !== "talk") await p.clearModals();
        await p.V("face", Math.atan2(-dx, -dz), 0.12);
        await p.V("interact");
        return (await p.state()).mode === "talk";
      }, { timeout: 8000, every: 400 });
      if (opened) break;
    }
    if (!opened) log("no talk:", JSON.stringify({ holt, prompt: await p.V("prompt"), mode: (await p.state()).mode }));
    assert.ok(opened, "Holt talks");
  };

  // a veteran with the Black Keep done and nothing else of Chapter II
  await stack.dev("story", { char: p.char, done: QUESTS.filter((q) => !CH2.has(q.id)).map((q) => q.id), xp: 200000 });
  await p.V("refresh");
  const xp0 = (await p.character()).xp;
  await atHolt();
  await talkThrough("offer");
  assert.ok(await until(async () => !!(await p.character()).quests[quest.id], { timeout: 15000, every: 300 }), "Maren's Name taken from Holt");
  log("taken from Holt");
  await p.V("camDistance", null);

  // the grave: followed from the Journal, the objective marks it
  await p.page.click('[aria-label="Journal"]');
  const btn = p.page.locator(".vm-quest", { hasText: "Maren's Name" }).locator(".vm-quest-follow");
  await btn.waitFor({ timeout: 20000 });
  if ((await btn.textContent()) === "Follow") await btn.click();
  assert.equal(await btn.textContent(), "Following", "the Journal follows Maren's Name");
  await shot("journal");
  await p.page.click('[aria-label="Close"]');
  // from Harrenvale the marker leads toward the Wasteland; down at Caldus's camp it stands on the stone
  const away = await until(async () => { const v = await obj(); return /Find Maren Holt's grave/.test(v.text) && v.at ? v : false; }, { timeout: 30000, every: 300 });
  assert.ok(away, `the followed quest leads on from Harrenvale (it reads "${(await obj()).text}")`);
  await p.teleport("waste", -26, -96);
  const onStone = (v) => v.at && Math.hypot(v.at.x - ZONES.waste.ox - quest.steps[0].x, v.at.z - quest.steps[0].z) < 1;
  const grave = await until(async () => { const v = await obj(); return /Find Maren Holt's grave/.test(v.text) && onStone(v) ? v : false; }, { timeout: 30000, every: 300 });
  assert.ok(grave, `the objective marks the grave (it reads "${(await obj()).text}")`);
  const gx = grave.at.x - ZONES.waste.ox, gz = grave.at.z;
  assert.ok(Math.hypot(gx - quest.steps[0].x, gz - quest.steps[0].z) < 1, `the marker is on the stone (${gx.toFixed(1)}, ${gz.toFixed(1)})`);
  // beside the stone, turned to it, so the picture shows what the player finds
  await p.teleport("waste", gx + 1.7, gz);
  await p.V("face", Math.PI, 0.1, -Math.PI / 2);
  await p.V("camDistance", 5);
  const stone = (await p.V("graves")).find((g) => g.id === "g_waste_maren");
  assert.ok(stone?.at && stone.shown, "there is a headstone to find at Maren Holt's grave, in a shared world too");
  await shot("grave");
  await p.V("camDistance", null);
  const next = await until(async () => { const v = await obj(); return /Lay the dead in her row/.test(v.text) ? v : false; }, { timeout: 30000, every: 300 });
  assert.ok(next, `standing at the grave passes the step (objective "${(await obj()).text}")`);
  log("at the grave");

  // her row: two skeletons, each where the objective marks one
  for (let i = 1; i <= 2; i++) {
    const o = await until(async () => { const v = await obj(); return /Lay the dead in her row/.test(v.text) && v.at ? v : false; }, { timeout: 60000, every: 500 });
    assert.ok(o, `skeleton ${i} is marked`);
    await p.teleport("waste", o.at.x - ZONES.waste.ox + 1.5, o.at.z);
    assert.ok(await until(async () => { const h = await p.V("hitMob", "skeleton", 400); return h && !h.alive; }, { timeout: 30000, every: 300 }), `skeleton ${i} felled`);
    assert.ok(await until(async () => { const v = await obj(); return new RegExp(`${i}/2`).test(v.sub) || !/Lay the dead/.test(v.text); }, { timeout: 30000, every: 300 }), `skeleton ${i} counted`);
  }
  const tell = await until(async () => { const v = await obj(); return /Tell Holt where his sister lies/.test(v.text) ? v : false; }, { timeout: 30000, every: 300 });
  assert.ok(tell, `then Holt is who to tell (objective "${(await obj()).text}")`);
  log("row at rest");

  // back to Holt: the quest is done and paid once
  await atHolt();
  await talkThrough("thanks");
  assert.ok(await until(async () => (await p.character()).quests[quest.id]?.done, { timeout: 20000, every: 300 }), "Maren's Name done");
  const c = await p.character();
  const iron = c.items.filter((i) => i.def === "mat_grave_iron").reduce((a, i) => a + (i.count ?? i.n ?? 1), 0);
  assert.ok(c.xp - xp0 >= quest.rewards.xp, `paid the quest's experience (+${c.xp - xp0}, quest gives ${quest.rewards.xp} plus the skeletons)`);
  assert.equal(iron, 2, "two grave iron in the bag");
  const errors = p.errors.filter((e) => !/favicon|Failed to load resource/.test(e));
  assert.deepEqual(errors, [], "no page errors");
  log("PASS: offered, grave found, row laid to rest, Holt told, paid");
} catch (e) {
  failed = true;
  console.error("MAREN FAIL", e.message);
} finally {
  await browser.close().catch(() => {});
  await stack.stop();
}
process.exit(failed ? 1 : 0);
