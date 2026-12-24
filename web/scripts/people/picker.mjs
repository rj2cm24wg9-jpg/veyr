// Photographs and measures the two screens where people are chosen:  node scripts/people/picker.mjs --out dir [--people dir] [--port 5180]
// Needs the dev server:  npx vite --host 127.0.0.1 --port 5180 --strictPort
// --people: a folder of cut-outs (<id>.webp, and <id>-worn.webp for the armoured ones) to stand in the still hall.
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
const arg = (k, d) => { const i = process.argv.indexOf("--" + k); return i > 0 ? process.argv[i + 1] : d; };
const out = arg("out", "/tmp/picker"), port = arg("port", 5180), people = arg("people", ""), only = arg("only", "");
mkdirSync(out, { recursive: true });
const pw = await import(process.env.PLAYWRIGHT || "playwright");
const browser = await pw.chromium.launch();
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
    const r = document.createRange();
    r.selectNodeContents(t);
    const v = shows(e), off = e.closest("button")?.disabled;
    for (const b of r.getClientRects()) {
      if (b.right > v.right + 1.5 || b.left < v.left - 1.5) bad.push(`"${t.textContent.trim().slice(0, 30)}" is cut at the side`);
      // the last 24 px of a scrolling part fade out on purpose
      const fade = e.closest(".vm-creator-body, .vm-select-cards")?.getBoundingClientRect().bottom - 24;
      if (off || b.top < v.top - 1 || b.bottom > Math.min(v.bottom + 1, fade || 1e9)) continue;
      lines.push({ text: t.textContent.trim().slice(0, 30), color: getComputedStyle(e).color, x: b.left, y: b.top, w: b.width, h: b.height });
    }
  }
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
const SIZES = [["1440x900"], ["1024x768"], ["390x844", ":root{--sat:47px;--sab:34px}"], ["844x390", ":root{--sal:47px;--sar:47px;--sab:21px}"]];
const SCREENS = [["create", "screen=create"], ["list", "screen=list&n=5"]];
for (const [size, safe] of SIZES) {
  const [width, height] = size.split("x").map(Number);
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: safe ? 2 : 1, isMobile: !!safe, hasTouch: !!safe });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => check(false, "page error: " + e.message.slice(0, 300)));
  await page.route("**/people-still/*", (r) => { const f = join(people, r.request().url().split("/").pop()); return people && existsSync(f) ? r.fulfill({ contentType: "image/webp", body: readFileSync(f) }) : r.fulfill({ status: 404 }); });
  for (const [screen, query] of SCREENS) {
    const file = `${screen}-${size}`;
    if (only && !file.includes(only)) continue;
    await page.goto(`http://127.0.0.1:${port}/scripts/people/picker.html?${query}`, { waitUntil: "networkidle" });
    if (safe) await page.addStyleTag({ content: safe });
    await page.waitForSelector(".vm-creator button");
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(400);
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
await browser.close();
console.log(failed ? `${failed} FAILED` : "all ok");
process.exit(failed ? 1 : 0);
