/**
 * What a weighed haul comes to: crowns at the smith's outside, and with them the pick that opens the next hall. The realm
 * pays, and only over a counter; this follows the coin and says so. From the scales the way is to the smith, where each sale
 * is shown with what is in the purse and what is wanting; and from the day a better pick is had, by buying or otherwise, the
 * boards of the mine point to the hall it opens, until its best ore is broken there; and that is the first ore to be weighed
 * toward the pick after. The smith's own is followed by the Fangbreaker, which is not sold: he has the steel for it, and the
 * anvil. The last is the Grave King's, and a long way off; until then there is the black iron, which is worth more on that anvil
 * than on the counter.
 *
 * The purse and the counter are read where the player reads them, off the screen: nothing is asked of the realm, and what is
 * not in sight is not spoken of. The note is each character's own, kept on the device, and costs nothing if lost.
 */
import { PLAY_ITEMS, RECIPES } from "../data/items.ts";
import { ORES, SEAMS } from "../data/mining.ts";
import { an, BUYER, board as slate, crown, halls, HALTS, listed, near, pickIn, topOres, unweighed, weigh, WEIGH, type Aim, type Cue, type Haul } from "./seam-halts.ts";
import { sinceBreak, whose } from "./seam-memory.ts";

/** Crowns yet to be had for ore that was weighed, the best pick they are known to own and the best seen in their hand, the hall
 *  a new one opens, since when, and whether that has been told, when its first ore was broken, until that is weighed, and what
 *  they were last seen to have for the Fangbreaker, and for the black iron sword: with how much of that iron was then still to
 *  be weighed, and whether they have such a blade; and how far along the road to the last pick they were last seen to be. */
export type Trade = { due: number; own: number; best: number; open?: { stop: number; pick: string; at: number; told?: boolean }; first?: number; steel?: number; fang?: boolean; black?: number; pre?: number; hide?: boolean; blade?: boolean; road?: number };

const count = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);
export function tradeNote(who = whose()): Trade {
  try {
    const s = JSON.parse(localStorage.getItem(`veyrmarch.trade.${who}`) ?? "null") as Partial<Trade> | null, o = s?.open;
    const open = o && HALTS[o.stop] && typeof o.pick === "string" && Number.isFinite(o.at) ? { open: { stop: o.stop, pick: o.pick, at: o.at, told: !!o.told } } : {};
    return { due: count(s?.due), own: count(s?.own), best: count(s?.best), ...open, ...(count(s?.first) && { first: s!.first }), ...(count(s?.steel) && { steel: count(s?.steel) }), ...(s?.fang === true && { fang: true }),
      ...(count(s?.black) && { black: count(s?.black) }), ...(count(s?.pre) && { pre: count(s?.pre) }), ...(typeof s?.hide === "boolean" && { hide: s.hide }), ...(s?.blade === true && { blade: true }), ...(count(s?.road) && { road: count(s?.road) }) };
  } catch { return { due: 0, own: 0, best: 0 }; }
}
const keep = (t: Trade, who = whose()) => { try { localStorage.setItem(`veyrmarch.trade.${who}`, JSON.stringify(t)); } catch { /* storage unavailable */ } };

const text = (what: string) => (typeof document === "undefined" ? null : document.querySelector(what)?.textContent?.trim() ?? null);
/** The crowns in the purse, or null with none in sight. */
export function purse(): number | null {
  const n = parseInt((text(".vm-crowns") ?? "").replace(/\D/g, ""), 10);
  return Number.isFinite(n) ? n : null;
}

const FANG = RECIPES.find((r) => r.out === "wpn_fangbreaker")!;
const STEEL = FANG.inputs.find((i) => i.id === "mat_steel")!.n;
const FORGED = PLAY_ITEMS[FANG.out], SOUL = PLAY_ITEMS.wpn_soulbreaker_pick;
/** As the boards call it; "Cookie's" alone would be no name. */
const short = (name: string) => (name.endsWith("'s Pickaxe") ? name : name.replace(" Pickaxe", ""));
/** Who has the last pick, and where he sits. The same as in data/bosses.ts and data/codex.ts, which are not fetched for it. */
export const KING = { id: "grave_king", name: "the Grave King", where: "the Dead Citadel" };
/** The main road from the hound's fang to that throne: each quest, who sets it, and its steps, in the words of the tracker. The same as in
 *  data/quests.ts, which is not fetched for it. */
