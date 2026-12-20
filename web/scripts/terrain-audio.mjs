// Run against a local Vite dev server so the harness can equip picks in the browser's private save.
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { arg, open, OX } from "./lib/harness.mjs";

const url = arg("url", "http://127.0.0.1:5173/");
assert.ok(["localhost", "127.0.0.1"].includes(new URL(url).hostname));
const out = arg("out", "terrain-audio-out");
mkdirSync(out, { recursive: true });
const h = await open({ url, width: 720, height: 405, quality: "low", storage: { "veyrmarch.muted": "0" } });
const { V, page } = h;
const wait = (fn, arg = null) => page.waitForFunction(fn, arg, { timeout: 180000, polling: 200 });
const requests = [];
page.on("request", (r) => {
  const path = new URL(r.url()).pathname;
  if (path.startsWith("/audio/amb/terrain_")) requests.push(path);
});
const move = async (x, z, yaw = 0) => {
  await V("teleport", x, z, "mine");
  await V("face", yaw, 0.29);
  assert.ok(await V("soloPlace"));
  await h.settle(9);
};
const pick = async (id) => {
  const char = (await V("net")).char;
  await page.evaluate(async ([char, id]) => {
    const { Realm } = await import("/src/net/realm.ts");
    const solo = await Realm.openSolo();
    if (!solo.solo) throw new Error("not a private world");
    await solo.backend.exec("select vm_add_item($1::uuid, $2, 1)", [char, id]);
    await solo.backend.exec("select vm_equip_def($1::uuid, $2)", [char, id]);
  }, [char, id]);
  await V("refresh");
  await wait((id) => window.__veyr.state().items.some((s) => s.startsWith(id + ":")), id);
};
const hit = async (id, left, cue, event = "impact") => {
  await wait(() => window.__veyr.state().action === "none" && window.__veyr.prompt().startsWith("Mine "));
  const node = (await V("mining")).nodes.find((n) => n.id === id);
  assert.ok(node);
  const prompt = await V("prompt");
  assert.ok(prompt.toLowerCase().startsWith(`mine ${node.ore}`), `${id}: ${prompt}`);
  const { count } = await V("terrainAudio");
  await V("interact");
  try {
    await wait(([id, left, count]) => window.__veyr.terrainAudio().count > count
      && window.__veyr.mining().nodes.some((n) => n.id === id && n.left === left), [id, left, count]);
  } catch (error) {
    console.error(JSON.stringify({ prompt, expected: left, node: (await V("mining")).nodes.find((n) => n.id === id), audio: await V("terrainAudio"), state: await V("state"), errors: h.errors }));
    throw error;
  }
  const audio = (await V("terrainAudio")).last;
  assert.equal(audio.event, event);
  assert.equal(audio.cue, cue);
  assert.equal(audio.recorded, true);
  console.log(id, left, JSON.stringify(audio));
  return audio;
};
const standAt = async (id) => {
  const s = (await V("mining")).nodes.find((s) => s.id === id);
  assert.ok(s, id);
  const x = s.x - Math.sign(s.x - OX.mine - 4) * 2.3;
  await move(x, s.z - 1.1, Math.atan2(s.x - x, 1.1));
};

try {
  await h.enter("Quarrier");
  await V("renderMin", 3);
  await wait(() => window.__veyr.mining().available);
  assert.deepEqual(requests, [], "no cave audio requested outside the mine");
  assert.ok(await V("loadZone", "mine"));
  await move(OX.mine, 10);
  await wait(() => window.__veyr.terrainAudio().dripsReady);
  const shallow = await V("terrainAudio");
  assert.equal(shallow.cave.deep, 0);
  assert.equal(shallow.deepReady, false);
  console.log("mine mouth", JSON.stringify(shallow));

  const copper = "seam_mine_copper_0";
  await standAt(copper);
  await pick("wpn_stone_pick");
  await h.settle(5);
  const light = await hit(copper, 3, "terrain_ore");
  await pick("wpn_iron_pick");
  const heavy = await hit(copper, 1, "terrain_ore");
  assert.ok(heavy.rate < light.rate);
  await hit(copper, 0, "terrain_rubble", "rubble");
  await page.screenshot({ path: join(out, "terrain-copper-rubble.png") });

  const stone = (await V("mining")).nodes.find((n) => n.id.startsWith("seam_mine_stone_"));
  assert.ok(stone);
  await standAt(stone.id);
  await hit(stone.id, stone.hits - 2, "terrain_stone");
  await move(OX.mine + 5, 80);
  await wait(() => {
    const a = window.__veyr.terrainAudio();
    return a.deepReady && a.cave.deep > 0.4 && a.last?.event === "collapse";
  });
  const deep = await V("terrainAudio");
  assert.equal(deep.last.recorded, true);
  assert.ok(deep.last.rate < 1);
  console.log("deep roof", JSON.stringify(deep));
  await page.screenshot({ path: join(out, "terrain-deep-collapse.png") });
  console.log("cave requests", requests.join(", "));
  assert.deepEqual(h.errors, []);
  console.log("ok   no page or console errors");
} finally {
  await h.browser.close();
}
