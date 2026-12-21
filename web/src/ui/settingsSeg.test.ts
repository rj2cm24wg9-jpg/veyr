import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// App.tsx is JSX, so node cannot import it; pin the segmented controls in source.
// Graphics/Sound/Developer/Build segments showed selection only by class, unlike
// the HUD-text, camera and music segments beside them, and the volume sliders
// had no accessible name (the camera sliders do).
test("settings and creator segments announce selection", () => {
  const app = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  for (const [what, needle] of [
    ["graphics quality", "const on = quality === q;"],
    ["sound on", "aria-pressed={soundOn}"],
    ["sound off", "aria-pressed={muted}"],
    ["performance overlay", "aria-pressed={perfHud}"],
    ["creator build", "const on = body === i;"],
  ] as const) {
    assert.ok(app.includes(needle), `${what} segment does not announce selection`);
  }
  assert.ok(app.includes('aria-label="Graphics quality"'), "graphics group unlabelled");
  assert.ok(app.includes('aria-label="Sound"'), "sound group unlabelled");
  assert.ok(app.includes('aria-label="Build"'), "build group unlabelled");
});

test("volume sliders carry their label as accessible name", () => {
  const app = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(
    app.includes('const volLabel = name + " volume";') && app.includes("aria-label={volLabel}"),
    "volume sliders have no accessible name",
  );
  // The channel labels were copied inline twice (visible text and
  // aria-label) beside a third copy of the channel list; one typed
  // map keyed by hud.vol's shape keeps them from drifting apart.
  assert.ok(
    app.includes('const VOL_LABEL: Record<keyof Hud["vol"], string>'),
    "volume channel labels not single-sourced against hud.vol",
  );
});

test("graphics quality options are keyed by the Quality union", () => {
  const app = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(
    app.includes("const QUALITY_LABEL: Record<Quality, string>"),
    "quality options not keyed by Quality; a new tier would not appear in Settings",
  );
  assert.ok(!app.includes('["low", "medium", "high"] as Quality[]'), "quality list still copied inline");
});

test("camera slider rows are keyed by the VIEW_RANGES keys", () => {
  const app = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  // The slider rows were a copied inline list; adding a view range in
  // perspective.ts would not add its slider (or vice versa).
  assert.ok(
    app.includes("const CAMERA_RANGE: Record<keyof typeof VIEW_RANGES, [string, number]>"),
    "camera slider rows not keyed by VIEW_RANGES keys",
  );
  assert.ok(!app.includes('[["fov", "Field of view", 1]'), "camera rows still copied inline");
});

test("settings sliders announce the value the screen shows", () => {
  const app = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  // Camera sliders show "Off" (bob 0), degrees (fov) or percent beside the
  // slider, but a screen reader heard the bare number; volume sliders show
  // no number at all, so the bare 0-100 had no unit.
  assert.ok(
    app.includes("aria-valuetext={shown}"),
    "camera slider does not announce its shown value",
  );
  assert.ok(
    app.includes("const pctText = `${pct}%`;") && app.includes("aria-valuetext={pctText}"),
    "volume slider does not announce percent",
  );
});

test("developer segment is a named group like every other segment", () => {
  const app = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  // Every other vm-seg (HUD text, camera, graphics, sound, music, creator)
  // is role="group" with a name; the Developer seg was a bare div, so its
  // two buttons sat in no named group.
  assert.ok(
    app.includes('<div className="vm-seg" role="group" aria-label="Developer">'),
    "developer segment is not a named group",
  );
  assert.ok(!app.includes('<div className="vm-seg">'), "a bare vm-seg remains");
});

test("music on/off row is not a label wrapping its buttons", () => {
  const app = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  // The Music row was a <label> around the On/Off segment, unlike the
  // volume rows beside it whose labels wrap range inputs. A button is a
  // labelable element, so clicking the "Music" text activated the first
  // button (On) — the row must be a plain div like its styling expects.
  assert.ok(
    !/<label className="vm-vol">\s*<span>Music<\/span>/.test(app),
    "music row is still a label wrapping buttons",
  );
  assert.ok(
    /<div className="vm-vol">\s*<span>Music<\/span>/.test(app),
    "music row is not a plain div",
  );
});

test("volume rows compute label and percent once, not per span and slider", () => {
  const app = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.equal(app.split("VOL_LABEL[k]").length - 1, 1, "volume label looked up more than once per row");
  assert.equal(app.split("Math.round(vol[k] * 100)").length - 1, 1, "volume percent computed more than once per row");
  assert.ok(app.includes('const volLabel = name + " volume";'), "volume slider does not read the shared label");
  assert.ok(app.includes("aria-label={volLabel}"), "volume slider does not read volLabel");
  assert.ok(app.includes("const pctText = `${pct}%`;"), "volume slider does not announce the shared percent");
  assert.ok(app.includes("aria-valuetext={pctText}"), "volume slider does not read pctText");
});

