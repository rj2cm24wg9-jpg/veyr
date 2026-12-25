import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { AWAY, FLASH_TIME, Lanes, flashLevel, keepClear, matterOf, struckLook } from "./struck.ts";
import { guardLine, heroGuard, lightFor, noteBounty, noteCall, noteHealth, noteSpoil, PARRY_WINDOW, spoilsLine } from "../../combat/hero-guard.ts";

test("flesh, plate and a guard are told apart", () => {
  const flesh = struckLook({ matter: matterOf("bandit") });
  const plate = struckLook({ matter: matterOf("keep_knight") });
  const guard = struckLook({ matter: matterOf("keep_knight"), guarded: true });
  assert.equal(flesh.sparks[0], 0, "steel on flesh does not spark");
  assert.ok(plate.sparks[0] > 0, "steel on plate does");
  assert.notEqual(flesh.chips[1], plate.chips[1]);
  assert.equal(guard.cut, 0, "a turned blow leaves no cut");
  assert.equal(guard.chips[0], 0);
  assert.ok(guard.gain < plate.gain, "and lights the foe less than one that lands");
});

test("a heavy blow shows more than a light one on every kind of foe", () => {
  for (const matter of ["flesh", "bone", "wood", "metal", "spirit"] as const) {
    const l = struckLook({ matter }), h = struckLook({ matter, heavy: true });
    assert.ok(h.gain > l.gain && h.cut > l.cut, matter);
    assert.ok(h.sparks[0] + h.chips[0] > l.sparks[0] + l.chips[0], matter);
    assert.ok(h.sparks[0] + h.chips[0] <= 30, "never a fountain");
  }
});

test("the flash holds, then falls without a step", () => {
  assert.equal(flashLevel(FLASH_TIME), 1);
  assert.equal(flashLevel(0), 0);
  assert.equal(flashLevel(-1), 0);
  let last = 1;
  for (let t = FLASH_TIME; t >= 0; t -= 0.005) {
    const v = flashLevel(t);
    assert.ok(v <= last + 1e-9 && last - v < 0.2);
    last = v;
  }
});

test("texts never overlap, the newest stays put, and far apart texts do not move", () => {
  const l = new Lanes();
  l.begin();
  assert.equal(l.place(100, 200, 40, 20), 200);
  const b = l.place(110, 195, 40, 20), c = l.place(95, 200, 40, 20);
  assert.equal(b, 180);
  assert.equal(c, 160);
  assert.equal(l.place(300, 200, 40, 20), 200);
  l.begin();
  assert.equal(l.place(100, 200, 40, 20), 200, "a new frame starts empty");
});

test("a word that would rise onto the HUD stops under it, one under another; a foe's bar stays with its foe", () => {
  const l = new Lanes(), objective = { x: 130, y: 250, w: 230, h: 50 }, plaque = { x: 195, y: 330, w: 230, h: 58 };
  try {
    keepClear([objective, plaque]);
    l.begin();
    assert.equal(l.place(190, 260, 90, 20), 285, "one word fits between the objective and the plaque");
    assert.equal(l.place(190, 262, 90, 20), 369, "the next goes under both");
    assert.equal(l.place(130, 250, 50, 10), 250, "a bar does not move");
    assert.equal(l.place(320, 250, 60, 20), 250, "beside the objective is free");
    keepClear([objective]);
    l.begin(); l.begin(); // another fight: nothing left of the last
    assert.equal(l.place(190, 400, 60, 20), 400);
    assert.equal(l.place(190, 270, 60, 20), 285);
    assert.equal(l.place(190, 285, 60, 20), 305, "pushed up it would meet the objective: down instead");
    keepClear([objective, plaque, { x: 195, y: 470, w: 390, h: 222 }]);
    l.begin(); l.begin();
    assert.equal(l.place(190, 260, 90, 20), 285);
    assert.equal(l.place(190, 262, 90, 20), AWAY, "no room short of the buttons: it steps aside rather than cover them");
    assert.equal(l.place(330, 285, 60, 20), 285, "and takes no one's place");
  } finally { keepClear([]); }
});

