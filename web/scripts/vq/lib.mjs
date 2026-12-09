// Scene-list checks and image work (contact sheets, before/after pairs, difference numbers) for vq.mjs.
// Images are composed in a headless browser page, so no image library is needed.
import { readFileSync } from "node:fs";
import { extname } from "node:path";

export const REGIONS = ["over", "castle", "kingdom", "hunt", "kennel", "mire", "keep", "waste", "citadel"];
export const COUNTS = { regional: 27, boss: 4, character: 3 };

/** One entry per image a scene produces: [{ scene, frame, name }] where name is the file stem. */
export const shotsOf = (s) => (s.frames ?? [{ name: "" }]).map((f) => ({ scene: s, frame: f, name: f.name ? `${s.id}-${f.name}` : s.id }));

/** Problems with a scene list, as strings. `zones` (id -> { bounds }) is optional. */
export function validate(doc, zones) {
  const bad = [];
  const ids = doc.scenes.map((s) => s.id);
  for (const i of ids) if (ids.filter((x) => x === i).length > 1) bad.push(`duplicate id ${i}`);
  for (const [set, n] of Object.entries(COUNTS)) {
    const got = doc.scenes.filter((s) => s.set === set).length;
    if (got !== n) bad.push(`${set}: ${got} scenes, expected ${n}`);
  }
  for (const r of REGIONS) {
    const got = doc.scenes.filter((s) => s.set === "regional" && s.region === r).length;
    if (got !== 3) bad.push(`region ${r}: ${got} regional scenes, expected 3`);
  }
  for (const s of doc.scenes) {
    const need = ["id", "set", "region", "title", "kind", "zone", "yaw", "hour", "weather", "seed", "source"];
    if (s.kind !== "npc") need.push("x", "z");
    for (const k of need) if (s[k] === undefined || s[k] === "") bad.push(`${s.id}: missing ${k}`);
    if (!["regional", "boss", "character", "extra"].includes(s.set)) bad.push(`${s.id}: unknown set ${s.set}`);
    if (!["view", "boss", "player", "npc"].includes(s.kind)) bad.push(`${s.id}: unknown kind ${s.kind}`);
    if (!REGIONS.includes(s.zone) || !REGIONS.includes(s.region)) bad.push(`${s.id}: unknown zone or region`);
    if (!(s.hour >= 0 && s.hour < 24)) bad.push(`${s.id}: hour out of range`);
    if (s.kind === "boss" && (!s.boss || !s.frames?.length)) bad.push(`${s.id}: boss scene needs boss and frames`);
    if (s.kind === "npc" && !s.npc) bad.push(`${s.id}: npc scene needs npc`);
    if (s.clip && !(s.clip.length === 4 && s.clip.every((v) => v >= 0 && v <= 1) && s.clip[0] + s.clip[2] <= 1 && s.clip[1] + s.clip[3] <= 1)) bad.push(`${s.id}: bad clip`);
    if (s.closeClip && !(s.closeClip.length === 4 && s.closeClip.every((v) => v >= 0 && v <= 1) && s.closeClip[0] + s.closeClip[2] <= 1 && s.closeClip[1] + s.closeClip[3] <= 1)) bad.push(`${s.id}: bad closeClip`);
    if (s.dist !== undefined) {
      if (!["player", "npc"].includes(s.kind)) bad.push(`${s.id}: dist only allowed on player or npc`);
      if (typeof s.dist !== "number" || s.dist < 1.2 || s.dist > 12) bad.push(`${s.id}: dist out of range`);
    }
    const b = zones?.[s.zone]?.bounds;
    if (b && s.x !== undefined && (s.x < b.minX || s.x > b.maxX || s.z < b.minZ || s.z > b.maxZ)) bad.push(`${s.id}: (${s.x}, ${s.z}) is outside ${s.zone}`);
  }
  // a woken boss keeps fighting, so nothing may be captured after the boss scenes
  const firstBoss = doc.scenes.findIndex((s) => s.kind === "boss");
  if (firstBoss >= 0 && doc.scenes.slice(firstBoss).some((s) => s.kind !== "boss")) bad.push("boss scenes must come last");
  return bad;
}

const MIME = { ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png" };
export const dataUrl = (file) => `data:${MIME[extname(file).toLowerCase()] ?? "image/png"};base64,${readFileSync(file).toString("base64")}`;

/** A blank page in a plain headless browser, for composing and measuring images. */
export async function imagePage() {
  const pw = await import("playwright");
  const browser = await pw.chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 })).newPage();
  page.setDefaultTimeout(300000);
  return { page, close: () => browser.close() };
}

