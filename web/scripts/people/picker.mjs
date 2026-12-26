// Photographs and measures the two screens where people are chosen:  node scripts/people/picker.mjs --out dir [--people dir | --live] [--only text] [--port 5180]
// Needs the dev server:  npx vite --host 127.0.0.1 --port 5180 --strictPort
// --people: a folder of cut-outs (<id>.webp, and <id>-worn.webp for the armoured ones) to stand in the still hall.
// --live: the game's own hall and people behind the screens instead (software drawing: some seconds each).
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
const arg = (k, d) => { const i = process.argv.indexOf("--" + k); return i > 0 ? process.argv[i + 1] : d; };
const out = arg("out", "/tmp/picker"), port = arg("port", 5180), people = arg("people", ""), only = arg("only", "");
mkdirSync(out, { recursive: true });
const pw = await import(process.env.PLAYWRIGHT || "playwright");
const live = process.argv.includes("--live");
const browser = await pw.chromium.launch(live ? { args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] } : {});
let failed = 0;
const check = (ok, what) => { if (!ok) failed++; console.log((ok ? "  ok   " : "  FAIL ") + what); };

/** Every control and every line of text on the page: is it whole, big enough to press, on top, clear of the others? */
const look = () => {
  const seen = (e) => { const s = getComputedStyle(e); return e.getClientRects().length > 0 && s.visibility !== "hidden" && s.opacity !== "0"; };
  const name = (e) => (e.getAttribute("aria-label") || e.textContent || e.tagName).trim().slice(0, 34);
  /** what is left of a box once the scrolling parts round it have had their cut */
  const shows = (e) => {
    let { left, top, right, bottom } = e.getBoundingClientRect();
    for (let p = e.parentElement; p; p = p.parentElement) if (getComputedStyle(p).overflowY !== "visible") { const b = p.getBoundingClientRect(); left = Math.max(left, b.left); top = Math.max(top, b.top); right = Math.min(right, b.right); bottom = Math.min(bottom, b.bottom); }
    return { left, top, right, bottom };
  };
  const bad = [], controls = [...document.querySelectorAll("button, input:not([hidden]), [role=button]")].filter(seen);
  for (const e of controls) {
    const b = e.getBoundingClientRect(), v = shows(e);
    if (b.width < 43.5 || b.height < 43.5) bad.push(`${name(e)}: ${b.width.toFixed(0)}x${b.height.toFixed(0)} is under 44`);
    if (b.left < -0.5 || b.right > innerWidth + 0.5) bad.push(`${name(e)}: past the side of the window`);
    const room = e.closest(".vm-creator-panel")?.getBoundingClientRect();
    if (room && (b.right > room.right + 0.5 || b.left < room.left - 0.5)) bad.push(`${name(e)}: past the side of its panel`);
    if (v.bottom - v.top < b.height - 1) continue; // further down a list
    const at = document.elementFromPoint((v.left + v.right) / 2, (v.top + v.bottom) / 2);
    if (!at || !(e.contains(at) || at.contains(e))) bad.push(`${name(e)}: covered by ${at?.className}`);
    for (const o of controls) {
      if (o === e || o.contains(e) || e.contains(o)) continue;
      const w = shows(o);
      if (Math.min(v.right, w.right) - Math.max(v.left, w.left) > 1 && Math.min(v.bottom, w.bottom) - Math.max(v.top, w.top) > 1) bad.push(`${name(e)} overlaps ${name(o)}`);
    }
  }
  const lines = [], walk = document.createTreeWalker(document.querySelector(".vm-creator"), NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) {
    const t = walk.currentNode, e = t.parentElement;
    if (!t.textContent.trim() || !seen(e)) continue;
    // words for a screen reader alone
    if ([e, e.parentElement].some((p) => getComputedStyle(p).clipPath === "inset(50%)")) continue;
    const r = document.createRange();
    r.selectNodeContents(t);
    const v = shows(e);
    for (const b of r.getClientRects()) {
      if (b.right > v.right + 1.5 || b.left < v.left - 1.5) bad.push(`"${t.textContent.trim().slice(0, 30)}" is cut at the side`);
      // the last 24 px of a scrolling part fade out on purpose
      const fade = e.closest(".vm-creator-body, .vm-select-cards")?.getBoundingClientRect().bottom - 24;
      if (b.top < v.top - 1 || b.bottom > Math.min(v.bottom + 1, fade || 1e9)) continue;
      lines.push({ text: t.textContent.trim().slice(0, 30), color: getComputedStyle(e).color, x: b.left, y: b.top, w: b.width, h: b.height });
    }
  }
  for (const a of lines) for (const b of lines) if (a.text !== b.text && Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 1 && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 6) bad.push(`"${a.text}" lies over "${b.text}"`);
  const main = [...document.querySelectorAll("button")].find((b) => /^(Create|New Character)$/.test(b.textContent.trim())), m = main.getBoundingClientRect();
  const panel = document.querySelector(".vm-creator-panel").getBoundingClientRect(), scroll = document.querySelector(".vm-creator-body, .vm-select-cards");
  return { bad: [...new Set(bad)], lines, main: m.bottom <= innerHeight && m.top >= 0, panel: [panel.left, panel.top, panel.right, panel.bottom].map(Math.round), more: scroll.scrollHeight - scroll.clientHeight };
};

