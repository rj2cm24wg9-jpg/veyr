// Standalone Godot web entry. The game owns which dialogue options are currently legal.
import { pushToTalk, reply, type Line, type Scene, type Intent } from "./dialogue.ts";

export function create(manifest: string) {
  const rows: Line[] = JSON.parse(manifest);
  let scene: Scene | undefined;
  let caption = "", audio = "idle", epoch = 0, disposed = false;
  let ctx: AudioContext | undefined, source: AudioBufferSourceNode | undefined;
  let controller: AbortController | undefined;

  function stop() {
    epoch++;
    controller?.abort();
    source?.stop();
    source?.disconnect();
    source = undefined;
    audio = "idle";
  }
  function unlock() {
    try {
      ctx ??= new AudioContext();
      void ctx.resume().catch(() => {});
    } catch { /* captions still work */ }
  }
  function speak(value: Intent) {
    if (disposed || !scene) return;
    stop();
    const token = epoch;
    const context = ctx;
    void reply(rows, scene, value, text => { caption = text; }, async cue => {
      if (token !== epoch || !context) throw Error("unavailable");
      audio = "loading";
      controller = new AbortController();
      const response = await fetch("./npc-voice/" + cue.clip + ".mp3", {
        signal: controller.signal, redirect: "error", credentials: "omit", mode: "same-origin",
      });
      if (!response.ok) throw Error("missing");
      const buffer = await context.decodeAudioData(await response.arrayBuffer());
      if (token !== epoch || context.state !== "running") throw Error("inactive");
      source = context.createBufferSource();
      source.buffer = buffer;
      const volume = context.createGain();
      volume.gain.value = cue.gain;
      const pan = context.createStereoPanner();
      pan.pan.value = cue.pan;
      source.connect(volume).connect(pan).connect(context.destination);
      source.onended = () => { if (token === epoch) audio = "idle"; };
      source.start();
      audio = "playing";
    }).then(ok => { if (!ok && token === epoch) audio = "caption-only"; });
  }
  const mic = pushToTalk(speak);
  function close() {
    mic.optIn(false);
    scene = undefined;
    caption = "";
    stop();
  }
  function suspend() { if (document.hidden) close(); }
  window.addEventListener("blur", close);
  window.addEventListener("pagehide", close);
  document.addEventListener("visibilitychange", suspend);
  return {
    // Replace on actor, quest or position change. Never carry recognition across scenes.
    open(json: string) {
      close();
      if (disposed) return false;
      try {
        const s = JSON.parse(json);
        if (!s?.npc || !s.choices || !s.listener || !s.source) return false;
        scene = s;
        return true;
      } catch { return false; }
    },
    optIn(yes: boolean) { if (scene) mic.optIn(yes); },
    down() { if (scene) { stop(); unlock(); mic.down(); } },
    up() { mic.up(); },
    cancel() { mic.cancel(); },
    choose(option: string) {
      if (!scene || !["greet","quest","trade","repeat"].includes(option)) return;
      mic.cancel();
      unlock();
      speak(option as Intent);
    },
    poll() { return JSON.stringify({ caption, audio, mic: mic.state() }); },
    close,
    dispose() {
      close();
      disposed = true;
      window.removeEventListener("blur", close);
      window.removeEventListener("pagehide", close);
      document.removeEventListener("visibilitychange", suspend);
      void ctx?.close().catch(() => {});
    },
  };
}
