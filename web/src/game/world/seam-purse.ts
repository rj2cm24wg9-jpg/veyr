/**
 * What a weighed haul comes to: crowns at the smith's outside, and with them the pick that opens the next hall. The realm
 * pays, and only over a counter; this follows the coin and says so. From the scales the way is to the smith, where each sale
 * is shown with what is in the purse and what is wanting; and from the day a better pick is had, by buying or otherwise, the
 * boards of the mine point to the hall it opens, until its best ore is broken there.
 *
 * The purse and the counter are read where the player reads them, off the screen: nothing is asked of the realm, and what is
 * not in sight is not spoken of. The note is each character's own, kept on the device, and costs nothing if lost.
 */
import { PLAY_ITEMS } from "../data/items.ts";
import { ORES, SEAMS } from "../data/mining.ts";
import { an, board as slate, BUYER, crown, halls, HALTS, listed, near, pickIn, topOres, type Cue, type Haul } from "./seam-halts.ts";
import { sinceBreak, whose } from "./seam-memory.ts";

/** Crowns yet to be had for ore that was weighed, the best pick they are known to own and the best seen in their hand, and the
 *  hall a new one opens, since when, and whether that has been told. */
export type Trade = { due: number; own: number; best: number; open?: { stop: number; pick: string; at: number; told?: boolean } };

const count = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);
export function tradeNote(who = whose()): Trade {
  try {
    const s = JSON.parse(localStorage.getItem(`veyrmarch.trade.${who}`) ?? "null") as Partial<Trade> | null, o = s?.open;
    const open = o && HALTS[o.stop] && typeof o.pick === "string" && Number.isFinite(o.at) ? { open: { stop: o.stop, pick: o.pick, at: o.at, told: !!o.told } } : {};
    return { due: count(s?.due), own: count(s?.own), best: count(s?.best), ...open };
  } catch { return { due: 0, own: 0, best: 0 }; }
}
const keep = (t: Trade, who = whose()) => { try { localStorage.setItem(`veyrmarch.trade.${who}`, JSON.stringify(t)); } catch { /* storage unavailable */ } };

const text = (what: string) => (typeof document === "undefined" ? null : document.querySelector(what)?.textContent?.trim() ?? null);
/** The crowns in the purse, or null with none in sight. */
export function purse(): number | null {
  const n = parseInt((text(".vm-crowns") ?? "").replace(/\D/g, ""), 10);
  return Number.isFinite(n) ? n : null;
}

/** The pick to save for: the smith's, for whoever has none as good. */
export type Goal = { id: string; name: string; price: number; tier: number };
export function goalOf(own: number): Goal | null {
  const { name, value, tier } = PLAY_ITEMS[BUYER.pick];
  return own < tier ? { id: BUYER.pick, name, price: value, tier } : null;
}
/** The haul is on the scales: what it adds, with any from before that is still to be sold, and to what. */
export function reckoned(crowns: number, before: number, own: number, have: number | null): string {
  if (!crowns || have === null) return "";
  const goal = goalOf(own), sum = have + before + crowns;
  return ` With your ${have}${before ? ` and ${before} from before` : ""} that makes ${sum}${goal ? `${sum >= goal.price ? ", enough" : ` of the ${goal.price}`} for ${an(goal.name)}` : ""}.`;
}
/** Weighed: it is owed to them from now on. Gives what to say of it. */
export function weighed(haul: Haul, main?: string): string {
  const t = tradeNote();
  // whoever broke those seams had a pick that could
  const own = Math.max(t.own, pickIn(main), ...haul.ores.map(([o]) => ORES[o].tier));
  if (haul.crowns) keep({ ...t, own, due: t.due + haul.crowns });
  return reckoned(haul.crowns, t.due, own, purse());
}

/** What is on the screen now, with the best pick they own where the smith's own list tells it, by what it has beside the pick. */
export type Sight = { purse: number; shop: string | null; own: number | null };
/** The slip on the counter: what was just paid, what they have, and what that is toward. */
export type Slip = { lead: string; line: string; fill?: number; done?: boolean };
/** What was seen last, whether this visit is part of an errand, whether anything was sold on it, and the slip shown. */
export type Eye = { purse: number; shop: string | null; own: number | null; on: boolean; paid: boolean; slip: Slip | null };
export const BLINK: Eye = { purse: 0, shop: null, own: null, on: false, paid: false, slip: null };

