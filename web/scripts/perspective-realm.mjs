// npm run mp:build && node scripts/perspective-realm.mjs
// No external requests. Both clients run against the temporary local realm.
import assert from "node:assert/strict";
import { launch, Player, startStack, until } from "./mp/driver.mjs";

async function newPlayer(session, name, opts) {
  const player = await new Player(session, name).open();
  session.players.push(player);
  player.page.on("response", response => {
    if (response.status() >= 400) console.error(name, response.status(), new URL(response.url()).pathname);
  });
  await player.ctx.addInitScript(() => {
    // Keep networking and simulation live even on an overloaded software GPU.
    const arm = () => {
      if (!window.__veyr?.renderMin) return setTimeout(arm, 100);
      window.__veyr.renderMin(1000000);
    };
    arm();
    localStorage.setItem("veyrmarch.quality", "medium");
    document.addEventListener("DOMContentLoaded", () => {
      const css = document.createElement("style");
      css.textContent = "canvas.vm-canvas{width:25%!important;height:25%!important;transform-origin:0 0;transform:scale(4)} *{animation:none!important;transition:none!important;backdrop-filter:none!important}";
      document.head.append(css);
    });
  });
  player.entered = await player.enter({ timeout: 480000, ...(opts ?? { create: true }) });
  assert.ok(player.entered.code, JSON.stringify(player.entered));
  return player;
}

const stack = await startStack();
stack.url += "&bench=1&tier=medium";
const browser = await launch();
try {
  const session = { stack, browser, players: [], renderEvery: 1000000 };
  const a = await newPlayer(session, "Fen");
  assert.ok(a.code);
  await a.page.keyboard.press("v");
  const b = await newPlayer(session, "Rowan", { code: a.code });
  assert.equal(b.code, a.code);
  const state = player => player.V("perspective");
  const sees = async (p, other) => (await p.online()).peers.some(r => r.name === other.name && r.live && r.visible);
  const visible = async () => assert.ok((await until(async () => await sees(a,b) && await sees(b,a), { timeout: 45000 })).ok);
  await visible();
  assert.equal((await state(a)).visible, false);
  assert.equal((await state(b)).visible, true);
  const before = (await a.character()).items;
  await a.page.keyboard.down("w");
  const origin = await a.state();
  const walked = await until(async () => (await a.state()).z > origin.z + .8);
  await a.page.keyboard.up("w");
  assert.ok(walked.ok);
  await a.page.keyboard.press("j");
  await a.page.keyboard.press("v");
  await b.page.keyboard.press("v");
  await visible();
  assert.equal((await state(a)).visible, true);
  assert.equal((await state(b)).visible, false);
  assert.deepEqual((await a.character()).items, before);
  for (const p of [a,b]) {
    assert.deepEqual(p.errors, []);
    assert.deepEqual(p.rpcFails, []);
    console.log(p.name, p.msgs, (await p.online()).peers);
  }
  console.log("PASS mixed perspectives, remote bodies, movement, unchanged inventory");
} finally {
  await browser.close();
  stack.stop();
}
