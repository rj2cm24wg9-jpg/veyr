// CHAR-WARRIOR-01: two clients on the local realm. Ada (the roster's first hero, Aldric) puts on the steel chest,
// silver longsword and kite shield; Bel's client must show her plate body and the modelled sword.
// node scripts/mp/remote-hero-view.mjs OUT_DIR   (after npm run mp:build)
import { mkdirSync } from "node:fs";
import { launch, startStack, newPlayer, sleep } from "./driver.mjs";
const out = process.argv[2] ?? "/tmp/remote-hero-view"; mkdirSync(out, { recursive: true });
let failed = 0;
const check = (ok, what) => { console.log((ok ? "ok   " : "FAIL ") + what); if (!ok) failed++; };
const stack = await startStack({ realmPort: 8797, webPort: 4184 });
const browser = await launch();
const session = { browser, stack, players: [], renderEvery: 1 };
try {
  const A = await newPlayer(session, "Ada");
  const B = await newPlayer(session, "Bel", { code: A.code });
  console.log("entered", A.entered?.ok ?? A.entered, B.entered?.ok ?? B.entered);
  await A.teleport("over", 0, -6); await B.teleport("over", 1.1, -2.4);
  for (const id of ["arm_steel_chest", "wpn_home_silver_sword", "arm_steel_kite"]) await A.V("wield", id);
  await A.V("beat"); await sleep(25000);
  const a = await A.state(), b = await B.state();
  console.log("A", a.x.toFixed(1), a.z.toFixed(1), "B", b.x.toFixed(1), b.z.toFixed(1));
  const yawTo = Math.atan2(a.x - b.x, a.z - b.z);
  await B.page.setViewportSize({ width: 1280, height: 720 });
  for (let i = 0; i < 30; i++) { const o = await B.V("online"); const g = o.peers.find((p) => p.name === "Ada")?.gear; if (g?.heldTextured && g?.heroBody) break; await sleep(2000); }
  const g = (await B.V("online")).peers.find((p) => p.name === "Ada")?.gear ?? {};
  console.log("Bel sees Ada:", JSON.stringify(g));
  check(g.weapon === "wpn_home_silver_sword" && g.heldTextured && g.heldShown, "Bel sees Ada's modelled silver longsword in her hand");
  check(/warrior_plate\.glb$/.test(g.bodyUrl ?? ""), `Bel sees Ada in Aldric's plate body (${g.bodyUrl})`);
  check(g.shield === 3, `Bel sees Ada's steel kite (shield code ${g.shield})`);
  const toB = Math.atan2(b.x - a.x, b.z - a.z);
  for (const [name, turn] of [["front", 0], ["side", Math.PI / 2], ["back", Math.PI]]) {
    await A.V("face", toB + turn, 0.1, toB + turn); await A.V("beat");
    await B.V("camDistance", 3.2); await B.V("face", yawTo, 0.12, yawTo);
    await sleep(7000); await B.frames(20);
    await B.page.screenshot({ path: `${out}/bel-sees-ada-${name}.png` });
  }

} finally { await browser.close(); await stack.stop?.(); }
process.exit(failed ? 1 : 0);
