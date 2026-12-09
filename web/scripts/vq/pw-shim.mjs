// Playwright shim for vq.mjs, loaded by scripts/lib/harness.mjs through the PLAYWRIGHT environment variable.
//   VQ_CDP=http://127.0.0.1:9222  attach to a browser that is already running (a phone over `adb forward`, or a desktop Chrome
//                                 started with --remote-debugging-port) instead of launching one; its own viewport is used
//   VQ_CHROME=/path/to/chrome     launch this browser binary instead of Playwright's Chromium
//   VQ_HEADED=1                   launch with a window (some GPUs are only used by a headed browser)
import * as pw from "playwright";

const launch = pw.chromium.launch.bind(pw.chromium);
export const chromium = {
  launch: async (o = {}) => {
    const cdp = process.env.VQ_CDP;
    if (!cdp) return launch({ ...o, ...(process.env.VQ_CHROME ? { executablePath: process.env.VQ_CHROME } : {}), ...(process.env.VQ_HEADED ? { headless: false } : {}) });
    const browser = await pw.chromium.connectOverCDP(cdp);
    // A separate context, so the capture never plays on (and saves over) a character stored in the browser's own profile.
    // Browsers that cannot make one (Chrome on Android) are refused unless VQ_PROFILE_OK=1 says the profile holds no save
    // worth keeping; the device's own screen size is used either way.
    return {
      newContext: async (o = {}) => {
        try { return await browser.newContext({ ...o, viewport: null, deviceScaleFactor: undefined, isMobile: undefined, hasTouch: undefined }); }
        catch (e) {
          if (process.env.VQ_PROFILE_OK !== "1") throw new Error("this browser cannot open a separate context, so the capture would play on and save over the character stored in it. Use a browser profile with no Veyrmarch save and pass --profile-ok. (" + String(e).slice(0, 120) + ")");
          return browser.contexts()[0];
        }
      },
      close: () => browser.close(),
    };
  },
};
export default { chromium };
