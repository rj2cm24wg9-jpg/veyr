// Installed before Godot boots. Only a player-selected, in-range cue can issue a request.
function installNPC(info, makeHost) {
  const tag = document.querySelector("script[data-release][data-version]");
  const current = tag?.dataset.release === String(info.release) &&
    tag.dataset.version === info.version &&
    location.pathname.endsWith("/r" + info.release + "/index.html");

  window.VeyrNPC = Object.freeze({
    create(json) {
      const allowed = new Map();
      for (const row of JSON.parse(json)) {
        const line = info.lines[row.id];
        if (current && line?.audio && row.npc === line.npc && row.clip === line.clip &&
            row.questState === line.questState && row.line === line.subtitle &&
            row.subtitle === line.subtitle && row.range === line.range &&
            line.audio.path === "npc-voice/" + row.clip + ".mp3") {
          allowed.set("./" + line.audio.path, line.audio);
        }
      }
      return makeHost(async (path, options) => {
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
      }).create(json);
    },
  });
}
