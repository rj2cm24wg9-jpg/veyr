// Starts once per immutable export. Check only while the title is visible.
// The mutable manifest is metadata. Never take a navigation URL from it.
(() => {
  "use strict";
  const version = document.currentScript.dataset.version;
  const release = Number(document.currentScript.dataset.release);
  const home = new URL("../index.html", location.href);
  let next = 0, inMenu = false, generation = 0;
  let message = "Checking for updates";
  const valid = file => Number.isSafeInteger(file?.bytes) && file.bytes > 0 &&
    typeof file.sha256 === "string" && /^[a-f0-9]{64}$/.test(file.sha256);

  async function check() {
    const token = ++generation;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    next = 0;
    message = "Checking for updates";
    try {
      const response = await fetch(new URL("content-manifest.json", home), {
        cache: "no-store", credentials: "omit", redirect: "error", mode: "same-origin",
        signal: controller.signal,
      });
      if (!response.ok) throw Error();
      const info = await response.json();
      if (token !== generation || !inMenu) return;
      const path = "r" + info.release + "/";
      if (info.schema !== 1 || info.game !== "hearthfen" ||
          !Number.isSafeInteger(info.release) || info.release < release ||
          typeof info.version !== "string" || !/^\d{1,4}\.\d{1,4}\.\d{1,4}$/.test(info.version) ||
          info.threads !== false || info.entry !== path + "index.html" ||
          !["index.html", "index.js", "index.pck", "index.wasm", "npc.js", "index.audio.worklet.js", "index.audio.position.worklet.js", "content.js"].every(
            name => valid(info.files?.[path + name]))) throw Error();
      if (info.release === release) {
        if (info.version !== version) throw Error();
        message = "Content up to date";
      } else {
        next = info.release;
        message = "Update " + info.version + " available";
      }
    } catch {
      if (token === generation) message = "Update check unavailable";
    } finally {
      clearTimeout(timer);
    }
  }
  window.VeyrContent = Object.freeze({
    enter() { inMenu = true; void check(); },
    leave() { inMenu = false; generation++; next = 0; },
    status() { return message; },
    available() { return inMenu && next > release; },
    apply() {
      if (!inMenu || next <= release) return;
      inMenu = false;
      home.searchParams.set("release", String(next));
      location.replace(home.href);
    },
    shell: String(window.__veyrXbox?.shell ?? "Browser").slice(0, 24),
  });
})();
