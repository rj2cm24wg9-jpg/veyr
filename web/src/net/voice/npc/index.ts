import { manifest, type Dialogue } from "./manifest.ts";

export function intent(text: string): Dialogue["intent"] {
  if (/\b(bye|goodbye|farewell|see you)\b/i.test(text)) return "farewell";
  if (/\b(quest|job|work|task|errand|help you)\b/i.test(text)) return "work";
  if (/\b(news|rumou?rs?|advice|where|how|help|tips?|danger)\b/i.test(text)) return "advice";
  if (/\b(hello|hey|hi|hail|greetings|morning)\b/i.test(text)) return "greet";
  return "other";
}

// Only the host supplies a state that the player may currently hear. Speech
// cannot choose a graph edge, claim rewards or execute an interaction.
export function route(id: string, text: string, state = "default") {
  const kind = intent(text);
  const rows = manifest.filter(r => r.npcId === id);
  const normal = rows.filter(r => r.questState === "default");
  const eligible = rows.find(r => r.questState === state && state !== "default");
  if (eligible && kind !== "farewell" && kind !== "other" &&
      (eligible.intent !== "work" || kind === "work")) return eligible;
  return normal.find(r => r.intent === kind) ?? normal.find(r => r.intent === "greet");
}

export function volume(distance: number, range: number) {
  if (!Number.isFinite(distance) || !Number.isFinite(range) || distance < 0 || range <= 0) return 0;
  return Math.max(0, 1 - distance / range) ** 2;
}

export type Target = { npcId: string; distance: number; questState?: string };
type Clip = Pick<Dialogue, "npcId" | "line"> & { file: string };

export function speaker(subtitle: (npcId: string, text: string) => void,
                        clips: readonly Clip[] = [], base = "./") {
  let current: HTMLAudioElement | undefined;
  function stop() {
    current?.pause();
    current = undefined;
  }
  function play(target: Target, line: string) {
    stop();
    subtitle(target.npcId, line);
    const row = manifest.find(r => r.npcId === target.npcId && r.line === line);
    const gain = row && volume(target.distance, row.range);
    if (!gain) return;
    const clip = clips.find(c => c.npcId === target.npcId && c.line === line);
    if (!clip || !/^[a-f0-9]{64}\.mp3$/.test(clip.file)) return;
    try {
      current = new Audio(base + clip.file);
      current.volume = gain;
      void current.play().catch(() => {}); // autoplay denial leaves captions intact
    } catch { stop(); }
  }
  return {
    play, stop,
    reply(target: Target, transcript: string) {
      const row = route(target.npcId, transcript, target.questState);
      if (row) play(target, row.line);
    },
  };
}

export interface LocalRecognizer {
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
}
type Recognition = LocalRecognizer & { processLocally?: boolean; lang: string; continuous: boolean };

export function browserLocal(): LocalRecognizer | undefined {
  const host = globalThis as typeof globalThis & {
    SpeechRecognition?: new () => Recognition;
    webkitSpeechRecognition?: new () => Recognition;
  };
  const Engine = host.SpeechRecognition ?? host.webkitSpeechRecognition;
  if (!Engine) return;
  const recognizer = new Engine();
  if (!("processLocally" in recognizer)) return;
  recognizer.processLocally = true;
  if (!recognizer.processLocally) return;
  recognizer.lang = "en-US";
  recognizer.continuous = false;
  return recognizer;
}

// Standard Xbox LB + R3 in NPC focus only. Reject disconnected pads.
export function xboxHeld(pad: Pick<Gamepad, "mapping" | "connected" | "buttons"> | null) {
  return !!(pad?.connected && pad.mapping === "standard" && pad.buttons[4]?.pressed && pad.buttons[11]?.pressed);
}

export function pushToTalk(target: () => Target | undefined,
                           reply: (npc: Target, text: string) => void,
                           unavailable: () => void, create = browserLocal) {
  let enabled = false, held = false;
  let active: LocalRecognizer | undefined;
  function cancel() {
    const old = active;
    active = undefined;
    old?.abort();
  }
  function update(down: boolean) {
    if (down === held) return;
    held = down;
    if (!enabled) return;
    try {
      if (!down) {
        active?.stop(); // a final result may arrive after release
        return;
      }
      cancel();
      const id = target()?.npcId;
      if (!id) return;
      const engine = create();
      if (!engine) return unavailable();
      active = engine;
      engine.onerror = () => {
        if (engine === active) {
          cancel();
          unavailable();
        }
      };
      engine.onend = () => { if (engine === active) active = undefined; };
      engine.onresult = event => {
        if (engine !== active) return;
        const result = event.results[0];
        if (!result?.isFinal) return;
        cancel();
        const now = target();
        const text = result[0]?.transcript.trim();
        if (now?.npcId === id && text) reply(now, text);
      };
      engine.start();
    } catch {
      cancel();
      unavailable();
    }
  }
  return {
    update, cancel,
    optIn(value: boolean) {
      enabled = value;
      if (!enabled) cancel();
    },
  };
}

/** Bind only while the NPC interaction owns input. Keep the host's remap
 * and proximity voice arbitration outside this module. */
export function bindXbox(mic: ReturnType<typeof pushToTalk>, pad: () => Gamepad | null,
                         host: Window = window) {
  let frame: number;
  let armed = false;
  function interrupt() {
    armed = false;
    mic.cancel();
    mic.update(false);
  }
  function poll() {
    const controller = host.document.hasFocus() ? pad() : null;
    if (!controller?.connected || controller.mapping !== "standard") {
      if (armed) interrupt();
    } else {
      const held = xboxHeld(controller);
      if (!held) armed = true; // require a fresh press after focus or reconnect
      if (armed) mic.update(held);
    }
    frame = host.requestAnimationFrame(poll);
  }
  host.addEventListener("blur", interrupt);
  host.addEventListener("gamepaddisconnected", interrupt);
  poll();
  return () => {
    host.cancelAnimationFrame(frame);
    host.removeEventListener("blur", interrupt);
    host.removeEventListener("gamepaddisconnected", interrupt);
    interrupt();
    mic.optIn(false);
  };
}
