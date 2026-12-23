// A hero's progress, there and back: pick, turn and confirm a hero, enter the world as them, play Tanic's first
// errand to its reward, save and quit, and find that progress on the character list, also after a reload.
// Menus are pressed with a real mouse, or real touches with --phone 1; the walking between places is skipped.
//   node scripts/hero-journey.mjs --url http://127.0.0.1:4173/ --out DIR [--phone 1]
import { mkdirSync } from "node:fs";
import { arg, open } from "./lib/harness.mjs";

const out = arg("out", "/tmp/hero-journey"), url = arg("url", "http://127.0.0.1:4173/"); mkdirSync(out, { recursive: true });
const phone = !!arg("phone", ""), tag = phone ? "phone" : "desktop";
const h = await open({ url, width: phone ? 844 : 1280, height: phone ? 390 : 720, quality: "low", touch: phone });
const { page: p, V, settle } = h, t0 = Date.now();
p.setDefaultTimeout(60000);
let failed = 0;
const check = (ok, what) => { console.log(`${ok ? "ok   " : "FAIL "}${tag} ${Math.round((Date.now() - t0) / 1000)}s: ${what}`); if (!ok) failed++; };
const shot = async (n) => {
  const clear = await p.waitForFunction(() => !(Number(document.querySelector(".vm-fade")?.style.opacity) > 0), null, { timeout: 20000 }).catch(() => null);
  if (!clear) check(false, `${n}: the screen is still faded to black`);
  await p.screenshot({ path: `${out}/${tag}-${n}.png` });
};
/** A real press, where the control is drawn. It fails if something else lies over it. */
const press = async (sel, timeout = 60000) => {
  const l = p.locator(sel).first(); await l.waitFor({ timeout }); await l.evaluate((e) => e.scrollIntoView({ block: "nearest" })); // some bob, so never wait for them to be still
  const b = await l.boundingBox(), x = b.x + b.width / 2, y = b.y + b.height / 2;
  const hit = await l.evaluate((e, [x, y]) => { const t = document.elementFromPoint(x, y); return e === t || e.contains(t) || !!t?.contains(e); }, [x, y]);
  if (!hit) throw new Error(`${sel} is covered`);
  await (phone ? p.touchscreen.tap(x, y) : p.mouse.click(x, y));
};
const button = (t) => press(`button:text-matches("^${t}", "i")`);
const until = async (ok, what, tries = 90) => { for (let i = 0; i < tries; i++) { if (await ok()) return; await p.waitForTimeout(400); } throw new Error("never: " + what); };
const journey = () => p.locator(".vm-card.sel .vm-journey").innerText();
const count = async (id) => Number((await V("state")).items.find((s) => s.startsWith(id + ":"))?.split(":")[1] ?? 0);
async function talkTanic() {
  await until(async () => {
    if ((await V("state")).mode === "talk") return true;
    const n = await V("npc", "tanic"); await V("teleport", n.x + 1.2, n.z, "over"); await V("face", -Math.PI / 2); await settle(3); await V("beat");
    if (!/Tanic/.test(await p.evaluate(() => document.querySelector(".vm-prompt")?.textContent ?? ""))) return false; // still by the bedroll: E would rest
    if (phone) await press(".vm-prompt", 1500).catch(() => {}); else await p.keyboard.press("KeyE");
    await settle(2); return (await V("state")).mode === "talk";
  }, "Tanic answers");
  await until(async () => { if ((await V("state")).mode !== "talk") return true; const t = await V("talkView"); if (t?.choices.length && !t.more) await V("choose", t.choices.at(-1).i); else await V("press", "talk"); return false; }, "the talk ends");
}
async function gather(kind, id, n) {
  await until(async () => {
    if ((await count(id)) >= n) return true;
    const s = await V("state"), at = (await V("nodes", kind)).filter((k) => k.left > 0 && !k.id.startsWith("oak")).sort((a, b) => Math.hypot(a.x - s.x, a.z - s.z) - Math.hypot(b.x - s.x, b.z - s.z))[0];
    await V("teleport", at.x + 1, at.z, "over"); await V("face", -Math.PI / 2); await settle(3); await V("interact"); await settle(3); return false;
  }, `${n} ${id}`, 40);
}
/** Nothing in the panel is cut off sideways or drawn outside the screen. */
const fits = () => p.evaluate(() => [...document.querySelectorAll(".vm-left-off, .vm-journey, .vm-journey *, .vm-card.sel button, .vm-hero-panel .vm-mbtn")]
  .filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.left < 0 || r.right > innerWidth + 0.5 || e.closest(".vm-journey") && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== "inline"); }).map((e) => e.className || e.tagName));
