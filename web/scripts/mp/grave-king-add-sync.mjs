import assert from "node:assert/strict";
import { arg } from "../lib/harness.mjs";
import { launch, Player, sleep, startStack, until } from "./driver.mjs";

const id = "grave_king";
const zone = "citadel";
const stack = await startStack({ realmPort: Number(arg("realm-port", 8787)), webPort: Number(arg("web-port", 4174)), log: console.log });
const boss = (p) => p.V("bossState", id);
const guardOf = (p) => p.courtSnap?.adds?.[0];

class CourtPlayer extends Player {
  noteOut(frame) {
    super.noteOut(frame);
    const { payload } = JSON.parse(frame);
    if (payload?.wz === zone && payload.w?.bi === id) this.courtSnap = payload.w.b;
    for (const e of payload?.ev ?? []) if (e.k === "hit" && e.m === "grave_king_court_0") this.guardHits = (this.guardHits ?? 0) + 1;
  }
}

async function observed(label, fn, detail, timeout = 30_000) {
  const r = await until(fn, { timeout, every: 100 });
  assert.ok(r.ok, `${label} — after ${r.ms} ms: ${JSON.stringify(await detail())}`);
  console.log(`ok ${label} (${r.ms} ms)`);
  return r.value;
}

let browser;
try {
  browser = await launch();
  const session = { browser, stack, players: [], renderEvery: 12 };
  const host = await new CourtPlayer(session, "Court Host").open();
  await host.enter({ create: true });
  const guest = await new CourtPlayer(session, "Court Guest").open();
  await guest.enter({ code: host.code });
  const pair = [host, guest];
  await Promise.all(pair.map((p) => p.V("god", true)));
  const ready = await Promise.all(pair.map((p, i) => p.teleport(zone, i ? 3 : -3, 90)));
  assert.ok(ready.every((p) => p.ok), "both clients staged within server reach but outside the arena");
  await observed("both clients see a live peer in the Citadel", async () =>
    (await Promise.all(pair.map((p) => p.online()))).every((s) => s?.peers.some((q) => q.live && q.zone === zone)),
  () => Promise.all(pair.map((p) => p.online().then((s) => s?.peers))));
  const placed = await Promise.all(pair.map((p, i) => p.teleport(zone, i ? 3 : -3, 105)));
  assert.ok(placed.every((p) => p.ok), "both clients reached the Citadel arena");
  const states = () => Promise.all(pair.map(boss));
  const runner = await observed("one arena runner and one follower see a standing boss", async () => {
    const bs = await states();
    return bs.every((b) => b?.st === "stalk" || b?.st === "tell" || b?.st === "recover") &&
      bs.filter((b) => !b.puppet).length === 1 && pair[bs.findIndex((b) => !b.puppet)];
  }, states, 60_000);
  const follower = pair.find((p) => p !== runner);
  await stack.dev("give", { char: runner.char, def: "wpn_grave_blade", n: 1, equip: true });
  const expectedMax = process.env.MP_STAGE_B === "1" ? 5200 : 4290;
  await observed(`both boss pools scaled to ${expectedMax}`, async () => (await states()).every((b) => b?.max === expectedMax), states);

  for (let i = 0; i < 70 && (await boss(runner)).hp / expectedMax > 0.62; i++) {
    await runner.V("strike", id, 100);
    await sleep(275);
  }
  const details = async () => ({ boss: await states(), guard: guardOf(runner), followerHits: follower.guardHits ?? 0 });
  const guard = await observed("runner publishes a live guard and follower renders it", async () => {
    const [a, b] = await Promise.all([boss(runner), boss(follower)]);
    const g = guardOf(runner);
    return a?.phase === 2 && !a.puppet && b?.puppet && a.encounter.adds === 1 && b.encounter.adds === 1 && g?.[5] > 0 && g;
  }, details, 15_000);
  const [key, x, z, , , hp] = guard;
  assert.equal(key, "grave_king_court_0");
  await follower.page.evaluate(({ x, z, zone }) => {
    const h = window.__veyr;
    h.teleport(x, z - 0.85, zone);
    h.aim(x, z);
    h.swing(false);
  }, { x, z, zone });
  const damaged = await observed("follower swing reduces guard HP in the runner snapshot", () => {
    const g = guardOf(runner);
    return follower.guardHits > 0 && g?.[0] === key && g[5] > 0 && g[5] < hp && g;
  }, details, 5_000);
  console.log(`guard ${key}: ${hp} → ${damaged[5]} HP`);

  await runner.closeTab();
  await observed("follower takes over the runner role and publishes the same damaged guard", async () => {
    const b = await boss(follower);
    const g = guardOf(follower);
    return !b?.puppet && b?.encounter.adds === 1 && g?.[0] === key && g[5] === damaged[5];
  }, async () => ({ boss: await boss(follower), sent: follower.courtSnap }), 12_000);
  await observed("new runner clears the guard when the court ends", async () => {
    const b = await boss(follower);
    return !b?.puppet && b?.encounter.adds === 0 && follower.courtSnap?.adds.length === 0;
  }, async () => ({ boss: await boss(follower), sent: follower.courtSnap }));
} finally {
  if (browser) await browser.close();
  stack.stop();
}
