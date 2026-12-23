// Two players at one ore seam, each a real client on the local realm (PGlite and relay). HEADLESS.
//   npm run mp:build && node scripts/seam-two.mjs --out shots
// Seams are each player's own (schema.sql, vm_mine_state): this checks that both can work the same rock at once, that
// neither's hits, break, pay or fallen ore touch the other's, and that both find their rock as they left it on returning.
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { arg } from "./lib/harness.mjs";
import { launch, newPlayer, OX, sleep, startStack, until } from "./mp/driver.mjs";

const out = arg("out", "seam-shots"), id = "seam_mine_copper_0";
mkdirSync(out, { recursive: true });
const t0 = Date.now(), log = (...a) => console.log(`${Math.round((Date.now() - t0) / 1000)}s`, ...a);
const stack = await startStack(), browser = await launch();
const session = { browser, stack, players: [], renderEvery: 12, size: [720, 405] };
const seam = async (p) => (await p.V("mining")).nodes.find((n) => n.id === id);
const held = async (p) => (await p.character()).items.filter((i) => i.def === "mat_copper").reduce((n, i) => n + i.count, 0);
const saved = async (p) => (await p.rpc("vm_mine", { p_node: null, p_strike: null })).nodes.find((n) => n.id === id)?.left ?? null;
const notes = (p) => p.page.evaluate(() => { const c = localStorage.getItem("veyrmarch.char"); return ["wounds", "seams"].map((k) => localStorage.getItem(`veyrmarch.${k}.${c}`)); });
const ok = (what, got, want) => { assert.deepEqual(got, want, what); log("ok", what, JSON.stringify(got)); };
/** Beside the seam, a step to one side, looking at it. */
const stand = async (p, dz) => {
  await p.V("loadZone", "mine");
  await until(async () => (await p.V("teleport", 17004, 12, "mine"), (await p.state()).zone === "mine"));
  const s = await seam(p), side = Math.sign(s.x - 17004);
  assert.ok((await p.teleport("mine", s.x - OX.mine - side * 2.4, s.z + dz)).ok, p.name + " stands at the seam");
  await p.V("face", Math.atan2(side * 2.4, -dz), 0.24);
  await p.V("camDistance", 5);
  await p.frames(4);
};
const ready = async (p) => {
  await p.V("god", true);
  await stack.dev("give", { char: p.char, def: "wpn_stone_pick", n: 1, equip: true });
  await p.V("refresh");
  const r = await until(async () => (await p.V("mining")).available);
  assert.ok(r.ok, "mining is on for " + p.name);
};
const strike = async (p) => {
  const { left } = await seam(p);
  const can = await until(async () => (await p.state()).action === "none" && /^Mine /.test((await p.V("prompt")) ?? ""));
  assert.ok(can.ok, `${p.name} can strike: ${await p.V("prompt")}`);
  await p.V("beat");
  await p.V("interact");
  const hit = await until(async () => (await seam(p)).left < left, { every: 60 });
  assert.ok(hit.ok, `${p.name}'s blow landed: ${JSON.stringify(p.rpcFails.slice(-2))}`);
  return (await seam(p)).left;
};
const shots = (name, ps = session.players) => Promise.all(ps.map(async (p) => {
  await p.V("setHour", 10);
  await p.V("renderMin", 1);
  await p.frames(3);
  await p.page.screenshot({ path: join(out, `two-${name}-${p.name}.png`) });
  await p.V("renderMin", 12);
}));
let code = 0;
try {
  const a = await newPlayer(session, "Aldith"), b = await newPlayer(session, "Bertil", { code: a.code });
  log("both in one world", a.code);
  for (const p of [a, b]) await ready(p);
  await stand(a, -0.9);
  await stand(b, 0.9);
  for (const [p, q] of [[a, b], [b, a]]) assert.ok((await until(async () => (await p.online()).peers.some((r) => r.name === q.name && r.zone === "mine" && r.visible))).ok, `${p.name} sees ${q.name}`);
  log("ok each sees the other at the seam");
  ok("whole for both", [(await seam(a)).left, (await seam(b)).left], [4, 4]);

  ok("Aldith strikes", await strike(a), 3);
  await sleep(700);
  await shots("0-sounded");
  await sleep(3000);
  ok("Bertil's rock is untouched, on screen and in the realm", [(await seam(b)).left, await saved(a), await saved(b)], [4, 3, null]);
  ok("both strike at once", await Promise.all([strike(a), strike(b)]), [2, 3]);
  ok("and again", await Promise.all([strike(a), strike(b)]), [1, 2]);
  await sleep(2000);
  await shots("1-worked");

  const before = [await held(a), await held(b)];
  ok("Aldith breaks it", await strike(a), 0);
  await shots("2-break");
  await sleep(2500);
  await shots("3-swept");
  ok("only Aldith is paid", [await held(a) - before[0], await held(b) - before[1]], [3, 0]);
  ok("Bertil's is still half mined, on screen and in the realm", [(await seam(b)).left, await saved(b), await saved(a)], [2, 2, 0]);

  // both leave and come back: Bertil to a half-mined rock, Aldith to a spent one
  const kept = [await notes(a), await notes(b)];
  assert.ok(kept[0][0] && kept[0][1] && kept[1][0], "wounds and the break are noted " + JSON.stringify(kept));
  // and at the deep tip, Aldith has turned three tubs over and Bertil none
  await a.page.evaluate(() => { const k = `veyrmarch.tub.${localStorage.getItem("veyrmarch.char")}`, note = JSON.parse(localStorage.getItem(k)); localStorage.setItem(k, JSON.stringify({ ...note, heap: ["iron", "gold", "sapphire"] })); });
  for (const p of [a, b]) { await p.closeTab(); await p.reopen(); await ready(p); }
  await stand(a, -0.9);
  await stand(b, 0.9);
  ok("each finds the rock as it was left", [(await seam(a)).left, (await seam(b)).left], [0, 2]);
  await sleep(1500);
  await shots("4-returned");
  ok("the wounds and the break are where they were", [await notes(a), await notes(b)], kept);

  // the spoil tub is each player's own: Aldith's holds the rock she broke, Bertil's is empty, though both stand at the same rails
  const tub = (p) => p.page.evaluate(() => JSON.parse(localStorage.getItem(`veyrmarch.tub.${localStorage.getItem("veyrmarch.char")}`) ?? "null")?.loads ?? []);
  ok("each has their own spoil tub, kept across the reload", [await tub(a), await tub(b)], [["copper"], []]);
  for (const p of [a, b]) { const me = await p.V("state"); await p.V("face", Math.atan2(17000 - me.x, 9 - me.z), 0.3); }
  await shots("4b-tubs");
  for (const [p, dx] of [[a, 0], [b, 0.9]]) { await p.teleport("mine", -1.2 + dx, 67.5); await p.V("camDistance", 4); await p.V("face", 0, 0.3); }
  await sleep(2500);
  await shots("4c-heaps");
  await stand(a, -0.9);
  await stand(b, 0.9);

  // the same character with nothing noted, as on another device: the realm's hits still lay the ore out
  await b.page.evaluate(() => { for (const k of Object.keys(localStorage)) if (/^veyrmarch\.(wounds|seams|tub)\./.test(k)) localStorage.removeItem(k); });
  await b.closeTab(); await b.reopen(); await ready(b); await stand(b, 0.9);
  ok("still half mined with no notes", (await seam(b)).left, 2);
  await sleep(1500);
  await shots("5-no-notes", [b]);

  ok("Bertil finishes", [await strike(b), await strike(b)], [1, 0]);
  await sleep(1000);
  ok("and is paid", await held(b) - before[1], 3);
  ok("Aldith's stays spent, and pays no more", [(await seam(a)).left, await held(a) - before[0]], [0, 3]);
  for (const p of [a, b]) ok(`${p.name}: no errors, no refused mining`, [p.errors, p.rpcFails.filter((f) => f.fn === "vm_mine")], [[], []]);
  log("PASS");
} catch (e) {
  log("FAIL", String(e.stack).slice(0, 900));
  for (const p of session.players) { await p.page.screenshot({ path: join(out, `two-fail-${p.name}.png`) }).catch(() => {}); log(p.name, p.errors.slice(0, 4), p.rpcFails.slice(-4)); }
  code = 1;
}
await browser.close().catch(() => {});
stack.stop();
process.exit(code);
