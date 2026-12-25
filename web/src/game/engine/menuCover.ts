import type { Mode } from "../Game";

/**
 * True while an opaque menu covers the whole canvas, so drawing the world would be work nobody sees. Every screen in
 * "title" mode lies over the key art (App.tsx: the main menu's backdrop, or `.vm-keyart.back` behind the others).
 * On a device that draws slowly that unseen village held the menu under one frame a second. The character screens
 * ("select", "create") show the hero in the scene and are drawn.
 */
export const worldHidden = (mode: Mode) => mode === "title";
