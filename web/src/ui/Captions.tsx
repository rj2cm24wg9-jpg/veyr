/** VOICE-01: the subtitles on the play screen, and the settings for them. What is said, and for how long, is voice/captions.ts. */
import { useSyncExternalStore } from "react";
import type { Hud } from "../game/Game";
import { captions, type Caption, type CaptionSettings } from "../voice/captions";
import "./captions.css";

const useSettings = () => useSyncExternalStore(captions.subscribe, captions.settings);
const look = (s: CaptionSettings) => `is-${s.size}${s.plate ? " has-plate" : ""}`;

function Line({ kind, name, text, names }: Pick<Caption, "kind" | "name" | "text"> & { names: boolean }) {
  return (
    <p className={`vm-caption is-${kind}`}>
      {/* "Finlay, Captain of the March" has his title on his bar: here it is only who is speaking */}
      {names && name && <b>{name.split(",")[0]}: </b>}
      {text}
    </p>
  );
}

export function Captions({ mode }: { mode: Hud["mode"] }) {
  const lines = useSyncExternalStore(captions.subscribe, captions.snapshot);
  const settings = useSettings();
  const talking = useSyncExternalStore(captions.subscribe, captions.talking);
  if (mode !== "play" && mode !== "dead") return null;
  // a boss's line comes last: where there is room for only one (captions.css), it is the one left
  const boss = (c: Caption) => Number(c.kind === "boss");
  // There before the first line, or a screen reader would miss it. A log and not a status: those are the game's own messages
  // (scripts/open-world-loop.mjs reads them).
  return (
    <div className={`vm-captions ${look(settings)}${talking ? " is-talking" : ""}`} role="log" aria-label="Subtitles">
      {[...lines].sort((a, b) => boss(a) - boss(b)).map((c) => <Line key={c.id} kind={c.kind} name={c.name} text={c.text} names={settings.names} />)}
    </div>
  );
}

const WHO: Record<CaptionSettings["show"], string> = { off: "Bosses only", speech: "Everyone", all: "Everyone and sounds" };
const SIZE: Record<CaptionSettings["size"], string> = { s: "Small", m: "Medium", l: "Large" };
const ON_OFF = { on: "On", off: "Off" };
const onOff = (on: boolean) => (on ? "on" : "off");

function Choice<K extends string>({ label, of, value, pick }: { label: string; of: Record<K, string>; value: K; pick: (k: K) => void }) {
  return (
    <div className="vm-seg" role="group" aria-label={label}>
      {(Object.keys(of) as K[]).map((k) => (
        <button key={k} className={value === k ? "on" : ""} aria-pressed={value === k} onClick={() => pick(k)}>
          {of[k]}
        </button>
      ))}
    </div>
  );
}

export function SubtitlesField() {
  const settings = useSettings();
  return (
    <div className="vm-field">
      <label>Subtitles</label>
      <Choice label="Who gets subtitles" of={WHO} value={settings.show} pick={(show) => captions.change({ show })} />
      <p>A boss's words always show. Everyone adds the people you can hear but not see, and sounds adds the noises around you.</p>
      <div className={`vm-captions is-sample ${look(settings)}`} aria-hidden="true">
        <Line kind="near" name="Mara" text="Mind the sparks." names={settings.names} />
      </div>
      <div className="vm-vol">
        <span>Size</span>
        <Choice label="Subtitle size" of={SIZE} value={settings.size} pick={(size) => captions.change({ size })} />
      </div>
      <div className="vm-vol">
        <span>Background</span>
        <Choice label="Dark background behind subtitles" of={ON_OFF} value={onOff(settings.plate)} pick={(v) => captions.change({ plate: v === "on" })} />
      </div>
      <div className="vm-vol">
        <span>Names</span>
        <Choice label="Speakers' names in subtitles" of={ON_OFF} value={onOff(settings.names)} pick={(v) => captions.change({ names: v === "on" })} />
      </div>
    </div>
  );
}
