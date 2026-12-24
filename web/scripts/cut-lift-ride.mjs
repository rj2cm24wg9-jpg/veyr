// The lift in the Smugglers' Cut, both ways, for a character who has once stood clear of it: it comes down to you, carries you, and lets you off with the lamps lit behind. On a production build:
// node --experimental-strip-types scripts/cut-lift-ride.mjs --url http://127.0.0.1:4173/ --out <folder>   (phone, touch, Low, damage on; --desktop 1 for 1280 x 720; --first 1 to earn it: from the first sight of the landing, through the knock, straight into the cage; --tins 1 for somebody who has ridden before: only the chain at the mouth and what comes up; --landing 1 for the knock at the far landing alone, the tins already sent; --rides 1 for the lift down and up again, the same)
import { mkdirSync, writeFileSync } from "node:fs";
import { arg, open } from "./lib/harness.mjs";
import { caveWalker } from "./lib/caveWalk.mjs";
import { CAVE_BY_ID } from "../src/game/data/caves.ts";
import { CUT_LIFT, CUT_TALLY, cutWayPoint } from "../src/game/data/caveSketch.ts";
import { CUT_LAST, CUT_RAIL } from "../src/game/world/cut-lamps.ts";
import { ENDS } from "../src/game/world/cut-ride.ts";