test("a word moved off the HUD keeps its place; only a new one takes it, and the old one does not take it back", () => {
  const l = new Lanes(), objective = { x: 130, y: 250, w: 230, h: 50 }, plaque = { x: 195, y: 330, w: 230, h: 58 }, buttons = { x: 195, y: 470, w: 390, h: 222 };
  try {
    keepClear([objective]);
    l.begin();
    assert.equal(l.place(190, 260, 90, 20), 285);
    l.begin();
    assert.equal(l.place(190, 255, 90, 20), 285, "it does not follow its foe's sway");
    keepClear([]);
    l.begin();
    assert.equal(l.place(190, 250, 90, 20), 285, "nor hop back when the box goes");
    l.begin();
    assert.equal(l.place(190, 300, 90, 20), 300, "but a foe that comes nearer brings it along");

    keepClear([objective, plaque, buttons]); // one place, between the objective and the plaque
    l.begin(); l.begin();
    assert.equal(l.place(190, 260, 90, 20), 285);
    for (let frame = 0; frame < 4; frame++) {
      l.begin();
      assert.equal(l.place(190, 262, 40, 20), 285, "the new number has it");
      assert.equal(l.place(190, 260, 90, 20), AWAY, "and the word stays away: no blinking");
    }
  } finally { keepClear([]); }
});

test("words rising together stop one under another at the HUD, and none leaps the rest", () => {
  const l = new Lanes();
  try {
    keepClear([{ x: 200, y: 100, w: 300, h: 40 }]);
    l.begin(); l.begin();
    let a = 0, b = 0, c = 0;
    for (let frame = 0; frame < 120; frame++) {
      l.begin();
      const y = 240 - frame * 1.5;
      const c1 = l.place(200, y + 6, 30, 26), b1 = l.place(200, y + 3, 70, 20), a1 = l.place(200, y, 90, 20);
      if (frame) for (const [now, then] of [[a1, a], [b1, b], [c1, c]]) assert.ok(Math.abs(now - then) <= 6, `frame ${frame}: ${then} to ${now}`);
      [a, b, c] = [a1, b1, c1];
    }
    assert.ok(a >= 130 && b > a && c > b, `${a} ${b} ${c}: under the box, in the order they rose`);
  } finally { keepClear([]); }
});

test("a banner that opens over a word already read sends it off; a number just struck moves under the banner", () => {
  const l = new Lanes(), banner = { x: 200, y: 200, w: 400, h: 120 };
  try {
    for (const [frames, want] of [[30, AWAY], [3, 270]]) {
      keepClear([]);
      l.begin(); l.begin();
      for (let i = 0; i < frames; i++) { l.begin(); assert.equal(l.place(200, 200, 60, 20), 200); }
      keepClear([banner]);
      l.begin();
      assert.equal(l.place(200, 200, 60, 20), want);
      keepClear([]);
      l.begin();
      assert.equal(l.place(200, 200, 60, 20), want, "and it does not come back, or hop again");
    }
  } finally { keepClear([]); }
});

// every HUD box of a 390 by 664 screen as a riposte lands, with a party, a message and a banner: left, top, right, bottom
const phone = [
  [14, 414, 58, 458], [8, 506, 132, 630], [241, 428, 372, 474], [282, 558, 370, 646], [204, 586, 268, 650], [218, 512, 276, 570],
  [144, 480, 190, 526], [90, 360, 300, 418], [176, 8, 214, 52], [14, 458, 58, 502], [12, 56, 184, 218], [12, 260, 254, 282],
  [20, 286, 246, 339], [230, 56, 378, 100], [290, 100, 378, 188], [12, 222, 284, 259], [262, 265, 384, 302], [262, 302, 384, 355],
];

