// In-game proof of mining in a cave, on the dev server (its mining hook is not in the build): node scripts/caves-mining.mjs --out <folder>
// A soft ore comes out with a modest pick, a harder one refuses it, and the ore is still in the bag after a reload.
import { mkdirSync } from "node:fs";
import { arg, open } from "./lib/harness.mjs";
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
  const before = await left(soft.id);
  for (let i = 0; i < 20 && (await left(soft.id)) > 0; i++) { await V("interact"); await page.waitForTimeout(1500); }
  const got = await count(drop);
  check((await left(soft.id)) === 0 && got > 0, `the seam breaks (${before} → ${await left(soft.id)}) and gives ${got} ${drop}`);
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
