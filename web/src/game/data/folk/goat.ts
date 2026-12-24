/**
 * VOICE-03: Harl's goat, as far as everybody else comes into it. Agnes is not lost: she has moved out, and is living at
 * Mabry's. All of Hearthfen knows, and nobody has had the heart to tell him. The story itself is in harl.ts and
 * mabry.ts; each of the others tells you one thing, and it is always about themselves.
 *
 * Kept in the character's journal: `goat_on` (you said you would look), `goat_<who>` (what they told you), `goat_found`
 * (Mabry has owned up), then `goat_done` with `goat_truth`, `goat_lie` or `goat_share`, which the village lives with from
 * the next morning on (`after:goat_truth` and so on).
 */
import type { Cond } from "../../systems/dialogue/dialogue.ts";

const WITNESSES = ["mara", "penn", "bramble", "sera", "corrin", "edda", "tanic", "wren", "bryn"] as const;
type Witness = (typeof WITNESSES)[number];

/** You are looking for her, and this one has not told you what they know. */
export const askAbout = (who: Witness): Cond => ({ said: "goat_on", notSaid: `goat_${who}`, all: [{ notSaid: "goat_done" }] });

/** Nothing about her to ask this one, so there is room for something else: four replies are as many as a phone shows. */
export const otherwise = (who: Witness): Cond => ({ any: [{ notSaid: "goat_on" }, { said: `goat_${who}` }, { said: "goat_done" }] });

/** Somebody has told you enough to put to Mabry. */
export const evidence: Cond = { any: WITNESSES.map((who) => ({ said: `goat_${who}` })) };
