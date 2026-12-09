import pw from "/tmp/pw/node_modules/playwright-core/index.js";
import { writeFileSync } from "node:fs";
const [W,H,q,tag] = [+process.argv[2], +process.argv[3], process.argv[4], process.argv[5]];
const t0=Date.now(); const log=(...a)=>console.log(((Date.now()-t0)/1000).toFixed(0)+"s",...a);
const b = await pw.chromium.launch({ executablePath:"/usr/bin/google-chrome", args:["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader","--ignore-gpu-blocklist","--disable-background-timer-throttling","--disable-renderer-backgrounding"]});
const ctx = await b.newContext({ viewport:{width:W,height:H}, deviceScaleFactor:1 });
await ctx.route(/fonts\.(googleapis|gstatic)\.com/, r=>r.abort());
await ctx.addInitScript((q)=>{localStorage.setItem("veyrmarch.hint","1");localStorage.setItem("veyrmarch.quality",q);localStorage.setItem("veyrmarch.muted","1");localStorage.setItem("veyrmarch.realm","off");}, q);
const p = await ctx.newPage(); p.setDefaultTimeout(900000);
const V = (fn, ...a) => p.evaluate(([f, a]) => window.__veyr[f](...a), [fn, a]);
const clickText = async re => p.evaluate((s)=>{const r=new RegExp(s); const bt=[...document.querySelectorAll("button")].find(x=>r.test(x.textContent.trim())); if(bt){bt.click();return true;} return false;}, re);
const settle = async (n) => { const f0 = (await V("state")).frameN; await p.waitForFunction((f) => window.__veyr.state().frameN > f, f0 + n); };
await p.goto("http://127.0.0.1:4173/"); await p.waitForSelector(".vm-title"); await clickText("^Single Player");
for(let i=0;i<300;i++){ const m = await p.evaluate(()=>window.__veyr?.state?.().mode).catch(()=>null); if(m==="play")break;
  if(await p.$(".vm-creator")){ await p.fill(".vm-creator input","Bench").catch(()=>{}); await clickText("^(Create|Wake in Hearthfen)$"); }
  else await clickText("^(New Character|Continue|New World|Create)"); await p.waitForTimeout(2000);}
log("play"); await settle(4); await V("god", true);
const OX = { over: 0, kingdom: 3000, mire: 9000, keep: 11000, waste: 13000, citadel: 15000 };
const VIEWS = [["hearthfen_square","over",1.5,-16,3.3,10],["forest_edge","over",-4,72,0.1,13],["harrenvale","kingdom",0,0,0.5,15],["mire","mire",0,0,0.4,14],["keep","keep",0,40,0,12],["waste","waste",0,0,0.3,13]];
const out = { viewport:[W,H], quality:q, views:{} };
for (const [name, zone, x, z, yaw, hour] of VIEWS) {
  await V("setHour", hour); await V("loadZone", zone); await p.waitForTimeout(300);
  await V("teleport", OX[zone] + x, z, zone); await V("face", yaw); await settle(10);
  out.views[name] = await V("perf"); log(name, JSON.stringify(out.views[name]));
  if (q==="low" && W===1280) await p.screenshot({ path:`/tmp/shots/bench-${tag}-${name}.png`, timeout:600000 });
}
writeFileSync(`/tmp/shots/bench-${tag}.json`, JSON.stringify(out,null,1)); await b.close();