try {
  await p.goto(url); await p.waitForSelector(".vm-title");
  await button("Single Player"); await button("New Character"); await p.waitForSelector(".vm-heroes"); await p.waitForTimeout(2500);
  const start = await p.locator(".vm-heroes .vm-journey").innerText();
  check(/starts at level 1/i.test(start) && /Speak to Tanic/.test(start) && /80 XP · 10 crowns · the ember/.test(start), "the picker tells where a new hero starts and what the first errand pays");
  check((await fits()).length === 0, `it fits (${await fits()})`);
  await p.locator(".vm-heroes .vm-journey").scrollIntoViewIfNeeded(); await settle(3); await shot("1-picker");
  await p.locator(".vm-heroes input").fill("Tester"); await button("Create$");
  await p.waitForSelector(".vm-select .vm-journey"); await p.waitForTimeout(2500);
  const fresh = await journey();
  check(!(await p.locator(".vm-left-off").count()), "someone who has not set out has left off nowhere");
  check(/Aldric/.test(fresh) && /0 \/ [\d,]+ XP to level 2/.test(fresh) && /Speak to Tanic/.test(fresh) && !/since you set out/i.test(fresh), "the list names the hero, an empty level bar and the first step, with no news yet");
  check((await fits()).length === 0, `it fits (${await fits()})`); await settle(3); await shot("2-list-new");
  check(await p.evaluate(() => [".vm-card.sel .vm-mbtn.primary", ".vm-card.sel .vm-journey"].every((q) => { const r = document.querySelector(q).getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; })), "Play and the progress show without scrolling");
  await press(".vm-card.sel .vm-mbtn.primary"); await button("(New World|Create)"); await button("Create");
  await until(async () => (await p.evaluate(() => window.__veyr?.state?.().mode)) === "play", "in the world", 600);
  await settle(6); await shot("3-world");
  const objective = (await V("objective")).text;
  check(/Tanic/.test(objective), `the world asks for the same first step (${objective})`);
  await V("renderMin", 6); await V("setHour", 11); await talkTanic();
  await gather("flint", "mat_flint", 2); await gather("wood", "mat_wood", 1);
  if (phone) await V("press", "bag"); else await p.keyboard.press("KeyI");
  await p.waitForSelector(".vm-panel.bag");
  const craft = 'button[aria-label^="Craft Stone Knife"]:not([disabled])';
  if (!(await p.locator(craft).count())) await p.evaluate(() => [...document.querySelectorAll(".vm-panel.bag button")].find((b) => /^Craft/.test(b.textContent.trim()) && !b.classList.contains("vm-mbtn")).click());
  await press(craft); await until(async () => (await count("wpn_stone_knife")) > 0, "the knife is made"); await V("press", "bag");
  await talkTanic();
  await until(async () => /Sera/.test((await V("objective")).text ?? ""), "Tanic pays and Sera is next");
  await V("renderMin", 1); await settle(4); await shot("4-rewarded"); check(true, "Tanic's errand is done in the world");
  if (phone) await press('[aria-label="Menu"]'); else await p.keyboard.press("Escape");
  await p.waitForSelector(".vm-game-menu"); await button("Save and quit");
  const back = async (when) => {
    await p.waitForSelector(".vm-select .vm-journey"); await p.waitForTimeout(2500);
    const j = await journey();
    check(/since you set out/i.test(j) && /The Bell Rang finished/.test(j) && /\+\d+ XP/.test(j) && /\+10 crowns/.test(j), `${when}: the list tells what the visit earned`);
    check(/1 quest done/.test(j) && /Speak to Sera/.test(j) && !/\b0 \/ /.test(j), `${when}: the bar has moved and Sera is next`);
    const left = await p.locator(".vm-card.sel .vm-left-off").innerText();
    check(/left off\s*Hearthfen · Day 1, morning/i.test(left), `${when}: the card tells where and when they left off (${left})`);
    console.log("     " + j.replace(/\n+/g, " | "));
    check((await fits()).length === 0, `${when}: it fits (${await fits()})`);
  };
  await back("on return"); await p.locator(".vm-card.sel").scrollIntoViewIfNeeded(); await settle(3); await shot("5-list-progress");
  await p.goto(url); await p.waitForSelector(".vm-title"); await button("Single Player"); await back("after a reload");
  // the list's preview is the picker's turntable: turn, then come in close
  const [x, y] = phone ? [640, 200] : [900, 380];
  if (phone) {
    const cdp = await p.context().newCDPSession(p), touch = (type, pts) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
    await touch("touchStart", [[x, y]]); for (let i = 1; i <= 6; i++) await touch("touchMove", [[x + i * 15, y]]); await touch("touchEnd", []); await settle(4); await shot("6-turned");
    await touch("touchStart", [[x - 30, y], [x + 30, y]]); for (let i = 1; i <= 8; i++) await touch("touchMove", [[x - 30 - i * 6, y], [x + 30 + i * 6, y]]); await touch("touchEnd", []);
  } else {
    await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x + 110, y, { steps: 6 }); await p.mouse.up(); await settle(4); await shot("6-turned");
    await p.mouse.wheel(0, -700);
  }
  await settle(8); await shot("7-close");
  // a second hero: the first one's card, no longer the chosen one, still tells where they are
  await button("New Character"); await p.waitForSelector(".vm-heroes"); await p.locator(".vm-heroes input").fill("Second"); await button("Create$");
  await p.waitForFunction(() => document.querySelector(".vm-card.sel b")?.textContent === "Second"); await p.waitForTimeout(2500); await shot("8-two-heroes");
  const others = await p.evaluate(() => [...document.querySelectorAll(".vm-select-cards .vm-card")].map((e) => `${e.querySelector("b").textContent}: ${e.querySelector(".vm-left-off")?.textContent ?? "-"}`));
  check(others.length === 2 && others.some((o) => /^Tester: Left off Hearthfen/.test(o)) && others.includes("Second: -"), `every returning hero's card tells it (${others.join("; ")})`);
  await press(".vm-card:not(.sel) .vm-mbtn.primary"); await p.waitForSelector("text=/Playing as/"); check(true, "Play still answers after turning and zooming");
  check(h.errors.length === 0, `no page errors (${h.errors.slice(0, 3).join(" | ")})`);
} catch (e) { check(false, e.message.slice(0, 500)); await shot("fail").catch(() => {}); } finally { await h.browser.close(); }
process.exit(failed ? 1 : 0);