const ROAD: [quest: string, by: string, ...steps: string[]][] = [
  ["Red Collar", "Elspeth", "Go north to the King's Hunting Grounds", "Find the Royal Kennels", "Defeat the Kennelmaster", "Face Boe", "Return the collar to Elspeth"],
  ["Causeway", "Castellan Voss", "Take the causeway into the Dark Mire", "Find Mother Phem", "Bring Mother Phem three rotcap", "Lay four of the drowned to rest", "Return to Mother Phem"],
  ["Black Keep", "Mother Phem", "Cross to the Black Keep", "Break the Keep's guard", "Climb to the throne", "Defeat Finlay"],
  ["Grave King", "Brother Caldus", "Go down into the Wasteland", "Find the living priest", "Lay the road's dead to rest", "Silence the towers", "Open the bone gate", "Enter the Dead Citadel", "Defeat the Grave King"],
];
export const WAY = ROAD.flatMap(([quest, by, ...steps]) => [`Speak to ${by}`, ...steps].map((what, n) => ({ quest, what, n, of: steps.length })));
const tracker = () => text(".vm-tracker-head b");
const DUST = "The Grave King is dust";
/** How far along it they are, by what the tracker says: no step back, and nothing learned from a side road. */
export function along(road = 0, title: string | null): number {
  if (title === DUST) return Math.max(road, WAY.length + 1);
  const i = WAY.findIndex((w) => w.n && w.what === title), at = WAY[road - 1];
  // whoever sets the next quest may have other work to give, so that is believed only of those who have done with the one before
  return i >= 0 ? Math.max(road, i + 1) : at && at.n === at.of && WAY[road]?.what === title ? road + 1 : road;
}
const SWORD = RECIPES.find((r) => r.out === "wpn_blackiron_sword")!, BLACK = SWORD.inputs.find((i) => i.id === "mat_black_iron")!.n;
/** What black iron is best made into; either will do. */
const BLADES = [SWORD.out, "wpn_blackiron_mace"].map((id) => PLAY_ITEMS[id]);
/** The note, with the blade that is in their hand. */
const withBlade = (t: Trade, main?: string): Trade => (!t.blade && BLADES.some((d) => d.id === main) ? { ...t, blade: true } : t);
/** Whether the smith's steel is of use to them. */
const wants = (t: Pick<Trade, "own" | "blade">) => t.own >= PLAY_ITEMS[BUYER.pick].tier && (t.own < FORGED.tier || (t.own === FORGED.tier && !t.blade));
const level = () => { const n = parseInt((text(".vm-lvl") ?? "").replace(/\D/g, ""), 10); return Number.isFinite(n) ? n : null; };
/** What to work for next: the smith's pick for whoever has none as good, then the steel for the Fangbreaker, and with that, what
 *  no coin buys; then a sword of the ore it breaks, and the last, which is to be won. */
export function aimOf({ own, steel = 0, fang, black = 0, hide, blade, road = 0 }: Omit<Trade, "due" | "best">, lv = level(), now = tracker()): Aim | null {
  const { name, value, tier } = PLAY_ITEMS[BUYER.pick], next = FORGED;
  if (own < tier) return { pick: name, stop: halls(0, tier)!, price: value, what: an(name), foot: name };
  if (own >= SOUL.tier) return null;
  if (own === next.tier && !blade) {
    const all = Math.min(black, BLACK), of = SWORD.level ?? 1, more = STEEL - steel, name = SWORD.name;
    const to = (foot: string, what: string, price = 0): Aim => ({ pick: name, stop: halls(tier, next.tier)!, price, what, foot: `${name}: ${foot}`, tell: `Holt forges it at level ${of}`, note: `Holt forges it of ${BLACK} black iron, ${STEEL} steel and leather, at level ${of}` });
    if (all < BLACK) return { ...to(`${all} of ${BLACK}`, `${BLACK - all} more black iron`), tally: [all, BLACK] };
    if (more > 0) return to(`steel ${steel} of ${STEEL}`, `the sword's ${more === 1 ? "last" : more} steel`, more * BUYER.steel);
    if (lv !== null && lv < of) return to(`level ${lv} of ${of}`, `reach level ${of}`);
    return hide === false ? to("wants leather", "leather at the Market") : to("ready to forge", "Holt's anvil");
  }
  if (own >= next.tier) {
    const pick = short(SOUL.name), step = WAY[road - 1];
    // where a quest ends, or the next is still to be taken, the tracker alone can tell whether that is behind them
    const at = step?.n && step.n < step.of ? step : step?.what === now ? step : undefined, far = at && `${at.quest} ${at.n} of ${at.of}`, king: Aim = { pick, stop: halls(next.tier, SOUL.tier)!, price: 0, what: KING.where, foot: `${pick}: ${KING.name}'s` };
    // he is no more, but his prize is theirs who fought him: only the bag can tell
    if (road === WAY.length + 1) return { ...king, what: "look in your bag", foot: `${pick}: the King is dust` };
    return at ? { ...king, what: at.what, foot: `${pick}: ${far}`, road: far, tally: [Math.max(0, at.n - 1), at.of], tell: at.quest === "Grave King" ? "won in the Dead Citadel" : "Grave King, Dead Citadel" } : king;
  }
  const pick = short(next.name), more = STEEL - steel, stop = halls(tier, next.tier)!, foot = `${pick}: steel ${Math.min(steel, STEEL)} of ${STEEL}`;
  if (more > 0) return { pick, stop, price: more * BUYER.steel, what: `the ${pick}'s ${more === 1 ? "last" : more} steel`, foot };
  return { pick, stop, price: 0, what: fang ? "forge it at Holt's" : PLAY_ITEMS.mat_boe_fang.name, foot };
}
/** The haul is on the scales: what it adds, with any from before that is still to be sold, and to what. */
export function reckoned(crowns: number, before: number, aim: Aim | null, have: number | null): string {
  if (!crowns || have === null) return "";
  const sum = have + before + crowns;
  return ` With your ${have}${before ? ` and ${before} from before` : ""} that makes ${sum}${aim?.price ? `${sum >= aim.price ? ", enough" : ` of the ${aim.price}`} for ${aim.what}` : ""}.`;
}
/** Weighed: it is owed to them from now on. Gives what to say of it. */
export function weighed(haul: Haul, main?: string): string {
  const { first: _, pre = 0, ...t } = withBlade(tradeNote(), main);
  // whoever broke those seams had a pick that could
  const own = Math.max(t.own, pickIn(main), ...haul.ores.map(([o]) => ORES[o].tier));
  // the black iron among it, of which some may have been seen in the bag already
  const n = haul.ores.find(([o]) => o === "blackiron")?.[1] ?? 0, seen = Math.min(pre, n), had = Math.max(0, (t.black ?? 0) - seen);
  const now = { ...t, own, ...(n && { black: (t.black ?? 0) + n - seen }), ...(pre > seen && { pre: pre - seen }) }, aim = aimOf(now);
  const kept = own === FORGED.tier && !t.blade ? Math.min(n, now.black ?? 0, Math.max(0, BLACK - had)) : 0;
  if (kept) {
    haul.crowns -= weigh({ blackiron: 1 }).crowns / ORES.blackiron.yield * kept;
    haul.keep = `${Math.min(now.black!, BLACK)} of ${BLACK} for the ${SWORD.name}`;
  }
  keep({ ...now, due: t.due + haul.crowns });
  return `${reckoned(haul.crowns, t.due, aim, purse())}${aim?.pick === SWORD.name && !kept ? ` Next: the ${SWORD.name}.` : ""}`;
}

