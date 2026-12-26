// In-game proof of mining in a cave, on the dev server (its mining hook is not in the build): node scripts/caves-mining.mjs --out <folder>
// The ore is solid till it is mined out and never bars the way; a soft ore comes out with a modest pick, a harder one refuses it, and the ore is still in the bag after a reload.
import { mkdirSync } from "node:fs";
import { arg, open } from "./lib/harness.mjs";
import { CAVE_BY_ID, caveLayout, ORE_ROCK, WALKER } from "../src/game/data/caves.ts";
import { ORES, SEAMS } from "../src/game/data/mining.ts";
import { toWorld } from "../src/game/data/zones.ts";

const out = arg("out", "scripts/mp/.build/caves");
mkdirSync(out, { recursive: true });
const h = await open({ url: arg("url", "http://127.0.0.1:5173/"), width: +arg("w", 800), height: +arg("h", 450), quality: "low" });
const { V, page } = h;
let bad = 0;
const check = (ok, what) => { if (!ok) bad++; console.log((ok ? "ok   " : "FAIL ") + what); };
const count = async (def) => (await V("state")).items.reduce((n, s) => s.startsWith(def + ":") ? n + Number(s.split(":")[1]) : n, 0);
const left = async (id) => (await V("mining")).nodes.find((n) => n.id === id)?.left;
/** Hands over a pick through the private realm, which checks what is really worn. */
const pick = async (id) => {
  await page.evaluate(async ([char, def]) => {
    const { Realm } = await import("/src/net/realm.ts");
    const solo = await Realm.openSolo();
    if (!solo.solo) throw new Error("not a private world");
    await solo.backend.exec("select vm_add_item($1::uuid, $2, 1)", [char, def]);
    await solo.backend.exec("select vm_equip_def($1::uuid, $2)", [char, def]);
  }, [(await V("net")).char, id]);
  await V("refresh");
  await page.waitForFunction((d) => window.__veyr.state().items.some((s) => s.startsWith(d + ":")), id, { timeout: 60000 });
};
/** Stands on open floor beside a seam, facing it, where the game offers to mine it. */
const stand = async (s) => {
  await V("loadZone", s.zone);
  const w = toWorld(s.zone, s.x, s.z);
  for (const r of [1.6, 2, 2.4]) for (let k = 0; k < 8; k++) {
    const a = (k * Math.PI) / 4, x = w.x + Math.sin(a) * r, z = w.z + Math.cos(a) * r;
    if ((await V("ground", x, z)).blocked) continue;
    await V("teleport", x, z, s.zone);
    await V("face", Math.atan2(w.x - x, w.z - z), 0.2);
    await V("soloPlace");
    await h.settle(3);
    const p = String(await V("prompt"));
    if (/^Mine |pick/i.test(p)) return p;
  }
  return "";
};
/** Holds W towards a point until there, or until `ms` is up; returns how near it got to it and to the seam. */
const walk = async (s, to, ms = 6000) => {
  const w = toWorld(s.zone, to.x, to.z), ore = toWorld(s.zone, s.x, s.z), end = Date.now() + ms;
  let near = Infinity, at;
  await page.keyboard.down("w");
  do {
    at = await V("state");
    near = Math.min(near, Math.hypot(at.x - ore.x, at.z - ore.z));
    await V("face", Math.atan2(w.x - at.x, w.z - at.z), 0.2);
    await page.waitForTimeout(60);
  } while (Date.now() < end && Math.hypot(at.x - w.x, at.z - w.z) > 0.5);
  await page.keyboard.up("w");
  return { short: Math.hypot(at.x - w.x, at.z - w.z), near };
};
try {
  await h.enter("Delver");
  await V("god", true);
  const soft = SEAMS.find((s) => s.zone === "cave_fernhollow" && s.ore === "copper");
  const hard = SEAMS.find((s) => s.zone === "cave_heart" && s.ore === "veyrheart");
  const bare = await stand(soft);
  check(/pick/i.test(bare), `with bare hands the seam asks for a pick ("${bare}")`);
  await pick("wpn_stone_pick");
  await h.settle(4);
  const drop = ORES[soft.ore].drop ?? "mat_copper";
  const ready = await stand(soft);
  check(ready.startsWith("Mine "), `with a stone pick it can be mined ("${ready}")`);
  await page.screenshot({ path: `${out}/mining-seam.png` });
  const home = caveLayout(CAVE_BY_ID[soft.zone]).roomAt(soft.x, soft.z);
  const into = await walk(soft, soft, 3000);
  check(into.near > ORE_ROCK + WALKER - 0.05, `walking at the ore stops at its face (${into.near.toFixed(2)} m from its middle)`);
  await page.screenshot({ path: `${out}/mining-face.png` });
  check(String(await V("prompt")).startsWith("Mine "), "and it can be mined from there");
  const away = await walk(soft, home);
  check(away.short < 0.6, "and you can walk straight back to the middle of the room");
  await stand(soft);
  const before = await left(soft.id);
  for (let i = 0; i < 20 && (await left(soft.id)) > 0; i++) { await V("interact"); await page.waitForTimeout(1500); }
  const got = await count(drop);
  check((await left(soft.id)) === 0 && got > 0, `the seam breaks (${before} → ${await left(soft.id)}) and gives ${got} ${drop}`);
  const over = await walk(soft, soft, 4000);
  check(over.near < 0.8, `mined out, you can walk over what is left (${over.near.toFixed(2)} m)`);
  await page.screenshot({ path: `${out}/mining-rubble.png` });
  // the way in to Rimefall, where a boulder once stood in the tunnel
  const silver = SEAMS.find((s) => s.zone === "cave_rimefall" && s.ore === "silver");
  await V("loadZone", silver.zone);
  const mouth = toWorld(silver.zone, 0, 8), hall = caveLayout(CAVE_BY_ID[silver.zone]);
  await V("teleport", mouth.x, mouth.z, silver.zone);
  let through = 0;
  for (const [x, z] of hall.tunnels[1].pts.slice(1)) through = (await walk(silver, { x, z }, 12000)).short;
  check(through < 0.6, `Rimefall's first tunnel is clear from end to end`);
  await page.screenshot({ path: `${out}/mining-tunnel.png` });
  const no = await stand(hard);
  const full = await left(hard.id);
  await V("interact");
  await page.waitForTimeout(1500);
  check(/pick/i.test(no) && !no.startsWith("Mine ") && (await left(hard.id)) === full, `${hard.ore} refuses the same pick ("${no}")`);
  await h.enter("Delver");
  check((await count(drop)) === got, `after a reload the bag still holds ${await count(drop)} ${drop}`);
  check(!h.errors.length, `no page errors (${h.errors.slice(0, 2).join("; ")})`);
} finally { await h.browser.close(); }
process.exit(bad ? 1 : 0);
