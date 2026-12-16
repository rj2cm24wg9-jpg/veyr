// UI: the location notice's lane, checked on a static page: the real HUD markup and the built stylesheet,
// no game session, so it runs in seconds. At each size the notice must be one small line in the top 30% of
// the screen, on screen, and over no other HUD box, with and without an objective and the Ember bar.
// zone-notice.mjs checks the same in a live game at three sizes; this covers the layout alone.
//   npm run build && node scripts/notice-lane.mjs [--dist dist] [--out dir]
import { mkdirSync, mkdtempSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { arg } from "./lib/harness.mjs";
const pw = await import(process.env.PLAYWRIGHT || "playwright");
const chromium = pw.chromium ?? pw.default.chromium;
const dist = resolve(arg("dist", "dist"));
const out = arg("out", "");
if (out) mkdirSync(out, { recursive: true });
const pagePath = join(mkdtempSync(join(tmpdir(), "notice-lane-")), "p.html");
const css = readdirSync(dist + "/assets").find(f => /^index-.*\.css$/.test(f));
const bar = (k, l) => `<div class="vm-vbar ${k}"><i style="width:80%"></i><span class="vm-vbar-tag">${l}</span><span class="vm-vbar-num">80/100</span></div>`;
const html = (o) => `<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><link rel="stylesheet" href="file://${dist}/assets/${css}"></head><body><div id="root">
<div class="vm-hotbar" role="toolbar">${[1,2,3,4,5,6,7,8].map(i=>`<button class="vm-hot-slot${i===1?" is-selected":""}"><span class="vm-hot-key">${i}</span><span class="vm-hot-icon"><svg width="30" height="30"></svg></span><span class="vm-hot-name">Item</span></button>`).join("")}</div>
<button class="vm-home-entry vm-home-toggle"><svg width="17" height="17"></svg> Homestead <kbd>B</kbd></button>
<div class="vm-hud">
<div class="vm-vitals"><div class="vm-name">Walker<span class="vm-lvl">Lv 3</span></div>${bar("hp","HP")}${bar("stam","ST")}${bar("food fed","FD")}${o.mana?bar("mana","EM"):""}<div class="vm-xp-row"><span>XP</span><div class="vm-xp"><i style="width:40%"></i></div><span class="vm-xp-num">40/100</span></div><div class="vm-weapon"><svg width="22" height="22"></svg><span>Rusted sword</span><em class="vm-crowns">12<svg width="16" height="16"></svg></em></div></div>
<div class="vm-top"><div class="vm-compass"><span class="vm-cmark" style="left:50%">N</span></div>${o.obj?`<div class="vm-objective"><b>Speak with Warden Tanic</b><span>He waits by the bell in Hearthfen</span></div>`:""}<div class="vm-place" role="status" style="animation:none"><b>Harrenvale</b><span>The king's market</span></div></div>
<div class="vm-topright"><button class="vm-icon vm-map-opener"><svg width="24" height="24"></svg></button><button class="vm-icon"><svg width="24" height="24"></svg></button><button class="vm-icon"><svg width="24" height="24"></svg></button></div>
<button class="vm-minimap-button"><canvas class="vm-minimap" width="124" height="124"></canvas></button>
</div></div></body></html>`;
// the compact <=600px landscape lanes are pinned by ui-layout.mjs; 640px-tall portrait has no lane in the top 30%
const SIZES = [[1280,720,false],[1024,768,true],[390,844,true],[844,390,true],[667,375,true]];
let bad = 0;
const browser = await chromium.launch();
for (const [w,h,touch] of SIZES) for (const o of [{obj:true},{obj:false},{obj:true,mana:true}]) {
  const ctx = await browser.newContext({ viewport:{width:w,height:h}, hasTouch:touch, isMobile:touch });
  const page = await ctx.newPage(); writeFileSync(pagePath, html(o)); await page.goto("file://" + pagePath); await page.waitForTimeout(150);
  const r = await page.evaluate(() => { const box=(q)=>{const e=document.querySelector(q); if(!e) return null; const b=e.getBoundingClientRect(); const c=getComputedStyle(e); if(!b.width||c.display==="none"||c.visibility==="hidden") return null; return {q,x:b.left,y:b.top,r:b.right,b:b.bottom,h:b.height,font:parseFloat(getComputedStyle(e.querySelector("b")??e).fontSize)};}; return { p: box(".vm-place"), others: [".vm-vitals",".vm-topright",".vm-minimap",".vm-objective",".vm-compass",".vm-hotbar",".vm-home-entry"].map(box).filter(Boolean), W: innerWidth, H: innerHeight }; });
  const p = r.p; const tag = `${w}x${h}${o.obj?"":" no-objective"}${o.mana?" +mana":""}`;
  if (!p) { console.log(`--   ${tag}: notice hidden`); continue; }
  const hit = r.others.filter(b => p.x < b.r && p.r > b.x && p.y < b.b && p.b > b.y).map(b => b.q);
  const top = p.b < r.H * 0.3, on = p.x >= 0 && p.r <= r.W, small = p.font <= 13 && p.h <= 28;
  const ok = top && on && small && !hit.length; if (!ok) bad++;
  console.log(`${ok?"ok  ":"FAIL"} ${tag}: y ${p.y|0}-${p.b|0} of ${r.H} (${(p.b/r.H*100)|0}%), x ${p.x|0}-${p.r|0}, ${p.font}px/${p.h|0}px${hit.length?", covers "+hit.join(","):""}`);
  if (out) await page.screenshot({ path: `${out}/notice-lane-${w}x${h}${o.obj?"":"-noobj"}${o.mana?"-mana":""}.png` });
  await ctx.close();
}
await browser.close(); console.log(bad ? `${bad} FAIL` : "all ok"); process.exit(bad?1:0);