test("on the most crowded phone screen a blow's number is always seen, wherever its foe stands", () => {
  const l = new Lanes();
  try {
    keepClear(phone.map(([a, b, c, d]) => ({ x: (a + c) / 2, y: (b + d) / 2, w: c - a + 4, h: d - b + 12 })));
    for (let x = 16; x <= 374; x += 6) for (let y = -20; y <= 700; y += 20) {
      l.begin(); l.begin();
      let first: number[] = [];
      for (let frame = 0; frame < 3; frame++) {
        l.begin();
        const at = [l.place(x, y - frame, 28, 21), l.place(x + 4, y + 6 - frame, 32, 26)], tall = [21, 26], wide = [28, 32];
        at.forEach((q, i) => {
          assert.ok(q - tall[i] / 2 >= 0 && q + tall[i] / 2 <= 664, `a number at ${x},${y} is off the screen: ${q}`);
          for (const [a, b, c, d] of phone) assert.ok(x + i * 4 + wide[i] / 2 <= a || x + i * 4 - wide[i] / 2 >= c || q + tall[i] / 2 <= b || q - tall[i] / 2 >= d, `a number at ${x},${y} lies on the HUD: ${q}`);
        });
        assert.ok(Math.abs(at[0] - at[1]) >= 23, `two numbers at ${x},${y} print over one another: ${at}`);
        if (frame) at.forEach((q, i) => assert.ok(Math.abs(q - first[i]) <= 8, `a number at ${x},${y} hops from ${first[i]} to ${q}`));
        first = at;
      }
    }
  } finally { keepClear([]); }
});

test("a number that has to go up past the HUD is not seen on the way", () => {
  const l = new Lanes(), message = { x: 200, y: 300, w: 400, h: 60 }, buttons = { x: 200, y: 460, w: 400, h: 200 }, top = { x: 200, y: 10, w: 60, h: 20 };
  try {
    keepClear([buttons, top]);
    l.begin(); l.begin();
    assert.equal(l.place(200, 340, 28, 21), 340);
    keepClear([buttons, top, message, { x: 200, y: 345, w: 400, h: 30 }]);
    l.begin();
    assert.equal(l.place(200, 339, 28, 21), AWAY, "one frame out of sight");
    for (let frame = 0; frame < 3; frame++) {
      l.begin();
      assert.equal(l.place(200, 338 - frame, 28, 21), 259.5, "then over the message, and there it stays");
    }
  } finally { keepClear([]); }
});

test("a foe's \"!\" never slides over the HUD, and is there to be read from the moment the foe turns", () => {
  const without = (gone: number[]) => phone.filter((_, i) => !gone.includes(i));
  const tell = (boxes: number[][]) => keepClear(boxes.map(([a, b, c, d]) => ({ x: (a + c) / 2, y: (b + d) / 2, w: c - a + 4, h: d - b + 12 })));
  const late = phone.findIndex(([a, b]) => a === 12 && b === 222); // the message
  assert.ok(late >= 0);
  let shown = 0, frames = 0;
  try {
    for (const fps of [30, 60]) for (let x = 20; x <= 370; x += 14) for (let y = 40; y <= 640; y += 20) for (const drift of [-3, -0.4, 2]) for (const crowd of [false, true]) for (const from of [14, 44]) {
      const l = new Lanes(), open = without([late]);
      let lift = -1, own = y, seen = 0, clear = 0;
      tell(open);
      for (let frame = 0; frame < 60; frame++) {
        // the message opens over the fight while the mark is up; drawn as Game.ts draws it, easing to where it is told to stand
        const boxes = frame < from ? open : phone;
        if (frame === from) tell(phone);
        own += drift * 60 / fps;
        l.begin();
        if (crowd && frame > 6) l.place(x + 10, own - 8, 32, 26);
        const to = own - l.place(x, own, 14, 21);
        lift = lift < 0 ? to : lift + (to - lift) * Math.min(1, 16 / fps);
        const at = own - lift;
        frames++;
        // its own spot has long been clear: it is back with its foe, not left behind where it once made way
        const free = !crowd && from === 44 && frame < 40 && own > 90 && own < 574 && boxes.every(([a, b, c, d]) => x + 12 <= a || x - 12 >= c || own + 20 <= b || own - 20 >= d);
        clear = free ? clear + 1 : 0;
        if (clear > 16) assert.ok(at > 664 || Math.abs(at - own) < 100, `the mark at ${x},${y} (drift ${drift}, ${fps} fps, frame ${frame}) is left at ${at}, its foe at ${own}`);
        if (at > 664 || at < 0) continue;
        seen++;
        for (const [a, b, c, d] of boxes) assert.ok(x + 7 <= a || x - 7 >= c || at + 7 <= b || at - 7 >= d, `the mark at ${x},${y} (drift ${drift}, ${fps} fps, frame ${frame}) is over ${[a, b, c, d]}: ${at}`);
      }
      assert.ok(seen >= 52, `the mark at ${x},${y} (drift ${drift}, ${fps} fps) is seen for ${seen} frames of 60`);
      shown += seen;
    }
    assert.ok(shown > frames * 0.95, `seen for ${shown} of ${frames}`);
  } finally { keepClear([]); }
});

