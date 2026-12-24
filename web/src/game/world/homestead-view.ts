import * as THREE from "three";
import { lowTier } from "../engine/lowTier";
import { surface } from "../engine/surface";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { tag } from "../engine/tag";
import { BUILD, BUILD_LIMIT, emptyHomestead, isWall, PLOT, pieceKey, pieceKinds, piecePoint, terrainSamples, WOOD_DECK_BOTTOM, WOOD_DECK_TOP, woodDeckFit, type Homestead, type Piece, type PieceKind } from "../systems/homestead";
import { groundAlongRay } from "../systems/build-site";
import { bedrollGeometry, createHomeBed } from "./bedroll";
import { candlelit, kindle } from "./candlelight";
import type { Colliders } from "./collide";
import { roomIssue } from "../systems/home-interior";
import { BED_PROMPTS, bedWords, cueSpot, FURNITURE, furnitureGeometry, indoorsAt, indoorsOf, isDay, isFurniture, MADE_ON_LOW, morningPieces, NIGHT, SLEPT_WORDS, wakeWatch, walledOff } from "./homestead-furniture";
import { clearUnder } from "./scatter-overworld";

const timber = 0x805033;
const oak = 0xc89152;
const seam = 0x875a37;
/** Honey, oak and weathered plank in turn, and where each ceiling board is butted, if it is. */
const CEILING_PLANKS = [0xcf9a5c, 0xb9834a, 0xc48e54, 0xac7a48];
const CEILING_BUTTS = [-0.52, null, 0.34, null, -0.16, 0.6, null];
const iron = 0x454d50;
const stone = 0x8f8e7d;
const radians = (p: Piece) => p.turn * Math.PI / 2;
/** The candle's flame is the last thing laid into the home bed's mesh (bedroll.ts), so day can leave it undrawn. */
const FLAME_CORNERS = new THREE.ConeGeometry(0.03, 0.11, 6).index!.count;
const CUES: Partial<Record<PieceKind, string>> = { chest: "Chest · your stores", bench: "Workbench · craft" };
const CUE_KINDS: PieceKind[] = [...FURNITURE, "bed"];
/** How many doorways cast daylight, how long after waking a plaque is shown from afar, and how near one shows otherwise. */
const DOORS_LIT = 8, CUE_SECONDS = 120, CUE_NEAR = 4.5, CUE_FAR = 14;
/** Kept in the browser, not the save: which chest or bench has had real use, so its plaque is not shown again. */
const usedKey = (who: string, p: Piece) => `vm.homecue.${who}.${p.kind}.${pieceKey(p)}`;
/** The character being played, as the app remembers the one chosen. */
const playing = () => { try { return localStorage.getItem("veyrmarch.char") ?? ""; } catch { return ""; } };

/** A warm patch on the floor inside a doorway: from the sill at z = 0 into the room, dying away. Added light, so black is none. */
function doorLightGeometry() {
  const geo = new THREE.PlaneGeometry(1, 1.7, 4, 4).rotateX(-Math.PI / 2).translate(0, 0, 0.95);
  const at = geo.attributes.position, rgb = new Float32Array(at.count * 3), warm = new THREE.Color(0xffc783);
  for (let i = 0; i < at.count; i++) {
    const deep = (at.getZ(i) - 0.1) / 1.7, across = Math.abs(at.getX(i)) * 2;
    at.setX(i, at.getX(i) * (1.05 + 0.6 * deep)); // the light opens out as it falls
    warm.clone().multiplyScalar(0.42 * (1 - deep) * (1 - across * across)).toArray(rgb, i * 3);
  }
  return geo.setAttribute("color", new THREE.BufferAttribute(rgb, 3));
}

/** The name over one's own chest or bench: a screen label, so it stays sharp, costs no draw call and lies under every panel. */
function plaque(text: string) {
  const el = document.createElement("div");
  el.className = "vm-home-cue";
  el.textContent = text;
  el.style.cssText = "position:absolute;left:0;top:0;z-index:4;pointer-events:none;white-space:nowrap;padding:5px 11px;border:1px solid #c8963f;border-radius:7px;background:rgba(30,22,18,.88);color:#eadbb4;font:600 clamp(12px,1.5vw,16px)/1.2 var(--font-display,Cinzel,Georgia,serif);letter-spacing:.02em";
  el.hidden = true;
  return el;
}

