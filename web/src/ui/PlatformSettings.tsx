import { Fragment, useEffect, useState } from "react";
import type { GameApi } from "../game/Game";
import { PAD_ACTIONS, PAD_DEFAULTS, PAD_RANGES, padActions, padCode, padLabel, padOverrides, padSettings, rebindPad, savePadBindings, savePadSettings, setInputMethod, type PadAction, type PadSettings } from "../input/pad";
import { CONSOLES, CONSOLE_LABEL, PLATFORMS, PLATFORM_LABEL, TV_RANGES, choosePlatform, chooseConsole, saveTv, tv, type Tv } from "../input/platform";
import { usePlatform } from "../input/usePad";
import { PadButton } from "./PadGlyph";
import { padCapture } from "./PadLayer";
import { padDeadZoneHint, padDeadZoneValueText } from "./padDeadZone";

function Choice<T extends string | number | boolean>({ label, options, value, onPick }: { label: string; options: readonly (readonly [T, string])[]; value: T; onPick: (v: T) => void }) {
  return (
    <div className="vm-vol vm-plat-set">
      <span>{label}</span>
      <div className="vm-seg" role="group" aria-label={label}>
        {options.map(([v, name]) => <button key={String(v)} className={v === value ? "on" : ""} aria-pressed={v === value} onClick={() => onPick(v)}>{name}</button>)}
      </div>
    </div>
  );
}
const ON_OFF = [[true, "On"], [false, "Off"]] as const;

function Slide({ label, value, range: [min, max], step = 5, valueText, onSet }: { label: string; value: number; range: readonly [number, number]; step?: number; valueText?: string; onSet: (n: number) => void }) {
  return (
    <label className="vm-vol vm-camera-range vm-plat-set">
      <span>{label}</span>
      <input type="range" aria-label={label} aria-valuetext={valueText ?? `${value}%`} min={min} max={max} step={step} value={value} onChange={(e) => onSet(Number(e.target.value))} />
      <output>{value}%</output>
    </label>
  );
}

/** How this device plays, and the television's own settings. Kept on the device, never with the character. */
export function PlatformSettings({ api }: { api: GameApi }) {
  const platform = usePlatform();
  const [set, setSet] = useState<Tv>(tv);
  const [full, setFull] = useState("");
  const change = (c: Partial<Tv>) => { saveTv(c); setSet(tv()); };
  return (
    <div className="vm-field">
      <label>Playing on</label>
      <div className="vm-seg" role="group" aria-label="Playing on">
        {PLATFORMS.map((p) => (
          <button key={p} className={platform === p ? "on" : ""} aria-pressed={platform === p} onClick={() => { choosePlatform(p, api); if (p === "xbox") setInputMethod("pad"); }}>{PLATFORM_LABEL[p]}</button>
        ))}
      </div>
      {platform === "xbox" ? <>
        <Choice label="Console" options={CONSOLES.map((c) => [c, CONSOLE_LABEL[c]] as const)} value={set.console} onPick={(c) => { chooseConsole(c, api); setSet(tv()); }} />
        <Slide label="Interface size" value={set.size} range={TV_RANGES.size} onSet={(size) => change({ size })} />
        <Slide label="HUD opacity" value={set.opacity} range={TV_RANGES.opacity} onSet={(opacity) => change({ opacity })} />
        <Slide label="Screen margin" value={set.margin} range={TV_RANGES.margin} step={1} onSet={(margin) => change({ margin })} />
        <Choice label="Frame rate" options={[[0, "Up to 60"], [30, "Steady 30"]] as const} value={set.cap} onPick={(cap) => change({ cap: cap as 0 | 30 })} />
        {document.fullscreenEnabled && <button className="vm-mbtn small" onClick={() => {
          const done = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
          done.then(() => setFull(""), () => setFull("The browser did not allow it from here. On Xbox, hold Menu for Edge's pointer and click Full screen, or use Edge's own full screen."));
        }}>Full screen</button>}
        {full && <p role="status">{full}</p>}
        <p>Interface size does not change how sharp the world is: that is under Graphics. If the edges of the screen are cut off, raise the margin.</p>
      </> : <p>Xbox gives a controller layout for a television. Your characters and worlds are not affected.</p>}
    </div>
  );
}