/** What is on the screen now, with the best pick they own where the smith's own list tells it, by what it has beside the pick, the
 *  steel and black iron they have where the list of what they may sell does, and how much steel they have asked for and not yet been given. */
export type Sight = { purse: number; shop: string | null; own: number | null; steel?: number | null; black?: number | null; hide?: boolean | null; asked?: number; sold?: Sale[] };
/** Something they have asked a counter to buy, for how much, and not yet been paid for: whether it was the last of it, and part of an errand. */
export type Sale = { name: string; n: number; pay: number; last: boolean; on: boolean; at: number };
/** The slip on the counter: what was just paid, what they have, and what that is toward, and opens. */
export type Slip = { lead: string; line: string; fill?: number; note?: string; done?: boolean; say?: string };
/** What was seen last, whether this visit is part of an errand, whether anything was traded on it, and the slip shown. */
export type Eye = { purse: number; shop: string | null; own: number | null; on: boolean; paid: boolean; slip: Slip | null };
export const BLINK: Eye = { purse: 0, shop: null, own: null, on: false, paid: false, slip: null };

/** The best pick owned, from the line beside the smith's: "Lets you mine Iron Ore, Silver" or "Opens the same rock as your Iron Pick". */
export function ownedBy(line: string): number {
  const name = /than your (.+)$|as your (.+)$/.exec(line)?.slice(1).find(Boolean);
  return Object.values(PLAY_ITEMS).find((d) => d.name === name && d.moveset.includes("pick"))?.tier ?? 0;
}
const opens = ({ pick, stop, note }: Aim) => note ?? `${/ /.test(pick) ? an(pick, true) : `The ${pick}`} opens the ${HALTS[stop].name}: ${listed(topOres(stop))}`;
/** What is left, when no coin buys it. */
const after = (steel: number | undefined, { pick, what, foot, note, road }: Aim) => (note ? `${foot}. Next: ${what}.` : pick === short(SOUL.name) ? `Next: the ${pick}, won from ${KING.name} in ${KING.where}.${road && !what.includes("Grave King") ? ` ${road}: ${what}.` : ""}` : `${steelOf(steel)}. Next for the ${pick}: ${what}.`);
const steelOf = (steel = 0) => `Steel ${Math.min(steel, STEEL)} of ${STEEL}`;
/** Of a new pick, and whether it is in their hand. */
const newly = ({ stop, pick }: NonNullable<Trade["open"]>, held: boolean) => `Your ${pick} opens the ${HALTS[stop].name}: ${listed(topOres(stop))}. ${held ? "Follow the lanterns." : "Put it in your hand."}`;
function slipOf(lead: string, have: number, aim: Aim | null): Slip {
  if (!aim) return { lead, line: `You have ${have}` };
  if (!aim.price) return { lead, line: `You have ${have}. Next: ${aim.what}`, note: opens(aim) };
  const more = aim.price - have;
  return { lead, line: `You have ${have}. ${more > 0 ? `${more} more` : "Enough"} for ${aim.what}`, fill: Math.min(1, have / aim.price), note: opens(aim) };
}
/** One look at the counter: what has changed since the last, noted and told. */
export function look(t: Trade, eye: Eye, now: Sight, at = Date.now()): { t: Trade; eye: Eye; got: number; paid: Sale[]; say?: string } {
  const have = now.purse, pick = PLAY_ITEMS[BUYER.pick], aimed = (own: number | null) => (own === null ? null : aimOf({ ...t, own }));
  let say: string | undefined;
  // paid for: it may be after they have turned from the counter that the realm gives it
  let got = Math.max(0, Math.min(now.asked ?? 0, Math.floor((eye.purse - have) / BUYER.steel)));
  // and so with what they have sold: the crowns tell of it, by what was offered
  const sold = now.sold ?? [], sums = (all: Sale[]) => all.reduce((n, s) => n + s.pay, 0);
  let rest = have - eye.purse;
  // both at once: what they paid is hidden in what they were paid
  const both = sold.length ? Array.from({ length: now.asked ?? 0 }, (_, k) => k + 1).find((k) => sums(sold) === rest + k * BUYER.steel) : undefined;
  if (both) got = both;
  const one = sold.find((s) => s.pay === rest), paid = both ? sold : one ? [one] : sold.filter((s) => s.pay <= rest && (rest -= s.pay, true));
  if (now.steel != null) { if (now.steel !== (t.steel ?? 0)) t = { ...t, steel: now.steel }; }
  else if (got) t = { ...t, steel: (t.steel ?? 0) + got };
  if (now.black != null) t = known(t, { black: now.black, ...(now.hide != null && { hide: now.hide }) });
  // with the list of it out of sight, it is taken off what they were known to have
  else for (const { name, n, last } of paid) {
    if (name === DARK) t = known(t, { black: Math.max(0, (t.black ?? 0) - n) });
    if (name === INGOT) t = known(t, { steel: Math.max(0, (t.steel ?? 0) - n) });
    if (name === HIDE && last) t = known(t, { hide: false });
  }
  if (now.shop !== eye.shop) {
    const aim = aimed(eye.own);
    // they have sold what they meant to
    if (eye.shop && t.due && (eye.paid || eye.shop === BUYER.name)) t = { ...t, due: 0 };
    if (eye.slip?.done && t.open) say = newly(t.open, false);
    else if (eye.on && eye.paid && aim && !aim.price) say = after(t.steel, aim);
    else if (eye.on && eye.paid && aim && eye.purse < aim.price) say = `${crown(aim.price - eye.purse)} more for ${aim.what}. Back to the seams.`;
    // whoever has not been down the mine has no errand here, nor whoever wants for nothing of his
    const goes = now.shop === BUYER.name && t.best > 0 && now.own !== null && (now.own < FORGED.tier || !!aimed(now.own)?.price);
    eye = { ...BLINK, shop: now.shop, purse: have, own: now.own, on: !!now.shop && (t.due > 0 || goes) };
    if (eye.on && t.due) eye.slip = slipOf(`Your haul: ${crown(t.due)}`, have, aimed(eye.own));
  }
  if (!now.shop) {
    const sum = sums(paid), aim = aimOf(t);
    if (sum && t.due) t = { ...t, due: Math.max(0, t.due - sum) };
    // what the sword is to be made of is not let go without a word
    if (paid.some((s) => s.on || (t.best && s.name === DARK && aim?.tally && !aim.road))) say = `+${crown(sum)}.${!aim ? "" : !aim.price ? ` ${after(t.steel, aim)}` : ` ${have < aim.price ? `${aim.price - have} more` : "Enough"} for ${aim.what}.`}`;
    return { t, eye: eye.purse === have ? eye : { ...eye, purse: have }, got, paid, say };
  }
  const was = eye, own = now.own ?? eye.own;
  if (own !== null && own !== t.own) t = { ...t, own };
  eye = { ...eye, purse: have, own };
  if (was.own !== null && was.own < pick.tier && own! >= pick.tier) {
    // it was not theirs, and now it is
    const stop = halls(t.best, pick.tier);
    t = { ...t, best: Math.max(t.best, pick.tier), ...(stop !== null && { open: { stop, pick: pick.name, at } }) };
    if (was.on) eye.slip = { lead: `${an(pick.name, true)}!`, line: stop === null ? "Yours again" : `Opens the ${HALTS[stop].name}: ${listed(topOres(stop))}`, fill: 1, done: true };
  } else if (got) {
    eye.paid = true;
    const aim = aimed(own);
    if (was.on && own !== null && wants({ ...t, own })) eye.slip = { ...slipOf(steelOf(t.steel), have, aim), fill: Math.min(1, (t.steel ?? 0) / STEEL) };
  } else if (have > was.purse) {
    eye.paid = true;
    if (t.due) t = { ...t, due: Math.max(0, t.due - (have - was.purse)) };
    if (was.on) eye.slip = slipOf(`+${crown(have - was.purse)}`, have, aimed(own));
  } else if (have < was.purse && was.slip && !was.slip.done) eye.slip = slipOf(`-${crown(was.purse - have)}`, have, aimed(own));
  return { t, eye, got, paid, say };
}