/** The night slept through: Painted Dusk over the view (violet soot, a last warmth low down), then the morning named. */
function nightAndMorning() {
  const layer = (css: string) => {
    const el = document.createElement("div");
    el.style.cssText = `position:absolute;pointer-events:none;z-index:4;opacity:0;visibility:hidden;font-family:var(--font-display,Cinzel,Georgia,serif);color:#eadbb4;text-align:center;${css}`;
    return el;
  };
  const veil = layer("inset:0;display:flex;align-items:center;justify-content:center;padding-bottom:14vh;font-size:clamp(15px,2.4vw,24px);letter-spacing:.14em;background:radial-gradient(130% 95% at 50% 82%,rgba(104,60,44,.9),rgba(44,30,58,.95) 52%,rgba(13,10,22,.98))");
  veil.className = "vm-home-night";
  veil.textContent = "Night passes";
  const card = layer("left:50%;top:38%;transform:translate(-50%,-50%);white-space:nowrap;padding:8px 26px;border-top:1px solid #c8963f;border-bottom:1px solid #c8963f;background:linear-gradient(90deg,transparent,rgba(30,22,18,.9) 18%,rgba(30,22,18,.9) 82%,transparent)");
  card.className = "vm-home-morning";
  card.innerHTML = "<div style='font-size:clamp(19px,3vw,30px);letter-spacing:.18em;color:#e2b45c'>Morning</div><div style='font-size:clamp(12px,1.5vw,16px)'>The candle is out. A new day at home</div>";
  /** Fades either way, and is out of the page's way (and the walkthroughs') once gone. */
  const show = (el: HTMLElement, on: boolean, ms: number) => {
    if (on === (el.style.opacity === "1")) return;
    el.style.transition = on ? `opacity ${ms}ms ease` : `opacity ${ms}ms ease,visibility 0s ${ms}ms`;
    el.style.visibility = on ? "visible" : "hidden";
    el.style.opacity = on ? "1" : "0";
  };
  // on its own clock, not the frames': a paused or slow picture must never be left in the dark
  let timers: ReturnType<typeof setTimeout>[] = [];
  const end = () => {
    for (const t of timers) clearTimeout(t);
    timers = [];
    show(veil, false, 0);
    show(card, false, 0);
  };
  const fall = (over: HTMLElement) => {
    end();
    over.append(veil, card);
    void veil.offsetWidth; // in the page before it starts to fade
    show(veil, true, 350);
    const at = (seconds: number, run: () => void) => timers.push(setTimeout(run, seconds * 1000));
    at(NIGHT.dark, () => show(veil, false, 1100));
    at(NIGHT.card, () => show(card, true, 400));
    at(NIGHT.over, () => show(card, false, 400));
  };
  return { veil, card, fall, end };
}

const deckY = WOOD_DECK_TOP;
const stairSteps = 8;
const stairRun = 1.6;

function model(draw: (box: (x: number, y: number, z: number, w: number, h: number, d: number, color: number, rot?: number) => void,
  cylinder: (x: number, y: number, z: number, top: number, base: number, h: number, color: number, sides?: number, tip?: number) => void) => void) {
  const parts: THREE.BufferGeometry[] = [];
  const add = (g: THREE.BufferGeometry, color: number, x: number, y: number, z: number) => {
    const rgb = new THREE.Color(color);
    const buf = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < buf.length; i += 3) rgb.toArray(buf, i);
    g.setAttribute("color", new THREE.BufferAttribute(buf, 3));
    g.translate(x, y, z);
    parts.push(g);
  };
  draw((x, y, z, w, h, d, color, rot = 0) => add(new THREE.BoxGeometry(w, h, d).rotateZ(rot), color, x, y, z),
    (x, y, z, top, base, h, color, sides = 6, tip = 0) => add(new THREE.CylinderGeometry(top, base, h, sides).rotateZ(tip), color, x, y, z));
  const merged = mergeGeometries(parts);
  parts.forEach((p) => p.dispose());
  return merged;
}

