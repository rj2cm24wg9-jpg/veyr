// Two players: while one works, the other sees a small tag above them naming the job (chopping, gathering, mining), which
// thins with distance like the ring under them and is gone soon after they stop. Real jobs at real nodes; temporary local realm.
//   npm run mp:build && node scripts/remote-activity-mp-check.mjs [--shots <folder>] [--port 8787]
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { launch, newPlayer, startStack, until } from "./mp/driver.mjs";
import { arg } from "./lib/harness.mjs";

const shots = arg("shots", "");
if (shots) mkdirSync(shots, { recursive: true });
const port = Number(arg("port", "8787"));
const fails = [];
const check = (ok, what, more) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}  ${JSON.stringify(more ?? "")}`);
  if (!ok) fails.push(what);
};
const stack = await startStack({ realmPort: port, webPort: port - 4613 });
stack.url += (stack.url.includes("?") ? "&" : "?") + "bench=1";
const browser = await launch();
const session = { stack, browser, players: [], size: [844, 390], renderEvery: 12 };

try {
  const b = await newPlayer(session, "Rowan");
  await b.V("god", true);
  const give = async (def) => { await stack.dev("give", { char: b.char, def, n: 1, equip: true }); await b.V("refresh"); };
  const a = await newPlayer(session, "Fen", { code: b.code });
  await a.V("god", true);
  await a.page.keyboard.press("v");
  const tag = () => a.page.evaluate(() => {
    const e = document.querySelector(".vm-doing");
    if (!e) return null;
    const seen = e.style.display !== "none" && e.parentElement.style.display !== "none";
    return { seen, text: e.textContent, opacity: Number(e.style.opacity || 1), height: Math.round(e.getBoundingClientRect().height) };
  });
  const look = async (from) => {
    const to = Math.atan2(-from[0], -from[1]);
    await a.V("face", to, 0.16, to);
    await a.V("renderMin", 1);
    await a.frames(5);
    await a.V("renderMin", 12);
  };
  /** Rowan keeps at the job until Fen's page shows a tag; what it said, and a picture of it */
  const work = async (what, want, prompt, name) => {
    const ready = await until(async () => prompt.test(String(await b.V("prompt"))), { timeout: 20000, every: 150 });
    if (!ready.ok) return check(false, what + " (no prompt)", await b.V("prompt"));
    let got, going = true;
    const press = (async () => { while (going) { await b.V("interact"); await a.page.waitForTimeout(500); } })();
    const r = await until(async () => { got = await tag(); return !!got?.seen && got.text === want; }, { timeout: 15000, every: 150 });
    if (r.ok && shots) {
      await a.V("renderMin", 1);
      await a.frames(3);
      await a.page.screenshot({ path: join(shots, `${name}.png`) });
      await a.V("renderMin", 12);
    }
    going = false;
    await press;
    check(r.ok && got.opacity > 0.9 && got.height > 10, what, got);
    const gone = await until(async () => { got = await tag(); return !got?.seen; }, { timeout: 15000, every: 200 });
    check(gone.ok, "and the tag goes when they stop", got);
  };

  await a.V("setHour", 12);
  const node = async (kind, id) => (await b.V("nodes", kind)).find((n) => !id || n.id === id);
  const stand = async (n, side) => {
    await a.teleport("over", n.x + side[0], n.z + side[1]);
    await b.teleport("over", n.x - 1.5, n.z);
    await b.V("face", Math.PI / 2, 0.1, Math.PI / 2);
    await look([side[0] + 1.5, side[1]]);
  };
  const tree = await node("wood", "wood_1");
  await stand(tree, [-1.6, 3.4]);
  check(!(await tag())?.seen, "no tag on someone standing idle", await tag());
  await work("felling a tree reads Chopping", "Chopping", /^Chop/, "1-chopping");
  // the same work seen from further off
  await a.teleport("over", tree.x - 1.5, tree.z + 29);
  await look([0, 29]);
  let far;
  let going = true;
  const press = (async () => { while (going) { await b.V("interact"); await a.page.waitForTimeout(500); } })();
  await until(async () => { far = await tag(); return !!far?.seen && far.opacity < 0.9; }, { timeout: 12000, every: 150 });
  going = false;
  await press;
  check(!!far?.seen && far.opacity > 0.05 && far.opacity < 0.8, "far off it has thinned with the ring", far);

  const flint = (await node("flint")) ?? (await node("fibre"));
  await stand(flint, [-1.6, 3.4]);
  await work("picking by hand reads Gathering", "Gathering", /^(Gather|Pick)/, "2-gathering");

  await give("wpn_iron_pick");
  await b.V("loadZone", "mine");
  await b.teleport("mine", 4, 4);
  let seams = [];
  await until(async () => (seams = (await b.V("mining")).nodes ?? []).length > 0, { timeout: 20000, every: 300 });
  const seam = seams.find((n) => n.ore === "copper" && n.left > 0) ?? seams[0];
  await a.V("loadZone", "mine");
  await b.teleport("mine", seam.x - 17000 - 2.3, seam.z - 1.1);
  const yaw = Math.atan2(2.3, 1.1);
  await b.V("face", yaw, 0.1, yaw);
  await a.teleport("mine", seam.x - 17000 - 4.6, seam.z - 2.3);
  await look([-2.3, -1.2]);
  await work("striking a seam reads Mining", "Mining", /Mine|Split|Strike/i, "3-mining");
  const errors = [...a.errors, ...b.errors];
  check(!errors.length, "no page errors", errors.slice(0, 3));
} catch (e) {
  check(false, "exception", String(e?.stack ?? e));
} finally {
  await browser.close();
  stack.stop();
}
console.log(fails.length ? `\n${fails.length} FAILED` : "\nALL OK");
process.exit(fails.length ? 1 : 0);