let paper: HTMLElement | null = null;
/** Lays the slip along the foot of the counter, or of the crafting book: no word in the message box is seen while one is open. */
function lay(slip: Slip | null) {
  const counter = document.querySelector(".vm-shopname, .vm-craftbook")?.closest(".vm-panel");
  if (!slip || !counter) { paper?.remove(); paper = null; return; }
  paper ??= Object.assign(document.createElement("div"), { className: "vm-payout" });
  paper.setAttribute("role", "status");
  // on a phone on its side the book has no room to give up: there it is one line
  const thin = !!document.querySelector(".vm-craftbook") && innerHeight < 500;
  paper.style.cssText = `flex:none;box-sizing:border-box;padding:${thin ? "3px 12px" : "8px 12px 10px"};border-radius:8px;border:1px solid #a8843f;background:linear-gradient(180deg,#3d2a1a,#21160f);color:#f2e4c4;font-size:16px;line-height:1.25`;
  const [row, lead, line] = ["div", "b", "span"].map((k) => document.createElement(k));
  row.style.cssText = "display:flex;flex-wrap:wrap;align-items:baseline;gap:2px 12px";
  lead.style.cssText = "font-size:21px;color:#f0c94a"; lead.textContent = slip.lead; line.textContent = slip.line;
  row.append(lead, line);
  paper.replaceChildren(row);
  if (slip.fill !== undefined && !thin) {
    const bar = document.createElement("div"), full = document.createElement("i");
    bar.setAttribute("aria-hidden", "true");
    bar.style.cssText = "margin-top:6px;height:9px;border:1px solid #a8843f;background:#120c09";
    full.style.cssText = `display:block;height:100%;width:${slip.fill * 100}%;background:${slip.fill < 1 ? "#c8902f" : "#6fae7c"}`;
    bar.append(full); paper.append(bar);
  }
  if (slip.note) (thin ? row : paper).append(Object.assign(document.createElement("div"), { textContent: slip.note, style: `margin-top:${thin ? 0 : 5}px;font-size:14px;color:#cdb98f` }));
  counter.append(paper);
}

