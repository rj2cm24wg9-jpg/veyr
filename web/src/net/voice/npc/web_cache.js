// Installed before Godot boots. Only a player-selected, in-range cue can issue a request.
function installNPC(info, makeHost) {
  const tag = document.querySelector("script[data-release][data-version]");
  const current = tag?.dataset.release === String(info.release) &&
    tag.dataset.version === info.version &&
    location.pathname.endsWith("/r" + info.release + "/index.html");

  window.VeyrNPC = Object.freeze({
    create(json) {
      const allowed = new Map();
      const rows = JSON.parse(json);
      for (const row of rows) {
        const line = info.lines[row.id];
        if (current && line?.audio && row.npc === line.npc && row.clip === line.clip &&
            row.questState === line.questState && row.line === line.subtitle &&
            row.subtitle === line.subtitle && row.range === line.range &&
            line.audio.path === "npc-voice/" + row.clip + ".mp3") {
          allowed.set("./" + line.audio.path, line.audio);
        }
      }
      const host = makeHost(async (path, options) => {
        const expected = allowed.get(path);
        if (!expected || !crypto.subtle) throw Error("Captions only");
        const controller = new AbortController();
        const abort = () => controller.abort();
        options.signal.throwIfAborted();
        options.signal.addEventListener("abort", abort, { once: true });
        const timeout = setTimeout(abort, 3500);
        try {
          // Immutable release URLs use the WebView HTTP cache. Never clear game storage.
          const response = await window.fetch(path, { signal: controller.signal,
            redirect: "error", credentials: "omit", mode: "same-origin", cache: "default" });
          if (!response.ok || !response.body) throw Error("Missing clip");
          const bytes = new Uint8Array(expected.bytes);
          const reader = response.body.getReader();
          let offset = 0;
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            if (offset + value.length > bytes.length) {
              await reader.cancel();
              throw Error("Oversize clip");
            }
            bytes.set(value, offset);
            offset += value.length;
          }
          if (offset !== bytes.length) throw Error("Incomplete clip");
          const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
          const hex = Array.from(hash, n => n.toString(16).padStart(2, "0")).join("");
          if (expected.sha256 !== hex || controller.signal.aborted) throw Error("Stale clip");
          return new Response(bytes, { headers: { "Content-Type": "audio/mpeg" } });
        } finally {
          clearTimeout(timeout);
          options.signal.removeEventListener("abort", abort);
        }
      });
      if (window.__veyrXbox?.bridge !== 1) return host.create(json);
      if (!allowed.size) return controllerCaptions(rows, host.route);

      // The controller-only shell never owns microphone consent, even in voiced releases.
      const client = host.create(json);
      const ignore = () => {};
      return { ...client, optIn: ignore, down: ignore, up: ignore };

    },
  });
}


// The Godot HUD already draws the subtitle. Return its chosen line immediately,
// without constructing an audio graph, polling a device or attaching another pad.
function controllerCaptions(rows, route) {
  let scene, disposed = false;
  const idle = JSON.stringify({ caption: "", audio: "idle", mic: "off" });
  let status = idle;
  function close() {
    scene = undefined;
    status = idle;
  }
  function suspend() { if (document.hidden) close(); }
  window.addEventListener("blur", close);
  window.addEventListener("pagehide", close);
  document.addEventListener("visibilitychange", suspend);
  return {
    open(json) {
      close();
      if (disposed) return false;
      try {
        const next = JSON.parse(json);
        if (!next?.npc || !next.choices || !next.listener || !next.source) return false;
        scene = next;
        return true;
      } catch { return false; }
    },
    choose(option) {
      if (!scene || !["greet", "repeat", "quest", "trade"].includes(option)) return;
      const cue = route(rows, scene, option);
      status = JSON.stringify({
        caption: cue ? cue.speaker + " — " + cue.subtitle : "Choose an available dialogue option.",
        audio: "caption-only", mic: "off",
      });
    },
    poll() { return status; },
    optIn() {}, down() {}, up() {}, cancel() {},
    close,
    dispose() {
      close();
      disposed = true;
      window.removeEventListener("blur", close);
      window.removeEventListener("pagehide", close);
      document.removeEventListener("visibilitychange", suspend);
    },
  };
}
