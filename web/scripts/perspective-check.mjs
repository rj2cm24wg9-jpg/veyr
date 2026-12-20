// Run on a local build. The MP test build also exposes the mining inspector.
import { chromium, webkit, devices } from "playwright";
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { arg } from "./lib/harness.mjs";

const realm = process.argv.includes("--test-realm") ?
  await (await import("./mp/driver.mjs")).startStack({ webPort: 4178, realmPort: 8788 }) : null;
const url = new URL(realm?.url ?? arg("url", "http://127.0.0.1:4173/"));
assert.ok(["127.0.0.1", "localhost"].includes(url.hostname));
url.searchParams.set("bench","1");
url.searchParams.set("tier","medium");
const mountedRun = process.argv.includes("--mounted");
const gameplayRun = mountedRun || process.argv.includes("--gameplay");
if (gameplayRun || process.argv.includes("--stepped")) {
  for (const key of ["fixed","hold","batchSteps"]) url.searchParams.set(key,"1");
}
const kind = arg("browser", "desktop"), phone = kind !== "desktop";
// WebKit on Linux keeps the old visual viewport after setViewportSize.
const portrait = kind === "webkit-portrait";
const viewport = phone ? (portrait ? { width: 390, height: 844 } : { width: 844, height: 390 })
  : { width: 1180, height: 664 };
const out = arg("out", "/tmp/views") + "/" + kind;
mkdirSync(out, { recursive: true });
const browser = kind.startsWith("webkit") ? await webkit.launch({ executablePath: webkit.executablePath() })
  : await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--disable-dev-shm-usage","--disable-gpu-compositing"] });
const context = await browser.newContext({ ...(phone ? devices[portrait ? "iPhone 13" : "iPhone 13 landscape"] : {}),
  viewport, screen: viewport, deviceScaleFactor: phone ? 3 : 1 });
await context.route(u => !["localhost","127.0.0.1"].includes(u.hostname) && u.protocol.startsWith("http"), r => r.abort());
await context.addInitScript(() => {
  // Keep the DOM at device size. Lower only the drawing-buffer size while
  // navigating menus or running scripted actions on software GL.
  document.addEventListener("DOMContentLoaded", () => {
    const css = document.createElement("style");
    css.id = "test-buffer";
    css.textContent = "canvas.vm-canvas{width:12.5%!important;height:12.5%!important;transform-origin:0 0;transform:scale(8)} *{animation:none!important;transition:none!important;backdrop-filter:none!important;filter:none!important}";
    document.head.append(css);
  });
  localStorage.setItem("veyrmarch.quality", "medium");
  localStorage.setItem("veyrmarch.muted", "1");
  // Software GL is slow. Throttle drawing during simulation only. Screenshots
  // are always taken after complete renders at the requested viewport.
  const light = () => window.__veyr ? window.__veyr.renderMin(1000000) : setTimeout(light, 30);
  light();
});
const p = await context.newPage(), errors = [];
p.setDefaultTimeout(480000);
p.on("pageerror", e => { errors.push(e.message); console.error(e); });
p.on("console", m => { if (m.type() === "error") { errors.push(m.text()); console.error(m.text()); } });
const V = (key,...args) => p.evaluate(([key,args]) => window.__veyr[key](...args), [key,args]);
const press = async name => {
  console.log("Waiting for", name);
  await p.getByRole("button", { name, exact:true }).first().click({timeout: 480000});
};
const stepped = process.argv.includes("--stepped");
const frame = async (n = 3) => stepped ? V("step",n) : p.waitForFunction(i => window.__veyr.state().frameN > i, (await V("state")).frameN + n);
const shot = async name => {
  await p.evaluate(() => { document.getElementById("test-buffer").disabled = true; window.dispatchEvent(new Event("resize")); });
  await frame(1);
  if (stepped) {
    await V("renderMin",1);
    await frame(2);
    await V("renderMin",1000000);
  } else await p.evaluate(() => new Promise(resolve => {
    window.__veyr.renderMin(1);
    requestAnimationFrame(() => { window.__veyr.renderMin(1000000); resolve(); });
  }));
  assert.deepEqual(await p.locator(".vm-root").evaluate(el => ({ width:el.clientWidth,height:el.clientHeight })), p.viewportSize());
  await p.screenshot({path: out + "/" + name + ".png", scale: "css"});
  await p.evaluate(() => { document.getElementById("test-buffer").disabled = false; window.dispatchEvent(new Event("resize")); });
  console.log(name, await V("perspective"));
};
async function enter(reload = false) {
  await p.goto(url.href, {waitUntil:"domcontentloaded"});
  console.log("Loading", kind);
  await p.getByRole("button",{name:realm ? /^Play.*Your characters/ : /^Single Player/}).click({timeout:480000});
  if (!reload) {
    console.log(realm ? "Local multiplayer" : "Single Player");
    await press("New Character");
    console.log("Creating character");
    await p.getByPlaceholder("Name your character").fill("Orin");
    await press("Create");
  }
  console.log("Selecting character");
  await p.locator(".vm-select .vm-card").getByRole("button",{name:"Play"}).click();
  if (reload) await p.locator(".vm-card").getByRole("button",{name:"Play"}).first().click();
  else {
    await press(realm ? "Create World" : "New World");
    await press("Create");
    if (realm) await press("Enter World");
  }
  await p.waitForFunction(() => window.__veyr.state().mode === "play");
  if (gameplayRun) await p.evaluate(() => { void window.__veyr.step(1000000); });
  const hint = p.locator(".vm-hint-overlay");
  if (await hint.count()) await hint.click();
  await frame(stepped ? 36 : 6);
  console.log("Entered", await V("perspective"));
}
async function mounted() {
  // A local PGlite realm has a connection, just like a shared realm.
  // Reaching the saddle after the call is the regression this exercises.
  assert.ok(await V("soloXp", 5));
  await V("teleport", 6, 24, "over");
  await V("soloPlace");
  await V("face", 0, 0.08);
  await frame(12);
  await p.keyboard.press("g");
  await p.waitForFunction(() => {
    const s = window.__veyr.steed();
    return s.ready && s.riding;
  }, null, {timeout:90000});
  await frame(12);
  const { eye, atEye } = await V("perspective");
  assert.ok(atEye);
  const { y, z } = await V("state");
  assert.ok(Math.abs(eye[1] - y - (await V("steed")).seat - 0.76) < 0.12);
  await p.keyboard.down("w");
  await frame(24);
  await p.keyboard.up("w");
  assert.ok((await V("state")).z > z + 0.1);
  await p.keyboard.press("v");
  await frame(10);
  assert.equal((await V("steed")).riding, true);
  assert.equal((await V("perspective")).visible, true);
  await p.keyboard.press("g");
  await frame(8);
  assert.equal((await V("steed")).riding, false);
  console.log("PASS mounted eye, movement, switch and dismount");
}