/** The words under that name, in whichever list is on show. */
const under = (name: string, part: string) => [...document.querySelectorAll(".vm-craft-text > b")].find((b) => b.textContent === name)?.parentElement!.querySelector(part)?.textContent?.trim() ?? null;
/** The best pick owned, if the smith's own is on show. */
const beside = () => { const line = under(PLAY_ITEMS[BUYER.pick].name, ".vm-gear-compare"); return line ? ownedBy(line) : null; };
const { name: INGOT } = PLAY_ITEMS.mat_steel, { name: TOOTH } = PLAY_ITEMS.mat_boe_fang;
const { name: DARK } = PLAY_ITEMS.mat_black_iron, { name: HIDE } = PLAY_ITEMS.mat_leather;
/** What a list on the screen tells of what they have toward the Fangbreaker, and the sword. */
export type Has = Partial<Pick<Trade, "own" | "steel" | "fang" | "black" | "hide" | "blade">> & { pick?: string };
/** How many of that among such lines as "Steel Ingot \u00d72, uncommon". */
const many = (lines: string[], name: string) => lines.reduce((n, l) => { const m = /^(.*?)(?: \u00d7(\d+))?(?:, .*)?$/.exec(l)!; return m[1] === name ? n + Number(m[2] ?? 1) : n; }, 0);
/** All that they carry, by the names in the bag. */
export function carried(lines: string[]): Has {
  const picks = Object.values(PLAY_ITEMS).filter((d) => d.moveset.includes("pick") && many(lines, d.name));
  const best = picks.sort((a, b) => b.tier - a.tier)[0];
  return { own: best?.tier ?? 0, ...(best && { pick: best.name }), steel: many(lines, INGOT), fang: many(lines, TOOTH) > 0, black: many(lines, DARK), hide: many(lines, HIDE) > 0, ...(BLADES.some((d) => many(lines, d.name)) && { blade: true }) };
}
/** What the crafting book says they have, by the needs of any of its recipes: "Boe's Fang 0/1Steel Ingot 1/2Wood 5/2". */
export function booked(lines: string[]): Has & { iron?: number } {
  // the first to tell of it is right: those of the homestead, which come last, count what is in the chests there as well
  const has = new Map([...lines].reverse().flatMap((l) => [...l.matchAll(/([A-Z]\D*?) (\d+)\/\d+/g)].map((m) => [m[1], Number(m[2])] as const)));
  const steel = has.get(INGOT), fang = has.get(TOOTH), iron = has.get(PLAY_ITEMS.mat_iron.name), black = has.get(DARK), hide = has.get(HIDE);
  return { ...(iron !== undefined && { iron }), ...(steel !== undefined && { steel }), ...(fang !== undefined && { fang: fang > 0 }), ...(black !== undefined && { black }), ...(hide !== undefined && { hide: hide > 0 }) };
}
/** The note put right by it. */
export function known(t: Trade, has: Has, at = Date.now()): Trade {
  // the fang and the steel gone at one stroke have gone into the pick
  const forged = t.fang && has.fang === false && has.own === undefined && has.steel !== undefined && (t.steel ?? 0) - has.steel === STEEL;
  const { pick: found, ...all } = { ...has, ...(forged && { own: Math.max(t.own, FORGED.tier) }), ...(has.black !== undefined && { pre: unweighed("blackiron") * ORES.blackiron.yield }) };
  // the bag was looked in, with the King no more, and he left them nothing
  if (has.own !== undefined && t.road === WAY.length + 1) t = { ...t, road: t.road + 1 };
  const news = Object.entries(all).filter(([k, v]) => v !== (t[k as keyof Trade] ?? (k === "hide" ? undefined : typeof v === "number" ? 0 : false)));
  if (!news.length) return t;
  const own = all.own ?? t.own;
  // a better pick than was ever in their hand, whether seen made or found in the bag
  const pick = forged ? FORGED.name : own > t.own && own > t.best ? found : undefined, stop = pick ? halls(t.best, own) : null;
  return { ...t, ...Object.fromEntries(news), ...(stop !== null && { best: own, open: { stop, pick: pick!, at } }) };
}
const IRON = RECIPES.find((r) => r.out === "mat_steel")!.inputs.find((i) => i.id === "mat_iron")!.n;
/** What is told of a blade that is made. */
const told = (name: string, t: Trade) => { const aim = aimOf(t), on = aim && (aim.price ? `Next: ${aim.what}.` : after(t.steel, aim)); return { ...(on && { note: on }), done: true, say: `Your ${name} is in your hand.${on ? ` ${on}` : ""}` }; };
/** One look at the crafting book, with the iron they had at the last, the ingots asked of the anvil since, and the last thing that was. A recipe is not in it
 *  until all it takes has been had at once, so the steel may be in none: then it is told by the iron that went into it. */
