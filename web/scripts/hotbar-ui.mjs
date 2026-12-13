import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { arg, open } from "./lib/harness.mjs";

const out = arg("out", "");
const url = arg("url", "http://127.0.0.1:4173/");
const sizes = [
  { tag: "390x844", width: 390, height: 844, touch: true, insets: [47, 0, 34, 0] },
  { tag: "1280x720", width: 1280, height: 720, touch: false, insets: [0, 0, 0, 0] },
  { tag: "844x390", width: 844, height: 390, touch: true, insets: [0, 47, 21, 47] },
];
const BOXES = [
  ".vm-vitals", ".vm-top", ".vm-topright", ".vm-minimap", ".vm-hotbar", ".vm-home-entry",
  ".vm-tip", ".vm-toast", ".vm-prompt", ".vm-attack", ".vm-dodge", ".vm-block", ".vm-ember",
  ".vm-lock", ".vm-heal", ".vm-stick-ghost", ".vm-rotate",
];
let failures = 0;
const check = (tag, ok, message) => {
  console.log(`${ok ? "ok   " : "FAIL "}[${tag}] ${message}`);
  if (!ok) failures++;
};

if (out) mkdirSync(out, { recursive: true });

async function waitFor(page, predicate, timeout = 30000, label = "condition") {
  try {
    return await page.waitForFunction(predicate, null, { timeout });
  } catch (error) {
    throw new Error(`${label}: ${error.message}`);
  }
}

async function provisionItems(s, tag) {
  const cache = (await s.V("finds")).find((f) => f.id === "c_over_mill");
  if (!cache?.at || cache.got) throw new Error("fresh c_over_mill cache is unavailable");
  await s.V("teleport", cache.at.x + 1.2, cache.at.z + 1.2, "over");
  await s.V("press", "interact");
  await waitFor(s.page, () => window.__veyr.state().items.some((item) => item.startsWith("cons_bandage:")), 30000, "persistent cache grant");
  const afterCache = await s.V("state");
  const bandage = afterCache.items.find((item) => item.startsWith("cons_bandage:"));
  const crowns = afterCache.items.find((item) => item.startsWith("coin_crown:"));
  if (!bandage || !crowns) throw new Error(`cache reward did not persist (${JSON.stringify(afterCache.items)})`);
  await s.settle(20);
  check(tag, true, `T3 source: c_over_mill gameplay cache persisted ${bandage} and ${crowns} via the solo realm`);
  await waitFor(s.page, () => [...document.querySelectorAll(".vm-hot-slot.is-consumable")].some((slot) => slot.title === "Bandage"), 10000, "Bandage hotbar slot");

  const corrin = await s.V("npc", "corrin");
  if (!corrin) throw new Error("Corrin is not present in the active world");
  await s.V("teleport", corrin.x - 1, corrin.z, "over");
  await s.settle(20);
  const corrinNow = await s.V("npc", "corrin");
  await s.V("aim", corrinNow.x, corrinNow.z);
  const prompt = await s.V("prompt");
  if (!String(prompt).includes("Corrin")) throw new Error(`Corrin is not interactable from his live position (prompt=${JSON.stringify(prompt)})`);
  await s.V("interact");
  await waitFor(s.page, () => document.querySelector(".vm-talk-name")?.textContent.includes("Corrin"), 5000, "Corrin talk");
  let openedShop = false;
  for (let i = 0; i < 12 && !openedShop; i++) {
    const talk = await s.page.evaluate(() => ({
      more: document.querySelector(".vm-talk-more")?.textContent.trim() ?? "",
      trade: [...document.querySelectorAll(".vm-talk .vm-trades button")].some((button) => button.textContent.trim() === "Trade"),
    }));
    if (talk.trade) {
      openedShop = await s.page.evaluate(() => {
        const button = [...document.querySelectorAll(".vm-talk .vm-trades button")]
          .find((el) => el.textContent.trim() === "Trade");
        if (!button) return false;
        button.click();
        return true;
      });
    } else if (talk.more.startsWith("Tap to continue")) {
      await s.V("press", "talk");
    } else {
      await s.page.waitForTimeout(200);
    }
  }
  if (!openedShop) throw new Error("Corrin's in-game Trade option did not open");
  await waitFor(s.page, () => document.querySelector(".vm-shopname")?.textContent.includes("Corrin"), 10000, "Corrin shop");
  await s.page.waitForTimeout(500);
  const bought = await s.page.evaluate(() => {
    const row = [...document.querySelectorAll(".vm-craft")]
      .find((el) => el.querySelector("b")?.textContent.trim() === "Stone Pick");
    const button = [...(row?.querySelectorAll("button") ?? [])]
      .find((el) => el.textContent.trim() === "Buy");
    if (!button || button.disabled) return false;
    button.click();
    return true;
  });
  if (!bought) throw new Error("Corrin's in-game shop did not offer an enabled Stone Pick purchase");
  await waitFor(s.page, () => window.__veyr.state().items.some((item) => item.startsWith("wpn_stone_pick:")), 10000, "persistent Stone Pick purchase");
  await s.V("press", "close");
  await waitFor(s.page, () => window.__veyr.state().mode === "play" && !!document.querySelector(".vm-hotbar"), 10000, "play mode after closing shop");
  await waitFor(s.page, () => [...document.querySelectorAll(".vm-hot-slot")].some((slot) => slot.title === "Stone Pick"), 10000, "Stone Pick hotbar slot");
}