async function gameplay() {
  const aim = async (x, z, pitch, offset = 1.35) => {
    await V("teleport", x + offset, z);
    await V("face", -Math.PI / 2, pitch);
    assert.ok(await V("soloPlace"));
    await frame(10);
    console.log("Aim", x, z, (await V("perspective")).prompt);
  };
  const npc = await V("npc", "tanic");
  await aim(npc.x, npc.z, .18);
  assert.match((await V("perspective")).prompt, /Tanic/);
  await V("face", Math.PI / 2, .18);
  await frame();
  assert.doesNotMatch((await V("perspective")).prompt, /Tanic/);
  await V("face", -Math.PI / 2, .18);
  await p.keyboard.press("e");
  await p.waitForFunction(() => window.__veyr.state().mode === "talk");
  for (let i = 0; i < 25 && (await V("state")).mode === "talk"; i++) {
    await V("press","talk");
    await p.waitForTimeout(150);
  }
  await p.waitForFunction(() => window.__veyr.state().mode === "play");
  const flint = (await V("nodes", "flint")).find(n => n.left > 0);
  await aim(flint.x,flint.z,.78);
  assert.match((await V("perspective")).prompt,/Gather/);
  await p.keyboard.press("e");
  await p.waitForFunction(() => window.__veyr.state().items.some(id => id.startsWith("mat_flint:")));
  console.log("Gathered", (await V("state")).items);
  await V("give","mat_flint",2);
  await V("give","mat_wood",1);
  await p.keyboard.press("i");
  await p.locator("button").filter({has: p.locator(".vm-tab-label", {hasText:"Craft"})}).first().click();
  await p.locator(".vm-craft.ok").filter({hasText:"Stone Knife"}).getByRole("button").click();
  await p.waitForFunction(() => window.__veyr.state().items.some(id => id.startsWith("wpn_stone_knife:")));
  await p.keyboard.press("Escape");
  console.log("Crafted", (await V("state")).items);
  await V("soloXp", 10);
  await V("give","wpn_stone_pick",1);
  await V("refresh");
  await frame(10);
  await p.locator(".vm-hot-slot[title='Stone Pick']").click();
  await p.waitForFunction(() => window.__veyr.perspective().weapon === "wpn_stone_pick");
  await V("loadZone","mine");
  await V("teleport",17000,5,"mine");
  await frame(10);
  const seams = await V("mining");
  console.log("Mine", seams.available, seams.nodes.slice(0,3));
  const seam = seams.nodes.find(n => n.id === "seam_mine_copper_0" && n.left > 0);
  assert.ok(seam);
  const side = Math.sign(seam.x - 17004);
  await V("teleport",seam.x-side*2.3,seam.z-1.1,"mine");
  await V("face",Math.atan2(side*2.3,1.1),.29);
  assert.ok(await V("soloPlace"));
  await frame();
  console.log("Seam", await V("perspective"));
  await p.keyboard.press("e");
  await p.waitForFunction(n => window.__veyr.mining().nodes.some(m => m.id===n.id && m.left<n.left),seam,{timeout:90000});
  console.log("Mined", (await V("mining")).nodes.find(n=>n.id===seam.id));
  await V("teleport", 1.5,-22,"over");
  await V("soloPlace");
  await V("wield","wpn_iron_sword");
  await V("face",0,.1);
  await p.waitForFunction(() => window.__veyr.state().action === "none");
  await frame(30);
  await V("spawnTest","bandit",1);
  await frame();
  const foe = (await V("online")).mobs.find(m => m.key === "bench-0");
  assert.ok(foe);
  // The bandit is already chasing. Stand in its path, facing it. Wait for
  // the closing distance instead of attacking the spawn location.
  await p.waitForFunction(() => {
    const g = window.__veyr, target = g.online().mobs.find(m => m.key === "bench-0"), s = g.state();
    return target && s.action === "none" && Math.hypot(s.x-target.x,s.z-target.z) < 2.1;
  },null,{timeout:90000});
  await p.keyboard.press("j");
  await p.waitForFunction(() => window.__veyr.combatLog().some(h => h.dealt>0),null,{timeout:60000});
  console.log("Combat", await V("combatLog"));
}

