import { ZONES, type LandId, type ZoneId } from "../game/data/zones";
import { isCave } from "../game/data/caves";
import { usePlatform } from "../input/usePad";
import { loadingMeter } from "./loadingPercent";
import { loadingPadGuide } from "./loadingPadGuide";

const paintings: Record<LandId, { light: string; haze: string; ridge: string; land: string; landmark: string }> = {
  over: { light: "#ffda92", haze: "#99745b", ridge: "#657558", land: "#273c32", landmark: "M132 176l14-24 14 24h-4v20h-20v-20z M168 184l11-19 11 19h-3v13h-16v-13z M199 194v-40l8-8 8 8v40z" },
  castle: { light: "#ffbb64", haze: "#875666", ridge: "#614862", land: "#362441", landmark: "M113 204v-51h12v-13h9v13h14v-28h12v-10h11v10h14v28h14v-13h9v13h12v51z M152 205h29v-25a14.5 14.5 0 0 0-29 0z" },
  kingdom: { light: "#ffe6a6", haze: "#be8362", ridge: "#866651", land: "#3b4c3a", landmark: "M115 205v-28l15-12 15 12v26h7v-36l18-18 18 18v32h8v-45l12-20 12 20v48h6v-20l13-12 13 12v22z" },
  hunt: { light: "#e1bd88", haze: "#7c7460", ridge: "#4b6156", land: "#223934", landmark: "M104 206l40-72-10 35h13l16-50 22 49h10l13-32 30 70z" },
  kennel: { light: "#ffc67d", haze: "#927357", ridge: "#695953", land: "#362c2b", landmark: "M91 208v-52l24-17 24 17v52z M143 208v-34l25-15 25 15v34z M197 208v-43l27-19 27 19v43z M106 207h18v-26a9 9 0 0 0-18 0z M160 208h17v-17a8.5 8.5 0 0 0-17 0z M215 208h18v-27a9 9 0 0 0-18 0z" },
  mire: { light: "#c4d2a1", haze: "#728a78", ridge: "#44665f", land: "#203f3c", landmark: "M120 207l4-39-14-20 4-2 14 15 7-26 3 1-3 41 11-11 2 2-15 21v18z M171 206l49-70 7 4-44 66z M182 203l79-53 4 4-71 49z M222 140l39 11-2 4-39-11z" },
  keep: { light: "#f9b67d", haze: "#976759", ridge: "#655456", land: "#3d303d", landmark: "M102 204v-69h8v8h9v-8h8v35h28v-59h8v10h10v-10h8v10h9v-10h8v59h28v-35h8v8h9v-8h8v69z M165 204h24v-22a12 12 0 0 0-24 0z" },
  waste: { light: "#e9ccb2", haze: "#90818c", ridge: "#615967", land: "#3d3447", landmark: "M110 209l12-33h7l3 14h15l6-23 11 2 5 17 20 2-7-41 13 3 5 29 15-9 5 22 13-21 14 38z" },
  citadel: { light: "#e0d8e8", haze: "#8d7c9e", ridge: "#626080", land: "#352f4c", landmark: "M99 207v-37l21-25 21 25v-44l12-18 12 18v25l16-58 15 58v-25l12-18 12 18v44l20-25 21 25v37z M169 207h24v-31l-12-16-12 16z" },
  mine: { light: "#f2b45c", haze: "#7a5a44", ridge: "#4f3f36", land: "#2a211d", landmark: "M118 208v-46l63-30 63 30v46h-22v-36h-82v36z M146 208v-30h70v30h-8v-22h-54v22z M170 150l11-6 11 6v8h-22z" },
  burger: { light: "#ffd27a", haze: "#c98a4a", ridge: "#8a5a2c", land: "#4a2e18", landmark: "M112 196a69 34 0 0 1 138 0z M108 200h146v8h-146z M112 212h138v6a8 8 0 0 1-8 8h-122a8 8 0 0 1-8-8z" },
};