/** `bare` leaves off what is only seen from indoors. */
function builtin(kind: PieceKind, bare = false): THREE.BufferGeometry {
  if (kind === "bed") return bedrollGeometry();
  return model((box, cylinder) => {
    if (kind === "floor" || kind === "roof") {
      const roof = kind === "roof", y = roof ? PLOT.height : deckY - 0.1;
      // the roof fills its whole cell (a hair past the posts' outer faces), or the sky shows between neighbouring panels;
      // its slab is dark, and is what shows between the ceiling boards
      box(0, roof ? y - 0.07 : WOOD_DECK_BOTTOM + 0.085, 0, roof ? 2.004 : 1.98, 0.17, roof ? 2.004 : 1.98, roof ? seam : timber);
      for (let i = 0; i < 5; i++) box((i - 2) * 0.4, y + 0.045, 0, 0.38, 0.11, 1.97, roof ? [0x444d49, 0x576058][i % 2] : [oak, 0xbb8048][i % 2]);
      if (roof && !bare) {
        // Seen from indoors: planks running front to back, some butted part way, on a joist across. All of it is part of
        // the roof's one mesh, so it is lit by the same fires and costs no draw.
        CEILING_BUTTS.forEach((butt, i) => {
          const lengths = butt === null ? [[-0.99, 0.99]] : [[-0.99, butt - 0.006], [butt + 0.006, 0.99]];
          // the same pitch within a panel and across two, so neighbouring roofs read as one ceiling
          lengths.forEach(([from, to], half) => box((i - 3) * (2 / 7), y - 0.165, (from + to) / 2, 2 / 7 - 0.014, 0.02, to - from, CEILING_PLANKS[(i + half * 2) % CEILING_PLANKS.length]));
        });
        box(0, y - 0.19, 0, 2.004, 0.07, 0.12, timber);
      }
    } else if (kind === "wall" || kind === "doorway" || kind === "fence") {
      const wall = kind !== "fence";
      for (const x of [-0.915, 0.915]) box(x, wall ? 1.2 : 0.52, 0, 0.17, wall ? 2.4 : 1.04, 0.24, timber);
      if (wall) {
        box(0, 2.31, 0, 2, 0.18, 0.25, timber);
        if (kind === "wall") {
          // behind the boards, so the gaps between them read as grooves and not as slits onto the outdoors
          box(0, 1.11, 0, 1.7, 2.22, 0.04, timber);
          for (let i = 0; i < 7; i++) box(0, 0.28 + i * 0.3, 0, 1.7, 0.28, 0.12, i % 2 ? 0xb8844e : oak);
          box(0, 1.25, 0.085, 2.18, 0.14, 0.09, timber, 0.82);
        } else {
          for (const x of [-0.78, 0.78]) box(x, 1.04, 0, 0.43, 2.1, 0.2, stone);
          box(0, 2.16, 0, 1.72, 0.16, 0.22, oak);
        }
      } else for (const y of [0.36, 0.72]) box(0, y, 0, 1.98, 0.12, 0.14, oak);
    } else if (kind === "stairs") {
      for (let i = 1; i <= stairSteps; i++) {
        const y = i * (PLOT.height + 0.1) / stairSteps;
        const start = -1 + (i - 1) * stairRun / stairSteps;
        const end = i === stairSteps ? 1 : start + stairRun / stairSteps;
        const z = (start + end) / 2;
        box(0, y - 0.06, z, 1.76, 0.12, end - start, oak);
        for (const x of [-0.75, 0.75]) box(x, y / 2 - 0.06, z, 0.17, y, end - start, timber);
      }
    } else if (kind === "chest") {
      box(0, 0.35, 0, 1.12, 0.58, 0.68, oak);
      box(0, 0.7, 0, 1.19, 0.14, 0.73, timber);
      for (const x of [-0.42, 0.42]) box(x, 0.4, 0, 0.12, 0.78, 0.71, iron);
      box(0, 0.57, 0.36, 0.16, 0.18, 0.065, 0xd4a755);
    } else if (kind === "campfire") {
      for (let i = 0; i < 8; i++) cylinder(Math.cos(i * Math.PI / 4) * 0.38, 0.12, Math.sin(i * Math.PI / 4) * 0.38, 0.14, 0.17, 0.24, stone);
      box(0, 0.16, 0, 0.6, 0.1, 0.15, timber);
      box(0, 0.16, 0, 0.15, 0.1, 0.6, timber);
      cylinder(0, 0.37, 0, 0, 0.24, 0.59, 0xef701c, 5, 0.17);
      cylinder(-0.08, 0.3, 0.08, 0, 0.105, 0.39, 0xffd261, 5, -0.24);
    } else if (kind === "bench") {
      for (const x of [-0.6, 0.6]) for (const z of [-0.22, 0.22]) box(x, 0.44, z, 0.13, 0.88, 0.13, timber);
      box(0, 0.39, 0.06, 1.32, 0.1, 0.55, timber);
      box(0, 0.93, 0, 1.52, 0.15, 0.69, oak);
      box(-0.5, 1.07, 0.15, 0.38, 0.16, 0.27, iron);
      box(0.4, 1.05, -0.1, 0.33, 0.065, 0.27, 0xeee0bd);
    }
  });
}

