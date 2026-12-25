// Proximity voice on the page: one On/Off choice in Settings, and the mark over whoever is talking. It is off until
// the player turns it on. While on, in an online world, the microphone is open and near players hear it.
// Plain DOM, added into the settings list, so a controller works it like the rest of Settings (input/padMenu.ts).
import { createChoices, Proximity, transmits, type Choices } from "./core";
import { closeMic, createLink, micLive, openMic, soundState, wake, type MicResult } from "./device";
import { roomTap } from "./tap";

const ON_KEY = "veyrmarch.voice";

let room: Proximity | null = null;
let on = (() => {
  try {
    return localStorage.getItem(ON_KEY) === "on";
  } catch {
    return false;
  }
})();
let mic = "off" as MicResult | "off" | "asking";

let choices: Choices | null = null;
const supported = typeof RTCPeerConnection !== "undefined";

const state = () => ({ on, mic: micLive() });
/** the Xbox app decides about the microphone itself: there are no browser settings to send the player to */
const inShell = () => "__veyrXbox" in window;
const SAYS: Record<MicResult | "off" | "asking", string> = {
  off: "",
  asking: "Waiting for you to allow the microphone…",
  on: "Your microphone is on: near players hear you.",
  denied: "The microphone was not allowed. You can still listen. Allow it for this site in the browser's settings, then turn voice chat off and on.",
  none: "No microphone was found. You can still listen.",
  unsupported: "This browser or app cannot use a microphone. You can still listen.",
  failed: "The microphone could not be opened. You can still listen.",
};

const says = () => (inShell() && (mic === "denied" || mic === "unsupported") ? "The Xbox app does not let the game use the microphone yet. You can still hear other players." : SAYS[mic]);
/** what the play screen says while voice chat is on: never silent about why you are not heard, or cannot hear */
const SHORT: Record<MicResult | "off" | "asking", string> = {
  off: "Voice: listening only",
  asking: "Voice: waiting for the microphone",
  on: "Mic on",
  denied: "Mic refused: listening only",
  none: "No mic: listening only",
  unsupported: "No mic here: listening only",
  failed: "Mic failed: listening only",
};

/** Makes the calls and the microphone match the setting and whether there is an online world. */
async function apply() {
  if (!on || !room) {
    closeMic();
    mic = "off";
    room?.setOn(false);
    refresh();
    return;
  }
  room.setOn(true);
  if (micLive() || mic === "asking") return;
  const asked = room;
  mic = "asking";
  refresh();
  const result = await openMic();
  // turned off, or the world left, while the question was up
  if (asked !== room || !on) {
    closeMic();
    mic = "off";
    // a new world may have been waiting behind the old question
    if (on && room) void apply();
  } else mic = result === "on" && !micLive() ? "failed" : result;
  refresh();
}

function setOn(next: boolean) {
  if (next === on) return;
  on = next;
  try {
    localStorage.setItem(ON_KEY, on ? "on" : "off");
  } catch {
    /* storage off */
  }
  if (on) wake();
  void apply();
}

let chip: HTMLDivElement | null = null;

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = "", text = "") => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
};
const button = (text: string, act: () => void, cls = "") => {
  const b = el("button", cls, text);
  b.type = "button";
  b.addEventListener("click", act);
  return b;
};

function field() {
  const f = el("div", "vm-field vm-voice");
  const seg = el("div", "vm-seg");
  seg.setAttribute("role", "group");
  seg.setAttribute("aria-label", "Voice chat");
  for (const [value, text] of [[true, "On"], [false, "Off"]] as const) {
    const b = button(text, () => setOn(value));
    b.dataset.voice = value ? "on" : "off";
    seg.append(b);
  }
  f.append(el("label", "", "Voice chat"), seg, el("p", "vm-voice-note"), el("div", "vm-voice-people"));
  return f;
}

/** Puts the choice into whichever settings list is on screen, and keeps what it says true. */
function settings() {
  const list = document.querySelector(".vm-settings");
  if (!list) return;
  let f = list.querySelector<HTMLElement>(":scope > .vm-voice");
  if (!f) {
    f = field();
    if (!supported) for (const b of f.querySelectorAll("button")) b.disabled = true;
    const sound = [...list.querySelectorAll(":scope > .vm-field")].find((x) => x.querySelector("label")?.textContent === "Sound");
    if (sound) sound.after(f);
    else list.append(f);
  }
  for (const b of f.querySelectorAll<HTMLButtonElement>("[data-voice]")) {
    const chosen = (b.dataset.voice === "on") === on;
    b.classList.toggle("on", chosen);
    b.setAttribute("aria-pressed", String(chosen));
  }
  const about = "In online worlds, speak with players near you. Sound goes straight between your devices and is never recorded or stored. Players you speak with can learn your network address.";
  const note = !supported ? "This device cannot use voice chat." : on && room ? `${says()}${soundState() === "running" ? "" : " Press the screen or a key once to start the sound."}` : about;
  const p = f.querySelector(".vm-voice-note")!;
  if (p.textContent !== note) p.textContent = note;
  const people = on && room ? room.list() : [];
  const box = f.querySelector<HTMLElement>(".vm-voice-people")!;
  const rows = people.map((x) => `${x.cid}|${x.name}|${x.muted}|${x.blocked}|${x.trouble}`).join();
  if (box.dataset.rows !== rows) {
    box.dataset.rows = rows;
    box.replaceChildren(...people.flatMap((x) => {
      const pair = el("div", "vm-seg");
      const mute = button(x.muted ? `Unmute ${x.name}` : `Mute ${x.name}`, () => room?.choose(x.cid, x.muted ? null : "mute"), x.muted ? "on" : "");
      const block = button(x.blocked ? `Unblock ${x.name}` : `Block ${x.name}`, () => room?.choose(x.cid, x.blocked ? null : "block"), x.blocked ? "on" : "");
      pair.append(mute, block);
      return x.trouble ? [el("p", "vm-voice-trouble", `No voice link with ${x.name}: your two networks could not connect directly, and the game has no relay. Still trying. Another network (or mobile data) may work.`), pair] : [pair];
    }));
  }
}

