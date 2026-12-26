// The television profile measured at 720p, 1080p, 1440p and 4K (Chromium, software renderer; simulated controller).
// Checks layout only: the screen's safe edge, overlaps, text size and that character creation fits; in each menu
// (settings, pause, inventory, crafting, equipment, map, journal) clipping, wording, and a D-pad walk to every control;
// and the play and boss screens at every interface size and screen margin the settings allow (HUD text at standard).
//   node scripts/tv-hud.mjs --url http://127.0.0.1:4173/ --out tv-out [--sizes 1920x1080,3840x2160] [--only hud|menus|pause,map]
import { mkdirSync } from "node:fs";
import { arg, open } from "./lib/harness.mjs";

const url = arg("url", "http://127.0.0.1:4173/"), out = arg("out", "tv-out");
const sizes = arg("sizes", "1280x720,1920x1080,2560x1440,3840x2160").split(",").map((s) => s.split("x").map(Number));
mkdirSync(out, { recursive: true });
let failed = 0;
const check = (name, ok, note = "") => { if (!ok) failed++; console.log(`${ok ? "ok  " : "FAIL"} ${name}${note ? "  " + note : ""}`); };

/** The menus, and the button that opens each in play. */
const MENUS = { pause: 9, inventory: 12, crafting: 13, equipment: 8, map: 15, quests: 14 };
// "hud" (play, talk, boss, every setting), "menus" (all of them) or menus by name: the parts can run side by side, which a 4K screen needs
const only = arg("only", "hud,menus").split(","), hud = only.includes("hud"), wants = (name) => only.includes("menus") || only.includes(name);
const unknown = only.filter((n) => !["hud", "menus", "title-settings", "creator", ...Object.keys(MENUS)].includes(n));
if (unknown.length) throw new Error(`--only knows no "${unknown.join('", "')}"`);

