// VOICE-01: what Hearthfen says, in the real game. Everybody there can be spoken to and walked away from. Harl's goat can be looked for,
// found and told of; it turns out as it does once a night has been slept through, and that is remembered after a reload. Two people
// talking among themselves are read over their heads, or at the foot of the screen while you look away; the subtitle settings are
// kept; and nothing is fetched that was never recorded.
//   npm run build && npx vite preview --port 4173 --strictPort &   node scripts/voice-check.mjs [--url URL] [--size 390x844] [--shots folder [--dpr 2]]
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { arg, open } from "./lib/harness.mjs";

const shots = arg("shots"), [width, height] = arg("size", "1280x720").split("x").map(Number), touch = Math.min(width, height) < 500;
if (shots) mkdirSync(shots, { recursive: true });
const fails = [];
const check = (ok, what, more) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}${more === undefined ? "" : `  ${JSON.stringify(more)}`}`);
  if (!ok) fails.push(what);
};
const h = await open({ url: arg("url", "http://127.0.0.1:4173/"), width, height, touch, dpr: Number(arg("dpr", "1")) });
const { page, V } = h;
const speech = [];
page.on("request", (r) => r.url().includes("/audio/voice/") && speech.push(r.url()));
// one frame in ninety is drawn: without a graphics card each takes most of half a second, and the game counts it as a twentieth, so
// the village would live at a crawl. The realm's heartbeat pulls the hour back, so it is set again on every frame.
const LIGHT = 90;
await page.addInitScript((every) => {
  let light = false;
  const hold = () => {
    const v = window.__veyr;
    if (v && !light) light = !v.renderMin(every);
    if (window.__hour !== undefined) v?.setHour(window.__hour);
    requestAnimationFrame(hold);
  };
  hold();
}, LIGHT);
const until = async (fn, ms = 60000) => {
  for (const end = Date.now() + ms; Date.now() < end; await page.waitForTimeout(120)) { const v = await fn(); if (v) return v; }
  return null;
};
/** A picture of a frame that has really been drawn. Drawing it takes longer than a line does, so `words` waits for the next one, and it is taken again if they were gone by then. */
const snap = async (name, words) => {
  if (!shots) return;
  await V("renderMin", 1);
  await h.settle(3);
  await V("renderMin", LIGHT);
  for (let i = 0; i < 4; i++) {
    const said = words && (await until(words, 20000));
    await page.screenshot({ path: join(shots, `${width}x${height}-${name}.png`) });
    if (!said || said === (await words())) break;
  }
};
/** everything said until there is something to answer, or it is over */
const hear = async () => {
  const said = [];
  for (let v; (v = await V("talkView")); await V("talkNext")) { said.push(v.text); if (v.choices.length) break; }
  return said;
};
/** Speak to somebody and answer them in turn; all they said. */
const talk = async (who, ...answers) => {
  if (!(await V("talkNpc", who))) throw new Error(`${who} is not here`);
  const said = await hear();
  for (const re of answers) {
    const v = await V("talkView"), c = v?.choices.find((x) => re.test(x.text));
    if (!c) throw new Error(`${who} cannot be answered ${re}: ${JSON.stringify(v)}`);
    await V("choose", c.i);
    said.push(...(await hear()));
  }
  return said;
};
const mode = async () => (await V("state")).mode;
/** Escape goes past the words to the replies, and from there it walks away; true once you are back in the world. */
const leave = async () => {
  if ((await mode()) === "talk") await page.keyboard.press("Escape");
  return until(async () => (await mode()) === "play", 4000);
};
const ready = async () => {
  await V("god", true);
  await page.evaluate(() => (window.__hour = 10));
  return until(() => V("speech"));
};

/** A new player's first minute is a fight on the road, over once they leave it: they wake in bed, and can be stood elsewhere from then on. */
const wake = async () => {
  await V("teleport", 40, 40, "over");
  return until(async () => { const s = await V("state"); return s.x < 0 && s.mode === "play"; }, 15000);
};

try {
  await h.enter("Wayfarer");
  check((await ready())?.lines !== undefined, "speech is there once you are in the world", { recorded: (await V("speech"))?.lines });

  await wake();

  // ---------------------------------------------------------------- everybody
  const met = {};
  for (const who of ["tanic", "mara", "penn", "bramble", "sera", "corrin", "child1", "child2", "v1", "v2", "v3", "miners_wife"]) {
    met[who] = (await talk(who))[0];
    if (who === "mara") { await page.waitForTimeout(1500); await snap("talk"); }
    check(await leave(), `${who} lets you walk away`);
  }
  check(new Set(Object.values(met)).size === 12, "twelve people, each with something of their own to say", met);
  // the trader has the most to show at once: four answers and his wares, under his name and his words
  await talk("corrin", /honest/);
  await leave();
  await talk("corrin");
  await until(() => page.evaluate(() => /Choose/.test(document.querySelector(".vm-talk-more")?.textContent ?? "")), 10000);
  const panel = await page.evaluate(() => {
    const box = (s) => { const b = document.querySelector(s).getBoundingClientRect(); return [Math.round(b.top), Math.round(b.bottom)]; };
    return { screen: innerHeight, panel: box(".vm-talk"), name: box(".vm-talk-name"), answers: document.querySelectorAll(".vm-reply").length };
  });
  check(panel.answers === 4 && panel.panel[0] >= 0 && panel.panel[1] <= panel.screen, "Corrin's name, his words and his answers are all on the screen", panel);
  await snap("trader");
  await leave();

  // ---------------------------------------------------------------- the goat
  await talk("v1", /keep an eye out/);
  await leave();
  const nails = await talk("mara", /Harl's goat/);
  check(nails.some((t) => /goat/.test(t)), "Mara has seen her", nails.at(-1));
  await leave();
  const owns = await talk("v3", /lost his goat/, /bleated/, /Everybody knows/);
  check(owns.some((t) => /Shut the door/.test(t)), "Mabry owns up", owns.at(-1));
  await leave();
  const told = await talk("v1", /found Agnes/, /for your supper/, /being asked now/, /leave gaps/);
  check(/How long is a gap/.test(told.at(-1)), "Harl is told, and goes to supper", told.at(-1));
  await leave();
  // a rest by day moves the world on two hours: rest until the evening, and then to bed. The night is slept through, and never seen
  const clock = async () => (await V("weather")).hour;
  const rest = async () => {
    await V("teleport", -7.4, -11.3, "over");
    const from = await clock();
    await until(async () => Math.abs((await clock()) - from) > 1 || (await V("interact"), false), 15000);
    return clock();
  };
  await page.evaluate(() => (window.__hour = undefined));
  await until(async () => (await clock()) < 9.5, 10000); // the world's own hour is back: it has only just begun
  let hour = await clock();
  for (let i = 0; i < 8 && hour > 6.7 && hour < 18; i++) hour = await rest();
  const waits = await talk("v1");
  check(hour > 18 && waits.some((t) => /good shirt/.test(t)), "that evening he is still getting ready", [hour, ...waits]);
  await leave();
  check((await rest()) < 7, "you sleep until morning", await clock());
  await until(async () => (await mode()) === "play", 8000);
  await page.evaluate(() => (window.__hour = 10));
  const supper = await talk("v1");
  check(/story last night|asleep before|Mabry talks/.test(supper[0]), "and by then he has been", supper[0]);
  await leave();

  // ---------------------------------------------------------------- overheard
  const banter = async () => (await V("speech")).banter;
  const scene = async (id, x, z, at) => {
    // out of earshot first, so that nobody is halfway through something else
    await V("teleport", 40, 40, "over");
    await until(async () => (await banter()).on === "rest", 10000);
    await V("teleport", x, z, "over");
    await V("aim", ...at);
    // asked for until it takes: whoever has only just come into sight is not free to go anywhere yet
    if (!(await until(async () => (await V("speech", id)).banter.scene === id, 8000))) return null;
    return until(async () => { const s = await V("speech"); return s.banter.on === "talk" && s.banter.line >= 0 && s; }, 60000);
  };
  const on = await scene("hf_sword", 2.4, -0.4, [5.8, -4]);
  check(on, "Mara walks over to Corrin and they talk", on?.banter ?? (await banter()));
  // theirs, and not the good morning of somebody passing by
  const SWORD = /worst sword|You made it|difficult week|another like it|asking for it|Four crowns|robbery|third time/;
  // on a phone held upright their heads are behind the HUD more often than not, and then the words are at the foot already
  const overhead = () => page.evaluate(([re, upright]) => {
    const heads = [...document.querySelectorAll(".vm-npc")].filter((e) => +e.style.opacity > 0.9).map((e) => e.querySelector("p").textContent);
    return [...heads, ...(upright ? [...document.querySelectorAll(".vm-caption")].map((e) => e.textContent) : [])].find((t) => new RegExp(re).test(t));
  }, [SWORD.source, height > width]);
  const over = await until(overhead, 30000);
  check(over, `their words are over their heads${height > width ? ", or below when the HUD is in the way" : ""}`, over);
  await snap("overheard", overhead);
  await V("aim", 2.4, 30); // turn your back on them
  const below = () => page.evaluate(() => document.querySelector(".vm-captions .vm-caption")?.textContent);
  const foot = await until(below, 30000);
  check(/^(Mara|Corrin): /.test(foot ?? "") && SWORD.test(foot), "with your back turned they are read at the foot of the screen", foot);
  await snap("subtitle", below);
  await V("teleport", 40, 40, "over");
  check(await until(async () => (await banter()).on === "rest", 10000), "they are left to it when you walk off");

  // ---------------------------------------------------------------- settings, and what is kept
  await page.keyboard.press("Escape");
  await until(async () => (await mode()) === "pause", 5000);
  await until(() => page.evaluate(() => !!document.querySelector('[aria-label="Subtitle size"]')) || h.click("^Settings$").then(() => false), 8000);
  const press = (group, name) => page.evaluate(([g, n]) => { const b = [...document.querySelectorAll(`[aria-label="${g}"] button`)].find((x) => x.textContent === n); b?.click(); return !!b; }, [group, name]);
  check((await press("Who gets subtitles", "Everyone and sounds")) && (await press("Subtitle size", "Large")), "subtitles can be set");
  await page.evaluate(() => document.querySelector('[aria-label="Subtitle size"]')?.scrollIntoView({ block: "center" }));
  await snap("settings");
  await page.reload();
  await h.enter("Wayfarer");
  await ready();
  const kept = await page.evaluate(() => JSON.parse(localStorage.getItem("veyrmarch.captions")));
  check(kept?.show === "all" && kept?.size === "l", "the subtitle settings are kept", kept);
  const after = await talk("v1"), v = await V("talkView");
  check(!after.some((t) => /Have you seen a goat/.test(t)) && v.choices.some((c) => /Tell me about Agnes/.test(c.text)), "Harl remembers, after a reload, that it is settled", after);
  await leave();
  check(speech.length === 0 || (await V("speech")).lines > 0, "nothing is fetched that was never recorded", speech.length);
} catch (e) {
  fails.push(e.message);
  console.log(`FAIL ${e.message}`);
  await snap("failed").catch(() => {});
}
check(!h.errors.length, "no errors in the console", h.errors.slice(0, 5));
await h.browser.close();
console.log(fails.length ? `\n${fails.length} failed` : "\nall ok");
process.exit(fails.length ? 1 : 0);