/** The best pick owned, from the line beside the smith's: "Lets you mine Iron Ore, Silver" or "Opens the same rock as your Iron Pick". */
export function ownedBy(line: string): number {
  const name = /than your (.+)$|as your (.+)$/.exec(line)?.slice(1).find(Boolean);
  return Object.values(PLAY_ITEMS).find((d) => d.name === name && d.moveset.includes("pick"))?.tier ?? 0;
}
function slipOf(lead: string, have: number, goal: Goal | null): Slip {
  if (!goal) return { lead, line: `You have ${have}` };
  const more = goal.price - have;
  return { lead, line: `You have ${have}. ${more > 0 ? `${more} more for ${an(goal.name)}` : `Enough for ${an(goal.name)}`}`, fill: Math.min(1, have / goal.price) };
}
/** One look at the counter: what has changed since the last, noted and told. */
export function look(t: Trade, eye: Eye, now: Sight, at = Date.now()): { t: Trade; eye: Eye; say?: string } {
  const have = now.purse, pick = PLAY_ITEMS[BUYER.pick];
  let say: string | undefined;
  if (now.shop !== eye.shop) {
    const goal = eye.own === null ? null : goalOf(eye.own);
    // they have sold what they meant to
    if (eye.shop && t.due && (eye.paid || eye.shop === BUYER.name)) t = { ...t, due: 0 };
    if (eye.slip?.done && t.open) say = `Your ${t.open.pick} opens the ${HALTS[t.open.stop].name}: ${listed(topOres(t.open.stop))}. Put it in your hand.`;
    else if (eye.on && eye.paid && goal && eye.purse < goal.price) say = `${crown(goal.price - eye.purse)} more for ${an(goal.name)}. Back to the seams.`;
    // whoever has not been down the mine has no errand here
    const goes = now.shop === BUYER.name && t.best > 0 && now.own !== null && now.own < pick.tier;
    eye = { ...BLINK, shop: now.shop, purse: have, own: now.own, on: !!now.shop && (t.due > 0 || goes) };
    if (eye.on && t.due) eye.slip = slipOf(`Your haul: ${crown(t.due)}`, have, eye.own === null ? null : goalOf(eye.own));
  }
  if (!now.shop) return { t, eye, say };
  const was = eye, own = now.own ?? eye.own, goal = own === null ? null : goalOf(own);
  if (own !== null && own !== t.own) t = { ...t, own };
  eye = { ...eye, purse: have, own };
  if (was.own !== null && was.own < pick.tier && own! >= pick.tier) {
    // it was not theirs, and now it is
    const stop = halls(t.best, pick.tier);
    t = { ...t, best: Math.max(t.best, pick.tier), ...(stop !== null && { open: { stop, pick: pick.name, at } }) };
    if (was.on) eye.slip = { lead: `${an(pick.name, true)}!`, line: stop === null ? "Yours again" : `Opens the ${HALTS[stop].name}: ${listed(topOres(stop))}`, fill: 1, done: true };
  } else if (have > was.purse) {
    eye.paid = true;
    if (t.due) t = { ...t, due: Math.max(0, t.due - (have - was.purse)) };
    if (was.on) eye.slip = slipOf(`+${crown(have - was.purse)}`, have, goal);
  } else if (have < was.purse && was.slip && !was.slip.done) eye.slip = slipOf(`-${crown(was.purse - have)}`, have, goal);
  return { t, eye, say };
}

let paper: HTMLElement | null = null;
/** Lays the slip along the foot of the counter: no word in the message box is seen while a counter is open. */
function lay(slip: Slip | null) {
  const counter = document.querySelector(".vm-shopname")?.closest(".vm-panel");
  if (!slip || !counter) { paper?.remove(); paper = null; return; }
  paper ??= Object.assign(document.createElement("div"), { className: "vm-payout" });
  paper.setAttribute("role", "status");
  paper.style.cssText = "flex:none;box-sizing:border-box;padding:8px 12px 10px;border-radius:8px;border:1px solid #a8843f;background:linear-gradient(180deg,#3d2a1a,#21160f);color:#f2e4c4;font-size:16px;line-height:1.25";
  const [row, lead, line] = ["div", "b", "span"].map((k) => document.createElement(k));
  row.style.cssText = "display:flex;flex-wrap:wrap;align-items:baseline;gap:2px 12px";
  lead.style.cssText = "font-size:21px;color:#f0c94a"; lead.textContent = slip.lead; line.textContent = slip.line;
  row.append(lead, line);
  paper.replaceChildren(row);
  if (slip.fill !== undefined) {
    const bar = document.createElement("div"), full = document.createElement("i");
    bar.setAttribute("aria-hidden", "true");
    bar.style.cssText = "margin-top:6px;height:9px;border:1px solid #a8843f;background:#120c09";
    full.style.cssText = `display:block;height:100%;width:${slip.fill * 100}%;background:${slip.fill < 1 ? "#c8902f" : "#6fae7c"}`;
    bar.append(full); paper.append(bar);
  }
  counter.append(paper);
}

