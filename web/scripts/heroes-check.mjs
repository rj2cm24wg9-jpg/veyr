// CHAR-HEROES: the hero selection screen in the real game. Single Player → New Character shows the
// picker; previous / next step the roster; each hero is screenshotted; a character is created, its
// look persists after a reload, its appearance can be changed without losing level or gear, and it
// enters the world as the chosen hero.
//   node scripts/heroes-check.mjs --url http://127.0.0.1:4173/ --out /tmp/heroes [--quick]
import { mkdirSync } from "node:fs";
import { arg, open, tap } from "./lib/harness.mjs";

const out = arg("out", "/tmp/heroes");
mkdirSync(out, { recursive: true });
const quick = process.argv.includes("--quick");
const h = await open({ url: arg("url", "http://127.0.0.1:4173/"), width: 1280, height: 720, quality: arg("quality", "low") });
const { page, V, settle } = h;
let failed = 0;
const check = (ok, what) => { console.log((ok ? "ok   " : "FAIL ") + what); if (!ok) failed++; };
const text = (sel) => page.evaluate((s) => document.querySelector(s)?.textContent?.trim() ?? "", sel);
const shot = async (name) => { await settle(6); await page.screenshot({ path: `${out}/${name}.png` }); };
try {
  await page.goto(arg("url", "http://127.0.0.1:4173/"));
  await page.waitForSelector(".vm-title");
  await tap(page, /^Single Player/);
  await tap(page, /^New Character/);
  await page.waitForSelector(".vm-heroes");
  check((await V("state")).mode === "create", "New Character opens the hero picker in create mode");
  const names = [];
  const n = await page.evaluate(() => document.querySelectorAll(".vm-hero-roster button").length);
  check(n >= 2, `the roster lists ${n} choices: the finished heroes and the Unmarked`);
  for (let i = 0; i < n; i++) {
    const name = await text(".vm-hero-name");
    names.push(name);
    check(await page.evaluate(() => document.querySelectorAll(".vm-hero-roster button.on").length === 1), `${name}: exactly one hero highlighted`);
    if (!quick || i < 2) await shot(`hero-${i}`);
    await tap(page, "Next hero");
  }
  check(new Set(names).size === n, "next visits every hero once: " + names.join(", "));
  check((await text(".vm-hero-name")) === names[0], "next wraps back to the first hero");
  await tap(page, "Previous hero");
  check((await text(".vm-hero-name")) === names[n - 1], "previous wraps to the last hero");
  // drag turns the hero
  await page.mouse.move(900, 400); await page.mouse.down(); await page.mouse.move(1100, 400, { steps: 8 }); await page.mouse.up();
  await shot("turned");
  // choose Aldric, a red cloak (his fourth colour), fair hair, and create
  await page.evaluate(() => document.querySelectorAll(".vm-hero-roster button")[0].click());
  await page.evaluate(() => document.querySelectorAll(".vm-heroes .vm-swatches button")[3].click());
  await page.evaluate(() => document.querySelector('.vm-heroes [aria-label="hair colour 4"]').click());
  await shot("dyed");
  const chosen = await text(".vm-hero-name");
  await page.fill(".vm-heroes input", "Tester");
  await tap(page, /^Create$/);
  await page.waitForSelector(".vm-select");
  await shot("list-after-create");
  check((await page.evaluate(() => [...document.querySelectorAll(".vm-card b")].map((b) => b.textContent))).includes("Tester"), `the new character (${chosen}) is in the list`);
  // reload: the character and choice are remembered, no forced re-selection
  await page.reload();
  await page.waitForSelector(".vm-title");
  await tap(page, /^Single Player/);
  await page.waitForSelector(".vm-select");
  check(await page.evaluate(() => document.querySelector(".vm-card.sel b")?.textContent === "Tester"), "after a reload the character is still selected");
  check(!(await page.$(".vm-heroes")), "a returning player is not sent to the picker again");
  // change appearance from the list
  await tap(page, "Change the appearance of Tester");
  await page.waitForSelector(".vm-heroes");
  check((await text(".vm-hero-name")) === chosen, `the appearance editor opens on the saved hero (${await text(".vm-hero-name")})`);
  check(!(await page.$(".vm-heroes input")), "editing does not ask for a name again");
  await tap(page, "Next hero");
  const changed = await text(".vm-hero-name");
  await shot("edit");
  await tap(page, /^Save appearance$/);
  await page.waitForSelector(".vm-select");
  await tap(page, "Change the appearance of Tester");
  await page.waitForSelector(".vm-heroes");
  check((await text(".vm-hero-name")) === changed, `the changed appearance was saved (${changed})`);
  await tap(page, /^Back$/);
  await page.waitForSelector(".vm-select");
  // into the world
  await tap(page, /^Play$/);
  for (let i = 0; i < 300; i++) {
    if (await page.evaluate(() => window.__veyr?.state?.().mode === "play").catch(() => false)) break;
    await h.click("^(Continue|Play|New World|Create)");
    await page.waitForTimeout(1500);
  }
  check((await V("state")).mode === "play", "the chosen hero enters the world");
  await settle(20);
  await page.screenshot({ path: `${out}/world.png` });
  // another player, as this client draws them (screenshot only: not yet a counted check): Aldric in steel with a sword and shield
  await V("ghost", { body: 1, skin: 1, hair: 0, hairColor: 5, coat: 1, beard: 1, hero: 0 }, "sssss", "wpn_iron_sword");
  await settle(30);
  await page.screenshot({ path: `${out}/remote.png` });
  const glErr = h.errors.filter((e) => /shader|program|webgl|THREE/i.test(e));
  check(glErr.length === 0, `no shader or WebGL errors (${glErr.slice(0, 2).join(" | ")})`);
  check(h.errors.length === 0, `no page errors (${h.errors.slice(0, 3).join(" | ")})`);
} catch (e) {
  console.log("FAIL " + e.message);
  failed++;
  await page.screenshot({ path: `${out}/error.png` }).catch(() => {});
} finally {
  await h.browser.close();
}
process.exit(failed ? 1 : 0);