export function anvil(t: Trade, iron: number | undefined, lines: string[], asked: number, at = Date.now(), struck?: string): { t: Trade; iron?: number; got: number; slip?: Slip } {
  const { iron: left, ...has } = booked(lines);
  // however many are asked for, they are made one by one
  const got = iron === undefined || left === undefined ? 0 : Math.max(0, Math.min(asked, Math.floor((iron - left) / IRON)));
  iron = left ?? iron; // a page of the book that takes no iron does not tell of any
  // the black iron gone from the bag upon it
  const blade = !t.blade && (t.black ?? 0) - (has.black ?? Infinity) >= BLACK ? BLADES.find((d) => d.name === struck) : undefined;
  const next = known(t, { ...(got && { steel: (t.steel ?? 0) + got }), ...has, ...(blade && { blade: true }) }, at);
  if (blade) return { t: next, iron, got, slip: { lead: `${blade.name} forged!`, line: `It is in your hand: damage ${blade.damage}`, fill: 1, ...told(blade.name, next) } };
  if (next.open && next.open !== t.open) return { t: next, iron, got, slip: { lead: `${short(next.open.pick)} forged!`, line: `Opens the ${HALTS[next.open.stop].name}: ${listed(topOres(next.open.stop))}`, fill: 1, note: "Put it in your hand", done: true, say: newly(next.open, false) } };
  const aim = aimOf(next);
  if (!got || !wants(next) || !aim) return { t: next, iron, got };
  return { t: next, iron, got, slip: { lead: steelOf(next.steel), line: aim.price ? `${aim.price / BUYER.steel} more for the ${aim.pick}` : `Next: ${aim.what}`, fill: Math.min(1, next.steel! / STEEL), note: opens(aim) } };
}
const texts = (what: string, of = (e: Element): string | null => e.textContent) => [...document.querySelectorAll(what)].map((e) => of(e)?.trim() ?? "");
/** The steel and the black iron among what they may sell, if that is on show: a counter that does not buy has no such list. */
const forSale = () => { const sell = texts(".vm-tabs button[aria-pressed=true]").includes("Sell"), all = sell ? texts(".vm-craft-text > b") : []; return { steel: sell ? many(all, INGOT) : null, black: sell ? many(all, DARK) : null, hide: sell ? many(all, HIDE) > 0 : null }; };