/** The line beside the smith's pick, if that is on show. */
function beside(): number | null {
  const { name } = PLAY_ITEMS[BUYER.pick];
  for (const b of document.querySelectorAll(".vm-craft-text > b")) if (b.textContent === name) {
    const line = b.parentElement!.querySelector(".vm-gear-compare")?.textContent;
    return line ? ownedBy(line.trim()) : null;
  }
  return null;
}
/** Where words go, and the game they are for: the mine lends it, and it is not used on another. */
const running = () => (globalThis as { __veyr?: unknown }).__veyr;
let voice: { say: (text: string) => void; game: unknown } | null = null;
let eye = BLINK;
// the counters are out in the world, and may be come to long after the mine, or with it never entered since the game was opened
if (typeof document !== "undefined") {
  const open = document.getElementsByClassName("vm-shopname");
  setInterval(() => {
    if (!open.length && !eye.shop) return;
    const have = purse() ?? eye.purse, t = tradeNote(), shop = open[0]?.textContent?.trim() || null;
    const next = look(t, eye, { purse: have, shop, own: shop === BUYER.name ? beside() : null });
    if (next.eye.slip !== eye.slip) lay(next.eye.slip);
    eye = next.eye;
    if (next.t !== t) keep(next.t);
    if (next.say && voice && voice.game === running()) voice.say(next.say);
  }, 200);
}

/** In the mine, now and then: what the boards should point to, and the word that goes with it. */
export function errand(main: string | undefined, have = purse(), at = Date.now(), ago = sinceBreak): { cue: Cue | null; say?: string } {
  const was = tradeNote(), tier = pickIn(main);
  let t = was, say: string | undefined;
  if (tier > t.own) t = { ...t, own: tier };
  if (tier > t.best) {
    // the first pick ever seen here is no news
    const stop = t.best ? halls(t.best, tier) : null;
    t = { ...t, best: tier, ...(stop !== null && { open: { stop, pick: PLAY_ITEMS[main!].name, at } }) };
  }
  if (t.open) {
    const { stop, pick, told } = t.open, hall = HALTS[stop], since = (at - t.open.at) / 1000;
    if (SEAMS.some((s) => s.zone === "mine" && near(s.z) === stop && ORES[s.ore].tier === hall.tier && (ago(s.id) ?? Infinity) <= since)) {
      say = `Your ${pick} has opened the ${hall.name}.`;
      t = { ...t, open: undefined };
    } else if (!told) {
      say = `Your ${pick} opens the ${hall.name}: ${listed(topOres(stop))}. ${tier >= hall.tier ? "Follow the lanterns." : "Put it in your hand."}`;
      t = { ...t, open: { ...t.open, told: true } };
    }
  }
  if (t !== was) keep(t);
  const goal = goalOf(t.own);
  const cue: Cue | null = t.open ? { at: t.open.stop, strip: HALTS[t.open.stop].name, here: "Your pick opens this" }
    : t.due ? { at: -1, strip: "", here: `To ${BUYER.name}`, sum: { due: t.due, have, ...(goal && { goal }) } } : null;
  return { cue, say };
}

/** Asked every frame by the mine; looks once a second. */
export function errands(say: (text: string) => void) {
  let wait = 0, who: string | null = null, shown = "null";
  return (dt: number, main?: string) => {
    if (who !== whose()) { who = whose(); wait = 0; slate.cue = null; shown = "null"; }
    if ((wait -= dt) > 0) return;
    wait = 1;
    voice = { say, game: running() };
    const e = errand(main), key = JSON.stringify(e.cue);
    if (key !== shown) { shown = key; slate.cue = e.cue; }
    if (e.say) say(e.say);
  };
}
