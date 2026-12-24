// NPC-03: a conversation with replies in the real game. Sera offers the warg hunt at night, waits on it,
// pays once when a warg has been killed, then remembers.
//   node scripts/dialogue-check.mjs --url http://127.0.0.1:4173/ --out /tmp/dlg
import { mkdirSync } from "node:fs";
import { arg, open } from "./lib/harness.mjs";

const out = arg("out", "/tmp/dlg");
mkdirSync(out, { recursive: true });
// ?bench=1 exposes spawnTest (it does not freeze time without ?freeze=1)
const consoleLines = [];
const h = await open({ url: arg("url", "http://127.0.0.1:4173/"), width: 1280, height: 720, quality: "low", query: "?bench=1" });
let failed = 0;
const check = (ok, what) => {
  console.log((ok ? "ok   " : "FAIL ") + what);
  if (!ok) failed++;
};
const view = () => h.V("talkView");
/** taps through lines until replies show or the talk ends */
async function toReplies() {
  for (let i = 0; i < 12; i++) {
    const v = await view();
    if (!v || v.choices.length) return v;
    await h.V("talkNext");
    await h.settle(2);
  }
  return view();
}
/** every line of the talk up to its replies (or its end): a talk may open with a remark about the hour or the sky */
async function hear() {
  const said = [];
  for (let i = 0; i < 8; i++) {
    const v = await view();
    if (!v) break;
    said.push(v.text);
    if (v.choices.length) break;
    await h.V("talkNext");
    await h.settle(2);
  }
  return said;
}
async function until(fn, n = 60) {
  for (let i = 0; i < n; i++) {
    const v = await fn();
    if (v) return v;
    await h.settle(4);
  }
  return null;
}
async function pick(re) {
  const v = await toReplies();
  const c = v?.choices.find((x) => re.test(x.text));
  if (!c) throw new Error(`no reply ${re} in ${JSON.stringify(v)}`);
  await h.V("choose", c.i);
  await h.settle(3);
}
const crowns = async () => (await h.V("state")).items.filter((s) => s.startsWith("coin_crown:")).reduce((a, s) => a + Number(s.split(":")[1]), 0);
h.page.on("console", (m) => consoleLines.push(`${m.type()}: ${m.text()}`));
try {
  await h.enter("Talker");
  // every toast, as it appears (each lasts 3.2 s): a refusal from the realm shows as one
  await h.page.evaluate(() => {
    window.__toasts = [];
    new MutationObserver(() => {
      for (const e of document.querySelectorAll(".vm-toast")) if (window.__toasts.at(-1) !== e.textContent) window.__toasts.push(e.textContent);
    }).observe(document.body, { subtree: true, childList: true, characterData: true });
  });
  await h.V("god", true);
  // the solo realm's heartbeat pulls the hour back: pin it every frame (as daynight-numbers.mjs does)
  await h.page.evaluate(() => {
    const raf = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (cb) => raf((t) => { window.__veyr.setHour(22); cb(t); });
  });
  await h.settle(4);
  // the hour and the greeting in one go: a heartbeat between two calls could turn it back to day
  check(await h.page.evaluate(() => { window.__veyr.setHour(22); return window.__veyr.talkNpc("sera"); }), "Sera is in Hearthfen");
  await h.settle(6);
  const first = await toReplies();
  console.log("sera at night:", JSON.stringify(first));
  check(first?.text.includes("late") && first.choices.length >= 2, "at night Sera opens with the night line and offers replies");
  // the line types itself out first: the reply buttons are drawn once it is whole
  const buttons = await until(() => h.page.evaluate(() => document.querySelectorAll(".vm-reply").length));
  check(buttons >= 2, `the replies are on screen as buttons (${buttons})`);
  await h.page.screenshot({ path: `${out}/replies.png` });
  await pick(/moving tonight/);
  const ask = await toReplies();
  check(ask.choices.some((c) => /hunt the warg/.test(c.text)), "she tells of the warg and the hunt can be taken");
  await pick(/hunt the warg/);
  for (let i = 0; i < 6 && (await view()); i++) await h.V("talkNext");
  await h.settle(4);
  check(!(await view()), "the talk closes after she sets the hunt");
  // again: she waits on it
  await h.V("talkNpc", "sera");
  await h.settle(4);
  const waits = await hear();
  check(waits.some((t) => /still out there/.test(t)), `she waits on the warg (${waits.join(" / ")})`);
  await pick(/going/);
  // a warg falls
  const before = await crowns();
  await h.V("spawnTest", "warg", 1);
  await h.settle(10);
  // follow the warg spawned here: at this hour the night director may wake the glade's own warg as well
  const killed = await h.page.evaluate(async () => {
    const g = window.__veyr;
    const me = g.state();
    const near = (x, z) => g.mobs().filter((m) => m.k === "warg").sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0];
    let last = near(me.x, me.z);
    for (let i = 0; i < 400; i++) {
      const m = last && near(last.x, last.z);
      if (!m || Math.hypot(m.x - last.x, m.z - last.z) > 6) return true;
      last = m;
      g.teleport(m.x + 1.5, m.z);
      g.press("attackDown");
      await new Promise((r) => requestAnimationFrame(r));
      g.press("attackUp");
      await new Promise((r) => setTimeout(r, 120));
    }
    return false;
  });
  check(killed, "the warg is killed");
  await h.settle(20);
  await h.V("talkNpc", "sera");
  await h.settle(4);
  const done = await hear();
  check(done.some((t) => /You did it/.test(t)), `she knows the warg is dead (${done.join(" / ")})`);
  for (let i = 0; i < 6 && (await view()); i++) await h.V("talkNext");
  // the reward goes through the realm's database, one query queue: a read queued now answers only after the
  // grant's writes and its bag refresh, however long a save snapshot holds the queue (minutes in software rendering)
  await h.V("realmBag");
  await until(async () => (await crowns()) >= before + 40);
  const after = await crowns();
  console.log("crowns", before, "->", after);
  if (after < before + 40) {
    // say why: the realm's refusal shows as a toast, and the console may carry more
    const bag = (await h.V("realmBag")) ?? [];
    console.log("the realm's own bag holds crowns:", bag.filter((x) => x.startsWith("coin_crown:")).join(",") || "none", "| items:", bag.length);
    console.log("toasts:", await h.page.evaluate(() => window.__toasts.join(" | ")));
    console.log("console:", consoleLines.slice(-15).join(" | "));
  }
  check(after >= before + 40, `she pays 40 crowns (${before} -> ${after})`);
  await h.V("talkNpc", "sera");
  await h.settle(4);
  const said = await hear();
  check(said.some((t) => /quieter since the warg/.test(t)), `afterwards she remembers (${said.join(" / ")})`);
  await h.page.screenshot({ path: `${out}/after.png` });
  check(h.errors.length === 0, `no page errors (${h.errors.slice(0, 3).join(" | ")})`);
} finally {
  await h.browser.close();
}
process.exit(failed ? 1 : 0);