/** The least contrast of each line of text against the picture that is really behind it (its own letters hidden). */
const contrast = async ({ shot, lines }) => {
  const img = await createImageBitmap(await (await fetch("data:image/png;base64," + shot)).blob()), k = img.width / innerWidth;
  const c = new OffscreenCanvas(img.width, img.height).getContext("2d");
  c.drawImage(img, 0, 0);
  const lum = (r, g, b) => { const f = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  return lines.map((l) => {
    const [r, g, b] = l.color.match(/[\d.]+/g).map(Number), own = lum(r, g, b), d = c.getImageData(l.x * k, l.y * k, Math.max(1, l.w * k), Math.max(1, l.h * k)).data, all = [];
    for (let i = 0; i < d.length; i += 4) { const u = lum(d[i], d[i + 1], d[i + 2]); all.push((Math.max(own, u) + 0.05) / (Math.min(own, u) + 0.05)); }
    return { text: l.text, ratio: all.sort((x, y) => x - y)[Math.floor(all.length * 0.02)] };
  }).sort((x, y) => x.ratio - y.ratio);
};

// the notch and the home bar of a phone, as the page would be told of them
const SIZES = [["1440x900"], ["1024x768"], ["390x844", ":root{--sat:47px;--sab:34px}"], ["844x390", ":root{--sal:47px;--sar:47px;--sab:21px}"], ["375x667", ":root{}"], ["360x740", ":root{}"], ["667x375", ":root{}"]];
const SCREENS = [["create", "screen=create"], ["list", "screen=list&n=6"]];
for (const [size, safe] of SIZES) {
  const [width, height] = size.split("x").map(Number);
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: safe ? 2 : 1, isMobile: !!safe, hasTouch: !!safe });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => check(false, "page error: " + e.message.slice(0, 300)));
  await page.route("**/people-still/*", (r) => { const f = join(people, r.request().url().split("/").pop()); return people && existsSync(f) ? r.fulfill({ contentType: "image/webp", body: readFileSync(f) }) : r.fulfill({ status: 404 }); });
  for (const [screen, query] of SCREENS) {
    const file = `${screen}-${size}`;
    if (only && !file.includes(only)) continue;
    await page.goto(`http://127.0.0.1:${port}/scripts/people/picker.html?${query}${live ? "&live" : ""}`, { waitUntil: "networkidle" });
    if (safe) await page.addStyleTag({ content: safe });
    await page.waitForSelector(".vm-creator button");
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(400);
    if (live) await page.evaluate(() => window.settle());
    await page.screenshot({ path: join(out, file + ".jpg"), type: "jpeg", quality: 90 });
    const seen = await page.evaluate(look);
    await page.addStyleTag({ content: ".vm-creator, .vm-creator * { color: transparent !important; text-shadow: none !important; -webkit-text-fill-color: transparent }" });
    const shot = (await page.screenshot({ type: "png" })).toString("base64"), ratios = await page.evaluate(contrast, { shot, lines: seen.lines });
    console.log(`${file}  panel ${seen.panel.join(",")}  free ${await page.evaluate(() => window.picker().free.map((v) => +v.toFixed(3)).join(","))}  ${seen.more} px further down`);
    check(!seen.bad.length, `controls whole, 44 px, uncovered and apart${seen.bad.length ? ": " + seen.bad.join("; ") : ""}`);
    check(seen.main, "the main button is on screen without scrolling");
    check(ratios[0].ratio >= 4.5, `contrast: least is ${ratios.slice(0, 3).map((r) => `${r.ratio.toFixed(1)} "${r.text}"`).join(", ")}`);
  }
  await ctx.close();
}