async function slots(page) {
  return page.evaluate(() => [...document.querySelectorAll(".vm-hot-slot")].map((el, index) => ({
    index,
    empty: el.classList.contains("is-empty"),
    consumable: el.classList.contains("is-consumable"),
    selected: el.classList.contains("is-selected"),
    text: el.textContent.trim(),
    key: el.querySelector(".vm-hot-key")?.textContent.trim() ?? "",
    title: el.title,
    aria: el.getAttribute("aria-label") ?? "",
    count: el.querySelector(".vm-hot-count")?.textContent.trim() ?? "",
  })));
}

async function clickSlot(page, index) {
  await page.evaluate((i) => document.querySelectorAll(".vm-hot-slot")[i]?.click(), index);
}

async function armLabelRecorder(page, expectedText) {
  await page.evaluate((text) => {
    const bar = document.querySelector(".vm-hotbar");
    if (!bar) throw new Error("hotbar is missing");
    window.__labelObserver?.disconnect?.();
    if (window.__labelRaf) cancelAnimationFrame(window.__labelRaf);
    window.__labelSeen = false;
    const check = () => {
      const label = bar.querySelector(".vm-hot-label");
      if (label?.style.opacity === "1" && label.textContent.includes(text)) {
        window.__labelSeen = true;
        return;
      }
      window.__labelRaf = requestAnimationFrame(check);
    };
    window.__labelObserver = new MutationObserver(check);
    window.__labelObserver.observe(bar, { subtree: true, attributes: true, childList: true, characterData: true });
    window.__labelRaf = requestAnimationFrame(check);
  }, expectedText);
}

async function waitForLabel(page) {
  return page.waitForFunction(() => window.__labelSeen === true, null, { timeout: 10000, polling: 50 })
    .then(() => true, () => false);
}