/** The pieces of the play screen. */
const PIECES = {
  vitals: ".vm-vitals", party: ".vm-party", quest: ".vm-tracker", "supper card": ".vm-meal", "side-lead card": ".vm-toy", compass: ".vm-compass", "boss bar": ".vm-boss", map: ".vm-minimap-button",
  "map name": ".vm-mini-place", "boss's name": ".vm-region", clock: ".vm-mini-clock", hotbar: ".vm-hotbar", "button hints": ".vm-pad-hints", "held-LB row": ".vm-pad-layer", prompt: ".vm-prompt", "place name": ".vm-place", hint: ".vm-tip",
  message: ".vm-toast", "boss's words": ".vm-bossline", "parry plate": ".vm-guard-read.is-open", "spoils plate": ".vm-guard-read.is-spoils", "item name": ".vm-hot-label", crosshair: ".vm-reticle",
};
const icon = (n, look = "") => `<svg class="${look}" width="${n}" height="${n}"></svg>`;
const quest = (title, where, needs, button = "") => ["vm-objective vm-tracker vm-loop", ".vm-vitals", `<button class="vm-tracker-head"><i class="vm-tracker-mark"></i><b>${title}</b><small class="vm-loop-of">2/2</small><i class="vm-tracker-chev"></i></button><div class="vm-loop-body"><span>${where}</span><div class="vm-loop-needs">${needs.map((n) => `<em>${icon(18)}${n}</em>`).join("")}</div><span>D-pad down opens crafting</span></div>${button && `<button class="vm-loop-act">${icon(20)}${button}</button>`}<div class="vm-loop-pips"><i></i><i></i></div>`];
const prompt = (text) => [`vm-btn vm-prompt${text.length > 34 ? " is-long" : ""}`, ".vm-cluster", `${icon(22)}<span>${text}</span>${icon(25, "vm-pad-b")}`]; // as in Controls.tsx
const message = (text) => ["vm-toast", ".vm-root", text];
/** What comes and goes, stood in with the longest the game has to say in ordinary play: its class, where it hangs, what it holds. */
const LONGEST = {
  party: ["vm-party", ".vm-vitals", '<div class="vm-party-head"><span>Charlie\'s world</span><em>ABC123</em></div>' + '<div class="vm-party-row"><span>Hearthwarden</span><small>Hearthfen</small><i><b></b></i></div>'.repeat(3)],
  quest: quest("Make a Copper Sword", "You have everything it takes", ["Copper 5/5", "Wood 1/1", "Flint 1/1"], "Open crafting"),
  "supper card": ["vm-meal", ".vm-root", '<div class="vm-meal-kicker">Supper · Step 4 of 5 · 128 m</div><div class="vm-meal-title">Make room for the roast</div><div class="vm-meal-sub">You carry four healing items already. Use a bandage when you are hurt, then roast the meat.</div><div class="vm-meal-sub">D-pad down opens crafting</div><div class="vm-meal-steps"><i></i><i></i><i></i><i></i><i></i></div>'],
  "side-lead card": ["vm-toy", ".vm-root", '<b>A soldier, lost</b><span>Scratched underneath: "by the creek". West.</span><em><i>▲</i>128 m</em>'],
  prompt: prompt("Pick up 10 × Emberwarden's Hauberk"),
  "place name": ["vm-place", ".vm-top", "<b>The Royal Hunting Lodge</b><span>Antlers on the walls. The roof gave up.</span>"],
  hint: ["vm-tip", ".vm-root", "<b>Hint</b>The March has opened a Technique to you. Open the journal's Disciplines page and take it into focus."],
  message: message("Two families paid, but only one cart was recorded. The other's ruts run in under the bricks."),
  crosshair: ["vm-reticle", ".vm-root", ""],
  "boss's name": ["vm-region", ".vm-root", "<div>Bram, Warden of the Giant Forest</div><small>The trees lean in. He was a man once.</small>"],
  "boss's words": ["vm-bossline", ".vm-root", "“That one was for the dog. He used to bring the last man out.”"],
  "parry plate": ["vm-guard-read is-open", ".vm-root", "<strong>Strike now</strong><i></i><span>Parried: your next light blow hits harder</span>"],
  "spoils plate": ["vm-guard-read is-won is-spoils", ".vm-root", "<strong>Spoils</strong><span>+2 Raw Meat · +3 Wolf Pelt · +2 Hound Hide · 1 more · +120 XP · Thin the Pack complete</span>"],
};
/** Pieces that are always up, and the longest words the game puts in them. */
const WORDS = { "map name": "The Royal Hunting Lodge", "item name": "Hearthkeeper's Feast · X to use" };
/** What is longer still, each in one place of its own: a cave's mouth and its rune stone, and the lift in the Smugglers' Cut. */
const CAVE = prompt("Enter The Kingsroad Sinkhole · Intermediate · Lv 4–7 — Beneath you now. Little here will trouble you.");
const STONE = message('"We followed the sound of dripping and found a lake with a light in it. Hale put his hand in and said it was warm. We did not bring the lamps closer."');
const LIFT = message("Daylight. By the way out one more lamp catches, a small one, and the wage box beside it unlatches. Outside, go east: the Lanternvein. Or pull the chain by the pit head, and see what else is down there.");
/** The tallest quest card without a button: the supper card waits while there is one. */
const NO_BUTTON = quest("Make a Stone Pick", "Copper needs one. At the workbench, north of Mara's forge", ["Copper 0/5", "Wood 1/1", "Flint 1/1"]);
/**
 * What still touches, scene by scene: at how many of the settings, from which size up, and how deep in the layout's own pixels (each the worst of the
 * four screens). One setting more, one size sooner, two pixels deeper or anything else fails. Most of it is the tallest quest card reaching the hotbar.
 */
