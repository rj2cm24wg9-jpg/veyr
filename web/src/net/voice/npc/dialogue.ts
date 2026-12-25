import { spatial, type Listener, type Position } from "../protocol.ts";

export type Line = {
  id: string; npc: string; name: string; role: string; profile: string;
  line: string; subtitle: string; questState: string; range: number; clip: string;
};
export type Intent = "greet" | "quest" | "trade" | "repeat" | "unknown";
export interface Scene {
  npc: string;
  listener: Listener;
  source: Position;
  // Supplied by the quest/dialogue engine. Only lines currently unlocked are candidates.
  choices: Partial<Record<Exclude<Intent, "unknown">, { id: string; questState: string }>>;
}

export function intent(text: string): Intent {
  const words = text.trim().toLowerCase().replace(/[?.!]+$/, "");
  if (/^(hello|hi|greetings|talk|hail)$/.test(words)) return "greet";
  if (/^(quest|help|any work|what should i do|what next)$/.test(words)) return "quest";
  if (/^(trade|shop|show me your wares)$/.test(words)) return "trade";
  if (/^(again|repeat|say that again)$/.test(words)) return "repeat";
  return "unknown";
}

export function route(rows: readonly Line[], scene: Scene, request: Intent) {
  if (request === "unknown") return null;
  const choice = scene.choices[request];
  const row = choice && rows.find(r => r.npc === scene.npc && r.id === choice.id && r.questState === choice.questState);
  if (!row || !row.subtitle?.trim() || row.line !== row.subtitle || !/^[a-f0-9]{20}$/.test(row.clip) ||
      !(row.range > 0 && row.range <= 24)) return null;
  const { listener: a, source: b } = scene;
  const distance = Math.hypot(a.x-b.x, a.y-b.y, a.z-b.z);
  const mix = spatial(a,b);
  if (!mix.gain || !(distance < row.range)) return null;
  const t = distance / row.range;
  return { subtitle: row.subtitle, speaker: row.name, clip: row.clip,
    gain: (1-t)*(1-t)*(1+2*t), pan: mix.pan };
}

// This is a read-only reply. Never call quest, purchase or inventory RPCs on recognition.
export function reply(rows: readonly Line[], scene: Scene, request: Intent,
    caption: (text: string) => void, play: (cue: NonNullable<ReturnType<typeof route>>) => Promise<void>) {
  const cue = route(rows, scene, request);
  if (!cue) { caption("Choose an available dialogue option."); return Promise.resolve(false); }
  caption(cue.speaker + " — " + cue.subtitle);
  return Promise.resolve().then(() => play(cue)).then(() => true, () => false);
}

type Recognizer = {
  processLocally: boolean; lang: string; continuous: boolean; interimResults: boolean;
  onresult: (e: {results: ArrayLike<{isFinal: boolean; 0: {transcript: string}}>}) => void;
  onerror: (e: {error: string}) => void;
  onend: () => void;
  start(): void; stop(): void; abort(): void;
};

export function localRecognizer(): Recognizer | undefined {
  const w = globalThis as typeof globalThis & {
    SpeechRecognition?: new () => Recognizer; webkitSpeechRecognition?: new () => Recognizer;
  };
  const Constructor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
  if (!Constructor) return;
  const engine = new Constructor();
  if (!("processLocally" in engine)) return;
  engine.processLocally = true;
  return engine.processLocally === true ? engine : undefined;
}

// The shell owns the controller binding. A short tap without speech cannot select an option.
export function pushToTalk(onIntent: (value: Intent) => void, make = localRecognizer) {
  let enabled = false, current: Recognizer | undefined;
  let status = "off";
  let timeout: ReturnType<typeof setTimeout> | undefined;
  function cancel(next: string) {
    const old = current;
    current = undefined;
    clearTimeout(timeout);
    status = next;
    try { old?.abort(); } catch { /* already ended */ }
  }
  return {
    state: () => status,
    optIn(yes: boolean) { enabled = yes === true; cancel(enabled ? "idle" : "off"); },
    down() {
      if (!enabled || current) return;
      try {
        const r = make();
        if (!r || r.processLocally !== true) { status = "unsupported"; return; }
        current = r;
        r.lang = "en-GB";
        r.continuous = r.interimResults = false;
        r.onresult = e => {
          if (current !== r || !e.results[0]?.isFinal) return;
          const value = intent(e.results[0][0].transcript);
          cancel("idle");
          onIntent(value);
        };
        r.onerror = e => {
          if (current === r) cancel(e.error === "not-allowed" || e.error === "service-not-allowed" ?
            "denied" : e.error === "language-not-supported" ? "unsupported" : "unavailable");
        };
        r.onend = () => { if (current === r) cancel("idle"); };
        status = "listening";
        timeout = setTimeout(() => cancel("idle"), 8000);
        r.start();
      } catch { cancel("unavailable"); }
    },
    up() {
      if (status !== "listening" || !current) return;
      status = "finishing";
      clearTimeout(timeout);
      timeout = setTimeout(() => cancel("idle"), 1500);
      try { current.stop(); } catch { cancel("unavailable"); }
    },
    cancel() { cancel(enabled ? "idle" : "off"); },
  };
}