/** Mean luminance (0..255, Rec. 709 on sRGB values) of one image. */
export const luminance = (page, file) =>
  page.evaluate(async (src) => {
    const im = new Image();
    im.src = src;
    await im.decode();
    const c = new OffscreenCanvas(im.width, im.height).getContext("2d");
    c.drawImage(im, 0, 0);
    const d = c.getImageData(0, 0, im.width, im.height).data;
    let s = 0;
    for (let i = 0; i < d.length; i += 4) s += 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
    return +(s / (d.length / 4)).toFixed(2);
  }, dataUrl(file));

/** How far two images of the same size differ: mean absolute channel difference (0..255) and the share of pixels that moved by more than `thr`. */
export const difference = (page, a, b, thr = 24) =>
  page.evaluate(async ([sa, sb, thr]) => {
    const load = async (src) => { const im = new Image(); im.src = src; await im.decode(); return im; };
    const [ia, ib] = [await load(sa), await load(sb)];
    if (ia.width !== ib.width || ia.height !== ib.height) return { sameSize: false, before: [ia.width, ia.height], after: [ib.width, ib.height] };
    const px = (im) => { const c = new OffscreenCanvas(im.width, im.height).getContext("2d"); c.drawImage(im, 0, 0); return c.getImageData(0, 0, im.width, im.height).data; };
    const [da, db] = [px(ia), px(ib)];
    let sum = 0, moved = 0, la = 0, lb = 0;
    for (let i = 0; i < da.length; i += 4) {
      const d = (Math.abs(da[i] - db[i]) + Math.abs(da[i + 1] - db[i + 1]) + Math.abs(da[i + 2] - db[i + 2])) / 3;
      sum += d;
      if (d > thr) moved++;
      la += 0.2126 * da[i] + 0.7152 * da[i + 1] + 0.0722 * da[i + 2];
      lb += 0.2126 * db[i] + 0.7152 * db[i + 1] + 0.0722 * db[i + 2];
    }
    const n = da.length / 4;
    return { sameSize: true, meanAbsDiff: +(sum / n).toFixed(2), changedPct: +((100 * moved) / n).toFixed(2), lumBefore: +(la / n).toFixed(2), lumAfter: +(lb / n).toFixed(2) };
  }, [dataUrl(a), dataUrl(b), thr]);

const CSS = "body{margin:0;background:#15171a;color:#e8e6e0;font:14px/1.3 system-ui,sans-serif}h1{font-size:18px;margin:12px 14px 2px}p{margin:0 14px 10px;color:#aaa}" +
  ".g{display:grid;gap:8px;padding:0 14px 14px}figure{margin:0;background:#22262b}img{display:block;width:100%}figcaption{padding:4px 6px;font-size:12px}.p{display:grid;grid-template-columns:1fr 1fr;gap:2px}.t{color:#aaa}";
const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]);

async function render(page, html, out, width) {
  await page.setViewportSize({ width, height: 900 });
  await page.setContent(`<style>${CSS}</style>${html}`);
  await page.evaluate(() => Promise.all([...document.images].map((i) => i.decode().catch(() => {}))));
  await page.screenshot({ path: out, fullPage: true, type: "jpeg", quality: 82 });
}

/** One image with every capture in a grid. items: [{ file, caption }] */
export const contactSheet = (page, { title, sub, items, out, cols = 4 }) =>
  render(page, `<h1>${esc(title)}</h1><p>${esc(sub)}</p><div class="g" style="grid-template-columns:repeat(${cols},1fr)">` +
    items.map((i) => `<figure><img src="${dataUrl(i.file)}"><figcaption>${esc(i.caption)}</figcaption></figure>`).join("") + "</div>", out, cols * 420);

/** One image with before (left) and after (right). */
export const pair = (page, { title, sub, before, after, out }) =>
  render(page, `<h1>${esc(title)}</h1><p>${esc(sub)}</p><div class="g"><figure><div class="p"><img src="${dataUrl(before)}"><img src="${dataUrl(after)}"></div>` +
    `<figcaption><span class="t">left: before · right: after</span></figcaption></figure></div>`, out, 1920);

/** Every pair on one sheet. items: [{ before, after, caption }] */
export const pairSheet = (page, { title, sub, items, out }) =>
  render(page, `<h1>${esc(title)}</h1><p>${esc(sub)}</p><div class="g" style="grid-template-columns:repeat(2,1fr)">` +
    items.map((i) => `<figure><div class="p"><img src="${dataUrl(i.before)}"><img src="${dataUrl(i.after)}"></div><figcaption>${esc(i.caption)}</figcaption></figure>`).join("") + "</div>", out, 1800);