function ZonePainting({ zone }: { zone: ZoneId }) {
  const { light, haze, ridge, land, landmark } = paintings[isCave(zone) ? "mine" : zone];
  const trees = zone === "over" || zone === "hunt";
  const indoor = ZONES[zone].indoor;
  return (
    <svg aria-hidden="true" className="vm-loading-art" viewBox="0 0 360 320" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id="vm-loading-sky" x2="0" y2="1">
          <stop stopColor={land} />
          <stop offset=".63" stopColor={haze} />
          <stop offset="1" stopColor={light} />
        </linearGradient>
        <radialGradient id="vm-loading-glow">
          <stop stopColor={light} stopOpacity=".8" />
          <stop offset="1" stopColor={light} stopOpacity="0" />
        </radialGradient>
      </defs>
      <path fill="url(#vm-loading-sky)" d="M0 0h360v320H0z" />
      <ellipse cx="206" cy="120" rx="130" ry="100" fill="url(#vm-loading-glow)" />
      {!indoor && <circle cx="206" cy="117" r="21" fill={light} />}
      <path fill={haze} d="M0 170l36-31 27 9 44-36 42 29 24-8 43 33 43-5 45-40 56 41v158H0z" />
      <path fill={ridge} d="M0 194l42-32 46 19 38-2 29 22 60-13 33 3 57-37 55 14v152H0z" />
      <path fill={light} opacity=".2" d="M0 198q78-17 143 5t217-7v8q-138 33-233 7T0 205z" />
      <path fill={land} fillRule="evenodd" d={landmark} />
      <path fill={land} d="M0 214q60-32 130-15t118 6q66-25 112-1v116H0z" />
      <path fill={light} opacity=".26" d={zone === "mire" ? "M63 226l211-4-68 9-117 1z M88 243l130-4-63 7z M162 262l103-9-31 8z" : "M181 203q48 7 40 19t-48 22q-45 13 40 33l101 43H154q-69-36-51-60 13-16 53-26 68-16 25-31z"} />
      {trees && (
        <path fill={land} d="M22 220l20-40h-7l12-22 11 22h-7l18 40z M49 216l21-27h-7l11-22 13 22h-7l16 27z M274 221l19-39h-7l12-25 13 25h-7l18 39z M300 222l26-53h-8l14-27 14 27h-8l22 53z" />
      )}
      {indoor && (
        <path fill={land} opacity=".82" fillRule="evenodd" d="M0 0h360v320h-37V156a143 137 0 0 0-286 0v164H0z" />
      )}
      <path fill="#15171b" d="M0 245q25-13 68-9l-18 13q-21 9-2 20l33 51H0z M360 246q-24-12-54-5l16 17-26 62h64z" />
    </svg>
  );
}

export function ZoneLoading({ zone, progress, indeterminate }: { zone: ZoneId; progress?: number; indeterminate?: boolean }) {
  // The name and lore are the existing in-game lines from ZONES in game/data/zones.ts.
  const { name, sub } = ZONES[zone];
  // Boot shows the bottom-aligned layout; zone travel shows the top one.
  // indeterminate is the boot state before the game has reported any
  // progress — "Loading…" instead of a stuck, fabricated 0% (M3).
  const travel = progress === undefined && !indeterminate;
  const label = `Loading ${name}`;
  const meter = loadingMeter(progress, indeterminate);
  // Boot and a zone trip both leave this screen by themselves. On a television, say so.
  const guide = loadingPadGuide(usePlatform(), travel);
  return (
    <section className={travel ? "vm-loading vm-loading-travel" : "vm-loading"} data-zone={zone} aria-label={label}>
      <ZonePainting zone={zone} />
      <div className="vm-loading-frame" aria-hidden="true" />
      <div className="vm-loading-copy">
        <p className="vm-loading-kicker">Veyrmarch <span aria-hidden="true">◆</span> The Sealed Continent</p>
        <h1>{name}</h1>
        <p className="vm-loading-lore">{sub}</p>
        <div className="vm-loading-meter">
          <progress aria-label={label} aria-valuetext={meter.valueText} max={1} value={indeterminate ? undefined : progress} />
          <span aria-hidden="true">{meter.text}</span>
        </div>
        {guide && <p className="vm-sub">{guide}</p>}
      </div>
    </section>
  );
}
