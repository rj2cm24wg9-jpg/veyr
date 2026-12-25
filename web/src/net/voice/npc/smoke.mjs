import { chromium } from "playwright";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const manifest = readFileSync(new URL("manifest.json", import.meta.url),"utf8");
const bundle = await build({ entryPoints:[fileURLToPath(new URL("shell.ts",import.meta.url))],
  bundle:true, globalName:"VeyrNPC", format:"iife", write:false });
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
try {
  const page = await browser.newPage();
  const requests = [];
  const errors = [];
  page.on("pageerror", e=>errors.push(e.message));
  await page.route("**/*", route=>{
    const url = route.request().url();
    if (url === "http://localhost/") return route.fulfill({contentType:"text/html", body:"<button>Quest</button>"});
    requests.push(url);
    return route.fulfill({status:404});
  });
  await page.goto("http://localhost/");
  await page.addScriptTag({content:bundle.outputFiles[0].text});
  const row = JSON.parse(manifest).find(r=>r.id === "mara.q_mara.offer.0");
  await page.evaluate(({row,manifest})=>{
    const bridge = window.bridge = window.VeyrNPC.create(manifest);
    const source = {x:0,y:0,z:0,zone:"over"};
    bridge.open(JSON.stringify({npc:row.npc, listener:{...source,rightX:1,rightZ:0},source,
      choices:{quest:{id:row.id,questState:row.questState}}}));
    document.querySelector("button").onclick=()=>bridge.choose("quest");
  },{row,manifest});
  await page.click("button");
  await page.waitForFunction(()=>JSON.parse(window.bridge.poll()).audio==="caption-only");
  assert.deepEqual(await page.evaluate(()=>JSON.parse(window.bridge.poll())),
    {mic:"off",audio:"caption-only",caption:row.name+" — "+row.line});
  assert.deepEqual(requests,["http://localhost/npc-voice/"+row.clip+".mp3"]);
  await page.evaluate(()=>window.bridge.dispose());
  assert.deepEqual(errors,[]);
  console.log(browser.version(),"NPC quest reply, missing audio caption, no mic and no external requests passed");
} finally { await browser.close(); }