// the controls: keys, drag, wheel, two fingers, taps, focus, what a screen reader is told
if (!only || "controls".includes(only)) {
  console.log("controls");
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, hasTouch: true, reducedMotion: "reduce" }), page = await ctx.newPage(), key = (k) => page.keyboard.press(k);
  const open = async (query) => { await page.goto(`http://127.0.0.1:${port}/scripts/people/picker.html?${query}`, { waitUntil: "networkidle" }); await page.waitForSelector(".vm-creator button"); };
  const is = async (what, get, want) => { const got = JSON.stringify(await page.evaluate(get)); check(got === JSON.stringify(want), got === JSON.stringify(want) ? what : `${what}: ${got}, not ${JSON.stringify(want)}`); };
  const who = () => window.picker().who, zoom = () => +window.picker().zoom.toFixed(2), err = () => document.querySelector(".vm-err")?.textContent ?? null;
  const where = () => [...document.querySelectorAll(".vm-creator :is(button, input)")].map((e) => { const b = e.getBoundingClientRect(); return [b.x, b.y, b.width, b.height].map(Math.round).join(); }).join(" ");
  const field = "#vm-creator-name";
  await open("screen=create");
  const still = await page.evaluate(where);
  for (const [k, id] of [["ArrowRight", "edric"], ["ArrowDown", "aldric"], ["ArrowRight", "corin"], ["ArrowRight", "isolde"], ["ArrowRight", "hallam"], ["ArrowLeft", "isolde"], ["ArrowUp", "corin"]]) { await key(k); await is(`${k} goes to ${id}`, who, id); check((await page.evaluate(where)) === still, "  and no control moved"); }
  await is("a screen reader is told", () => { const e = document.querySelector("[aria-live=polite]"); return [e.textContent, e.getAttribute("aria-atomic"), getComputedStyle(e.firstElementChild).display !== "none"]; }, ["Corin Vale The Wanderer", "true", true]);
  await is("nothing is said about the name yet", err, null);
  await page.getByRole("button", { name: "Create, give your character a name first" }).click({ force: true });
  await is("Create without a name says why", err, "Give your character a name.");
  check((await page.evaluate(where)) === still, "  and no control moved");
  await page.locator(".vm-creator-actions .primary").hover({ force: true });
  await page.waitForTimeout(400);
  await is("and it stays unlit under the pointer", () => getComputedStyle(document.querySelector(".vm-creator-actions .primary")).backgroundImage.startsWith("linear-gradient"), true);
  await page.click(field);
  await page.keyboard.type("Wat");
  await is("the reason goes as the name comes", err, null);
  await key("ArrowLeft");
  await is("arrows in the name move the cursor, not the person", who, "corin");
  await key("Enter");
  await is("Enter creates", () => window.made, [["Wat", "corin"]]);
  await page.fill(field, "");
  await page.getByRole("button", { name: "Back" }).click();
  await is("leaving the name empty says why, and Back still answers the same click", () => [document.querySelector(".vm-err")?.textContent, window.made.at(-1)], ["Give your character a name.", "back"]);
  await is("the button is exactly Create once there is a name", () => document.querySelector(".vm-creator-actions .primary").textContent, "Create");
  // drag, wheel, two fingers, tap
  await page.mouse.move(900, 300);
  await page.mouse.down();
  await page.mouse.move(1000, 300, { steps: 5 });
  await page.mouse.up();
  await is("a drag of 100 px turns the person by about a radian and chooses nobody", () => [Math.abs(window.picker().yaw - 1) < 0.12, window.picker().who], [true, "corin"]);
  const steps = [];
  for (let i = 0; i < 8; i++) { await page.mouse.wheel(0, -100); await page.waitForTimeout(30); steps.push(await page.evaluate(zoom)); }
  check(steps.at(-1) === 1 && new Set(steps).size >= 5, `the wheel goes to the face by steps: ${steps.join(" ")}`);
  await page.getByRole("button", { name: "Figure" }).click();
  await is("Figure goes back", zoom, 0);
  const cdp = await ctx.newCDPSession(page), touch = (type, ...xs) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: xs.map((x, id) => ({ x, y: 400, id })) });
  await touch("touchStart", 850);
  await touch("touchStart", 850, 950);
  const apart = [];
  for (const d of [10, 20, 30, 40]) { await touch("touchMove", 850 - d, 950 + d); await page.waitForTimeout(30); apart.push(await page.evaluate(zoom)); }
  await touch("touchEnd");
  check(apart.every((z, i) => z > (apart[i - 1] ?? 0)) && apart[0] < 0.4, `two fingers part and the face comes closer: ${apart.join(" ")}`);
  await is("  and nobody else was chosen", who, "corin");
  await page.getByRole("button", { name: "Figure" }).click();
  await page.waitForTimeout(50);
  const next = await page.evaluate(() => { for (let x = innerWidth - 4; x > 440; x -= 8) { const id = window.at(x, 400); if (id && id !== "corin") return [x, id]; } return null; });
  await page.mouse.click(next[0], 400);
  await is(`a tap on ${next[1]} in the hall chooses them`, who, next[1]);
  // every control in turn by Tab, each with a ring
  await open("screen=create");
  const tabbed = [], bare = [];
  for (let i = 0; i < 40; i++) {
    await key("Tab");
    const f = await page.evaluate(() => { const e = document.activeElement, s = getComputedStyle(e); return e === document.body ? null : { name: e.getAttribute("aria-label") || e.textContent || e.id, ring: (s.outlineStyle !== "none" && parseFloat(s.outlineWidth) >= 2) || s.boxShadow.includes("255, 210, 122") }; });
    if (!f || tabbed.includes(f.name)) break;
    tabbed.push(f.name);
    if (!f.ring) bare.push(f.name);
  }
  const all = await page.evaluate(() => document.querySelectorAll(".vm-creator :is(button, input)").length);
  check(tabbed.length === all && !bare.length, `Tab reaches ${tabbed.length} of ${all} controls${bare.length ? ", no ring on " + bare.join("; ") : ", each with a ring"}`);
  await is("less motion: nothing here moves by itself", () => [...document.querySelectorAll(".vm-creator, .vm-creator *")].filter((e) => { const s = getComputedStyle(e); return s.animationName !== "none" && parseFloat(s.animationDuration) > 0.01 || s.transitionDuration.split(",").some((d) => parseFloat(d) > 0.01); }).map((e) => e.className || e.tagName), []);
  // the list
  await open("screen=list&n=6");
  await is("the first saved character stands in the hall, in their gear", () => [window.picker().who, window.picker().worn], ["hallam", true]);
  await page.locator(".vm-card").nth(1).focus();
  await key("Enter");
  await is("Enter on a card puts that one there", () => [window.picker().who, window.picker().worn, document.querySelector(".vm-card.sel b").textContent], ["isolde", true, "Maud of Drear"]);
  await is("a card: name, level and who they are", () => [...document.querySelectorAll(".vm-card.sel :is(b, span)")].map((e) => e.textContent), ["Maud of Drear", "Level 9, The Dark Mire", "Isolde of the Marches"]);
  await is("six are all there may be", () => { const b = [...document.querySelectorAll("button")].find((x) => x.textContent === "New Character"); return [b.disabled, b.getAttribute("aria-label")]; }, [true, "New Character, all six places are taken"]);
  await open("screen=list&n=0");
  await is("nobody yet: no view buttons, and New Character ready", () => [document.querySelectorAll(".vm-card, .vm-view, .vm-turn").length, [...document.querySelectorAll("button")].find((x) => x.textContent === "New Character").disabled], [0, false]);
  await ctx.close();
}
await browser.close();
console.log(failed ? `${failed} FAILED` : "all ok");
process.exit(failed ? 1 : 0);