// Settings read hud.muted and hud.musicMuted five times each per
// render (both segment buttons' class and pressed state, plus the
// music status line).
test("settings resolves mute flags once", () => {
  const app = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(app.includes("const muted = hud.muted;"), "muted not resolved once");
  assert.ok(app.includes("const musicMuted = hud.musicMuted;"), "musicMuted not resolved once");
  assert.equal((app.match(/hud\.muted(?![A-Za-z])/g) ?? []).length, 1, "hud.muted still read more than once");
  assert.equal((app.match(/hud\.musicMuted(?![A-Za-z])/g) ?? []).length, 1, "hud.musicMuted still read more than once");
});

// SettingsBody walked hud.view six times per render (perspective
// segment pressed/class, slider gate, bob check, slider value).
test("settings resolves the view once", () => {
  const app = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(app.includes("const view = hud.view;"), "view not resolved once");
  assert.equal(app.split("hud.view").length - 1, 1, "hud.view still walked in SettingsBody");
});

// Each camera slider row walked view[key] twice (shown text, input
// value) and re-read view.bob for the Off check; now one value const
// per row, and the bob row's value is the bob amount itself.
test("camera slider rows resolve their value once", () => {
  const app = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.equal(app.split("view[key]").length - 1, 1, "view[key] still walked outside the value const");
  assert.ok(app.includes("const value = view[key];"), "camera value const missing");
  assert.ok(!app.includes("view.bob"), "bob Off check still walks view.bob");
  assert.ok(app.includes('const shown = key === "bob" && !value ? "Off" : value +'), "shown text not derived from value");
  assert.ok(app.includes("value={value}"), "camera slider value not from the const");
});

// The performance-overlay toggle read hud.perfHud three times per
// render (class, pressed state, click negation).
test("settings resolves perfHud once", () => {
  const app = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(app.includes("const perfHud = hud.perfHud;"), "perfHud not resolved once");
  assert.equal(app.split("hud.perfHud").length - 1, 1, "hud.perfHud still read more than once");
});

// SettingsBody resolved muted/musicMuted/view/perfHud once but the
// graphics segment still read hud.quality twice per button and the
// fps / now-playing lines each read their field twice per render.
test("settings resolves quality, fps and nowPlaying once", () => {
  const app = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(app.includes("const quality = hud.quality;"), "quality not resolved once");
  assert.ok(!app.includes("hud.quality ==="), "graphics segment still walks hud.quality");
  assert.ok(app.includes("const fps = hud.fps;"), "fps not resolved once");
  assert.ok(!app.includes("hud.fps ?"), "fps line still walks hud.fps");
  assert.ok(app.includes("const nowPlaying = hud.nowPlaying;"), "nowPlaying not resolved once");
  assert.ok(!app.includes("hud.nowPlaying ?"), "music line still walks hud.nowPlaying");
});

// SettingsBody walked hud.vol in every volume row and again in the
// music status line.
test("settings resolves vol once", () => {
  const app = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(app.includes("const vol = hud.vol;"), "vol not resolved once");
  assert.equal((app.match(/hud\.vol(?![A-Za-z])/g) ?? []).length, 1, "hud.vol still read more than once");
});

// SettingsBody walked view.first three times per render (camera
// segment pressed, segment class, first-person sliders gate).
test("settings resolves first-person once", () => {
  const app = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(app.includes("const firstPerson = view.first;"), "firstPerson not resolved once");
  assert.equal(app.split("view.first").length - 1, 1, "view.first still walked outside the const");
});

// HUD-text, camera and graphics segment buttons each compared the
// current value twice per row (class + aria-pressed).
test("settings resolves segment selection once per row", () => {
  const app = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  for (const [needle, walked] of [
    ["const on = size === s;", "size === s"],
    ["const on = first === firstPerson;", "first === firstPerson"],
    ["const on = quality === q;", "quality === q"],
  ] as const) {
    assert.ok(app.includes(needle), `${walked} not resolved once`);
    assert.equal(app.split(walked).length - 1, 1, `${walked} still compared outside the const`);
  }
});

// Sound/Music On/Off buttons each negated/read muted twice
// (class + aria-pressed, both buttons).
test("settings resolves sound and music toggles once", () => {
  const app = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  for (const [needle, walked] of [
    ["const soundOn = !muted;", "!muted"],
    ["const musicOn = !musicMuted;", "!musicMuted"],
  ] as const) {
    assert.ok(app.includes(needle), `${walked} not resolved once`);
    assert.equal(app.split(walked).length - 1, 1, `${walked} still read outside the const`);
  }
});

// Settings sound/music/developer segment buttons built their on
// class inline in JSX while the toggle flags were resolved once;
// resolve each segment class once beside its flag.
test("settings resolves segment on classes once", () => {
  const app = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  for (const [name, flag] of [
    ["soundOnClass", "soundOn"],
    ["soundOffClass", "muted"],
    ["musicOnClass", "musicOn"],
    ["musicOffClass", "musicMuted"],
    ["perfClass", "perfHud"],
  ] as const) {
    assert.ok(app.includes(`const ${name} = [${flag} && "on"].filter(Boolean).join(" ");`), `${name} not resolved once`);
    assert.ok(app.includes(`className={${name}}`), `${name} not read by its segment button`);
    assert.ok(!app.includes(`className={${flag} ? "on" : ""}`), `${flag} on class still branched in JSX`);
  }
});