/** Where words go, and the game they are for: the mine lends it, and it is not used on another. */
const running = () => (globalThis as { __veyr?: unknown }).__veyr;
let voice: { say: (text: string) => void; game: unknown } | null = null;
let eye = BLINK;
// the counters are out in the world, and may be come to long after the mine, or with it never entered since the game was opened
// a page with shops and a bag in it, and not the bare stand-in that the Godot exporter reads the tables with
if (typeof document !== "undefined" && "getElementsByClassName" in document) {
  const open = document.getElementsByClassName("vm-shopname"), book = document.getElementsByClassName("vm-craftbook"), bag = document.getElementsByClassName("vm-bag");
  // a click on the smith's steel, until the purse has paid for it, or it was refused
  let asked: number[] = [];
  // and the ingots still to come from the anvil; the iron in the bag, and the slip on the book
  let heat = { n: 0, at: 0 }, iron: number | undefined, slip: Slip | null = null, struck = { name: "", at: 0 };
  // leather asked for at a counter, by what was in the purse then
  let hide = { purse: 0, at: 0 };
  let sold: Sale[] = [];
  document.addEventListener("click", (e) => {
    const go = (e.target as Element | null)?.closest?.(".vm-craftbook button:not(:disabled)");
    const what = go?.matches(".vm-craft-go") ? document.querySelector(".vm-craft.on .vm-craft-text > b")?.textContent : go?.matches('[aria-label^="Craft "]') ? go.closest(".vm-craft")?.querySelector(".vm-craft-text > b")?.textContent : null;
    if (what) struck = { name: what, at: Date.now() };
    if ((e.target as Element | null)?.closest?.(`button[aria-label^="Buy ${HIDE} "]`)) hide = { purse: purse() ?? 0, at: Date.now() };
    if (go?.matches(`[aria-label^="Craft ${INGOT}:"]`)) heat = { n: heat.n + 1, at: Date.now() };
    else if (go?.matches(".vm-craft-go") && document.querySelector(".vm-craft.on .vm-craft-text > b")?.textContent === INGOT) heat = { n: heat.n + (parseInt(document.querySelector(".vm-craftbook .vm-qty output")?.textContent ?? "", 10) || 1), at: Date.now() };
    if ((e.target as Element | null)?.closest?.(`button[aria-label^="Buy ${PLAY_ITEMS.mat_steel.name} "]`)) asked.push(Date.now());
    const sale = (e.target as Element | null)?.closest?.('button[aria-label^="Sell "]:not(:disabled)'), of = /^Sell (?:one|all (\d+)) (.+) for (\d+) crowns?$/.exec(sale?.getAttribute("aria-label")?.replace(/(\d),(?=\d)/g, "$1") ?? "");
    if (of) {
      // as many as the list has, less those it is already asked for: more will be refused
      const [, all, name, pay] = of, n = Number(all ?? 1), row = /\u00d7(\d+)$/.exec(sale!.closest(".vm-craft")?.querySelector(".vm-craft-text > b")?.textContent ?? ""), left = Number(row?.[1] ?? 1) - sold.reduce((k, s) => k + (s.name === name ? s.n : 0), 0) - n;
      if (left >= 0) sold.push({ name, n, pay: Number(pay), last: !left, on: eye.on, at: Date.now() });
    }
  }, true);
  setInterval(() => {
    const all = bag[0]?.querySelector(".vm-bag-cats button")?.getAttribute("aria-pressed") === "true";
    const say = (words: string) => { if (voice && voice.game === running()) voice.say(words); };
    if (Date.now() - heat.at > 6000) heat.n = 0;
    if (Date.now() - struck.at > 6000) struck.name = "";
    if (book.length) {
      const t = tradeNote(), a = anvil(t, iron, texts(".vm-craft-mats"), heat.n, Date.now(), struck.name);
      iron = a.iron; if (a.got) heat = { n: heat.n - a.got, at: Date.now() };
      if (t.best && a.t !== t) keep(a.t);
      if (t.best && a.slip) { lay(slip = a.slip); if (a.t.blade) struck.name = ""; }
    } else {
      const t = tradeNote();
      // closed upon it: the one on the anvil is finished, and no more are begun
      // but a blade is not taken for made until it is said to be
      const blade = t.blade ? undefined : BLADES.find((d) => d.name === struck.name && (text(".vm-toast") ?? "").includes(`${d.name} crafted`));
      const now = !t.best ? t : blade ? known(t, { blade: true, black: Math.max(0, (t.black ?? 0) - BLACK), steel: Math.max(0, (t.steel ?? 0) - STEEL) }) : heat.n ? { ...t, steel: (t.steel ?? 0) + 1 }
        : all && document.querySelector(".vm-grid") ? known(t, carried(texts(".vm-grid .vm-item", (e) => e.getAttribute("aria-label")))) : t;
      if (now !== t) keep(now);
      if (slip) lay(null);
      const aim = aimOf(now), words = blade && now !== t ? told(blade.name, now).say : slip?.say ?? (slip && aim ? (aim.price ? `${steelOf(now.steel)} for the ${aim.pick}.` : after(now.steel, aim)) : null);
      if (words) say(words);
      slip = null; heat.n = 0; iron = undefined;
      if (blade) struck.name = "";
    }
    if (hide.at && (purse() ?? hide.purse) < hide.purse) { keep(known(tradeNote(), { hide: true })); hide.at = 0; } else if (Date.now() - hide.at > 6000) hide.at = 0;
    const was = tradeNote(), road = along(was.road, tracker());
    if (was.best && road !== (was.road ?? 0)) keep({ ...was, road });
    sold = sold.filter((s) => Date.now() - s.at < 6000);
    asked = asked.filter((at) => Date.now() - at < 6000);
    if (!open.length && !eye.shop && !asked.length && !sold.length) return;
    const have = purse() ?? eye.purse, t = tradeNote(), shop = open[0]?.textContent?.trim() || null;
    const next = look(t, eye, { purse: have, shop, own: shop === BUYER.name ? beside() : null, ...(shop && forSale()), asked: asked.length, sold });
    asked.splice(0, next.got);
    sold = sold.filter((s) => !next.paid.includes(s));
    if (next.eye.slip !== eye.slip) lay(next.eye.slip);
    eye = next.eye;
    if (next.t !== t) keep(next.t);
    if (next.say) say(next.say);
  }, 200);
}