const QUEST = { "hotbar over quest": [27, 115, 26], "quest past the margin": [8, 125, 36] }, MAP = { "map name cut short": [58, 100, 74] };
const NAME = { "item name over quest": [38, 110, 27], "item name over prompt": [5, 130, 26] };
const PARRY = { "parry plate over hotbar": [4, 130, 17], "parry plate over prompt": [1, 135, 13] };
const SPEAKING = { "boss's words over vitals": [27, 115, 19], "parry plate over hotbar": [4, 130, 17] };
const LEFT = {
  play: { ...QUEST, ...MAP, ...NAME, "hint over place name": [4, 130, 16] },
  "play, a cave": { ...QUEST, ...MAP, ...NAME, "item name over prompt": [11, 125, 27], "hint over place name": [4, 130, 16], "message over hint": [16, 120, 45], "prompt over hotbar": [4, 130, 17], "prompt past the margin": [1, 135, 11] },
  "play, the lift": { ...QUEST, ...MAP, ...NAME, "hint over place name": [4, 130, 16], "message over hint": [20, 120, 86], "message over place name": [1, 135, 20] },
  "play, four players": { ...MAP, ...PARRY, "hotbar over quest": [77, 90, 45], "quest past the margin": [56, 100, 147], "message over prompt": [5, 130, 21] },
  "play, a parry": { ...QUEST, ...MAP, ...PARRY, "message over prompt": [5, 130, 21] },
  "play, spoils": { ...QUEST, ...MAP, "message over prompt": [5, 130, 21], "spoils plate over hotbar": [4, 130, 17], "spoils plate over prompt": [2, 135, 16] },
  "play, supper": { ...MAP, ...NAME, "item name over quest": [26, 115, 27], "item name over supper card": [11, 110, 4], "hotbar over quest": [9, 125, 19], "quest past the margin": [1, 135, 2], "supper card over quest": [69, 95, 111], "supper card over vitals": [2, 135, 13], "hint over place name": [4, 130, 16] },
  "play, first person": { ...QUEST, ...MAP, ...NAME, "item name over side-lead card": [11, 110, 4], "side-lead card over quest": [69, 95, 77], "message over place name": [4, 130, 12] },
  "play, LB held": { ...QUEST, ...MAP, ...NAME, "held-LB row over quest": [82, 85, 45], "held-LB row over vitals": [17, 120, 45], "held-LB row over map": [4, 130, 21], "held-LB row over clock": [3, 130, 16], "message over place name": [4, 130, 43] },
  boss: { "parry plate over hotbar": [4, 130, 17] },
  "boss speaking": SPEAKING,
  "boss speaking, no message": SPEAKING,
  "boss speaking, its name up": { "message over boss's name": [52, 100, 59], "boss's words over message": [47, 105, 59], "boss's words over boss's name": [34, 110, 75], "item name over prompt": [5, 130, 26], "item name over vitals": [1, 135, 2] },
  "boss speaking, four players": { ...PARRY, "boss's words over prompt": [23, 115, 26], "boss's words over message": [14, 120, 44] },
  "boss speaking, LB held": { "boss's words over message": [38, 110, 59], "boss's words over boss bar": [14, 120, 75], "boss's words past the margin": [1, 135, 6], "held-LB row over vitals": [17, 120, 45], "message over held-LB row": [1, 135, 4] },
};

