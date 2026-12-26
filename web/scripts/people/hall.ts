/**
 * The hall where people are chosen, drawn on its own with the renderer set up as the game does it.
 * Served by the dev server at /scripts/people/hall.html and driven by scripts/people/hall.mjs. Not part of the build.
 */
import * as THREE from "three";
import { CAST, type PersonId } from "../../src/game/cast";
import { PLAY_ITEMS as ITEMS } from "../../src/game/data/items";
import { Hall } from "../../src/game/engine/hall";

type Tier = "low" | "medium" | "high";
type Shot = { who: PersonId; worn?: string[]; zoom?: number; free?: [number, number, number, number]; turn?: number; w?: number; h?: number; settle?: number; look?: object };

const canvas = document.getElementById("c") as HTMLCanvasElement;
let hall: Hall | null = null, renderer: THREE.WebGLRenderer | null = null, tier: Tier = "high";

function open(t: Tier) {
  tier = t;
  renderer = new THREE.WebGLRenderer({ canvas, antialias: t !== "low", preserveDrawingBuffer: true });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = t !== "low";
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  hall = new Hall(renderer, () => tier);
}

/** One picture: the hall is let settle without drawing, then drawn once. */
async function shot(s: Shot) {
  const { w = 1440, h = 900 } = s, inside = hall as unknown as { front: { skin: unknown; full: boolean }; people: { skin: unknown; full: boolean }[]; visitor: unknown };
  if (s.worn) hall!.guest({ ...CAST[s.who], ...s.look } as never, s.worn.map((id) => ITEMS[id]).filter(Boolean));
  else hall!.cast({ ...CAST[s.who], ...s.look } as never);
  hall!.view(s.zoom ?? 0, s.free ?? [0, 0, 1, 1]);
  if (s.turn) hall!.turn(s.turn);
  const until = performance.now() + 90000, ready = () => inside.front.skin && inside.front.full && (s.worn || inside.people.every((p) => p.skin && (p.full || tier === "low")));
  while (!ready() && performance.now() < until) await new Promise((r) => setTimeout(r, 60));
  await new Promise((r) => setTimeout(r, s.worn ? 900 : 50));
  renderer!.setPixelRatio(1);
  renderer!.setSize(w, h);
  const render = renderer!.render;
  renderer!.render = () => {};
  for (let i = 0; i < (s.settle ?? 3.2) * 20; i++) hall!.draw(0.05, w, h);
  renderer!.render = render;
  const t0 = performance.now();
  hall!.draw(0.016, w, h);
  const { calls, triangles } = renderer!.info.render, { geometries, textures } = renderer!.info.memory;
  return { calls, triangles, geometries, textures, ms: Math.round(performance.now() - t0) };
}

(window as unknown as { hall: unknown }).hall = { open, shot, close: () => { hall!.dispose(); return renderer!.info.memory; }, inside: () => hall, THREE };
document.title = "ready";