/** The line on the play screen. */
function chipText() {
  const lines = [SHORT[mic]];
  const people = room?.list() ?? [];
  const lost = people.filter((x) => x.trouble).map((x) => x.name);
  if (lost.length) lines.push(`No voice link: ${lost.join(", ")}`);
  if (soundState() !== "running" && people.some((x) => x.connected)) lines.push("Press a button to hear");
  return lines.join("\n");
}

function refresh() {
  settings();
  if (chip) {
    chip.hidden = !(on && room);
    const text = chip.hidden ? "" : chipText();
    if (chip.textContent !== text) chip.textContent = text;
  }
}

/** The gold mark on the nameplate of whoever can be heard speaking. */
function mark(names: Set<string>) {
  for (const plate of document.querySelectorAll<HTMLElement>(".vm-plate")) plate.classList.toggle("vm-speaking", names.has(plate.firstElementChild?.textContent ?? ""));
}

const CSS = `
.vm-voice-people{display:flex;flex-direction:column;gap:8px}
.vm-voice-people:empty{display:none}
/* above the resting movement stick, below the party list */
.vm-voice-chip{position:fixed;z-index:4;left:calc(8px + var(--sal,env(safe-area-inset-left,0px)));bottom:calc(166px + var(--sab,env(safe-area-inset-bottom,0px)));font:600 13px "Alegreya Sans",sans-serif;color:#e8dcc4;background:rgba(20,16,13,.8);border:1px solid rgba(201,160,90,.6);border-radius:4px;padding:3px 8px;pointer-events:none;white-space:pre-line;max-width:16rem}
.vm-voice-chip[hidden]{display:none}
html[data-platform="xbox"] .vm-voice-chip{zoom:var(--tv-zoom,1)}
.vm-plate.vm-speaking>span::after{content:"";display:inline-block;width:.6em;height:.6em;margin-left:.4em;border-radius:50%;background:#ffd27a;box-shadow:0 0 6px 2px #c9a05a}
`;

export function installVoice() {
  // without WebRTC the setting is still shown, and says why it does nothing
  if (!supported) {
    setInterval(settings, 500);
    return;
  }
  let store: Storage | undefined;
  try {
    store = localStorage;
  } catch {
    /* storage off */
  }
  choices = createChoices(store);
  roomTap.join = (r, solo) => {
    const p = new Proximity(r, createLink, () => Date.now(), choices!);
    if (solo) return p;
    p.onTrouble = (paths) => console.warn(`[voice] no direct connection to a player; addresses found here: ${paths}`);
    room = p;
    // once the room has finished being built
    queueMicrotask(() => void apply());
    return {
      sent: (b) => p.sent(b),
      heard: (b) => p.heard(b),
      left() {
        p.left();
        if (room !== p) return;
        room = null;
        mark(new Set());
        void apply();
      },
    };
  };
  document.head.append(Object.assign(document.createElement("style"), { textContent: CSS }));
  chip = el("div", "vm-voice-chip");
  chip.hidden = true;
  document.body.append(chip);

  // browsers start sound only after a press
  for (const type of ["pointerdown", "keydown"]) window.addEventListener(type, () => room?.on && wake(), true);

  // a headset plugged in later: try the microphone again
  navigator.mediaDevices?.addEventListener?.("devicechange", () => {
    if (mic !== "none" && mic !== "failed") return;
    mic = "off";
    void apply();
  });

  setInterval(() => {
    // the microphone can be taken away under us (suspend, headset unplugged): open it again, or say why not
    if (mic === "on" && !micLive()) {
      mic = "off";
      void apply();
    }
    // sound stopped by a suspend may resume by itself; if not, the chip asks for a press
    if (room?.on && soundState() !== "running") wake();
    // the room stops sending while the game is busy elsewhere: keep calls and volumes right regardless
    room?.tick();
    refresh();
    mark(new Set(room?.on ? room.list().filter((x) => x.speaking).map((x) => x.name) : []));
  }, 200);
  (window as { __veyrVoice?: unknown }).__veyrVoice = () => ({ ...state(), room: !!room, mic, sending: transmits(state()), sound: soundState(), people: room?.list() ?? [] });
}
