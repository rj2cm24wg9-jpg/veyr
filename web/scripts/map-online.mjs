// U-11 online isolation. Run npm run mp:build first, then node scripts/map-online.mjs.
import assert from "node:assert/strict";
import { launch, newPlayer, startStack } from "./mp/driver.mjs";
import { decodeSurvey, pointRevealed } from "../src/game/data/discovery.ts";
import { ZONES } from "../src/game/data/zones.ts";

const target = [-45, 81];
const key = (p) => "veyrmarch.codex." + p.char;
const surveyed = (encoded) => pointRevealed(decodeSurvey(encoded), ZONES.over.bounds, ...target);
const survey = (p) => p.page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? "{}").survey?.over, key(p));

async function chart(p) {
  await p.page.keyboard.press("KeyM");
  const progress = p.page.locator(".vm-chart-progress");
  await progress.waitFor({ timeout: 45000 });
  const explored = Number.parseInt(await progress.textContent(), 10);
  const encoded = await survey(p);
  await p.page.keyboard.press("Escape");
  await p.page.waitForFunction(() => window.__veyr.state().mode === "play", null, { timeout: 45000, polling: 100 });
  return { explored, encoded };
}

const stack = await startStack();
try {
  const browser = await launch();
  try {
    const session = { browser, stack, players: [], renderEvery: 30, size: [844, 390] };
    const a = await newPlayer(session, "Surveyor A");
    assert.ok(a.code && a.char, "A joined the local online realm");
    const b = await newPlayer(session, "Surveyor B", { code: a.code });
    assert.equal(b.world, a.world, "both characters are in the same online world");
    assert.notEqual(a.char, b.char);

    const aStart = await a.state();
    const first = await chart(a);
    const other = await chart(b);
    assert.ok(first.explored > 0 && other.explored > 0);
    assert.ok(!surveyed(first.encoded) && !surveyed(other.encoded), "both start with the remote forest fogged");

    assert.ok((await a.teleport("over", ...target)).ok, "A reaches the remote forest");
    const expanded = await chart(a);
    assert.ok(expanded.explored > first.explored && surveyed(expanded.encoded));
    const stillOther = await chart(b);
    assert.equal(stillOther.encoded, other.encoded, "A's exploration did not change B's online map");
    assert.ok(!surveyed(stillOther.encoded));
    console.log(`ok   A explores the forest (${first.explored}% → ${expanded.explored}%); B remains at ${stillOther.explored}%`);

    // Return A to already surveyed ground so reopening the map cannot rediscover the test cell.
    assert.ok((await a.teleport("over", aStart.x, aStart.z)).ok);
    const id = a.char;
    await a.closeTab();
    await a.reopen();
    assert.equal(a.char, id);
    const resumed = await chart(a);
    assert.equal(resumed.encoded, expanded.encoded);
    assert.ok(surveyed(resumed.encoded));
    console.log("ok   A's map retains the remote survey after reconnecting from the starting area");

    // Put both records on the same device to distinguish character isolation from context isolation.
    const raw = await a.page.evaluate((k) => localStorage.getItem(k), key(a));
    await b.page.evaluate(([k, value]) => localStorage.setItem(k, value), [key(a), raw]);
    await b.closeTab();
    await b.reopen();
    const separate = await chart(b);
    assert.equal(separate.encoded, other.encoded);
    assert.ok(!surveyed(separate.encoded));
    console.log("ok   B's map stays fogged after reload even with A's codex on the same device");
    assert.deepEqual([...a.errors, ...b.errors], [], "no browser errors");
    console.log("U-11 online discovery isolation passed (local PGlite realm only)");
  } finally { await browser.close(); }
} finally { stack.stop(); }
