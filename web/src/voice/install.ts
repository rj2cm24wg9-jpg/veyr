// Proximity voice on the page: one On/Off choice in Settings, and the mark over whoever is talking. It is off until
// the player turns it on. While on, in an online world, the microphone is open and near players hear it.
// Plain DOM, added into the settings list, so a controller works it like the rest of Settings (input/padMenu.ts).
import { Proximity, transmits } from "./core";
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

const state = () => ({ on, mic: micLive() });
const SAYS: Record<MicResult | "off" | "asking", string> = {
  off: "",
  asking: "Waiting for you to allow the microphone…",
  on: "Your microphone is on: near players hear you.",
  denied: "The microphone was not allowed. You can still listen. Allow it for this site in the browser's settings, then turn voice chat off and on.",
  none: "No microphone was found. You can still listen.",
  unsupported: "This browser or app cannot use a microphone. You can still listen.",
  failed: "The microphone could not be opened. You can still listen.",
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
  } else mic = result;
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
  const note = on && room ? `${SAYS[mic]}${soundState() === "running" ? "" : " Press the screen or a key once to start the sound."}` : about;
  const p = f.querySelector(".vm-voice-note")!;
  if (p.textContent !== note) p.textContent = note;
  const people = on && room ? room.list() : [];
  const box = f.querySelector<HTMLElement>(".vm-voice-people")!;
  const rows = people.map((x) => `${x.cid}|${x.name}|${x.muted}`).join();
  if (box.dataset.rows !== rows) {
    box.dataset.rows = rows;
    box.replaceChildren(...people.map((x) => button(x.muted ? `Unmute ${x.name}` : `Mute ${x.name}`, () => room?.setMuted(x.cid, !x.muted), "vm-mbtn")));
  }
}

function refresh() {
  settings();
  if (chip) {
    // an open microphone is always shown on the play screen
    chip.hidden = !(room && transmits(state()));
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
.vm-voice-chip{position:fixed;z-index:4;left:calc(8px + var(--sal,env(safe-area-inset-left,0px)));bottom:calc(166px + var(--sab,env(safe-area-inset-bottom,0px)));font:600 13px "Alegreya Sans",sans-serif;color:#e8dcc4;background:rgba(20,16,13,.8);border:1px solid rgba(201,160,90,.6);border-radius:4px;padding:3px 8px;pointer-events:none}
.vm-voice-chip[hidden]{display:none}
html[data-platform="xbox"] .vm-voice-chip{zoom:var(--tv-zoom,1)}
.vm-plate.vm-speaking>span::after{content:"";display:inline-block;width:.6em;height:.6em;margin-left:.4em;border-radius:50%;background:#ffd27a;box-shadow:0 0 6px 2px #c9a05a}
`;

export function installVoice() {
  if (typeof RTCPeerConnection === "undefined") return;
  roomTap.join = (r, solo) => {
    const p = new Proximity(r, createLink, () => Date.now());
    if (solo) return p;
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
  chip = el("div", "vm-voice-chip", "Mic on");
  chip.hidden = true;
  document.body.append(chip);

  // browsers start sound only after a press
  for (const type of ["pointerdown", "keydown"]) window.addEventListener(type, () => room?.on && wake(), true);

  setInterval(() => {
    // the room stops sending while the game is busy elsewhere: keep calls and volumes right regardless
    room?.tick();
    refresh();
    mark(new Set(room?.on ? room.list().filter((x) => x.speaking).map((x) => x.name) : []));
  }, 200);
  (window as { __veyrVoice?: unknown }).__veyrVoice = () => ({ ...state(), room: !!room, mic, sending: transmits(state()), sound: soundState(), people: room?.list() ?? [] });
}
