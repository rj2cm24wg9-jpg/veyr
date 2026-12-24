// A hero's progress, there and back: pick, turn and confirm a hero, enter the world as them, play Tanic's first
// errand to its reward, save and quit, and find that progress on the character list, also after a reload.
// Menus are pressed with a real mouse, or real touches at the phone sizes; the walking between places is skipped.
//   node scripts/hero-journey.mjs --url http://127.0.0.1:4173/ --out DIR [--size desktop|phone|portrait|small]
import { mkdirSync } from "node:fs";
import { arg, open } from "./lib/harness.mjs";

const out = arg("out", "/tmp/hero-journey"), url = arg("url", "http://127.0.0.1:4173/"); mkdirSync(out, { recursive: true });
const size = arg("size", "desktop"), phone = size !== "desktop", tag = size;
const h = await open({ url, width: { desktop: 1280, phone: 844, portrait: 390, small: 568 }[size], height: { desktop: 720, phone: 390, portrait: 844, small: 320 }[size], quality: "low", touch: phone });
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
const journey = async () => (await p.locator(".vm-card.sel .vm-journey").innerText()) + "\n" + (await p.locator(".vm-select-plate").innerText());
/** The plate beside the hero: whole, on screen, clear of the list, and its action a full-size target with nothing over it. */
const plate = async (when) => {
  const bad = await p.evaluate(() => {
    const r = (q) => document.querySelector(q).getBoundingClientRect(), a = r(".vm-select-plate"), l = r(".vm-select-panel"), b = r(".vm-select-plate .vm-mbtn"), bad = [];
    if (a.left < 0 || a.top < 0 || a.right > innerWidth || a.bottom > innerHeight) bad.push("off screen");
    if (a.left < l.right && l.left < a.right && a.top < l.bottom && l.top < a.bottom) bad.push("over the list");
    if (b.height < 44 || b.width < 120) bad.push(`action ${b.width}x${b.height}`);
    if (!document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2)?.closest(".vm-select-plate .vm-mbtn")) bad.push("action covered");
    // every word of it, not only its frame: nothing cut at an edge or left below a scroll
    const q = document.querySelector(".vm-select-plate"), w = document.createTreeWalker(q, NodeFilter.SHOW_TEXT), g = document.createRange();
    if (q.scrollHeight > q.clientHeight + 1) bad.push(`scrolls ${q.scrollHeight} in ${q.clientHeight}`);
    while (w.nextNode()) { if (w.currentNode.parentElement.tagName === "STYLE") continue; g.selectNodeContents(w.currentNode); const t = g.getBoundingClientRect(); if (t.left < a.left || t.right > a.right || t.top < a.top || t.bottom > a.bottom) bad.push(`cut: ${w.currentNode.data}`); }
    return bad;
  });
  check(bad.length === 0, `${when}: the plate fits beside the hero and its action can be pressed (${bad})`);
};
/** The words on the way in, read the moment they show: all of them on the screen, and nothing cut off. */
const arrival = () => p.waitForFunction(() => {
  const e = document.querySelector(".vm-arrival"); if (!e) return null;
  const r = e.closest(".vm-panel").getBoundingClientRect(), w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT), g = document.createRange(), bad = [];
  if (r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight) bad.push("off screen");
  while (w.nextNode()) { if (w.currentNode.parentElement.tagName === "STYLE") continue; g.selectNodeContents(w.currentNode); const t = g.getBoundingClientRect(); if (t.left < r.left || t.right > r.right || t.top < r.top || t.bottom > r.bottom) bad.push(`cut: ${w.currentNode.data}`); }
  return { text: e.innerText.replace(/\n+/g, " | "), keys: [...e.querySelectorAll("kbd")].map((k) => (k.querySelector("svg") ? "button" : k.textContent)), bad };
}, null, { polling: 50 }).then((v) => v.jsonValue());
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
/** The card that meets a hero in the world: its words, whether all of it is on the screen, and anything of the game's it lies over. */
const landed = async (n) => {
  await p.waitForSelector(".vm-landed.on", { timeout: 90000 }); await p.waitForTimeout(700); await shot(n);
  const v = await p.evaluate(() => { const e = document.querySelector(".vm-landed"), a = e.firstElementChild.getBoundingClientRect(); return { text: e.innerText.replace(/\s+/g, " "), whole: a.left >= 0 && a.top >= 0 && a.right <= innerWidth && a.bottom <= innerHeight,
    over: [...document.querySelectorAll(".vm-hud *, .vm-cluster *, .vm-stick-ghost, .vm-toast, .vm-tip, .vm-prompt, .vm-toy, .vm-banner, button")].filter((o) => { const b = o.getBoundingClientRect(); return !o.closest(".vm-landed") && !o.children.length && b.width && getComputedStyle(o).visibility !== "hidden" && b.left < a.right && a.left < b.right && b.top < a.bottom && a.top < b.bottom; }).map((o) => String(o.className?.baseVal ?? o.className) || o.tagName) }; });
  await p.waitForSelector(".vm-landed", { state: "detached", timeout: 60000 }); return v;
};
/** What a new hero's card tells of their start, and whether every line of it can be seen: on the screen, and under nothing. */
const begins = () => p.evaluate(() => { const b = document.querySelector(".vm-card.sel .vm-beginning"); return { text: b?.innerText ?? "", clear: !!b && [...b.querySelectorAll("i, b")].every((e) => { const r = e.getBoundingClientRect(); return [[r.left + 1, r.top + 1], [r.right - 1, r.bottom - 1]].every(([x, y]) => { const t = document.elementFromPoint(x, y); return !!t && b.contains(t); }); }) }; });
/** Nothing in the panel is cut off sideways or drawn outside the screen. */
const fits = () => p.evaluate(() => [...document.querySelectorAll(".vm-left-off, .vm-select-plate, .vm-journey, .vm-journey *:not(button), .vm-card.sel button, .vm-hero-panel .vm-mbtn")]
  .filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.left < 0 || r.right > innerWidth + 0.5 || e.closest(".vm-journey") && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== "inline"); }).map((e) => e.className || e.tagName));
