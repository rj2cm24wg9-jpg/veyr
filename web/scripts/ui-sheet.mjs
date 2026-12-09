// U-01 screen test: the component sheet (`?ui=sheet`) at the four reference sizes.
//   node scripts/ui-sheet.mjs [--url http://127.0.0.1:4173/] [--out dir]
// Fails if a section is missing or empty, if the page logs an error, if the focus ring is not
// drawn with the flag on, or if styles.css still sizes type or corners without a token.
import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { arg, open } from "./lib/harness.mjs";

const out = arg("out", "");
const url = arg("url", "http://127.0.0.1:4173/");
const SIZES = [[390, 844], [844, 390], [1280, 720], [1920, 1080]];
const SECTIONS = ["colour", "type", "space", "motion", "buttons", "fields", "bars", "panel", "glyphs", "focus"];
let bad = 0;
const ok = (c, m) => { console.log((c ? "ok   " : "FAIL ") + m); if (!c) bad++; };

const css = readFileSync(new URL("../src/styles.css", import.meta.url), "utf8");
const raw = css.match(/(font-size|border-radius): \d+px/g) ?? [];
ok(raw.length === 0, `styles.css sizes type and corners with tokens only (${raw.length} raw)`);

if (out) mkdirSync(out, { recursive: true });
for (const [w, h] of SIZES) {
  const s = await open({ url, width: w, height: h, storage: { "veyrmarch.ff.u01": "1" } });
  await s.page.goto(url + "?ui=sheet");
  await s.page.waitForSelector(".vm-sheet");
  await s.page.evaluate(() => document.fonts.ready);
  const got = await s.page.evaluate(() => [...document.querySelectorAll("[data-sheet]")].map((e) => { const r = e.getBoundingClientRect(); return { id: e.dataset.sheet, w: r.width, h: r.height, over: e.scrollWidth > e.clientWidth + 1 }; }));
  for (const id of SECTIONS) {
    const g = got.find((x) => x.id === id);
    ok(!!g && g.w > 0 && g.h > 20 && !g.over, `${w}x${h} ${id} draws inside the page`);
  }
  await s.page.focus(".vm-seg button");
  await s.page.keyboard.press("Tab");
  const ring = await s.page.evaluate(() => { const c = getComputedStyle(document.activeElement); return c.outlineStyle + " " + c.outlineWidth; });
  ok(ring === "solid 2px", `${w}x${h} keyboard focus draws the ring (${ring})`);
  ok(s.errors.length === 0, `${w}x${h} no page errors ${s.errors.join(" | ")}`);
  if (out) await s.page.screenshot({ path: join(out, `sheet-${w}x${h}.png`), fullPage: true });
  await s.browser.close();
}
process.exit(bad ? 1 : 0);