try {
  await enter();
  assert.equal((await V("perspective")).first,false);
  if (stepped && !phone) {
    await press("Menu");
    await press("First person");
    await p.getByRole("slider", {name:"Field of view"}).press("ArrowRight");
    await p.getByRole("slider", {name:"Head bob"}).press("Home");
    await press("Third person");
    await press("Resume");
    const saved = await V("perspective");
    assert.equal(saved.fov,74);
    assert.equal(saved.bob,0);
    assert.equal(saved.first,false);
  }
  if (phone) await p.locator(".vm-eye").tap();
  else await p.keyboard.press("v");
  await frame(14);
  assert.equal((await V("perspective")).visible,false);
  if (mountedRun) await mounted();
  else if (gameplayRun) await gameplay();
  else await shot("unarmed");
  if (gameplayRun) {
    if (!mountedRun) await p.keyboard.press("v");
    await frame();
    assert.equal((await V("perspective")).visible,true);
  } else if (phone) {
    const before = await V("state"), start = await V("lock");
    const pointer = (type, id, x, y) => p.locator(".vm-touch").dispatchEvent(type,{pointerId:id,pointerType:"touch",clientX:portrait ? x * .5 : x,clientY:portrait ? y+400 : y,bubbles:true});
    await pointer("pointerdown",11,85,300);
    await pointer("pointerdown",12,542,177);
    await pointer("pointermove",11,85,239);
    await pointer("pointermove",12,602,190);
    await frame(12);
    await pointer("pointerup",12,602,190);
    await pointer("pointercancel",11,85,239);
    const moved = await V("state");
    assert.ok(Math.hypot(moved.x-before.x,moved.z-before.z) > .1);
    assert.ok(Math.abs((await V("lock")).camYaw-start.camYaw) > .1);
    if (!kind.startsWith("webkit")) await p.setViewportSize({width:390,height:844});
    await V("wield","wpn_iron_sword");
    await frame(6);
    await shot(p.viewportSize().width === 390 ? "portrait" : "landscape");
    await p.locator(".vm-eye").tap();
    await frame();
    assert.equal((await V("perspective")).visible,true);
  } else {
    for (const id of ["wpn_iron_sword","wpn_stone_pick","wpn_hunting_bow","wpn_ash_staff","wpn_iron_axe","arm_stump_shield"]) {
      await V("wield", id);
      await frame(12);
      await shot(id);
    }
    await p.keyboard.down("f");
    await frame(12);
    await shot("guard");
    await p.keyboard.up("f");
    await p.keyboard.press("j");
    await p.keyboard.press("v");
    await frame();
    assert.equal((await V("perspective")).visible,true);
    await shot("third");
    await p.keyboard.press("v");
    await frame();
    await press("Menu");
    await press("Save and quit");
    await p.waitForFunction(() => ["title","select"].includes(window.__veyr.state().mode));
    await enter(true);
    if (stepped) assert.equal((await V("perspective")).fov,74);
    assert.equal((await V("perspective")).atEye,true);
  }
  assert.deepEqual(errors,[]);
  console.log("PASS",kind);
} catch(e) {
  console.error((await p.locator("body").innerText()).slice(0,900));
  await p.screenshot({path: out + "/failure.png",scale:"css",timeout:20000}).catch(console.error);
  throw e;
} finally { await browser.close(); realm?.stop(); }
