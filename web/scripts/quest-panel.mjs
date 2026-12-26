// The quest card and the compass on a phone held sideways, on the local realm: a new objective opens for a moment and
// folds; folded, it still counts what is asked for; and an objective out of view says which way to turn and how far.
//   npm run mp:build && node scripts/quest-panel.mjs [--out dir] [--sizes 844x390,667x375]
import { mkdirSync } from "node:fs";
import { launch, newPlayer, startStack, until } from "./mp/driver.mjs";
import { QUESTS } from "../src/game/data/quests.ts";

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const out = arg("out", ""), sizes = arg("sizes", "844x390,667x375").split(",");
if (out) mkdirSync(out, { recursive: true });
let failed = 0;
const check = (ok, what, seen) => { console.log(`${ok ? "ok   " : "FAIL "}${what}${ok ? "" : ` ${JSON.stringify(seen)}`}`); if (!ok) failed++; };
const stack = await startStack(), real = await launch();
// the driver's pages are a desktop's: these are a phone's
const browser = { newContext: (o) => real.newContext({ ...o, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }) };

async function play(at, name) {
  const size = at.split("x").map(Number);
  const p = await newPlayer({ browser, stack, players: [], renderEvery: 8, size }, name);
  const see = () => p.page.evaluate(() => {
    const q = (s) => document.querySelector(s), box = (s) => { const r = q(s)?.getBoundingClientRect(); return r && r.width ? [r.left, r.top, r.right, r.bottom].map(Math.round) : null; };
    return { title: q(".vm-tracker-head b")?.textContent, open: q(".vm-tracker-head")?.getAttribute("aria-expanded") === "true", count: q(".vm-tracker-count")?.textContent ?? null, step: q(".vm-loop-of")?.textContent ?? null,
      detail: q("#vm-tracker-details, .vm-loop-body")?.textContent ?? null, tracker: box(".vm-tracker"), compass: box(".vm-compass"), vitals: box(".vm-vitals"), menu: box(".vm-topright"), mark: box(".vm-cobj"), code: box(".vm-party-head em"), edge: q(".vm-cobj.edge")?.dataset.turn ?? "", dist: q(".vm-cobj small")?.textContent ?? "" };
  });
  const shot = async (n) => { if (out) { await p.frames(16); await p.page.screenshot({ path: `${out}/${n}-${at}.png` }); } };
  const wait = async (ok, what, timeout = 25000) => { let s; const r = await until(async () => ok((s = await see())), { timeout, every: 150 }); check(r.ok, `${at}: ${what}`, s); return s; };
  const story = async (done, inHand) => { await stack.dev("story", { char: p.char, done, at: inHand, xp: 0 }); await p.V("refresh"); };
  const clear = (s, what) => check(s.tracker && s.tracker[0] >= s.vitals[2] && s.tracker[2] <= s.menu[0] + 1 && s.tracker[3] < size[1] / 3, `${at}: ${what} keeps between the vitals and the menu, in the top third`, s);

  await p.V("god", true);
  await stack.dev("story", { char: p.char, xp: 20000 });
  const chapter1 = QUESTS.filter((q) => !q.chapter && !["q_wolves", "q_patrol", "q_hides", "q_wasteland", "q_last_rites"].includes(q.id)).map((q) => q.id);
  await story(chapter1, { q_wolves: 0 });
  await wait((s) => s.title === "Thin the wolves" && s.open && /Wolves 0\/5/.test(s.detail), "the wolves open with where and how many");
  clear(await see(), "the open card");
  { const s = await see(); check(s.code && s.code[2] <= s.vitals[2], `${at}: the realm's code stays inside its panel`, s); }
  await wait((s) => !s.open && s.count === "0/5" && !s.step, "folded, the card counts wolves and not steps");
  await shot("wolves");

  await story(["q_wolves"], { q_patrol: 0 });
  let s = await wait((s) => s.title === "Find the old beacon" && s.open && /North-east/.test(s.detail), "a later quest opens to say where");
  await shot("beacon-open");
  s = await wait((s) => !s.open && !s.count, "and folds by itself");
  // turn until the beacon is off each end of the compass
  const { bearing } = await p.V("objective"), yaw = (await p.V("state")).camYaw ?? 0;
  for (const [turn, side] of [[2, "right"], [-2, "left"]]) {
    await p.V("face", yaw + bearing - turn, 0.18);
    s = await wait((s) => s.edge === side, `with the beacon off to the ${side} the compass says so`);
    check(/^\d+m$/.test(s.dist) && s.mark[0] >= s.compass[0] + 0.1 * (s.compass[2] - s.compass[0]) && s.mark[2] <= s.compass[2] - 0.1 * (s.compass[2] - s.compass[0]), `${at}: and shows the distance whole (${s.dist})`, s);
    await shot(`beacon-${side}`);
  }

  await story(["q_patrol"], { q_hides: 0 });
  const hides = QUESTS.find((q) => q.id === "q_hides").steps[0];
  await wait((s) => s.title === hides.text && !s.open && s.count === `0/${hides.n}`, "folded, a quest to gather keeps its count");
  await stack.dev("give", { char: p.char, def: hides.item, n: 2 }); await p.V("refresh");
  s = await wait((s) => s.count === `2/${hides.n}`, "the count moves as things are gathered");
  check(!s.open, `${at}: without opening over the world`, s);
  clear(s, "the folded card"); await shot("hides");
  await p.page.evaluate(() => document.querySelector(".vm-tracker-head").click());
  s = await wait((s) => s.open && !s.count && s.detail.endsWith(`2/${hides.n}`), "a tap opens it");
  check(p.errors.length === 0, `${at}: no page errors`, p.errors.slice(0, 3));
}

try { const r = await Promise.allSettled(sizes.map((at, i) => play(at, ["Wend", "Isolde", "Oswin"][i]))); for (const x of r) if (x.status === "rejected") check(false, "played through", String(x.reason?.stack ?? x.reason)); }
finally { await real.close(); await stack.stop?.(); }
process.exit(failed ? 1 : 0);