// Settings HUD-text/camera/quality rows built their on class inline
// in JSX while selection was resolved once; resolve each row class once.
test("settings resolves hud-text camera and quality classes once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const settings = src.slice(src.indexOf("function HudTextField"), src.indexOf("function Creator("));
  assert.equal(settings.split('const onClass = on ? "on" : "";').length - 1, 3, "settings row classes not resolved once per row map");
  assert.equal(settings.split('className={on ? "on" : ""}').length - 1, 0, "settings on class still branched in JSX");
});

// Settings/Creator field headings (Camera, Graphics, Build, Skin…)
// were bare <label> elements naming no control: the groups below
// carry their own aria-labels, and the one real label (Name) is
// tied with htmlFor. Headings are spans now, CSS selector followed
// so the gold small-caps styling is unchanged.
test("field headings are not unassociated labels", () => {
  const app = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const panels = app.slice(app.indexOf("function HudTextField"), app.indexOf("function Compass"));
  assert.equal(panels.split("<label>").length - 1, 0, "bare label heading remains in settings/creator");
  for (const heading of ["HUD text", "Camera", "Graphics", "Sound", "Controls", "Developer", "Build", "Skin", "Hair", "Beard", "Coat"]) {
    assert.ok(panels.includes(`<span className="vm-field-label">${heading}</span>`), `${heading} heading is not a field-label span`);
  }
  assert.ok(panels.includes('<label htmlFor="vm-creator-name">Name</label>'), "real Name label lost");
  const css = readFileSync(new URL("../styles.css", import.meta.url), "utf8");
  assert.ok(css.includes(".vm-field label, .vm-field-label {"), "field-label styling did not follow the element swap");
});

// The music status line said "Now playing: …" at master volume 0:
// it checked muted/musicMuted/music volume but not the master
// slider beside them, so silent music announced itself as playing.
test("music status counts master volume zero as off", () => {
  const app = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(
    app.includes("const musicOff = muted || musicMuted || vol.music === 0 || vol.master === 0;"),
    "music status ignores master volume zero",
  );
  assert.ok(app.includes('const musicStatus = musicOff ? "Music is off."'), "music line does not read the shared const");
});

// Volume rows built the slider label and percent valuetext inline
// in JSX beside the resolved name/pct; resolve both once per row.
test("volume rows resolve slider label and valuetext once", () => {
  const app = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(app.includes('const volLabel = name + " volume";'), "volume slider label not resolved once");
  assert.ok(app.includes("const pctText = `${pct}%`;"), "volume valuetext not resolved once");
  assert.ok(app.includes("aria-label={volLabel}"), "volume slider does not read volLabel");
  assert.ok(app.includes("aria-valuetext={pctText}"), "volume slider does not read pctText");
});

// Camera segment rows built their visible label inline in JSX beside
// the resolved on/onClass; resolve the perspective label once.
test("camera segment resolves perspective label once", () => {
  const app = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(app.includes('const perspectiveLabel = first ? "First person" : "Third person";'), "perspective label not resolved once");
  assert.ok(app.includes(">{perspectiveLabel}</button>"), "camera button does not read perspectiveLabel");
  assert.equal(app.split('{first ? "First person" : "Third person"}').length - 1, 0, "perspective label still branched in JSX");
});

// Settings built the music status line inline in JSX beside the
// resolved musicOff/nowPlaying; resolve the status text once.
test("settings resolves music status once", () => {
  const app = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(app.includes('const musicStatus = musicOff ? "Music is off." : nowPlaying ? `Now playing: ${nowPlaying}.` : "Music starts with your first tap, click or key.";'), "music status not resolved once");
  assert.ok(app.includes('<p aria-live="polite">{musicStatus}</p>'), "music line does not read musicStatus");
  assert.equal(app.split('{musicOff ? "Music is off."').length - 1, 0, "music status still branched in JSX");
});

// Settings built the gamepad connected suffix inline in JSX from
// hud.pad; resolve pad and the heading once.
test("settings resolves gamepad heading once", () => {
  const app = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(app.includes("const pad = hud.pad;"), "pad not resolved once");
  assert.ok(app.includes('const gamepadHeading = pad ? "Gamepad (connected)" : "Gamepad";'), "gamepad heading not resolved once");
  assert.ok(app.includes("<p>{gamepadHeading}:"), "gamepad line does not read gamepadHeading");
  assert.equal(app.split('Gamepad{hud.pad ? " (connected)" : ""}').length - 1, 0, "gamepad suffix still branched in JSX");
});

// Settings built the fps suffix inline in JSX beside resolved fps;
// resolve the note once.
test("settings resolves fps note once", () => {
  const app = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(app.includes('const fpsNote = fps ? `Now ${fps} fps.` : "";'), "fps note not resolved once");
  assert.ok(app.includes("older phones. {fpsNote}</p>"), "graphics line does not read fpsNote");
  assert.equal(app.split('{fps ? `Now ${fps} fps.`').length - 1, 0, "fps note still branched in JSX");
});
