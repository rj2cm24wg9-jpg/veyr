/**
 * VOICE-03: everybody with words of their own, one file each. To give a person a voice, a temper and something to talk
 * about: add a file here, list it below, and follow tools/voice/README.md to have it spoken.
 */
import type { Folk } from "../../systems/dialogue/folk.ts";
import { tanic } from "./tanic.ts";
import { mara } from "./mara.ts";
import { penn } from "./penn.ts";
import { bramble } from "./bramble.ts";
import { sera } from "./sera.ts";
import { corrin } from "./corrin.ts";
import { harl } from "./harl.ts";
import { edda } from "./edda.ts";
import { mabry } from "./mabry.ts";
import { wren } from "./wren.ts";
import { bryn } from "./bryn.ts";

const all: Folk[] = [tanic, mara, penn, bramble, sera, corrin, harl, edda, mabry, wren, bryn];

export const FOLK: Readonly<Record<string, Folk>> = Object.fromEntries(all.map((f) => [f.id, f]));