test("blows landing side by side: a new number is not taken for an older one, which would then slide over the HUD", () => {
  const top = { x: 100, y: 20, w: 100, h: 20 }, bottom = { x: 195, y: 654, w: 390, h: 20 }, banner = { x: 260, y: 330, w: 240, h: 60 };
  for (const apart of [40, 48, 56]) for (const late of [2, 5, 9]) {
    const l = new Lanes(), lifts = new Map<number, number>();
    try {
      keepClear([top, bottom]);
      for (let frame = 0; frame < 24; frame++) {
        // the banner opens as the newest blow lands
        if (frame === late) keepClear([top, bottom, banner]);
        l.begin();
        // newest first, as the game offers them
        for (const n of frame < late ? [0] : [1, 0]) {
          const x = 220 + n * apart, own = 330 - frame + n * 4, to = own - l.place(x, own, 35, 26), was = lifts.get(n) ?? -1;
          const lift = was < 0 ? to : was + (to - was) * 0.267, at = own - lift;
          lifts.set(n, lift);
          if (frame < late) assert.ok(at < 664, "it is up before the banner");
          if (at < 664 && frame >= late) assert.ok(Math.abs(at - banner.y) >= 42, `${apart} apart, frame ${frame}: number ${n} is over the banner at ${at}`);
        }
      }
    } finally { keepClear([]); }
  }
});

test("a foe's \"!\" does not slide over the HUD while the camera is swung round", () => {
  const boxes = phone.map(([a, b, c, d]) => ({ x: (a + c) / 2, y: (b + d) / 2, w: c - a + 4, h: d - b + 12 }));
  try {
    keepClear(boxes);
    for (const fps of [30, 60]) for (let x0 = 20; x0 <= 370; x0 += 25) for (let y0 = 60; y0 <= 600; y0 += 30) for (const speed of [-110, -80, -50, 50, 80, 110]) for (const rise of [-50, 0, 50]) for (const two of [false, true]) {
      const l = new Lanes();
      let lift = -1, far = -1, x = x0, own = y0, vx = 0, vy = 0;
      const hidden = [0, 0];
      for (let frame = 0; frame < 40; frame++) {
        // still, then swung fast and easing to rest, as the camera does
        if (frame === 10) { vx = speed; vy = rise; }
        x += vx; own += vy; vx *= 0.8; vy *= 0.8;
        l.begin();
        // a second foe's, which is offered first and swings with it
        if (two) { const to = own - 30 - l.place(x + 120, own - 30, 14, 21); far = far < 0 ? to : far + (to - far) * Math.min(1, 16 / fps); }
        const to = own - l.place(x, own, 14, 21);
        lift = lift < 0 ? to : lift + (to - lift) * Math.min(1, 16 / fps);
        for (const [mx, at] of two ? [[x, own - lift], [x + 120, own - 30 - far]] : [[x, own - lift]]) {
          if (mx < 7 || mx > 383) continue;
          const gone = at > 664 || at < 0;
          const n = mx === x ? 0 : 1;
          hidden[n] = gone ? hidden[n] + 1 : 0;
          assert.ok(hidden[n] <= 8, `from ${x0},${y0} swung ${speed},${rise} (${fps} fps, two ${two}, frame ${frame}): out of sight for ${hidden[n]} frames`);
          if (gone) continue;
          // the glyph itself is 8 px wide
          for (const [a, b, c, d] of phone) assert.ok(mx + 4 <= a || mx - 4 >= c || at + 7 <= b || at - 7 >= d, `from ${x0},${y0} swung ${speed},${rise} (${fps} fps, two ${two}, frame ${frame}): the mark at ${mx.toFixed()},${at.toFixed()} is over ${[a, b, c, d]}`);
        }
      }
    }
  } finally { keepClear([]); }
});

