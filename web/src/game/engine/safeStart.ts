/**
 * Xbox Safe Startup. A console must reach a menu that answers the controller and a world that opens, whatever draws it:
 * the first start begins on Low (the shell asks for High on a Series X, whose shaders are then compiled once and thrown
 * away when the automatic step-down fires), fewer pixels are drawn, and a slow scene is drawn less often behind the
 * menus so that the page is free to read the controller. A preset picked in the menu afterwards is kept.
 */
import { storedChanges, storedQuality, storeQuality, type Quality } from "./gfx.ts";

export const SAFE_KEY = "veyrmarch.safestart";
/** the most pixels a console draws on Low, and when the processor is doing the drawing */
export const SAFE_PIXELS = 1280 * 720;
export const SOFT_PIXELS = 640 * 360;

/** Renderers that draw on the processor; on Windows "Basic Render" is WARP. */
export const softwareGpu = (name: string) => /swiftshader|llvmpipe|softpipe|basic render|\bwarp\b|software/i.test(name);

type Store = Parameters<typeof storedQuality>[0] & Parameters<typeof storeQuality>[0];

/** Once per console, before the renderer is made: puts a stored preset above Low back to Low. True when it did. */
export function safeStart(s: Store): boolean {
  if (s.getItem(SAFE_KEY) !== null) return false;
  s.setItem(SAFE_KEY, "1");
  const was = storedQuality(s);
  if (was === "low") return false;
  storeQuality(s, "low", was ? storedChanges(s) : {});
  return true;
}

export const safePixels = (preset: Quality, soft: boolean, ceiling: number) =>
  Math.min(ceiling, soft ? SOFT_PIXELS : preset === "low" ? SAFE_PIXELS : ceiling);

/**
 * Whether the scene behind a menu is due to be drawn again. `cost` is how long the frame after the last drawing took,
 * in ms: under 50 it is drawn every frame; over that the page gets at least three times as long to itself, to 2 s.
 */
export const menuDrawDue = (since: number, cost: number) => cost < 50 || since >= Math.min(2000, cost * 4);