const out = arg("out", "scripts/mp/.build/cut-lift-ride"), desktop = arg("desktop", "") === "1", first = arg("first", "") === "1", landing = arg("landing", "") === "1", rides = arg("rides", "") === "1", errand = landing || arg("tins", "") === "1";
mkdirSync(out, { recursive: true });
const t0 = Date.now(), c = CAVE_BY_ID.cave_smugglers;
const h = await open({ url: arg("url", "http://127.0.0.1:4173/"), width: desktop ? 1280 : 844, height: desktop ? 720 : 390, quality: "low", touch: !desktop, query: "?bench=1&seed=7&tier=low" });
const { V, page } = h;
let bad = 0;
const check = (ok, what) => { if (!ok) bad++; console.log(`${String(Math.round((Date.now() - t0) / 1000)).padStart(4)}s ${ok ? "ok  " : "FAIL"} ${what}`); };
const shot = (n) => page.screenshot({ path: `${out}/${n}.png` });
const { X, SWORD, state, local, fights, awake, walk, resume } = caveWalker(h, c.id, shot);
const says = (t, timeout = 30_000) => page.waitForFunction((t) => document.body.innerText.toLowerCase().includes(t), t.toLowerCase(), { timeout }).then(() => true, () => false);
const look = async (x, z) => { const [a, b] = await local(); await V("face", Math.atan2(x - a, z - b), 0.05); };
let calls = 0, tris = 0, shadow = 0;
const count = async () => { const p = (await V("benchFrame")).passes; calls = Math.max(calls, p.main.calls); tris = Math.max(tris, p.main.tris); shadow = Math.max(shadow, p.shadow.tris); };
/** Gets in at one end and out at the other, holding a key down all the way. */
// every frame as it is drawn, kept small: the dark halfway is shorter than a screenshot takes
const watch = () => page.evaluate(() => {
  const own = window.requestAnimationFrame.bind(window), c = document.createElement("canvas"), g = c.getContext("2d", { willReadFrequently: true });
  c.width = 480;
  window.__frames = null;
  window.requestAnimationFrame = (f) => own((t) => {
    f(t);
    const from = [...document.querySelectorAll("canvas")].sort((a, b) => b.width * b.height - a.width * a.height)[0], kept = window.__frames;
    if (!kept || !from || kept.t === t) return;
    kept.t = t;
    c.height = Math.round(480 * from.height / from.width);
    g.drawImage(from, 0, 0, c.width, c.height);
    const d = g.getImageData(0, 0, c.width, c.height).data;
    let sum = 0, lit = 0, cold = 0;
    for (let i = 0; i < d.length; i += 4) { const v = (d[i] + d[i + 1] + d[i + 2]) / 3; sum += v; if (v > 90) lit++; if (d[i + 2] > d[i] + 14 && d[i + 2] > 70) cold++; }
    kept.all.push({ mean: sum / (d.length / 4), lit: lit / (d.length / 4), cold: cold / (d.length / 4), at: window.__veyr.state().z, url: c.toDataURL("image/jpeg", 0.85) });
  });
});
/** The darkest moment of the ride and the frames either side of it: dark, and the lantern still burning in every one. */
const halfway = async (name, sent) => {
  const all = await page.evaluate(() => { const a = window.__frames.all; window.__frames = null; return a; });
  const turn = all.findIndex((f, i) => i && Math.abs(f.at - all[i - 1].at) > 40), near = all.slice(Math.max(0, turn - 5), turn + 6);
  near.forEach((f, i) => writeFileSync(`${out}/${name}-dark-${String(i).padStart(2, "0")}.jpg`, Buffer.from(f.url.split(",")[1], "base64")));
  const mean = Math.min(...near.map((f) => f.mean)), lit = Math.min(...near.map((f) => f.lit));
  if (sent) {
    // the knock underfoot: cold where it was amber, and amber again before the top
    const cold = (from, to) => Math.max(0, ...all.slice(Math.max(0, from), to).map((f) => f.cold)) * 100, top = all.reduce((n, f, i) => (i > turn && i < turn + 60 && f.cold > all[n].cold ? i : n), turn);
    for (let i = turn, k = 0; k < 10 && i < all.length; i += 3, k++) writeFileSync(`${out}/${name}-cold-${String(k).padStart(2, "0")}.jpg`, Buffer.from(all[i].url.split(",")[1], "base64"));
    writeFileSync(`${out}/${name}-coldest.jpg`, Buffer.from(all[top].url.split(",")[1], "base64"));
    check(cold(turn, turn + 60) > cold(turn - 12, turn) + 3, `then the lantern burns cold (${cold(turn - 12, turn).toFixed(1)}% of the picture to ${cold(turn, turn + 60).toFixed(1)}%)`);
    check(await page.evaluate(() => window.__under), "and you are told of the knock underfoot");
  }
  check(turn > 0 && mean < 30, `halfway it goes dark (${mean.toFixed(1)} of 255, ${all.length} frames seen)`);
  check(near.length > 0 && lit > 0.001, `and the lantern burns through it (never under ${(lit * 100).toFixed(2)}% of the picture lit)`);
};
const ride = async (from, prompt, name, sent = false) => {
  const to = 1 - from, A = ENDS[from], B = ENDS[to];
  await look(A.x, A.z);
  check(await says(prompt), `it comes down and waits: "${prompt}"`);
  await shot(`${name}-0-waits`);
  const hp = (await state()).hp;
  const inside = async () => { const [x, z] = await local(); return Math.hypot(x - A.x, z - A.z) < 1.2; };
  for (let i = 0; i < 4 && !(await inside()); i++) { await page.keyboard.press("e", { delay: 150 }); await page.waitForTimeout(900); }
  check(await inside(), "you are in the cage");
  await page.evaluate(() => { window.__frames = { all: [], t: 0 }; });
  await page.keyboard.down("w");
  let off = false;
  for (let i = 1; i < 60 && !off; i++) {
    if (i < 26 && i % 2) await shot(`${name}-${String(i).padStart(2, "0")}`);
    if (i % 3 === 0) await count();
    const [x, z] = await local();
    off = Math.hypot(x - B.x, z - B.z) > 1.7 && Math.hypot(x - B.x, z - B.z) < 9;
    if (!off) await page.waitForTimeout(250);
  }
  await page.keyboard.up("w");
  await halfway(name, sent);
  const [x, z] = await local(), s = await state();
  check(off && c.id === s.zone, `off at the other end, at ${x.toFixed(1)}, ${z.toFixed(1)}`);
  check(s.hp >= hp && !(await awake()).length, `unhurt and unfollowed (${Math.round(s.hp)} health)`);
};
const noted = (what) => page.evaluate((w) => Object.keys(localStorage).some((k) => k.startsWith("veyrmarch.cutlift.") && k.endsWith(w)), what);
const board = async (sent = false) => {
  await walk([[CUT_TALLY.x + 1.9, CUT_TALLY.z - 1.3]]);
  await look(CUT_TALLY.x, CUT_TALLY.z); await page.waitForTimeout(900);
  await shot("9-board");
  check(await says("Read the tally board"), "the board can be read again");
  await page.keyboard.press("e", { delay: 120 });
  if (sent) check(await says("19 tins for 18 men"), "it has what you sent on, and where to");
  else check(await says("Three knocks came back"), "it has the knocks, and the way to the Lanternvein");
  await shot("9-board-read");
  check(await noted(sent ? ".tins" : ".knocks"), "and it is kept for this character");
};
/** At the landing: the extra knock strikes the cage in front of you, and then you ask for it yourself. */
const struck = async () => {
  /** every frame as it is drawn until a while after you are told: how much of it is lit cold, at rest and at most */
  const see = async (name, told) => {
    await page.evaluate(() => { window.__frames = { all: [], t: 0 }; });
    const ok = await told;
    await page.waitForTimeout(1600); await shot(`${name}-told`);
    const all = await page.evaluate(() => { const a = window.__frames.all; window.__frames = null; return a; });
    const top = all.reduce((n, f, i) => (f.cold > all[n].cold ? i : n), 0), rest = all.map((f) => f.cold).sort((a, b) => a - b)[Math.floor(all.length / 4)] * 100, most = all[top].cold * 100;
    for (let i = Math.max(0, top - 4), k = 0; i < Math.min(all.length, top + 28); i += 4, k++) writeFileSync(`${out}/${name}-${String(k).padStart(2, "0")}.jpg`, Buffer.from(all[i].url.split(",")[1], "base64"));
    await count();
    check(ok, `${name}: you are told`);
    check(most > rest + 1, `${name}: the ring goes cold (${rest.toFixed(1)}% of the picture to ${most.toFixed(1)}%, ${all.length} frames)`);
  };
  await walk([[ENDS[0].x + 3.4, ENDS[0].z + 0.4]]);
  await look(ENDS[0].x, ENDS[0].z);
  await see("X-struck", page.waitForTimeout(16_000).then(() => page.evaluate(() => window.__caged)));
  await walk([[CUT_RAIL.x + 0.3, CUT_RAIL.z + 0.3]], async (x, z) => Math.hypot(x - CUT_RAIL.x, z - CUT_RAIL.z) < 0.65);
  await look(ENDS[0].x, ENDS[0].z);
  check(await says("Knock on the rail"), "at the landing you can knock on the rail");
  await shot("Y-rail");
  const told = says("knocks back, once", 60_000);
  await page.keyboard.press("e", { delay: 120 });
  await page.waitForTimeout(500);
  check(!(await page.evaluate(() => /ride the lift/i.test(document.body.innerText))), "and a second press would not carry you off");
  await see("Y-knock", told);
  check(!(await awake()).length, "and brings nothing else down on you");
};
/** At the mouth: pull the cage down with nobody in it, count what comes up, send that on, and the lift is yours again. */
const tins = async () => {
  const chain = async () => { await walk([[0.05, 3.3]], async (x, z) => Math.hypot(x - 0.05, z - 3.3) < 0.35); await look(ENDS[1].x, ENDS[1].z); };
  const cage = () => walk([[-0.4, 4.2]], async (x, z) => Math.hypot(x - ENDS[1].x, z - ENDS[1].z) < 2.1);
  await chain(); await page.waitForTimeout(700);
  check(await says("Pull the chain"), "the chain can be pulled");
  await shot("T0-chain");
  const heavy = says("It has come up with tins in it", 60_000);
  await page.keyboard.press("e", { delay: 120 });
  for (let i = 1; i <= 5; i++) { await page.waitForTimeout(900); await shot(`T1-trip-${i}`); await count(); }
  check(await heavy, "it comes back with tins in it");
  await cage(); await look(ENDS[1].x, ENDS[1].z); await page.waitForTimeout(700);
  await shot("T2-tins"); await count();
  check(await says("Count the lunch tins"), "they can be counted");
  await page.keyboard.press("e", { delay: 120 });
  check(await says("Nineteen lunch tins") && await says("eighteen men"), "nineteen, for eighteen men");
  await shot("T3-counted");
  await chain(); await look(ENDS[1].x + 0.5, ENDS[1].z - 1.6); await page.waitForTimeout(700); await shot("T3-from-the-chain");
  check(await says("Send the tins on"), "and they can be sent on");
  const gone = says("lanterns swing one after another", 60_000);
  await page.keyboard.press("e", { delay: 120 });
  await page.waitForTimeout(1200); await shot("T4-down-they-go");
  check(await gone, "you are told where they went, and that it is your road too");
  await shot("T5-gone"); await look(0, 12); await page.waitForTimeout(300); await shot("T6-cable");
  check(await noted(".tins"), "and it is noted");
  await answered("U-sent", says(ONE_MORE, 60_000));
};
const ONE_MORE = "Then one more, from the far end";
/** Looking in along the cable while the pull runs down it and the answer comes back. */
const answered = async (name, told) => {
  await walk([[0.3, 2.2]]);
  await look(...cutWayPoint(10));
  let done = false;
  told.then(() => { done = true; });
  for (let i = 0; i < 40 && !done; i++) { await shot(`${name}-${String(i).padStart(2, "0")}`); await page.waitForTimeout(350); }
  await shot(`${name}-told`); await count();
  check(await told, "three knocks, and one more comes back to you from the far end");
};
try {
  await h.enter("Delver");
  await watch();
  await V("soloXp", c.level[0]);
  await V("wield", SWORD);
  // the cave asks who has earned it when it is built
  if (!first) await page.evaluate(() => localStorage.setItem("veyrmarch.cutlift." + (localStorage.getItem("veyrmarch.char") ?? "local"), "clear"));
  if (errand || rides) await page.evaluate(() => localStorage.setItem("veyrmarch.cutlift." + (localStorage.getItem("veyrmarch.char") ?? "local") + ".knocks", "heard"));
  if (landing || rides) await page.evaluate(() => localStorage.setItem("veyrmarch.cutlift." + (localStorage.getItem("veyrmarch.char") ?? "local") + ".tins", "sent"));
  await V("loadZone", c.id);
  // the first answer can come while you are still walking up to it
  await page.evaluate(() => { window.__caged = window.__under = false; setInterval(() => { if (/it comes from under your feet/i.test(document.body.innerText)) window.__under = true; if (/then one more, from under the cage/i.test(document.body.innerText)) window.__caged = true; }, 250); });
  if (landing) {
    for (let k = 0; k < 2; k++) { await V("teleport", X - 1.9, 70.2, c.id); await V("soloPlace"); await h.settle(3); }
    fights.max = (await state()).hp;
    await walk([[-3.0, 76.6]]);
    await struck();
  } else if (rides) {
    for (let k = 0; k < 2; k++) { await V("teleport", X, 1.6, c.id); await V("soloPlace"); await h.settle(3); }
    fights.max = (await state()).hp;
    await walk([[-0.4, 4.2]], async (x, z) => Math.hypot(x - ENDS[1].x, z - ENDS[1].z) < 2.2);
    await ride(1, "Ride the lift down", "1-down", true);
    // straight back in, from wherever stepping off has left you
    await ride(0, "Ride the lift up", "2-up", true);
  } else if (errand) {
    for (let k = 0; k < 2; k++) { await V("teleport", X, 1.6, c.id); await V("soloPlace"); await h.settle(3); }
    fights.max = (await state()).hp;
    await tins();
    await walk([[-0.4, 4.2]], async (x, z) => Math.hypot(x - ENDS[1].x, z - ENDS[1].z) < 2.2);
    const chalk = says("There is a fresh line of chalk", 90_000);
    await ride(1, "Ride the lift down", "1-down", true);
    check(await chalk, "below, you are told of the new line on the board");
    await board(true);
    await struck();
    // put the game down and come back to it
    await V("soloPlace"); await page.waitForTimeout(3000);
    await resume();
    check(await noted(".tins"), "after a reload the tins are still sent");
    // you wake in the village: back to the cave, which is built again from what was kept
    await V("loadZone", c.id);
    for (let k = 0; k < 2; k++) { await V("teleport", X + 0.05, 3.3, c.id); await h.settle(3); }
    await look(ENDS[1].x + 0.5, ENDS[1].z - 1.6);
    check(await says("Pull the chain and listen"), "and the chain has nothing to send, only something to hear");
    await shot("V0-reloaded");
    const again = says("It is still there", 60_000);
    await page.keyboard.press("e", { delay: 120 });
    await answered("V", again);
    for (let k = 0; k < 2; k++) { await V("teleport", X + CUT_TALLY.x + 1.9, CUT_TALLY.z - 1.3, c.id); await h.settle(3); }
    await look(CUT_TALLY.x, CUT_TALLY.z); await page.waitForTimeout(900);
    await shot("W-board-reloaded");
    check(await says("Read the tally board"), "the board is there");
    await page.keyboard.press("e", { delay: 120 });
    check(await says("19 tins for 18 men"), "and still says what you sent");
  } else if (first) {
    for (let k = 0; k < 2; k++) { await V("teleport", X - 1.9, 70.2, c.id); await V("soloPlace"); await h.settle(3); }
    fights.max = (await state()).hp;
    await look(CUT_LIFT.x, CUT_LIFT.z); await page.waitForTimeout(1200);
    await shot("0-first-sight");
    await walk([[-4.2, 74.4], [-5.6, 76.7]]);
    await look(CUT_TALLY.x, CUT_TALLY.z);
    check(await says("Read the tally board"), "the board can be read");
    await page.keyboard.press("e", { delay: 120 });
    check(await says("stand clear of the ring"), "it says what the knocking means");
    await walk([[-3.9, 77.4]]);
    await walk([[CUT_LIFT.x + 1.35, CUT_LIFT.z + 0.2]], async (x, z) => Math.hypot(x - CUT_LIFT.x, z - CUT_LIFT.z) < 2.08);
    check(await says("Knock three times"), "you can knock");
    check(!(await page.evaluate(() => /ride the lift/i.test(document.body.innerText))), "and not ride yet");
    await page.keyboard.press("e", { delay: 150 });
    await page.waitForTimeout(400);
    await V("face", Math.PI / 2, 0.05);
    const clear = says("Out in time");
    await walk([[CUT_LIFT.x + 3.4, CUT_LIFT.z + 0.2]]);
    await look(CUT_LIFT.x, CUT_LIFT.z);
    check(await clear, "out of the ring in time");
    // from here on nothing is waited for but what a player would wait for: the cage, and the prompt on it
    for (let i = 0; i < 6; i++) { await shot(`3-after-${i}`); await page.waitForTimeout(500); }
    await walk([[ENDS[0].x + 1.5, ENDS[0].z + 0.2]], async (x, z) => Math.hypot(x - ENDS[0].x, z - ENDS[0].z) < 2.08);
  } else {
    for (let k = 0; k < 2; k++) { await V("teleport", X, 1.6, c.id); await V("soloPlace"); await h.settle(3); }
    fights.max = (await state()).hp;
    await look(ENDS[1].x, ENDS[1].z);
    await shot("0-mouth");
    await walk([[-0.4, 4.2]], async (x, z) => Math.hypot(x - ENDS[1].x, z - ENDS[1].z) < 2.2);
    const chalk = says("There is a fresh line of chalk", 90_000);
    await ride(1, "Ride the lift down", "1-down");
    await shot("2-landing");
    check(await chalk, "off the first ride you are told of the new line on the board");
    await board();
    check(await walk([[-3.0, 79.2]]), "you can walk away from it");
    await look(ENDS[0].x, ENDS[0].z); await page.waitForTimeout(800);
    await shot("3-waiting-below");
    await walk([[ENDS[0].x + 1.5, ENDS[0].z + 0.2]], async (x, z) => Math.hypot(x - ENDS[0].x, z - ENDS[0].z) < 2.08);
  }
  if (!errand && !rides) {
  const told = says(first ? "Daylight. By the way out one more lamp" : "Daylight. The signal chain by the pit head", 90_000);
  await ride(0, "Ride the lift up", "4-up");
  check(await told, "at the top you are told where you are and where next");
  await look(0, 12); await page.waitForTimeout(1500);
  await shot("5-lamps-behind");
  await look(CUT_LAST.x, CUT_LAST.z); await page.waitForTimeout(600);
  await shot("6-nineteenth");
  await walk([[CUT_LAST.x - 0.9, CUT_LAST.z + 0.4]]);
  check(await says("Look at the small lamp"), "the nineteenth lamp can be looked at");
  await page.keyboard.press("e", { delay: 120 });
  check(await says("none of them is a man"), "and says whose prints they are not");
  await shot("7-looked");
  await V("teleport", X + 0.4, 9.5, c.id); await h.settle(4);
  await look(-2, 20); await page.waitForTimeout(800);
  await shot("8-prints");
  check(await walk([[0, 1.9]]), "and out to the daylight");
  if (first) {
    await tins();
    // all the way round: back down it, to what you have left on the board
    await walk([[-0.4, 4.2]], async (x, z) => Math.hypot(x - ENDS[1].x, z - ENDS[1].z) < 2.2);
    await ride(1, "Ride the lift down", "A-down");
    await board(true);
  }
  }
  check(calls <= 120 && tris <= 250_000 && !shadow, `inside the Low budget all the way (${calls} calls, ${tris} triangles, ${shadow} shadow)`);
  check(!h.errors.length, `no page errors (${h.errors.slice(0, 3).join("; ")})`);
} catch (e) {
  check(false, String(e).split("\n")[0]);
  await shot("crash").catch(() => {});
}
await h.browser.close();
console.log(bad ? `${bad} failed` : "all ok");
process.exit(bad ? 1 : 0);