/** In the mine, now and then: what the boards should point to, and the word that goes with it. */
export function errand(main: string | undefined, have = purse(), at = Date.now(), ago = sinceBreak): { cue: Cue | null; aim: typeof slate.aim; say?: string } {
  const was = tradeNote(), tier = pickIn(main);
  let t = withBlade(was, main), say: string | undefined;
  if (tier > t.own) t = { ...t, own: tier };
  if (tier > t.best) {
    // the first pick ever seen here is no news
    const stop = t.best ? halls(t.best, tier) : null;
    t = { ...t, best: tier, ...(stop !== null && { open: { stop, pick: PLAY_ITEMS[main!].name, at } }) };
  }
  if (t.open) {
    const { stop, pick, told } = t.open, hall = HALTS[stop], since = (at - t.open.at) / 1000;
    if (SEAMS.some((s) => s.zone === "mine" && near(s.z) === stop && ORES[s.ore].tier === hall.tier && (ago(s.id) ?? Infinity) <= since)) {
      say = `Your ${pick} has opened the ${hall.name}. Weigh its ore in the Lantern Room.`;
      t = { ...t, open: undefined, first: at };
    } else if (!told) {
      say = newly(t.open, tier >= hall.tier);
      t = { ...t, open: { ...t.open, told: true } };
    }
  }
  if (t !== was) keep(t);
  const aim = aimOf(t), full = aim && { ...aim, have, ...(aim.foot === aim.pick && have !== null && { foot: `${aim.pick}: ${Math.min(have, aim.price)} of ${aim.price} crowns` }) };
  // the tub is a while in bringing the first of it, and it may have been too far off to
  const fresh = t.first && (unweighed() ? WEIGH : at - t.first < 15_000 ? null : undefined);
  const cue: Cue | null = t.open ? { at: t.open.stop, strip: HALTS[t.open.stop].name, here: "Your pick opens this", pick: short(t.open.pick) }
    : fresh === null ? null : fresh || (t.due ? { at: -1, strip: "", here: `To ${BUYER.name}`, sum: { due: t.due, have } } : null);
  return { cue, aim: full, say };
}

/** Asked every frame by the mine; looks once a second. */
export function errands(say: (text: string) => void) {
  let wait = 0, who: string | null = null, shown = "";
  return (dt: number, main?: string) => {
    if (who !== whose()) { who = whose(); wait = 0; slate.cue = slate.aim = null; shown = ""; }
    if ((wait -= dt) > 0) return;
    wait = 1;
    voice = { say, game: running() };
    const e = errand(main), key = JSON.stringify([e.cue, e.aim]);
    if (key !== shown) { shown = key; slate.cue = e.cue; slate.aim = e.aim; }
    // it has been sold: the board has the next to tell of
    if (!slate.flare && (slate.haul?.crowns || slate.haul?.keep) && !tradeNote().due) slate.haul = null;
    if (e.say) say(e.say);
  };
}
