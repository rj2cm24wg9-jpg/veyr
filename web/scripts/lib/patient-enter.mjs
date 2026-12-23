// Title -> Single Player -> (new character | the saved one) -> world, one press per screen. The harness's own enter()
// presses on a fixed beat, and on a slow software-rendered run that can chase the menus round in a circle; this one
// presses a button again only when the screen has changed, or after 15 s of no change.
export async function patientEnter({ page, V, settle }, url, name, limit = 240000) {
  await page.goto(url);
  await page.waitForSelector(".vm-title");
  let last = "", at = 0;
  for (const t0 = Date.now(); Date.now() - t0 < limit; await page.waitForTimeout(700)) {
    if ((await V("state").catch(() => null))?.mode === "play") return settle(4);
    if (await page.$(".vm-creator:not(.vm-select)")) await page.fill(".vm-creator:not(.vm-select) input", name).catch(() => {});
    const screen = await page.evaluate(() => [...document.querySelectorAll("h1,h2,h3,button")].map((x) => x.textContent.trim()).join("|"));
    if (screen === last && Date.now() - at < 15000) continue;
    const pressed = await page.evaluate(() => {
      const all = [...document.querySelectorAll("button")].filter((b) => !b.disabled && b.offsetParent);
      for (const re of [/^Single Player/, /^(Continue|Play)$/, /^Wake in Hearthfen$/, /^Create$/, /^New World/, /^New Character/]) {
        // on the title, "Play" is the online realm
        const b = all.find((x) => re.test(x.textContent.trim()));
        if (b) { b.click(); return b.textContent.trim(); }
      }
      return "";
    });
    if (pressed) { last = screen; at = Date.now(); }
  }
  throw new Error("never reached play; last screen " + last.slice(0, 200));
}