async function runSize(size) {
  const tag = size.tag;
  let s;
  try {
    s = await open({ url, width: size.width, height: size.height, touch: size.touch });
    if (size.touch) {
      await s.ctx.addInitScript(([top, right, bottom, left]) => {
        const css = `:root{--sat:${top}px!important;--sar:${right}px!important;--sab:${bottom}px!important;--sal:${left}px!important}`;
        const add = () => document.head.appendChild(Object.assign(document.createElement("style"), { textContent: css }));
        document.head ? add() : document.addEventListener("DOMContentLoaded", add);
      }, size.insets);
    }
    await s.enter("Hotbar");
    await provisionItems(s, tag);

    const emptySlots = (await slots(s.page)).filter((slot) => slot.empty);
    const malformed = emptySlots.filter((slot) => slot.text !== slot.key).map((slot) => `${slot.key}:${JSON.stringify(slot.text)}`);
    check(tag, emptySlots.length > 0 && malformed.length === 0,
      `T1 empty slots=${emptySlots.length}, malformed=${JSON.stringify(malformed)}`);

    let currentSlots = await slots(s.page);
    const target = currentSlots.find((slot) => !slot.empty && !slot.consumable);
    if (!target) throw new Error("no filled non-consumable slot after the persistent shop purchase");
    if (target.selected) {
      const alternate = currentSlots.find((slot) => !slot.empty && slot.index !== target.index);
      if (!alternate) throw new Error("cannot change selection before clicking the non-consumable slot");
      await clickSlot(s.page, alternate.index);
      await s.page.waitForFunction((index) => document.querySelectorAll(".vm-hot-slot")[index]?.classList.contains("is-selected"),
        alternate.index, { timeout: 1000 });
    }
    const docked = size.touch || size.width <= 720;
    await armLabelRecorder(s.page, target.title);
    const t2Started = Date.now();
    await clickSlot(s.page, target.index);
    const shown = await waitForLabel(s.page);
    const label = await s.page.evaluate(({ selectors, index, docked }) => {
      const el = document.querySelector(".vm-hot-label");
      if (!el) return null;
      const r = el.getBoundingClientRect();
      const hits = [];
      for (const selector of selectors) {
        if (docked && selector === ".vm-hotbar") continue;
        const box = document.querySelector(selector);
        if (!box) continue;
        const bs = getComputedStyle(box);
        const b = box.getBoundingClientRect();
        if (bs.display === "none" || bs.visibility === "hidden" || !b.width || !b.height) continue;
        const x = Math.min(r.right, b.right) - Math.max(r.left, b.left);
        const y = Math.min(r.bottom, b.bottom) - Math.max(r.top, b.top);
        if (x > 1 && y > 1) hits.push(`${selector} ${Math.round(x)}x${Math.round(y)}px`);
      }
      // a point under the label that sits over a slot (the bar's exact centre can fall in the gap between slots)
      const slotUnder = [...document.querySelectorAll(".vm-hot-slot")].map((b) => b.getBoundingClientRect()).find((b) => b.left + b.width / 2 > r.left && b.left + b.width / 2 < r.right && b.top < (r.top + r.bottom) / 2 && b.bottom > (r.top + r.bottom) / 2);
      const under = slotUnder ? document.elementFromPoint(slotUnder.left + slotUnder.width / 2, (r.top + r.bottom) / 2) : null;
      return {
        text: el.textContent.trim(),
        opacity: el.style.opacity,
        selected: document.querySelectorAll(".vm-hot-slot")[index]?.classList.contains("is-selected") ?? false,
        rect: { left: r.left, top: r.top, right: r.right, bottom: r.bottom },
        tapTarget: { insideSlot: !!under?.closest(".vm-hot-slot"), tag: under?.tagName ?? null, cls: under?.className ?? null, point: !!slotUnder },
        boxes: Object.fromEntries(
          [".vm-hot-label", ".vm-hotbar", ".vm-vitals", ".vm-top", ".vm-topright", ".vm-minimap"]
            .map((selector) => {
              const box = document.querySelector(selector);
              if (!box) return [selector, null];
              const b = box.getBoundingClientRect();
              return [selector, { left: b.left, top: b.top, right: b.right, bottom: b.bottom, width: b.width, height: b.height }];
            }),
        ),
        inside: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight,
        hits,
      };
    }, { selectors: BOXES, index: target.index, docked });
    const hitText = label?.hits.length ? label.hits.join(", ") : "none";
    check(tag, shown && !!label && label.inside && (!size.touch || label.hits.length === 0),
      `T2 selected ${target.title}; label=${JSON.stringify(label)}; hits=${hitText}`);
    if (docked) check(tag, shown && !!label?.tapTarget.insideSlot,
      `T4 label lets taps reach a hotbar slot (${JSON.stringify(label?.tapTarget ?? null)})`);
    const t2Path = join(out, `hotbar-${tag}-t2.png`);
    if (out) await s.page.screenshot({ path: t2Path });
    await s.page.waitForTimeout(Math.max(0, 4000 - (Date.now() - t2Started)));
    const faded = await s.page.evaluate(() => {
      const el = document.querySelector(".vm-hot-label");
      return el ? el.style.opacity : null;
    });
    check(tag, faded === "0", `T2 label fades after 4s (opacity=${faded ?? "absent"})`);

    currentSlots = await slots(s.page);
    const consumable = currentSlots.find((slot) => !slot.empty && slot.consumable);
    if (!consumable) throw new Error("the persisted Bandage is not in a consumable hotbar slot");
    const before = { aria: consumable.aria, count: consumable.count };
    const expectedHint = size.touch ? "Tap again to use" : `Press ${consumable.index + 1} again to use`;
    await armLabelRecorder(s.page, expectedHint);
    await clickSlot(s.page, consumable.index);
    const t3Shown = await waitForLabel(s.page);
    const t3Path = join(out, `hotbar-${tag}-t3.png`);
    if (out) await s.page.screenshot({ path: t3Path });
    const after = await s.page.evaluate((index) => {
      const slot = document.querySelectorAll(".vm-hot-slot")[index];
      return {
        selected: slot?.classList.contains("is-selected") ?? false,
        aria: slot?.getAttribute("aria-label") ?? "",
        count: slot?.querySelector(".vm-hot-count")?.textContent.trim() ?? "",
        label: document.querySelector(".vm-hot-label")?.textContent.trim() ?? "",
      };
    }, consumable.index);
    const baseAria = after.aria.replace(/ — press again to use$/, "");
    check(tag, t3Shown && after.selected && /again to use/i.test(after.label)
      && /press again to use/i.test(after.aria)
      && before.count === after.count && before.aria === baseAria,
      `T3 ${JSON.stringify({ label: after.label, ariaBefore: before.aria, ariaAfter: after.aria, countBefore: before.count, countAfter: after.count })}`);
  } catch (error) {
    const state = s ? await s.page.evaluate(() => ({
      mode: window.__veyr?.state?.().mode,
      frameN: window.__veyr?.state?.().frameN,
      prompt: window.__veyr?.prompt?.() ?? null,
      position: { x: window.__veyr?.state?.().x, z: window.__veyr?.state?.().z, zone: window.__veyr?.state?.().zone },
      corrin: window.__veyr?.npc?.("corrin") ?? null,
      finds: window.__veyr?.finds?.().filter((find) => find.kind === "cache") ?? null,
      hp: window.__veyr?.state?.().hp,
      items: window.__veyr?.state?.().items,
      slots: [...document.querySelectorAll(".vm-hot-slot")].map((slot) => ({ title: slot.title, classes: slot.className })),
      talk: document.querySelector(".vm-talk-name")?.textContent ?? null,
      shop: document.querySelector(".vm-shopname")?.textContent ?? null,
      prompt: document.querySelector(".vm-prompt")?.textContent ?? null,
      text: document.body.innerText.slice(-500),
    })).catch(() => null) : null;
    check(tag, false, `browser test setup/error: ${error.message}; state=${JSON.stringify(state)}`);
  } finally {
    if (s) await s.browser.close();
  }
}

for (const size of sizes) await runSize(size);
process.exit(failures ? 1 : 0);