test("every fight number and word is told from its inked edge, and has one", () => {
  const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  const base = read("../../../styles.css"), own = read("../../../ui/guard-read.css");
  const vars = new Map([...base.matchAll(/(--[\w-]+):\s*(#[0-9a-f]{6})\b/gi)].map((m) => [m[1], m[2]]));
  const light = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const rule = (css: string, sel: string) => css.split("}").filter((r) => r.split("{")[0].trim() === sel).map((r) => r.split("{")[1]).join(";");
  const colour = (body: string) => { const c = /(?:^|[;\s])color:\s*(#[0-9a-f]{6}|var\((--[\w-]+)\))/i.exec(body); return c && (c[2] ? vars.get(c[2]) : c[1]); };
  const edge = (body: string) => /--edge:\s*(#[0-9a-f]{6})/i.exec(body)?.[1];
  const shared = rule(own, "#root .vm-float");
  for (const side of ["1px 0 0", "-1px 0 0", "0 1px 0", "0 -1px 0"]) assert.ok(shared.includes(`${side} var(--edge)`), `an edge at ${side}`);
  for (const kind of ["dmg", "crit", "guard", "hurt", "heal", "info", "fire"]) {
    const mine = rule(own, `#root .vm-float-${kind}`);
    const ink = colour(mine) ?? colour(rule(base, `.vm-float-${kind}`)) ?? colour(rule(base, ".vm-float"));
    const dark = edge(mine) ?? edge(shared);
    assert.ok(ink && dark, `${kind} has a colour and an edge`);
    const ratio = (light(ink) + 0.05) / (light(dark) + 0.05);
    assert.ok(ratio >= 7, `${kind} ${ink} on ${dark}: ${ratio.toFixed(1)}`);
  }
});

test("the line under a banner's title is read over the white flash of a blow", () => {
  const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  const own = read("../../../ui/guard-read.css"), bone = /--bone:\s*(#[0-9a-f]{6})/i.exec(read("../../../styles.css"))![1];
  const body = /(?:^|\})\s*\.vm-banner small \{([^}]*)\}/.exec(own)?.[1] ?? "";
  const under = /--under:\s*rgba\((\d+), (\d+), (\d+), ([\d.]+)\)/.exec(body);
  assert.ok(under && /background: var\(--under\)/.test(body), "it lies on a shade");
  const light = (c: number[]) => c.map((v) => v / 255).map((v) => v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4).reduce((n, v, i) => n + v * [0.2126, 0.7152, 0.0722][i], 0);
  const [r, g, b, a] = under.slice(1).map(Number), shade = [r, g, b].map((v) => v * a + 255 * (1 - a));
  const ratio = (light([1, 3, 5].map((i) => parseInt(bone.slice(i, i + 2), 16))) + 0.05) / (light(shade) + 0.05);
  assert.ok(ratio >= 4.5, `bone on the shade over white: ${ratio.toFixed(2)}`);
});

test("a boss's name, phase and health are read over white cloth and red", () => {
  const css = readFileSync(new URL("../../../ui/guard-read.css", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  const base = readFileSync(new URL("../../../styles.css", import.meta.url), "utf8");
  const rule = (sel: string) => css.split("}").find((r) => r.split("{")[0].trim() === sel)?.split("{")[1] ?? "";
  const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const light = (c: number[]) => c.map((v) => v / 255).map((v) => v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4).reduce((n, v, i) => n + v * [0.2126, 0.7152, 0.0722][i], 0);
  const ratio = (a: number[], b: number[]) => { const [x, y] = [light(a), light(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
  const under = /--under:\s*rgba\((\d+), (\d+), (\d+), ([\d.]+)\)/.exec(rule(".vm-hud .vm-boss"));
  assert.ok(under && /background: var\(--under\)/.test(rule(".vm-hud .vm-boss")), "the plate lies on a shade");
  const [r, g, b, a] = under.slice(1).map(Number), shade = [r, g, b].map((v) => v * a + 255 * (1 - a));
  const name = /\.vm-boss-name \{[^}]*?color:\s*(#[0-9a-f]{6})/i.exec(base)![1], phase = /color:\s*(#[0-9a-f]{6})/i.exec(rule(".vm-hud .vm-boss-phase"))![1];
  for (const ink of [name, phase]) assert.ok(ratio(rgb(ink), shade) >= 4.5, `${ink} over white: ${ratio(rgb(ink), shade).toFixed(2)}`);
  // what is left against what is gone: 3:1 at the darkest of the bar
  const track = /background:\s*(#[0-9a-f]{6})/i.exec(rule(".vm-hud .vm-boss-bar"))![1], fill = rule(".vm-hud .vm-boss-bar i").match(/#[0-9a-f]{6}/gi)!;
  assert.equal(fill.length, 2);
  assert.ok(ratio(rgb(fill[0]), rgb(track)) >= 4.5 && ratio(rgb(fill[1]), rgb(track)) >= 2.9, `the bar: ${fill.map((f) => ratio(rgb(f), rgb(track)).toFixed(2))}`);
});

test("the large \"!\" is a foe's alarm alone, and a boss's phase is as large as its name", () => {
  const css = readFileSync(new URL("../../../ui/guard-read.css", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  const rule = (sel: string) => css.split("}").find((r) => r.split("{")[0].trim() === sel)?.split("{")[1] ?? "";
  assert.doesNotMatch(rule(".vm-float.vm-float-info"), /vm-alarm/, "a word's own \"!\" is in the word's type");
  const [, limit, gain, most] = /width: clamp\(0px, \((\d+)px - 100%\) \* (\d+), (\d+)px\)/.exec(rule(".vm-float-info::after"))!.map(Number);
  const wide = (word: number) => Math.max(0, Math.min(most, (limit - word) * gain));
  assert.equal(wide(4), most, "over a lone \"!\"");
  assert.equal(wide(6), most, "in the largest type too");
  for (const word of [12, 36, 92]) assert.equal(wide(word), 0, `not over a word ${word} px wide`);
  const base = readFileSync(new URL("../../../styles.css", import.meta.url), "utf8");
  const name = /\.vm-boss-name \{[^}]*?font-size:\s*(var\([^)]+\))/.exec(base)![1];
  assert.ok(rule(".vm-hud .vm-boss-phase").includes(`600 ${name}/`));
});

test("on an upright phone a boss fight's plaque is on the boss's plate, clear of the hero and the ring at their feet", () => {
  const css = readFileSync(new URL("../../../ui/guard-read.css", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  const base = readFileSync(new URL("../../../styles.css", import.meta.url), "utf8");
  const portrait = css.split("@media").filter((m) => m.startsWith(" (orientation: portrait) and (max-width: 600px) and (pointer: coarse)")).join("");
  const top = (sel: string, from: string) => Number(new RegExp(`${sel.replace(/[.():#]/g, "\\$&")} \\{[^}]*?top: calc\\((\\d+)px \\+ var\\(--sat\\)\\)`).exec(from)?.[1]);
  const phone = base.slice(base.indexOf(".vm-boss { top: calc(204px")); // the upright phone's own rules
  const plate = top(".vm-boss", phone), lower = top(".vm-boss.has-party", phone), PLATE = 59;
  const alone = top("#root:has(.vm-boss) .vm-guard-read", portrait), party = top("#root:has(.vm-boss.has-party) .vm-guard-read", portrait);
  assert.ok(alone >= plate + PLATE && alone <= plate + PLATE + 8, `${alone}: close under the plate at ${plate}`);
  assert.ok(alone + 38 <= 306, "its two lines end above the hero's hood on a 390 by 664 screen");
  assert.ok(party + 38 <= lower, `${party}: with a party its two lines end above the plate at ${lower}`);
  assert.match(portrait, /#root:has\(\.vm-boss\) \.vm-rotate \{ visibility: hidden; \}/, "nothing else lies on the hero");
});

test("on a phone held sideways a boss fight's plaque is one line, and ends short of the stick and the dodge button", () => {
  const css = readFileSync(new URL("../../../ui/guard-read.css", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  const sideways = "(orientation: landscape) and (max-height: 460px) and (min-width: 601px) and (pointer: coarse)";
  const boss = css.split("@media").filter((m) => m.split("{")[0].includes(sideways) && m.includes("#root:has(.vm-boss) .vm-guard-read {")).join("");
  assert.match(boss, /grid-template-columns: auto auto;/, "title and advice side by side");
  const [, most, sides] = /max-width: min\((\d+)px, calc\(100vw - (\d+)px/.exec(boss)!.map(Number);
  for (const w of [667, 740, 844, 932]) {
    const half = Math.min(most, w - sides) / 2;
    assert.ok(w / 2 - half >= 158, `${w}: clear of the stick`);
    assert.ok(w / 2 + half <= w - 186, `${w}: clear of the dodge button`);
    assert.ok(half * 2 >= 269, `${w}: "Struck" and its advice still fit on one line`);
  }
});

test("with several foes at once the call is the blow that lands first, whatever order they are read in", () => {
  /** A star and a cross in the air together, landing after so many seconds: what is asked for, frame by frame. */
  const both = (star: number, cross: number, starFirst: boolean) => {
    heroGuard.clock += 100;
    const said: string[] = [];
    for (let t = 0; t < Math.min(star, cross) - 0.02; t += 1 / 60) {
      heroGuard.clock += 1 / 60;
      const calls = [() => noteCall("parry", t / star), () => noteCall("dodge", t / cross)];
      for (const call of starFirst ? calls : calls.reverse()) call();
      if (t > 0.05) said.push(heroGuard.call.wants);
    }
    return new Set(said);
  };
  for (const order of [true, false]) {
    assert.deepEqual([...both(0.5, 1.2, order)], ["parry"], "the toy strikes well before Cookie: shield");
    assert.deepEqual([...both(0.9, 0.5, order)], ["dodge"], "Cookie first: roll");
    assert.deepEqual([...both(0.5, 0.7, order)], ["dodge"], "together: one roll answers both");
  }
  heroGuard.clock += 1 / 60;
  noteCall("parry", 0.9);
  assert.equal(heroGuard.call.wants, "parry", "the cross is gone: what is left is a star");
});

test("each answer lights its own button", () => {
  const css = readFileSync(new URL("../../../ui/guard-read.css", import.meta.url), "utf8");
  assert.match(css, /\.vm-cue-live\.is-parry:not\(\.is-now\)\):not\(:has\(\.vm-guard-read\.is-open\)\) \.vm-block \{ box-shadow/);
  assert.match(css, /\.vm-cue-live\.is-now\.is-parry\) \.vm-block \{ box-shadow/, "the next blow's beat shows even while a riposte is open");
  assert.match(css, /\.vm-guard-read\.is-flee\) \.vm-dodge \{ box-shadow/);
  assert.match(css, /\.vm-guard-read\.is-open\):not\(:has\(\.vm-cue-live\.is-now\)\) \.vm-attack \{ box-shadow/);
  assert.match(readFileSync(new URL("../../../ui/GuardRead.tsx", import.meta.url), "utf8"), /vm-cue-live \$\{lightFor\(heroGuard\)\}/);
});

test("two stars at once are called in the order they land, each with its own beat", () => {
  const dt = 1 / 60, LEAD = 0.45, wisp = 0.55, bram = 0.95; // when each lands; a star sets out LEAD before its window
  assert.match(readFileSync(new URL("../../combat/parry-cue.ts", import.meta.url), "utf8"), /const LEAD = 0\.45;/, "the star's own lead, which hero-guard.ts counts on");
  for (const bramFirst of [true, false]) {
    heroGuard.clock += 100;
    const beats: string[] = [];
    let struck = "";
    for (let t = 0; t < bram - 0.001; t += dt) {
      heroGuard.clock += dt;
      // Bram's mark is long and already fuller than the wisp's: how full it looks must not decide
      const calls: (() => void)[] = [];
      if (t < wisp) calls.push(() => noteCall("parry", 0.3 + (0.7 * t) / wisp));
      if (bram - t <= LEAD + PARRY_WINDOW) calls.push(() => noteCall("parry", 0.6 + (0.4 * t) / bram));
      for (const call of bramFirst ? calls.reverse() : calls) call();
      const beat = lightFor(heroGuard).includes("is-now") ? "raise" : "wait";
      if (beats.at(-1) !== beat) beats.push(beat);
      if (!struck && t > wisp) { noteHealth(100); noteHealth(90); struck = heroGuard.clock - heroGuard.miss.at < 0.01 ? heroGuard.miss.wants : "nobody"; }
    }
    assert.deepEqual(beats, ["wait", "raise", "wait", "raise"], "the wisp's beat, then Bram's");
    assert.equal(struck, "parry", "the wisp's blow is told as its own while Bram's mark still fills");
  }
});

test("a parried wisp does not hide Bram's own red cross", () => {
  heroGuard.clock += 100;
  heroGuard.parryAt = heroGuard.clock;
  for (let t = 0; t < 0.5; t += 1 / 60) { heroGuard.clock += 1 / 60; noteCall("dodge", t / 0.9); }
  assert.equal(guardLine(heroGuard, 1.2)?.title, "Dodge");
  heroGuard.parryAt = -99;
});

test("a banner thinned for a blow keeps its own fade, so it is never seen before the words know of it", () => {
  const css = readFileSync(new URL("../../../ui/guard-read.css", import.meta.url), "utf8");
  assert.match(css, /body:has\(\.vm-cue-live\) \.vm-banner \{ filter: opacity\(0\.15\); \}/);
  assert.doesNotMatch(css, /\.vm-banner \{[^}]*[; {]opacity:[^}]*!important/);
});

test("the shield's light is on for the parry window, in time for a HUD drawn ten times a second, and out as the blow lands", () => {
  heroGuard.clock += 100;
  const on: number[] = [];
  for (let t = 0; t < 1; t += 1 / 60) {
    heroGuard.clock += 1 / 60;
    if (t < 0.8) noteCall("parry", t / 0.8);
    if (lightFor(heroGuard).includes("is-now")) on.push(0.8 - t);
  }
  assert.ok(on[0] >= PARRY_WINDOW + 0.08 && on[0] <= PARRY_WINDOW + 0.12, `comes on ${on[0]} s before the blow`);
  assert.ok(on.at(-1)! > 0 && on.at(-1)! < 0.03, `goes out with it (${on.at(-1)})`);
  // the one just parried is over, though its star is still drawn: the riposte has the light
  heroGuard.clock += 1; noteCall("parry", 0.95); heroGuard.parryAt = heroGuard.clock;
  assert.equal(lightFor(heroGuard), "");
  heroGuard.parryAt = -99;
});

test("what a pack paid is told once, whole, when its blows have stopped", () => {
  const wait = (s: number) => { heroGuard.clock += s; };
  wait(100);
  noteSpoil("+3 Wood"); // chopped: no foe paid it
  wait(5);
  assert.equal(spoilsLine(), null);
  noteCall("parry", 0.9);
  noteSpoil("Thin the Pack 1/5");
  wait(1); noteCall("parry", 0.9); noteSpoil("Thin the Pack 2/5");
  wait(1.2);
  assert.equal(spoilsLine(), null, "another may yet leap");
  wait(0.5);
  assert.deepEqual(spoilsLine(), { title: "Foes felled", note: "Thin the Pack 2/5" });
  wait(1); assert.ok(spoilsLine(), "it stands long enough to read");
  wait(2.1); assert.equal(spoilsLine(), null, "and once");
  // then the carcasses: experience first, the goods as they land
  noteSpoil("+12 XP"); wait(0.5); noteSpoil("+1 Raw Hide"); wait(0.2); noteSpoil("+2 Raw Meat");
  assert.equal(spoilsLine(), null, "more may be falling");
  wait(0.6);
  assert.deepEqual(spoilsLine(), { title: "Spoils", note: "+1 Raw Hide · +2 Raw Meat · +12 XP" });
  noteSpoil("+12 XP"); wait(0.4); noteSpoil("+1 Raw Hide"); wait(0.1); // the next carcass: it grows where it stands
  assert.deepEqual(spoilsLine(), { title: "Spoils", note: "+2 Raw Hide · +2 Raw Meat · +24 XP" });
  // a third wolf comes: its star first, the reward again after it
  noteCall("parry", 0.5);
  assert.equal(spoilsLine(), null);
  wait(1.6);
  assert.equal(spoilsLine()?.title, "Spoils");
  wait(3.1); assert.equal(spoilsLine(), null);
  // the bounty's last foe floats no 5/5: its banner says so
  noteCall("parry", 0.9); noteSpoil("Thin the Pack 4/5");
  noteBounty({ title: "Bounty ready", sub: "Thin the Pack · claim it in the journal", at: 7 });
  wait(1.6);
  assert.equal(spoilsLine()?.note, "Thin the Pack complete");
});