export function createHomesteadView(col: Colliders, groundAt: (x: number, z: number) => number) {
  const root = new THREE.Group();
  root.name = "Hearthfen homestead";
  const solid = tag(surface({ vertexColors: true }), "building");
  // The ghost keeps the piece's own timber and stone under a tint, with its edges drawn, so its shape and facing read up close.
  const preview = tag(surface({ vertexColors: true, transparent: true, opacity: 0.66, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), "building");
  const outline = tag(new THREE.LineBasicMaterial({ transparent: true, opacity: 0.9, depthTest: false }), "building");
  // A single 2 m cell outline that follows the ghost, showing the snap cell.
  const grid = tag(new THREE.LineSegments(new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute([
    -1, 0.027, -1, 1, 0.027, -1, 1, 0.027, -1, 1, 0.027, 1,
    1, 0.027, 1, -1, 0.027, 1, -1, 0.027, 1, -1, 0.027, -1,
  ], 3)),
    new THREE.LineBasicMaterial({ color: 0xe2c77f, transparent: true, opacity: 0.48 })), "building", "homestead");
  grid.visible = false;
  root.add(grid);
  const geos = new Map<PieceKind, THREE.BufferGeometry>();
  function geometry(kind: PieceKind) {
    let geo = geos.get(kind);
    if (!geo) {
      geo = kindle(kind, BUILD[kind].geometry?.() ?? (isFurniture(kind) ? furnitureGeometry(kind) : builtin(kind)));
      geos.set(kind, geo);
    }
    return geo;
  }
  // Low has a triangle budget: a plot crowded with chests or benches draws them as the plain shapes, a twelfth the cost
  const plain = new Map<PieceKind, THREE.BufferGeometry>();
  function shapeOf(kind: PieceKind, count: number) {
    if (!isFurniture(kind) || !lowTier() || count <= MADE_ON_LOW) return geometry(kind);
    let geo = plain.get(kind);
    if (!geo) plain.set(kind, geo = builtin(kind));
    return geo;
  }
  // The ghost is see-through and its outline is drawn over everything: a ceiling would show through the roof boards.
  let roofShell: THREE.BufferGeometry | undefined;
  const ghostOf = (kind: PieceKind) => kind === "roof" ? roofShell ??= kindle(kind, builtin(kind, true)) : geometry(kind);
  const ghost = tag(new THREE.Mesh(geometry("floor"), preview), "building", "homestead");
  ghost.visible = false;
  root.add(ghost);
  const edges = new Map<PieceKind, THREE.BufferGeometry>();
  const lines = tag(new THREE.LineSegments(new THREE.BufferGeometry(), outline), "building", "homestead");
  lines.visible = false;
  root.add(lines);
  function edgesOf(kind: PieceKind) {
    let geo = edges.get(kind);
    if (!geo) edges.set(kind, geo = new THREE.EdgesGeometry(ghostOf(kind), 40));
    return geo;
  }
  const batches = new Map<PieceKind, { mesh: THREE.InstancedMesh; pieces: Piece[] }>();
  const matrix = new THREE.Matrix4();
  const scale = new THREE.Vector3(1, 1, 1);
  const ray = new THREE.Raycaster();
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const hit = new THREE.Vector3();
  const floorCells = new Set<string>();
  const woodDecks = new Map<Piece, ReturnType<typeof woodDeckFit>>();
  const woodTops = new Map<string, number>();
  let previewDeck: { x: number; z: number; turn: number; fit: ReturnType<typeof woodDeckFit> } | undefined;
  let surfaces: Piece[] = [];
  let active = false;
  const fitDeck = (p: Piece) => woodDeckFit(terrainSamples(p.kind, piecePoint(p), p.turn, groundAt));
  function yOf(p: Piece) {
    const at = piecePoint(p);
    const ground = groundAt(at.x, at.z);
    const cell = `${p.i}:${p.j}`;
    if (BUILD[p.kind].footprint !== "prop" || p.kind === "stairs" || !floorCells.has(cell)) return ground;
    return woodTops.get(cell) ?? ground + deckY;
  }
  const fires = candlelit(solid);
  const homeBed = createHomeBed(root, solid, yOf);

  const daylight = tag(new THREE.InstancedMesh(doorLightGeometry(), new THREE.MeshBasicMaterial({ vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false }), DOORS_LIT), "building", "homestead");
  daylight.name = "Homestead daylight";
  daylight.count = 0;
  let built = emptyHomestead(), day: boolean | undefined, doors = 0, woken = wakeWatch(), sunLamp: THREE.DirectionalLight | undefined;
  root.add(daylight);
  const night = nightAndMorning();
  let sleptAt = -Infinity, saidSlept = false;
  const signs = CUE_KINDS.map((kind) => ({ kind, el: plaque(CUES[kind] ?? ""), anchor: new THREE.Vector3(), piece: undefined as Piece | undefined, size: { w: 0, h: 0 }, at: "" }));
  let eyes: THREE.PerspectiveCamera | undefined, canvas: HTMLElement | undefined, wokeUntil = 0, woke: string[] = [], chosenAt = 0;
  // where the player stands, as the game asks each frame how high the floor is there
  let walker: { x: number; y: number; z: number } | undefined;
  let who = "";
  const eye = new THREE.Vector3(), probe = new THREE.Vector3(), used = new Map<string, boolean>();
  const isUsed = (p: Piece) => {
    const key = usedKey(who, p);
    if (!used.has(key)) { try { used.set(key, localStorage.getItem(key) === "1"); } catch { used.set(key, false); } }
    return used.get(key)!;
  };
  const markUsed = (p: Piece, on = true) => {
    used.set(usedKey(who, p), on);
    try { if (on) localStorage.setItem(usedKey(who, p), "1"); else localStorage.removeItem(usedKey(who, p)); } catch { /* shown again next time */ }
  };
  const report = () => Object.assign(document.documentElement.dataset, { homeDay: day ? "day" : "night", homeCue: signs.filter((c) => c.piece).map((c) => c.kind).join(" ") });
  const hideCues = () => { for (const c of signs) { c.piece = undefined; c.el.hidden = true; } };
  /** A night at home has been slept once by this character: the bed needs no more pointing out. */
  const sleptKey = () => `vm.homecue.${who}.slept`;
  const hasSlept = () => {
    if (!used.has(sleptKey())) { try { used.set(sleptKey(), localStorage.getItem(sleptKey()) === "1"); } catch { used.set(sleptKey(), false); } }
    return used.get(sleptKey())!;
  };
  const endNight = () => { sleptAt = -Infinity; night.end(); };
  /** The game says when a night has been slept; the dusk falls and the morning follows. */
  function sleeping(seconds: number) {
    const says = !!document.querySelector(".vm-toast")?.textContent?.includes(SLEPT_WORDS);
    // a menu takes the toast down and puts it back: one night is one night
    if (says && !saidSlept && seconds - sleptAt > NIGHT.over && canvas?.parentElement) {
      sleptAt = seconds;
      night.fall(canvas.parentElement);
      used.set(sleptKey(), true);
      try { localStorage.setItem(sleptKey(), "1"); } catch { /* shown again next time */ }
      chosenAt = 0;
    }
    saidSlept = says;
    return seconds - sleptAt < NIGHT.over;
  }
  /** Crafting at one's bench is what counts as having used it; the game's own buttons say when. */
  const crafted = (e: Event) => {
    if (!walker || !(e.target as Element).closest?.(".vm-craft-go, .vm-craft > .vm-mbtn")) return;
    for (const p of built.pieces) if (p.kind === "bench" && Math.hypot(walker.x - piecePoint(p).x, walker.z - piecePoint(p).z) < 3.5) markUsed(p);
  };
  document.addEventListener("click", crafted, true);
  /** Which chest and bench want naming. */
  function choose(seconds: number) {
    // only in play, with the game's own controls up: never over a panel, the builder or the death screen
    const inPlay = !!document.querySelector(".vm-cluster:not(.vm-nb-cluster)");
    const indoors = !!walker && indoorsAt(built, walker.x, walker.z) && walker.y < groundAt(walker.x, walker.z) + PLOT.height - 0.3;
    const far = (p: Piece) => walker ? Math.hypot(walker.x - piecePoint(p).x, walker.z - piecePoint(p).z) : Infinity;
    const offered = document.querySelector(".vm-prompt")?.textContent ?? "";
    let changed = false;
    const homePiece = homeBed.target()?.piece;
    for (const c of signs) {
      const bed = c.kind === "bed";
      const wanted = built.pieces.filter((p) => p.kind === c.kind && (bed ? !hasSlept() : !isUsed(p))).sort((a, b) => Number(b === homePiece) - Number(a === homePiece) || far(a) - far(b));
      // the morning's, seen from across the yard; or else the nearest under one's own roof, in the same room
      let piece = seconds < wokeUntil && day ? wanted.find((p) => woke.includes(usedKey(who, p)) && far(p) < CUE_FAR) : undefined;
      if (!piece && indoors) piece = wanted.find((p) => far(p) < CUE_NEAR && indoorsAt(built, piecePoint(p).x, piecePoint(p).z) && !walledOff(built, walker!, piecePoint(p)));
      // within reach the game's own prompt takes over
      if (!inPlay || (bed ? BED_PROMPTS : [BUILD[c.kind].interaction!.label]).some((words) => offered.includes(words))) piece = undefined;
      if (bed && piece) {
        const words = bedWords(piece === homePiece, !day, !roomIssue(built, piece));
        if (c.el.textContent !== words) { c.el.textContent = words; c.el.hidden = true; } // hidden, so it is measured again
      }
      if (!!piece !== !!c.piece) changed = true;
      c.piece = piece;
      if (piece) {
        const at = piecePoint(piece);
        c.anchor.set(at.x, yOf(piece) + 1.22, at.z);
      }
    }
    return changed;
  }
  /** Keep each plaque over what it names, inside the part of the view the HUD leaves clear. */
  function settle(quiet: boolean) {
    if (!eyes || !canvas?.parentElement) return;
    const taken: { x: number; y: number; w: number }[] = [];
    for (const c of signs) {
      let shown = false;
      if (c.piece && !quiet) {
        probe.copy(c.anchor).applyMatrix4(eyes.matrixWorldInverse);
        if (probe.z < 0) {
          probe.applyMatrix4(eyes.projectionMatrix);
          shown = Math.abs(probe.x) <= 1.5 && Math.abs(probe.y) <= 1.3;
        }
      }
      if (shown) {
        const view = { w: canvas.clientWidth, h: canvas.clientHeight };
        const x = (probe.x + 1) / 2 * view.w, y = (1 - probe.y) / 2 * view.h;
        if (c.el.parentElement !== canvas.parentElement) canvas.parentElement.append(c.el);
        if (c.el.hidden) { c.el.hidden = false; c.size = { w: c.el.offsetWidth, h: c.el.offsetHeight }; c.at = ""; }
        const spot = cueSpot(x, y, c.size, view, taken);
        taken.push({ ...spot, w: c.size.w });
        const at = `translate(${Math.round(spot.x - c.size.w / 2)}px,${Math.round(spot.y - c.size.h / 2)}px)`;
        if (at !== c.at) c.el.style.transform = c.at = at;
      } else c.el.hidden = true;
    }
  }
  /** A chest with anything in it has been used, however it is emptied later; one taken down is forgotten. */
  const rememberUse = (before: Homestead, plot: Homestead) => {
    for (const p of before.pieces) if (isFurniture(p.kind) && !plot.pieces.some((q) => q.kind === p.kind && pieceKey(q) === pieceKey(p))) markUsed(p, false);
    for (const p of plot.pieces) if (p.kind === "chest" && plot.chests[pieceKey(p)]?.length) markUsed(p);
  };
  /** By day the candle is out: no flame, and no light on the walls. */
  function candle() {
    homeBed.target()?.mesh.geometry.setDrawRange(0, day ? homeBed.target()!.mesh.geometry.index!.count - FLAME_CORNERS : Infinity);
    fires.refresh(day ? { ...built, bed: null } : built, yOf);
    daylight.count = day ? doors : 0;
  }
  // what the page is showing, for the walkthroughs
  /** Each frame, as the scene's places are updated and before anything is drawn, so the candle is never a frame behind. */
  function morning() {
    let scene: THREE.Object3D = daylight;
    for (; scene.parent; scene = scene.parent) if (!scene.visible) return hideCues(), endNight(); // away in another zone, or at the title
    if (sunLamp?.parent !== scene) sunLamp = scene.children.find((o): o is THREE.DirectionalLight => (o as THREE.DirectionalLight).isDirectionalLight);
    if (!sunLamp) return;
    const sun = eye.subVectors(sunLamp.position, sunLamp.target.position).normalize();
    const bed = homeBed.target()?.piece, seconds = performance.now() / 1000;
    const slept = woken(sun, seconds), now = isDay(sun.y), turned = now !== day;
    day = now;
    if (turned) candle();
    if (slept && bed) {
      woke = morningPieces(built, piecePoint(bed)).map((p) => usedKey(who, p));
      wokeUntil = seconds + CUE_SECONDS;
    }
    // chosen a few times a second, placed every frame
    let changed = turned;
    if (turned || seconds - chosenAt > 0.15) {
      chosenAt = seconds;
      changed = choose(seconds) || turned;
    }
    settle(sleeping(seconds)); // no plaques through the night or over the morning's name
    if (changed) report();
  }
  const place = daylight.updateMatrixWorld.bind(daylight);
  daylight.updateMatrixWorld = (force?: boolean) => {
    place(force);
    morning();
  };
  // the land it is built on catches the firelight too, from the moment it stands there
  const land = () => {
    const mats = new Set<THREE.Material>();
    root.parent!.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && (m.name === "terrain" || m.geometry.userData.grassBlades)) mats.add(m.material as THREE.Material);
    });
    for (const m of mats) fires.light(m);
    root.removeEventListener("added", land);
  };
  root.addEventListener("added", land);
  return {
    root,
    refresh(plot: Homestead, enabled: boolean) {
      active = enabled;
      root.visible = enabled;
      col.drop("homestead");
      // after the drop: only the world's own solids keep their cell planted, not the walls just taken down
      clearUnder(enabled ? plot.pieces : [], groundAt, (x, z) => col.occupiesCell(x, z));
      for (const batch of batches.values()) { batch.mesh.count = 0; batch.pieces = []; }
      floorCells.clear();
      woodDecks.clear();
      woodTops.clear();
      previewDeck = undefined;
      surfaces = enabled ? plot.pieces.filter((p) => BUILD[p.kind].footprint === "floor" || p.kind === "roof" || p.kind === "stairs") : [];
      for (const p of surfaces) {
        if (BUILD[p.kind].footprint !== "floor") continue;
        const cell = `${p.i}:${p.j}`;
        floorCells.add(cell);
        if (p.kind === "floor") {
          const deck = fitDeck(p);
          woodDecks.set(p, deck);
          woodTops.set(cell, deck.top);
        }
      }
      if (!enabled) {
        // another zone, the title or another character: nothing of this house's morning carries over
        built = emptyHomestead();
        doors = daylight.count = 0;
        day = undefined;
        woken = wakeWatch();
        wokeUntil = 0;
        walker = undefined;
        hideCues();
        endNight();
        saidSlept = false;
        report();
        fires.refresh(built, yOf); // or the ground would stay lit by what is no longer there
        return;
      }
      const scoped = col.scoped("homestead");
      for (const kind of pieceKinds()) {
        const pieces = plot.pieces.filter((p) => p.kind === kind);
        if (!pieces.length) continue;
        let batch = batches.get(kind);
        if (!batch) {
          const mesh = tag(new THREE.InstancedMesh(geometry(kind), solid, BUILD_LIMIT), "building", "homestead");
          mesh.name = "Homestead " + kind;
          mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
          // whose eyes, and on which canvas, the plaques are for
          mesh.onBeforeRender = (renderer, _scene, camera) => { eyes = camera as THREE.PerspectiveCamera; canvas = renderer.domElement; };
          batch = { mesh, pieces };
          batches.set(kind, batch);
          root.add(mesh);
        }
        batch.pieces = pieces;
        batch.mesh.count = pieces.length;
        batch.mesh.geometry = shapeOf(kind, pieces.length);
        for (const [index, p] of pieces.entries()) {
          const at = piecePoint(p);
          const yaw = radians(p);
          const deck = woodDecks.get(p);
          matrix.makeRotationY(yaw).scale(scale.set(1, deck?.scale ?? 1, 1)).setPosition(at.x, deck?.origin ?? yOf(p), at.z);
          batch.mesh.setMatrixAt(index, matrix);
          // colliders compare against the mover's world height, so the eaves are measured from the ground the wall stands on;
          // the same 0.3 m allowance as walkHeight lets somebody on a neighbouring roof cross where the ground slopes
          const top = isWall(p.kind) ? groundAt(at.x, at.z) + PLOT.height - 0.3 : undefined;
          for (const [dx, dz, w, d] of BUILD[p.kind].collision ?? []) scoped.box(at.x + dx * Math.cos(yaw) + dz * Math.sin(yaw), at.z - dx * Math.sin(yaw) + dz * Math.cos(yaw), w, d, yaw, undefined, undefined, top);
        }
        batch.mesh.instanceMatrix.needsUpdate = true;
        batch.mesh.computeBoundingSphere();
      }
      homeBed.refresh(plot);
      who = playing();
      rememberUse(built, plot);
      built = plot;
      chosenAt = 0;
      doors = 0;
      for (const door of plot.pieces) {
        const inside = indoorsOf(plot, door);
        if (!inside || doors === DOORS_LIT) continue;
        const at = piecePoint(door), cell = `${inside.i}:${inside.j}`;
        matrix.makeRotationY(radians(door) + (inside.side < 0 ? Math.PI : 0)).setPosition(at.x, (woodTops.get(cell) ?? groundAt(at.x, at.z) + deckY) + 0.012, at.z);
        daylight.setMatrixAt(doors++, matrix);
      }
      daylight.instanceMatrix.needsUpdate = true;
      candle();
    },
    /** What the player is pointing at. `atEye` stops the sight line at pieces already standing, so a chest goes in front of a wall and not behind it. */
    aim(camera: THREE.Camera, ndc: THREE.Vector2, remove: boolean, atEye = false, edge = false) {
      ray.setFromCamera(ndc, camera);
      let wall: THREE.Vector3 | undefined;
      let wallAt = Infinity;
      // a wall is aimed past the furniture in front of it; everything else stops at whatever stands in the way
      const stops = (kind: PieceKind) => remove || BUILD[kind].footprint === "edge" || (BUILD[kind].footprint !== "floor" && !edge);
      if (remove || atEye) {
        // the home bed's candle and stand lie outside its own frame, so they can be aimed at for salvage too
        const made = remove ? homeBed.target() : null;
        const standing = [...batches].filter(([kind, b]) => b.mesh.count && stops(kind)).map(([, b]) => b.mesh);
        const results = ray.intersectObjects(made ? [...standing, made.mesh] : standing, false);
        const first = results[0];
        if (made && first?.object === made.mesh) return { point: first.point, piece: made.piece };
        const batch = first && [...batches.values()].find((b) => b.mesh === first.object);
        if (remove && batch && first.instanceId !== undefined) return { point: first.point, piece: batch.pieces[first.instanceId] };
        if (!remove && first) { wallAt = first.distance; wall = first.point.addScaledVector(ray.ray.direction, -0.12); }
      }
      const { origin, direction } = ray.ray;
      const land = groundAlongRay(origin, direction, 40, groundAt);
      if (wall && (!land || origin.distanceTo(hit.set(land.x, land.y, land.z)) > wallAt)) return { point: wall, piece: undefined };
      if (land) return { point: hit.set(land.x, land.y, land.z), piece: undefined };
      const point = atEye ? null : ray.ray.intersectPlane(plane, hit);
      return point ? { point, piece: undefined } : null;
    },
    preview(p: Piece | null, ok: boolean, removing = false) {
      homeBed.uncover(removing ? p : null);
      grid.visible = !!p;
      ghost.visible = lines.visible = !!p;
      if (!p) return;
      const { x, z } = piecePoint(p);
      let deck = woodDecks.get(p);
      if (p.kind === "floor" && !deck) {
        if (!previewDeck || previewDeck.x !== x || previewDeck.z !== z || previewDeck.turn !== p.turn)
          previewDeck = { x, z, turn: p.turn, fit: fitDeck(p) };
        deck = previewDeck.fit;
      }
      const y = deck?.origin ?? yOf(p);
      grid.position.set(x, (deck?.top ?? y) + 0.005, z);
      ghost.geometry = ghostOf(p.kind);
      ghost.position.set(x, y + 0.022, z);
      ghost.scale.y = deck?.scale ?? 1;
      ghost.rotation.y = radians(p);
      const tint = ok ? removing ? 0xffba54 : 0x70ed9a : 0xff5c54;
      preview.color.setHex(tint);
      preview.emissive.setHex(tint).multiplyScalar(0.32);
      outline.color.setHex(tint);
      grid.material.color.setHex(tint);
      lines.geometry = edgesOf(p.kind);
      lines.position.copy(ghost.position);
      lines.rotation.y = ghost.rotation.y;
      // looking at what was just built: outline it, and leave the piece itself in view
      if (!removing && batches.get(p.kind)?.pieces.some((q) => pieceKey(q) === pieceKey(p))) ghost.visible = false;
    },
    walkHeight(x: number, z: number, previous: number, base: number) {
      if (!active) return base;
      walker = { x, y: previous, z };
      let y = base;
      for (const p of surfaces) {
        const at = piecePoint(p);
        const dx = x - at.x;
        const dz = z - at.z;
        if (Math.max(Math.abs(dx), Math.abs(dz)) > 1.01) continue;
        const deck = woodDecks.get(p);
        if (deck) { y = Math.max(y, deck.top); continue; }
        const ground = groundAt(at.x, at.z);
        if (BUILD[p.kind].footprint === "floor") y = Math.max(y, ground + deckY);
        else if (p.kind === "roof" && previous >= ground + PLOT.height - 0.3) y = Math.max(y, ground + PLOT.height + 0.1);
        else if (p.kind === "stairs") {
          const localZ = dx * Math.sin(radians(p)) + dz * Math.cos(radians(p));
          const step = THREE.MathUtils.clamp(Math.ceil((localZ + 1) * stairSteps / stairRun), 1, stairSteps) * (PLOT.height + 0.1) / stairSteps;
          if (ground + step <= previous + 0.42) y = Math.max(y, ground + step);
        }
      }
      return y;
    },
    dispose() {
      col.drop("homestead");
      root.removeFromParent();
      grid.geometry.dispose();
      grid.material.dispose();
      for (const batch of batches.values()) batch.mesh.dispose();
      for (const geo of [...geos.values(), ...plain.values()]) geo.dispose();
      roofShell?.dispose();
      document.removeEventListener("click", crafted, true);
      for (const { el } of signs) el.remove();
      night.end();
      night.veil.remove();
      night.card.remove();
      daylight.geometry.dispose();
      (daylight.material as THREE.Material).dispose();
      daylight.dispose();
      delete document.documentElement.dataset.homeDay;
      delete document.documentElement.dataset.homeCue;
      homeBed.dispose();
      fires.dispose();
      solid.dispose();
      preview.dispose();
      outline.dispose();
      for (const geo of edges.values()) geo.dispose();
    },
  };
}
