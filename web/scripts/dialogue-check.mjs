// NPC-03: a conversation with replies in the real game. Sera offers the warg hunt at night, waits on it,
// pays once when a warg has been killed, then remembers.
//   node scripts/dialogue-check.mjs --url http://127.0.0.1:4173/ --out /tmp/dlg
import { mkdirSync } from "node:fs";
import { arg, open } from "./lib/harness.mjs";

const out = arg("out", "/tmp/dlg");
mkdirSync(out, { recursive: true });
// ?bench=1 exposes spawnTest (it does not freeze time without ?freeze=1)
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
try {
  await h.enter("Talker");
  await h.V("god", true);
  // the solo realm's heartbeat pulls the hour back: pin it every frame (as daynight-numbers.mjs does)
  await h.page.evaluate(() => {
    const raf = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (cb) => raf((t) => { window.__veyr.setHour(22); cb(t); });
  });
  await h.settle(4);
  check(await h.V("talkNpc", "sera"), "Sera is in Hearthfen");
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
  const wait = await view();
  check(/still out there/.test(wait?.text ?? ""), `she waits on the warg (${wait?.text})`);
  await pick(/going/);
  // a warg falls
  const before = await crowns();
  await h.V("spawnTest", "warg", 1);
  await h.settle(10);
  const killed = await h.page.evaluate(async () => {
    const g = window.__veyr;
    for (let i = 0; i < 400; i++) {
      const m = g.mobs().find((x) => x.k === "warg");
      if (!m) return true;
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
  const done = await view();
  check(/You did it/.test(done?.text ?? ""), `she knows the warg is dead (${done?.text})`);
  for (let i = 0; i < 6 && (await view()); i++) await h.V("talkNext");
  await h.settle(30);
  const after = await crowns();
  console.log("crowns", before, "->", after);
  check(after >= before + 40, `she pays 40 crowns (${before} -> ${after})`);
  await h.V("talkNpc", "sera");
  await h.settle(4);
  const later = await view();
  check(/quieter since the warg/.test(later?.text ?? ""), `afterwards she remembers (${later?.text})`);
  await h.page.screenshot({ path: `${out}/after.png` });
  check(h.errors.length === 0, `no page errors (${h.errors.slice(0, 3).join(" | ")})`);
} finally {
  await h.browser.close();
}
process.exit(failed ? 1 : 0);