try {
  await p.goto(url); await p.waitForSelector(".vm-title");
  await button("Single Player"); await button("New Character"); await p.waitForSelector(".vm-heroes"); await p.waitForTimeout(2500);
  const start = await p.locator(".vm-heroes .vm-journey").innerText();
  check(/you start at level 1 with\s+Village Wool\s+Bare fists\s+Empty bag/i.test(start), `the picker says in plain words what they carry (${start.replace(/\n+/g, " | ")})`);
  check( /Read the noticeboard/.test(start) && /sends you to Tanic/.test(start) && /80 XP · 10 crowns · the ember/.test(start), "the picker tells where a new hero starts and what the first errand pays");
  check(["Stone Knife", "Leather", "Stone Pick", "Copper Sword"].every((g, i, all) => start.indexOf(g) > (i ? start.indexOf(all[i - 1]) : 0)), "it shows the gear the first session earns, in order");
  const seen = await p.evaluate(() => { const r = (q) => document.querySelector(q).getBoundingClientRect(), f = r(".vm-first"), a = r(".vm-hero-panel .vm-creator-actions"); return { f: [f.top, f.bottom], a: [a.top, a.bottom], h: innerHeight }; });
  check(seen.f[0] >= 0 && seen.f[1] <= seen.a[0] + 0.5 && seen.a[1] <= seen.h, `the whole promise and Create show together without scrolling (${JSON.stringify(seen)})`);
  check((await fits()).length === 0, `it fits (${await fits()})`);
  await p.waitForTimeout(5000); await settle(6); await shot("1-picker");
  // the main button is never a dead end: with no name it asks for one and leads to the box
  const main = p.locator(".vm-hero-panel .vm-mbtn.primary"), naming = () => p.evaluate(() => { const r = (q) => document.querySelector(q).getBoundingClientRect(), n = r(".vm-heroes input"), a = r(".vm-hero-panel .vm-creator-actions"), b = r(".vm-hero-panel .vm-mbtn.primary"); return { typing: document.activeElement?.id, name: [n.top, n.bottom], panel: r(".vm-hero-panel").top, bar: a.top, main: [b.right, b.bottom], back: r(".vm-hero-panel .vm-mbtn").top - b.top, w: a.right, h: innerHeight }; });
  const clear = (n) => n.typing === "vm-creator-name" && n.name[0] >= n.panel && n.name[1] <= n.bar + 0.5 && n.main[0] <= n.w + 0.5 && n.main[1] <= n.h;
  check(/^name your hero$/i.test(await main.innerText()) && await main.isEnabled(), `with no name the main button asks for one (${await main.innerText()})`);
  await press(".vm-hero-panel .vm-mbtn.primary"); const asked = await naming();
  check(clear(asked) && asked.back === 0, `pressing it leads to the name box, in full view above the buttons (${JSON.stringify(asked)})`); await settle(3); await shot("1-name");
  await p.keyboard.press("Enter"); await p.waitForSelector(".vm-heroes .vm-err");
  check(/give your character a name/i.test(await p.locator(".vm-heroes .vm-err").innerText()), "Enter on an empty box says what is missing");
  await p.keyboard.type("Tester"); check(!(await p.locator(".vm-heroes .vm-err").count()), "and typing clears it"); const named = await naming();
  check(clear(named) && /^create$/i.test(await main.innerText()), `typing a name there makes it Create (${await main.innerText()})`);
  check((await p.locator(".vm-hero-hint").innerText()) === "Tester", "and the name stands by the hero as it is typed"); await settle(3); await shot("1-named");
  await p.keyboard.press("Enter");
  await p.waitForSelector(".vm-select .vm-journey"); await p.waitForTimeout(2500);
  const fresh = await journey();
  check(!(await p.locator(".vm-left-off").count()), "someone who has not set out has left off nowhere");
  check(/Aldric/.test(fresh) && /0 \/ [\d,]+ XP to level 2/.test(fresh) && /Read the noticeboard/.test(fresh) && /sends you to Tanic/.test(fresh) && !/since you set out/i.test(fresh), "the list names the hero, an empty level bar and the first step, with no news yet");
  check((await fits()).length === 0, `it fits (${await fits()})`); await settle(3); await shot("2-list-new");
  check(/you carry\s+Village Wool\s+Bare fists\s+Empty bag/i.test(fresh), "the plate says what this hero carries");
  const start2 = await begins(); check(/yours in hearthfen\s+Bedroll\s+Chest\s+first to make\s+Stone Knife\s+2 Flint\s+1 Wood/i.test(start2.text) && start2.clear, `their card says what waits for them and the first tool to make, all of it in view (${JSON.stringify(start2)})`);
  await plate("new hero"); check(/begin on the kingsroad/i.test(fresh) && /Something dead is standing on the bridge/.test(fresh), "a new hero's action names where they begin, and the plate what is there");
  const inward = arrival(); await press(".vm-select-plate .vm-mbtn"); await p.waitForSelector(".vm-select-plate", { state: "detached" }); await p.waitForTimeout(400);
  check(!(await p.locator('button:text-matches("^(New World|Create)", "i")').count()), "and one press begins, with no world to name or choose first");
  const first = await inward;
  check(/Kingsroad/i.test(first.text) && /Strike/.test(first.text) && /Roll/.test(first.text) && /Read the noticeboard/.test(first.text) && first.bad.length === 0, `the way in tells where they are, how to fight and what comes next (${JSON.stringify(first)})`);
  check(first.keys.join() === (phone ? "button,button" : "J,Space"), `with this device's own controls (${first.keys})`);
  check(/You carry \| Village Wool \| Bare fists \| Empty bag/i.test(first.text), "and the kit from their card comes with them");
  await until(async () => (await p.evaluate(() => window.__veyr?.state?.().mode)) === "play", "in the world", 600);
  await settle(6); await shot("3-world");
  const kit = await V("state"); check(kit.items.join() === "arm_cloth:1", `and in the world they carry exactly that, and no weapon (${kit.items})`);
  const road = await V("state"); check(road.x > 80 && Math.abs(road.z) < 5, `they stand on the bridge they were told of (${road.x.toFixed(0)},${road.z.toFixed(0)})`);
  await V("teleport", road.x - 40, 0, "over"); // running off ends the scene, as losing does
  await until(async () => Math.hypot((await V("state")).x + 7, (await V("state")).z + 11) < 4, "they wake in Hearthfen");
  await until(async () => /Read the noticeboard/.test(await p.evaluate(() => document.querySelector(".vm-tracker")?.textContent ?? "")), "the tracker asks for the step they were promised");
  check(true, "they wake in Hearthfen and the tracker asks for the step they were promised");
  const woke = await landed("3b-hearthfen"), has = await V("state");
  check(/^You wake as Tester Village Wool Bare fists Empty bag First Read the noticeboard/i.test(woke.text) && has.items.join() === "arm_cloth:1", `their card meets them there: the same hero, kit and first goal, as the bag bears out (${woke.text})`);
  check(woke.whole && !woke.over.length, `whole, over nothing of the game's, and gone again by itself (${woke.over})`);
  const objective = (await V("objective")).text;
  check(/Tanic/.test(objective), `the world asks for the same first step (${objective})`);
  for (const [what, x, z, says] of [["bedroll", -7.4, -11.3, /your bedroll/i], ["chest", -7.9, -15.6, /your chest/i]]) {
    await V("teleport", x + 1, z, "over"); await V("face", -Math.PI / 2); await settle(4);
    await until(async () => says.test((await V("perspective")).prompt ?? ""), `the ${what} answers`);
    check(true, `the ${what} their card promised is there in Hearthfen`);
  }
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
  // leave from somewhere other than the start, so that going back there means something
  for (let i = 1; i <= 3; i++) { await V("teleport", 6, 9.5 + i * 14, "over"); await settle(4); await V("beat"); await p.waitForTimeout(3500); }
  const stood = await V("state"), stoodIn = await p.evaluate(() => JSON.parse(localStorage.getItem(Object.keys(localStorage).find((k) => k.startsWith("veyrmarch.leftoff."))) ?? "{}").place);
  check(stoodIn === "The Giant Forest", `they leave from ${stoodIn}`);
  if (phone) await press('[aria-label="Menu"]'); else await p.keyboard.press("Escape");
  await p.waitForSelector(".vm-game-menu"); await button("Save and quit");
  const back = async (when) => {
    await p.waitForSelector(".vm-select .vm-journey"); await p.waitForTimeout(2500);
    const j = await journey();
    check(/since you set out/i.test(j) && /The Bell Rang finished/.test(j) && /\+\d+ XP/.test(j) && /\+10 crowns/.test(j), `${when}: the list tells what the visit earned`);
    check(/1 quest done/.test(j) && /Speak to Sera/.test(j) && !/\b0 \/ /.test(j), `${when}: the bar has moved and Sera is next`);
    const both = await p.evaluate(() => { const top = (e) => { const r = e.getBoundingClientRect(), t = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return r.height >= 44 && r.bottom <= innerHeight && !!t && e.contains(t); };
      return { who: document.querySelector(".vm-plate-who").innerText, kit: document.querySelector(".vm-select-plate .vm-kit").innerText, cont: top(document.querySelector(".vm-select-plate .vm-mbtn")), fresh: top(document.querySelector(".vm-select .vm-creator-actions .vm-mbtn")) }; });
    check(/Tester/.test(both.who) && /Level 1/.test(both.who) && /Stone Knife\s+Village Wool/.test(both.kit), `${when}: the plate names the hero, level and gear (${JSON.stringify(both)})`);
    check(both.cont && both.fresh, `${when}: Continue and New Character can both be pressed without scrolling`);
    await plate(when); check(/Day 1, morning/.test(j) && /continue in the giant forest/i.test(j), `${when}: the plate tells the world's hour and names where they resume`);
    const left = await p.locator(".vm-card.sel .vm-left-off").innerText();
    check(/left off\s*The Giant Forest · Day 1, morning/i.test(left), `${when}: the card tells where and when they left off (${left})`);
    console.log("     " + j.replace(/\n+/g, " | "));
    check((await fits()).length === 0, `${when}: it fits (${await fits()})`);
  };
  await back("on return"); await p.locator(".vm-card.sel").scrollIntoViewIfNeeded(); await settle(3); await shot("5-list-progress");
  await p.goto(url); await p.waitForSelector(".vm-title"); await button("Single Player"); await back("after a reload");
  // the list's preview is the picker's turntable: turn, then come in close
  const [x, y] = { desktop: [900, 380], phone: [540, 150], portrait: [195, 200], small: [440, 50] }[size];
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
  await button("New Character"); await p.waitForSelector(".vm-heroes"); await p.locator(".vm-heroes input").fill("tester"); await button("Create$");
  await p.waitForSelector(".vm-heroes .vm-err"); const no = await p.evaluate(() => { const e = document.querySelector(".vm-heroes .vm-err"), r = e.getBoundingClientRect(); return { text: e.textContent, top: r.top, bottom: r.bottom, h: innerHeight, seen: e.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)) }; });
  check(/already have a character called tester/i.test(no.text) && no.seen && no.top >= 0 && no.bottom <= no.h, `a name already taken is refused where it can be read (${JSON.stringify(no)})`); await settle(3); await shot("8-name-taken");
  await press('.vm-hero-roster button[title="The Unmarked"]'); await p.locator('.vm-heroes [aria-label="Coat colour 4"]').evaluate((e) => e.scrollIntoView({ block: "center" })); await press('.vm-heroes [aria-label="Coat colour 4"]');
  await p.locator(".vm-heroes input").fill("Second"); await button("Create$");
  await p.waitForFunction(() => document.querySelector(".vm-card.sel b")?.textContent === "Second"); await p.waitForTimeout(2500); await shot("8-two-heroes");
  const others = await p.evaluate(() => [...document.querySelectorAll(".vm-select-cards .vm-card")].map((e) => `${e.querySelector("b").textContent}: ${e.querySelector(".vm-left-off")?.textContent ?? "-"}`));
  check(/choose a world/i.test(await p.locator(".vm-select-plate .vm-mbtn").innerText()), "with a world already there, a second new hero is asked to choose");
  check(others.length === 2 && others.some((o) => /^Tester: Left off The Giant Forest/.test(o)) && others.includes("Second: -"), `every returning hero's card tells it (${others.join("; ")})`);
  // from beside the hero: the arrows show each one's body, name and next step, before anyone enters the world
  const on = () => p.evaluate(() => { const q = (s) => document.querySelector(s), l = q(".vm-select-plate"), b = [...l.querySelectorAll(".vm-plate-turn, .vm-mbtn")].map((e) => e.getBoundingClientRect()), r = l.getBoundingClientRect(), c = q(".vm-card.sel").getBoundingClientRect(); return { name: q(".vm-plate-who b").textContent, card: q(".vm-card.sel .vm-card-main b").textContent, count: q(".vm-plate-who em")?.textContent, go: q(".vm-select-plate .vm-mbtn").textContent, cut: Math.max(0, l.scrollHeight - l.clientHeight), inside: b.length === 3 && b.every((x) => x.left >= r.left && x.right <= r.right && x.top >= 0 && x.bottom <= innerHeight), cardShows: c.top < innerHeight && c.bottom > 0 }; });
  const body = { desktop: [760, 200, 150, 400], phone: [470, 120, 110, 200], portrait: [140, 110, 110, 160], small: [332, 110, 50, 170] }[size];
  const figure = async () => { await settle(8); const png = (await p.screenshot({ clip: { x: body[0], y: body[1], width: body[2], height: body[3] } })).toString("base64"); return p.evaluate(async (b) => { const i = new Image(); i.src = "data:image/png;base64," + b; await i.decode(); const c = document.createElement("canvas"); c.width = 8; c.height = 16; const x = c.getContext("2d"); x.drawImage(i, 0, 0, 8, 16); return [...x.getImageData(0, 0, 8, 16).data].filter((_, k) => k % 4 < 3); }, png); };
  const apart = (a, b) => a.reduce((n, v, k) => n + Math.abs(v - b[k]), 0) / a.length;
  const two = await on(), b1 = await figure(), b2 = await figure();
  check(two.name === "Second" && /^[12] \/ 2$/.test(two.count ?? ""), `with two heroes the plate counts them (${JSON.stringify(two)})`);
  const kitOf = () => p.locator(".vm-select-plate .vm-kit").innerText(), newKit = await kitOf(), newStart = await begins();
  check(/Village Wool\s+Bare fists\s+Empty bag/.test(newKit) && newStart.clear && /Stone Knife\s+2 Flint\s+1 Wood/.test(newStart.text), `the new hero's kit and first tool are told, in view (${JSON.stringify([newKit, newStart])})`);
  check(two.cut === 0 && two.inside, "and its arrows and its press all fit, with nothing to scroll");
  await press('.vm-plate-turn[aria-label^="Next"]'); const other = await on(); await p.waitForTimeout(2500); const a1 = await figure(); await shot("8-switched");
  check(other.name === "Tester" && other.card === "Tester" && other.count !== two.count && /continue in the giant forest/i.test(other.go) && other.cut === 0 && other.inside && other.cardShows, `next shows the other hero at once: name, card and what their press does (${JSON.stringify(other)})`);
  const oldKit = await kitOf(); check(/Stone Knife\s+Village Wool\s+(\d+ in the bag|Empty bag)/.test(oldKit) && !(await p.locator(".vm-beginning").count()) && /Speak to Sera/.test(await p.locator(".vm-select-plate").innerText()), `with their own kit and next step, and nothing of a beginner's (${oldKit.replace(/\n+/g, " | ")})`);
  check(apart(b1, a1) > 6 && apart(b1, a1) > 2 * apart(b1, b2), `and their own body stands there (${apart(b1, a1).toFixed(1)} apart, against ${apart(b1, b2).toFixed(1)} for one hero breathing)`);
  if (phone) await press('.vm-plate-turn[aria-label^="Previous"]'); else await p.keyboard.press("ArrowLeft");
  await p.waitForFunction(() => document.querySelector(".vm-plate-who b").textContent === "Second"); await p.waitForTimeout(2500); const b3 = await figure();
  check(apart(b1, b3) < apart(a1, b3), `and back again (${apart(b1, b3).toFixed(1)} from the first look, ${apart(a1, b3).toFixed(1)} from the other hero)`);
  check((await kitOf()) === newKit && (await p.locator(".vm-beginning").count()) === 1 && /Read the noticeboard/.test(await p.locator(".vm-select-plate").innerText()), "with the first hero's kit and first goal again");
  await press(".vm-card:not(.sel) .vm-card-main"); await p.waitForFunction(() => /continue in/i.test(document.querySelector(".vm-select-plate .vm-mbtn")?.textContent)); await p.waitForTimeout(1500);
  const homeward = arrival(); await press(".vm-select-plate .vm-mbtn"); const second = await homeward;
  check(/The Giant Forest/.test(second.text) && /Day 1, morning/.test(second.text) && /Speak to Sera/.test(second.text) && !/Kingsroad/i.test(second.text) && second.bad.length === 0, `the way back in tells where and when they resume, and what is next (${JSON.stringify(second)})`);
  await until(async () => (await p.evaluate(() => window.__veyr?.state?.().mode)) === "play", "back in the world", 600);
  const met = await landed("9-resumed"), again = await V("state");
  check(/The Giant Forest · Tester Stone Knife Village Wool \d+ in the bag Next Speak to Sera/i.test(met.text) && again.items.some((i) => i.startsWith("wpn_stone_knife")), `the hero chosen after switching is the one who arrives, with their own kit and next step (${met.text})`);
  check(met.whole && !met.over.length, `whole, and over nothing of the game's (${met.over})`);
  check(Math.hypot(again.x - stood.x, again.z - stood.z) < 6 && again.zone === stood.zone, `one press takes them back to where they stood (${stood.x.toFixed(0)},${stood.z.toFixed(0)} to ${again.x.toFixed(0)},${again.z.toFixed(0)})`);
  check(h.errors.length === 0, `no page errors (${h.errors.slice(0, 3).join(" | ")})`);
} catch (e) { check(false, e.message.slice(0, 500)); await shot("fail").catch(() => {}); } finally { await h.browser.close(); }
process.exit(failed ? 1 : 0);