const TOGGLES: [keyof PadSettings & ("invertX" | "invertY" | "edgeRun" | "aimAssist" | "vibration"), string][] = [
  ["invertY", "Invert camera up and down"], ["invertX", "Invert camera left and right"], ["edgeRun", "Run by pushing the stick fully"], ["aimAssist", "Aim assist with bows"], ["vibration", "Vibration"],
];
const SLIDES: [keyof typeof PAD_RANGES, string][] = [["look", "Camera speed"], ["aim", "Aiming speed"], ["deadLeft", "Left stick dead zone"], ["deadRight", "Right stick dead zone"]];
const groups = [...new Set(padActions.map((a) => PAD_ACTIONS[a][0]))];

export function PadSettingsField({ connected }: { connected: boolean }) {
  const [set, setSet] = useState<PadSettings>(padSettings);
  const [over, setOver] = useState(padOverrides);
  const [waiting, setWaiting] = useState<PadAction | null>(null);
  const [note, setNote] = useState("");
  const change = (c: Partial<PadSettings>) => { savePadSettings(c); setSet(padSettings()); };
  useEffect(() => {
    if (!waiting) return;
    const stop = () => setWaiting(null);
    padCapture.take = (code) => {
      const { next, issue, swapped } = rebindPad(waiting, code, over);
      if (issue) setNote(issue);
      else {
        savePadBindings(next);
        setOver(next);
        setNote(`${PAD_ACTIONS[waiting][1]} is now ${padLabel(code)}.${swapped ? ` ${PAD_ACTIONS[swapped][1]} moved to ${padLabel(padCode(swapped, next))}.` : ""}`);
      }
      stop();
    };
    // nothing pressed for a while (or the controller is off): give the buttons back to the menu
    const t = setTimeout(stop, 6000);
    return () => { clearTimeout(t); padCapture.take = null; };
  }, [waiting, over]);
  return (
    <div className="vm-field">
      <label>Controller{connected ? " (in use)" : ""}</label>
      {SLIDES.map(([k, label]) => <Fragment key={k}>
        {k === "deadLeft" && <p>{padDeadZoneHint}</p>}
        <Slide label={label} value={set[k]} range={PAD_RANGES[k]} step={k.startsWith("dead") ? 1 : 5}
          valueText={k === "deadLeft" || k === "deadRight" ? padDeadZoneValueText(k === "deadLeft" ? "left" : "right", set[k]) : undefined}
          onSet={(n) => change({ [k]: n })} />
      </Fragment>)}
      {TOGGLES.map(([k, label]) => <Choice key={k} label={label} options={ON_OFF} value={set[k]} onPick={(v) => change({ [k]: v })} />)}
      <details className="vm-bindings">
        <summary>Controller buttons</summary>
        <p>Choose an action, then press its new button. Hold LB with another button for a second set. The left stick moves and the right stick looks; with a foe held in view, flick the right stick to change foe.</p>
        {groups.map((g) => <fieldset key={g}>
          <legend>{g}</legend>
          {padActions.filter((a) => PAD_ACTIONS[a][0] === g).map((a) => (
            <div className="vm-binding-row" key={a}>
              <span>{PAD_ACTIONS[a][1]}</span>
              <button type="button" className="vm-mbtn small" aria-label={waiting === a ? `Press a button for ${PAD_ACTIONS[a][1]}` : `Change ${PAD_ACTIONS[a][1]}: ${padLabel(padCode(a, over))}`}
                onClick={() => { setNote(""); setWaiting(a); }}>{waiting === a ? "Press a button…" : <PadButton code={padCode(a, over)} />}</button>
            </div>
          ))}
        </fieldset>)}
        <button type="button" className="vm-mbtn small" onClick={() => { savePadBindings({}); setOver({}); savePadSettings(PAD_DEFAULTS); setSet(padSettings()); setNote("Controller settings are back to their defaults."); }}>Reset controller</button>
      </details>
      <p role="status">{note}</p>
    </div>
  );
}
