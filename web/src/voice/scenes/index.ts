/** VOICE-02: every conversation there is to overhear. A new place is one new file, listed here. */
import type { Scene } from "../banter.ts";
import { HEARTHFEN_SCENES } from "./hearthfen.ts";

export const SCENES: readonly Scene[] = [...HEARTHFEN_SCENES];