for (const [width, height] of sizes) {
  console.log(`== ${width}x${height}`);
  const h = await open({ url, width, height, quality: "low", storage: { "veyrmarch.platform": "xbox" } });
  const { page, V } = h;
  await page.addInitScript(() => {
    localStorage.setItem("veyrmarch.platform", "xbox");
    window.__draw = false;
    for (const f of ["drawElements", "drawArrays", "drawElementsInstanced", "drawArraysInstanced", "drawRangeElements"]) {
      const real = WebGL2RenderingContext.prototype[f];
      WebGL2RenderingContext.prototype[f] = function (...a) { if (window.__draw) return real.apply(this, a); };
    }
    const pad = { index: 0, id: "Simulated Xbox controller", connected: true, mapping: "standard", timestamp: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })) };
    window.__pad = pad;
    navigator.getGamepads = () => [pad];
  });
  const frames = (n) => page.evaluate((n) => new Promise((r) => { const f = () => (n-- > 0 ? requestAnimationFrame(f) : r()); f(); }), n);
  const shot = async (n) => {
    await page.evaluate(() => { window.__draw = true; });
    await frames(2);
    await page.screenshot({ path: `${out}/${width}x${height}-${n}.png` });
    await page.evaluate(() => { window.__draw = false; });
  };
  const hold = (i, on) => page.evaluate(([i, on]) => { window.__pad.buttons[i] = { pressed: on, value: on ? 1 : 0 }; }, [i, on]);
  const press = async (i) => { for (const on of [true, false]) { await hold(i, on); await frames(3); } };
  /** Boxes of what is on screen, checked against the 3% safe edge and each other. */
  const layout = (names) => page.evaluate((names) => {
    const mx = innerWidth * 0.029, my = innerHeight * 0.029, boxes = [], bad = [];
    for (const q of names) {
      const r = document.querySelector(q)?.getBoundingClientRect();
      if (!r?.width) continue;
      if (r.left < mx || r.right > innerWidth - mx || r.top < my || r.bottom > innerHeight - my) bad.push(`${q} outside the safe edge`);
      for (const [o, b] of boxes) if (Math.min(r.right, b.right) - Math.max(r.left, b.left) > 2 && Math.min(r.bottom, b.bottom) - Math.max(r.top, b.top) > 2) bad.push(`${q} over ${o}`);
      boxes.push([q, r]);
    }
    return { seen: boxes.map(([q]) => q), bad };
  }, names);
  const measure = async (name, names, need) => {
    const l = await layout(names);
    const missing = need.filter((q) => !l.seen.includes(q));
    check(`${name}: shown, inside the edge, no overlap`, !l.bad.length && !missing.length, [...l.bad, ...missing.map((q) => q + " missing")].join("; "));
  };
  /** Moves the two television sliders through every pair of values and notes what the game writes on the page for each. */
  const everySetting = () => page.evaluate(() => {
    const slider = (name) => document.querySelector(`input[type=range][aria-label="${name}"]`), style = document.documentElement.style;
    const move = (name, to) => { const e = slider(name); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(e, to); e.dispatchEvent(new Event("input", { bubbles: true })); };
    const steps = (name) => { const e = slider(name), out = []; for (let v = +e.min; v <= +e.max; v += +e.step) out.push(v); return out; };
    const SIZE = "Interface size", MARGIN = "Screen margin", was = [slider(SIZE).value, slider(MARGIN).value], out = [];
    for (const size of steps(SIZE)) for (const margin of steps(MARGIN)) {
      move(SIZE, size); move(MARGIN, margin);
      out.push({ size, margin, vars: ["--tv-zoom", "--sat", "--sab", "--sal", "--sar"].map((k) => [k, style.getPropertyValue(k)]) });
    }
    move(SIZE, was[0]); move(MARGIN, was[1]);
    return out;
  });
  /**
   * Lays every setting over the scene as it stands, with `show` at its longest, and finds what covers what, what leaves the chosen margin, what
   * spills out of its own box and what is cut short. It is one call: the game gets no frame in between, and has its own pieces back at the end.
   */
  const sweep = async (scene, stays, show, { waits = [], say = {} } = {}) => {
    const { found, seen } = await page.evaluate(([settings, PIECES, holds, show, WORDS]) => {
      const html = document.documentElement, before = html.style.cssText, found = {}, seen = {}, away = [], stood = {}, said = [];
      const still = document.createElement("style");
      still.textContent = "*, *::before, *::after { animation: none !important; transition: none !important; }";
      document.head.append(still);
      for (const e of document.querySelectorAll([...Object.keys(holds).map((n) => PIECES[n]), ".vm-guard-read"].join())) { const mark = document.createComment(""); e.replaceWith(mark); away.push([mark, e]); }
      for (const name of show) {
        const [look, where, inside] = holds[name], e = (stood[name] = document.createElement("div"));
        e.className = look;
        e.innerHTML = inside;
        document.querySelector(where)?.append(e);
      }
      for (const name in WORDS) { const e = document.querySelector(PIECES[name]); if (e) { said.push([e, [...e.childNodes]]); e.replaceChildren(WORDS[name]); } }
      const bars = document.querySelectorAll(".vm-vitals .vm-vbar"), ember = bars.length < 4 && bars[bars.length - 1].cloneNode(true); // the fourth bar comes with the story
      if (ember) bars[bars.length - 1].after(ember);
      for (const { size, margin, vars } of settings) {
        for (const [k, v] of vars) html.style.setProperty(k, v);
        const zoom = Number(vars[0][1]), mx = (innerWidth * margin) / 100, my = (innerHeight * margin) / 100, boxes = [];
        // in the layout's own pixels, of which there are 600 down the screen at the usual size; one of them is rounding
        const note = (what, x, y = x) => {
          if (Math.min(x, y) <= zoom) return;
          const f = (found[what] ??= { count: 0, most: 0, from: size, deep: 0 }), most = (x * y) / zoom / zoom;
          f.count++;
          f.deep = Math.max(f.deep, Math.round(Math.min(x, y) / zoom));
          if (most > f.most) Object.assign(f, { most, worst: `${Math.round(x / zoom)}x${Math.round(y / zoom)} at size ${size}, margin ${margin}` });
        };
        const all = Object.values(PIECES).map((q) => document.querySelector(q)).filter(Boolean);
        for (const [name, q] of Object.entries(PIECES)) {
          const e = document.querySelector(q), b = e?.getBoundingClientRect();
          if (!b?.width || getComputedStyle(e).visibility === "hidden") continue;
          seen[name] = (seen[name] ?? 0) + 1;
          note(`${name} past the margin`, Math.max(mx - b.left, b.right - innerWidth + mx, my - b.top, b.bottom - innerHeight + my));
          const parts = [...e.querySelectorAll("*")].filter((c) => c.getClientRects().length && !all.some((o) => o !== e && e.contains(o) && o.contains(c)));
          if (stood[name]) note(`${name} spills out`, Math.max(0, ...parts.map((c) => { const i = c.getBoundingClientRect(); return Math.max(b.left - i.left, i.right - b.right, b.top - i.top, i.bottom - b.bottom); })));
          if (name !== "compass") note(`${name} cut short`, Math.max(0, ...[e, ...parts].map((c) => (getComputedStyle(c).overflowX === "visible" ? 0 : (c.scrollWidth - c.clientWidth) * zoom))));
          for (const [o, a, other] of boxes) if (!other.contains(e) && !e.contains(other)) note(`${name} over ${o}`, Math.min(a.right, b.right) - Math.max(a.left, b.left), Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
          boxes.push([name, b, e]);
        }
      }
      if (ember) ember.remove();
      for (const [e, words] of said) e.replaceChildren(...words);
      for (const name in stood) stood[name].remove();
      for (const [mark, e] of away) mark.replaceWith(e);
      still.remove();
      html.style.cssText = before;
      return { found, seen };
    }, [settings, PIECES, { ...LONGEST, ...say }, show, WORDS]);
    const left = [], bad = [...stays, ...show].filter((n) => !waits.includes(n) && seen[n] !== settings.length).map((n) => `${n} shown at only ${seen[n] ?? 0} settings`);
    for (const [what, f] of Object.entries(found)) {
      const [most, from, deep] = LEFT[scene]?.[what] ?? [0, 0, 0];
      if (f.count > most || f.from < from || f.deep > deep + 1) bad.push(`${what} at ${f.count} settings, from size ${f.from}, ${f.deep} deep, worst ${f.worst}`);
      else left.push(`${what} ${f.count} (from size ${f.from}, ${f.deep} deep)`);
    }
    check(`${scene}, at all ${settings.length} sizes and margins: nothing new covered, cut short or past the margin`, !bad.length, bad.join("; "));
    if (left.length) console.log(`     left: ${left.join(", ")}`);
  };
  /** Height on screen of a piece of text, as it would be on a 1080p picture. */
  const size = (q) => page.evaluate((q) => { const e = document.querySelector(q); if (!e) return 0; const z = e.currentCSSZoom ?? 1; return (parseFloat(getComputedStyle(e).fontSize) * z * 1080) / innerHeight; }, q);
  const readable = async (name, q, least) => { const s = await size(q); check(`${name} is readable`, s >= least, `${s.toFixed(1)}px at 1080p, needs ${least}`); };
  /** An open menu: inside the safe edge, nothing cut off, nothing said about touching, and text big enough. */
  const screen = async (name, { walk = true } = {}) => {
    await frames(10);
    await shot(name);
    const r = await page.evaluate(() => {
      const panel = [...document.querySelectorAll(".vm-panel, .vm-settings-modal")].filter((e) => e.getClientRects().length).pop();
      if (!panel) return null;
      const p = panel.getBoundingClientRect(), mx = innerWidth * 0.029, my = innerHeight * 0.029, out = [];
      if (p.left < mx || p.right > innerWidth - mx || p.top < my || p.bottom > innerHeight - my) out.push(`panel outside the safe edge ${[p.left, p.top, innerWidth - p.right, innerHeight - p.bottom].map(Math.round)}`);
      const hints = document.querySelector(".vm-pad-hints")?.getBoundingClientRect();
      if (hints?.width && hints.top < p.bottom - 2 && hints.bottom > p.top && hints.left < p.right && hints.right > p.left) out.push(`button row over the panel by ${Math.round(p.bottom - hints.top)}px`);
      const label = (e) => `${e.tagName.toLowerCase()}.${[...e.classList].join(".")} "${(e.textContent || "").trim().slice(0, 30)}"`;
      let small = 99, smallest = "";
      for (const e of panel.querySelectorAll("*")) {
        const b = e.getBoundingClientRect();
        if (!b.width || e.closest("details:not([open]) > :not(summary), svg")) continue;
        const cs = getComputedStyle(e);
        // sideways only: a list that scrolls down is meant to
        if (e.scrollWidth > e.clientWidth + 2 && cs.overflowX !== "visible" && e.clientWidth > 1) out.push(`cut off sideways: ${label(e)} ${e.scrollWidth}/${e.clientWidth}`);
        if ([...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim().length > 1)) {
          const px = (parseFloat(cs.fontSize) * (e.currentCSSZoom ?? 1) * 1080) / innerHeight;
          if (px < small) { small = px; smallest = label(e); }
        }
      }
      const said = panel.innerText.match(/[^.\n]*\b(tap|taps|click|swipe|drag|mouse|thumb|touchscreens?|press Esc|keyboard)\b[^.\n]*/gi);
      if (said) out.push(`wording: ${[...new Set(said)].join(" / ")}`);
      return { out: [...new Set(out)], small, smallest };
    });
    check(`${name}: inside the edge, nothing cut off, controller wording`, r && !r.out.length, r ? r.out.join("; ") : "no panel");
    if (r) check(`${name}: smallest text`, r.small >= 20, `${r.small.toFixed(1)}px at 1080p, needs 20 (${r.smallest})`);
    if (walk) await tour(name);
  };
  /**
   * Tries all four directions (and A on an item, which only moves) from every control the highlight can get to, so what is never reached is truly out of
   * reach of the D-pad, and looks at each stop to see that the ring round it is not cut off.
   */
  const tour = async (name) => {
    const here = () => page.evaluate(() => {
      const root = [...document.querySelectorAll(".vm-panel")].filter((e) => e.getClientRects().length).pop();
      const label = (e) => (e.getAttribute("aria-label") || e.textContent || e.tagName).trim().replace(/\s+/g, " ").slice(0, 44);
      const all = [...(root?.querySelectorAll("button:not(:disabled), input:not(:disabled):not([type=file]), summary, [role=button][tabindex='0']") ?? [])]
        .filter((e) => e.getBoundingClientRect().width && !(e.tagName !== "SUMMARY" && e.closest("details:not([open])")) && !(e.matches("[role=button]") && e.querySelector("button")));
      // two controls may share a name: the order on the page tells them apart
      const key = (e) => `${label(e)}#${all.filter((o) => label(o) === label(e)).indexOf(e)}`;
      const e = document.querySelector("[data-pad-focus]");
      if (!e) return { at: null, all: all.map(key) };
      const b = e.getBoundingClientRect();
      let l = 0, t = 0, r = innerWidth, d = innerHeight;
      for (let a = e.parentElement; a; a = a.parentElement) {
        const cs = getComputedStyle(a);
        if (cs.overflowY !== "visible" || cs.overflowX !== "visible") { const c = a.getBoundingClientRect(); l = Math.max(l, c.left); t = Math.max(t, c.top); r = Math.min(r, c.right); d = Math.min(d, c.bottom); }
      }
      // how far outside the control its ring reaches; a couple of pixels either way is rounding
      const ring = getComputedStyle(e), g = Math.max(0, parseFloat(ring.outlineOffset) + parseFloat(ring.outlineWidth)) * (e.currentCSSZoom ?? 1) - 2;
      const cut = Math.max(l - (b.left - g), t - (b.top - g), b.right + g - r, b.bottom + g - d);
      return { at: key(e), all: all.map(key), cut: cut > 1 ? Math.round(cut) : 0, slider: e.type === "range", item: e.matches(".vm-item, .vm-craft-pick") };
    });
    const edges = new Map(), seen = new Set(), unseen = new Map();
    let h = await here(), missed = [];
    // people walk about on the map while it is open: what was missed is looked for twice more before it counts as out of reach
    for (let round = 0; round < 3 && (!round || missed.length); round++) {
      edges.clear();
      for (let k = 0; k < 450 && h.at; k++) {
        seen.add(h.at);
        if (h.cut) unseen.set(h.at, h.cut);
        // on an item or a recipe, A goes to its buttons: that is a move, not a use
        if (!edges.has(h.at)) edges.set(h.at, new Map((h.slider ? [12, 13] : h.item ? [0, 12, 13, 14, 15] : [12, 13, 14, 15]).map((d) => [d, null])));
        // the nearest control, over moves already made, that still has a direction to try
        const open = (n) => [...(edges.get(n) ?? [])].find(([, to]) => to === null)?.[0];
        let dir = open(h.at);
        if (dir === undefined) {
          const queue = [[h.at, undefined]], been = new Set([h.at]);
          while (queue.length && dir === undefined) {
            const [n, first] = queue.shift();
            for (const [d, to] of edges.get(n) ?? []) {
              if (!to || been.has(to)) continue;
              been.add(to);
              if (open(to) !== undefined) { dir = first ?? d; break; }
              queue.push([to, first ?? d]);
            }
          }
        }
        if (dir === undefined) break;
        const from = h.at;
        await press(dir);
        h = await here();
        edges.get(from).set(dir, h.at ?? from);
      }
      // a button that belongs to the chosen item comes and goes with it: only what is still there has to be reached
      missed = (await here()).all.filter((a) => !seen.has(a));
    }
    check(`${name}: every control reached by D-pad (${seen.size})`, seen.size > 0 && !missed.length, missed.join(" | "));
    check(`${name}: the highlight is never cut off`, !unseen.size, [...unseen].slice(0, 6).map(([n, c]) => `${n} by ${c}px`).join(" | "));
  };
  const click = (re) => page.evaluate((s) => { const r = new RegExp(s); const b = [...document.querySelectorAll("button")].find((x) => !x.disabled && r.test(x.textContent.trim())); b?.click(); return !!b; }, re);

  // the title's settings, character creation, then the world
  await page.goto(url);
  await page.waitForSelector(".vm-title");
  await click("^Settings");
  await page.waitForSelector(".vm-settings");
  const settings = hud ? await everySetting() : [];
  if (hud) check(`the sliders give ${settings.length} different layouts`, settings.length > 1 && new Set(settings.map((s) => s.vars.join())).size === settings.length);
  if (wants("title-settings")) await screen("title-settings");
  if (wants("creator")) {
    for (let k = 0; k < 4 && (await page.$(".vm-settings")); k++) { await press(1); await frames(8); }
    await click("^Single Player");
    await page.waitForSelector(".vm-select, .vm-creator");
    await frames(20);
    if (!(await page.$(".vm-creator:not(.vm-select)"))) await click("^New Character");
    await page.waitForSelector(".vm-creator:not(.vm-select)");
    await frames(6);
    const fit = await page.evaluate(() => { const p = document.querySelector(".vm-creator:not(.vm-select) .vm-creator-panel"); return [p.scrollHeight, p.clientHeight]; });
    check("character creation fits without scrolling", fit[0] <= fit[1] + 1, `${fit[0]} in ${fit[1]}`);
    await shot("creator");
  }
  await h.enter("Sofa");
  await V("god", true);
  await frames(20);
  await V("give", "cons_bandage", 2);
  await frames(10);

  if (hud) {
    const SIDES = ["vitals", "map", "map name", "clock", "hotbar", "button hints"], PASSING = ["quest", "prompt", "place name", "hint", "message"];
    await measure("play", [".vm-vitals", ".vm-compass", ".vm-minimap", ".vm-hotbar", ".vm-pad-hints", ".vm-tracker", ".vm-toast"], [".vm-vitals", ".vm-hotbar", ".vm-pad-hints"]);
    check("health, stamina and hunger are up", (await page.evaluate(() => document.querySelectorAll(".vm-vitals .vm-vbar").length)) >= 3);
    check("no touch controls", await page.evaluate(() => [...document.querySelectorAll(".vm-attack, .vm-dodge, .vm-stick, .vm-eye, .vm-topright, .vm-block, .vm-lock")].every((e) => !e.getClientRects().length)));
    await readable("vitals text", ".vm-vitals", 20);
    await shot("play");
    await sweep("play", [...SIDES, "compass"], PASSING);
    await sweep("play, a cave", [...SIDES, "compass"], PASSING, { say: { prompt: CAVE, message: STONE } });
    await sweep("play, the lift", [...SIDES, "compass"], PASSING, { say: { message: LIFT } });
    await sweep("play, four players", [...SIDES, "compass"], ["party", ...PASSING, "parry plate"], { waits: ["hint"] });
    await sweep("play, a parry", [...SIDES, "compass"], [...PASSING, "parry plate"], { waits: ["hint"] });
    await sweep("play, spoils", [...SIDES, "compass"], [...PASSING, "spoils plate"], { waits: ["hint"] });
    await sweep("play, supper", [...SIDES, "compass"], [...PASSING, "supper card"], { say: { quest: NO_BUTTON } });
    await sweep("play, first person", [...SIDES, "compass"], ["quest", "prompt", "place name", "hint", "message", "side-lead card", "crosshair"], { waits: ["hint"] });
    await hold(4, true);
    await page.waitForSelector(".vm-pad-layer", { timeout: 15000 }).catch(() => {});
    await sweep("play, LB held", [...SIDES, "compass", "held-LB row"], PASSING, { waits: ["hint"] });
    await hold(4, false);

    // someone speaking. The opening scene puts the player somewhere else a moment later, and people walk about: goes to where they are until X is theirs
    for (let i = 0; i < 12 && !(await page.$(".vm-talk")); i++) {
      const n = await page.evaluate(() => window.__veyr.npc("sera") ?? window.__veyr.npc("tanic"));
      await V("teleport", n.x + 1.2, n.z, "over");
      const near = await page.waitForFunction(() => /^Talk/.test(document.querySelector(".vm-prompt-announcement")?.textContent ?? ""), null, { timeout: 4000 }).catch(() => null);
      if (!near) continue;
      await press(2);
      await page.waitForSelector(".vm-talk", { timeout: 8000 }).catch(() => {});
    }
    await frames(20);
    await measure("talk", [".vm-talk", ".vm-pad-hints"], [".vm-talk", ".vm-pad-hints"]);
    await readable("dialogue", ".vm-talk p", 30);
    await shot("talk");
    // B finishes a line; a talk waiting on an answer is answered with its last reply, by D-pad and A
    for (let k = 0; k < 20 && (await V("state")).mode !== "play"; k++) {
      if (await page.$(".vm-reply")) { for (let d = 0; d < 4; d++) await press(13); await press(0); }
      else await press(1);
      await frames(8);
    }
    check("the talk can be answered and left by controller", (await V("state")).mode === "play");
  }

  const walked = Object.entries(MENUS).filter(([name]) => wants(name));
  if (walked.length) {
    // the menus, opened by their buttons; RB walks the journal's sections
    const shut = async () => { for (let k = 0; k < 6 && (await V("state")).mode !== "play"; k++) { await press(1); await frames(8); } };
    await V("give", "mat_wood", 30); await V("give", "mat_stone", 30); await V("give", "mat_flint", 10); await V("give", "mat_fibre", 10);
    for (const [name, button] of walked) {
      await shut(); await frames(8);
      await press(button);
      await page.waitForSelector(".vm-panel", { timeout: 15000 }).catch(() => {});
      await screen(name);
      if (name === "quests")
        for (let t = 1; t < 9; t++) {
          await press(5); await frames(6);
          const tab = await page.evaluate(() => document.querySelector(".vm-tabs button.on")?.textContent.replace(/[^A-Za-z]/g, "").toLowerCase());
          if (!tab || tab === "quests") break;
          await screen(`journal-${tab}`, { walk: tab === "talents" });
        }
    }
    await shut();
  }

  if (hud) {
    // a boss, its bar and what it says
    await V("setLevel", 20);
    const b = await V("bossState", "bram");
    await V("teleport", b.x, b.z - 5, "over");
    await page.waitForSelector(".vm-boss", { timeout: 60000 }).catch(() => {});
    await frames(10);
    // a subtitle stood in the boss's own line, so it can be measured whenever the fight happens to speak
    await page.evaluate(() => { if (!document.querySelector(".vm-bossline")) { const d = document.createElement("div"); d.className = "vm-bossline"; d.textContent = "“You walk among roots older than your name. Turn back.”"; d.style.animation = "none"; document.querySelector(".vm-root").append(d); } });
    await measure("boss", [".vm-vitals", ".vm-boss", ".vm-minimap", ".vm-bossline", ".vm-hotbar", ".vm-pad-hints"], [".vm-boss", ".vm-bossline"]);
    await readable("boss subtitle", ".vm-bossline", 30);
    await shot("boss");
    const FIGHT = ["vitals", "boss bar", "hotbar", "button hints"];
    // a message, a hint and the plate or a boss's words are too many at once, and so are a boss's name or a party with its words: then the hint waits
    await sweep("boss", FIGHT, ["prompt", "hint", "message", "parry plate"], { waits: ["hint"] });
    await sweep("boss speaking", FIGHT, ["prompt", "hint", "message", "boss's words", "parry plate"], { waits: ["hint"] });
    await sweep("boss speaking, no message", FIGHT, ["prompt", "hint", "boss's words", "parry plate"]);
    await sweep("boss speaking, its name up", FIGHT, ["party", "prompt", "hint", "message", "boss's words", "boss's name"], { waits: ["hint"] });
    await sweep("boss speaking, four players", FIGHT, ["party", "prompt", "hint", "message", "boss's words", "parry plate"], { waits: ["hint"] });
    await hold(4, true);
    await page.waitForSelector(".vm-pad-layer", { timeout: 15000 }).catch(() => {});
    await sweep("boss speaking, LB held", [...FIGHT, "held-LB row"], ["prompt", "hint", "message", "boss's words"], { waits: ["hint"] });
    await hold(4, false);
  }

  const errors = h.errors.filter((e) => !/favicon|net::ERR/.test(e));
  check("no page errors", !errors.length, errors.slice(0, 2).join("; "));
  await h.browser.close();
}
console.log(failed ? `${failed} failed` : "all passed (simulated controller, software renderer: not a console or a television)");
process.exit(failed ? 1 : 0);
