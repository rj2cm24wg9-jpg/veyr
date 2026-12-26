/**
 * What the game already knows of your own guard, gathered for the things that show it: the third-person hero and the
 * foe's wind-up (stagger.ts, parry-cue.ts) and the plaque under the fight (ui/GuardRead.tsx). It decides nothing.
 * No imports, so the menus stay light.
 */

/** The parry window before Still Hand widens it (s): `hurtPlayer` in Game.ts. */
export const PARRY_WINDOW = 0.22;
/** How long the plaque names a landed riposte, how long after a parry it shows the Mark, and how long a mistake (s). */
const LANDED = 1.8, TOLD = 2.4, ERRED = 2;
/** The answer a blow wants: a shield raised at the last moment, or your feet. */
export type Answer = "parry" | "dodge";
/** How long after its ground mark is gone a blow can still be the one that hit you: a charge has its lane to run (s). */
const LATE = { parry: 0.35, dodge: 1.2 };
/** A shield raised this long before the blow was meant to parry it; one held longer was only a guard (s). */
const TRIED = 0.8;

export const heroGuard = {
  /** game seconds, counted by the hero's own pose, so a held frame or a pause holds these too */
  clock: 0,
  /** stamina as a share of its most, 0 to 1: from each HUD snapshot (ten a second, and at once after a blow) */
  stamina: 1,
  /** blows turned aside: guardFeedback (systems/combat/impact.ts) counts each as it lands */
  parries: 0,
  parryAt: -99,
  /** the multiplier riposteFor gave the swing now being resolved (1: no riposte), and the last one that landed */
  swing: 1,
  landed: 1,
  landAt: -99,
  /** Still Hand as markBonuses (data/marks.ts) last read it: parries so far, the next rank's count, ranks held */
  mark: { have: 0, need: 8, rank: 0, wider: 0 },
  /** Ghoststep, the same way (-1: not read yet), and when a roll last carried you through a blow */
  roll: { have: -1, need: 12, rank: 0 },
  rollAt: -99,
  /** the last blow the cue called (parry-cue.ts): what it wants, when it was last in the air, how full its mark was */
  call: { wants: "parry" as Answer, at: -99, progress: 0, aimed: false },
  /** when the blow called lands, by its own mark */
  lands: -99,
  raisedAt: -99,
  blockAt: -99,
  /** the last blow answered wrongly */
  miss: { wants: "parry" as Answer, how: "struck" as "struck" | "early" | "blocked", at: -99, aimed: false },
  hp: 0,
};

/** Ghoststep's count, as the Marks read it: one more since the last reading is a roll through a blow just now. */
export function noteRolls(have: number, need: number, rank: number) {
  if (heroGuard.roll.have >= 0 && have === heroGuard.roll.have + 1) heroGuard.rollAt = heroGuard.clock;
  heroGuard.roll = { have, need, rank };
}

/** Every blow in the air, and those just landed: each is known from one frame to the next by how full its mark was. */
type Blow = { wants: Answer; from: number; began: number; at: number; progress: number; rate: number; aimed: boolean };
const blows: Blow[] = [];
/** A roll begun as the first lands still carries you through one this close behind it (s). */
const TOGETHER = 0.3;
/** How long before it is whole a star sets out, whatever the foe (s): LEAD in parry-cue.ts. */
const CLOSES = 0.45;
/** Seconds until it lands. A star that set out from a part-filled mark did so at its own fixed time, a leap's flight included. */
const left = (b: Blow) => {
  const mark = (1 - b.progress) / b.rate, star = b.began + CLOSES + PARRY_WINDOW + heroGuard.mark.wider - heroGuard.clock;
  return b.wants === "parry" && b.from > 0.1 ? Math.max(0, star) : mark;
};

/**
 * A blow is in the air (parry-cue.ts, each frame of it): what was said of an earlier one is old advice. With several
 * foes at once the call is the blow that lands first, or your feet when both land together: a roll answers either.
 */
export function noteCall(wants: Answer, progress: number, aimed = false) {
  const now = heroGuard.clock;
  for (let i = blows.length; i--;) if (now < blows[i].at || now - blows[i].at > LATE.parry) blows.splice(i, 1);
  let blow: Blow | null = null, near = 0.3;
  for (const b of blows) {
    const since = now - b.at, off = Math.abs(b.progress + b.rate * since - progress);
    if (b.wants === wants && since > 0 && since < 0.1 && progress >= b.progress && off < near) { blow = b; near = off; }
  }
  if (blow) {
    if (progress > blow.progress && progress < 1) blow.rate = (progress - blow.progress) / (now - blow.at);
    blow.at = now; blow.progress = progress; blow.aimed = aimed;
  } else {
    if (blows.length > 11) blows.shift();
    blows.push({ wants, from: progress, began: now, at: now, progress, rate: 1, aimed }); // about a second, until its next frame says
  }
  let parry: Blow | null = null, dodge: Blow | null = null;
  for (const b of blows) {
    if (b.at !== now) continue;
    if (b.wants === "parry") { if (!parry || left(b) < left(parry)) parry = b; } else if (!dodge || left(b) < left(dodge)) dodge = b;
  }
  const first = dodge && (!parry || left(dodge) <= left(parry) + TOGETHER) ? dodge : parry!;
  heroGuard.call = { wants: first.wants, at: now, progress: first.progress, aimed: first.aimed };
  heroGuard.lands = now + left(first);
  if (now - heroGuard.miss.at > 0.6) heroGuard.miss.at = -99;
}

/** The blow that can be what just reached you: the one called, unless its mark still fills; then one that has just landed. */
const called = () => {
  const { at, wants, progress } = heroGuard.call, since = heroGuard.clock - at;
  if (since < LATE[wants] && (progress > 0.85 || since > 0.1)) return heroGuard.call;
  let last: Blow | null = null;
  for (const b of blows) if (b.at < heroGuard.clock && b.at < at && heroGuard.clock - b.at < LATE.parry && b.progress > 0.85 && (!last || b.at > last.at)) last = b;
  return last;
};
const miss = (b: { wants: Answer; aimed: boolean }, how: "struck" | "early" | "blocked") => { heroGuard.miss = { wants: b.wants, how, at: heroGuard.clock, aimed: b.aimed }; };

/** A blow met your guard and was not parried. */
export function noteBlock() {
  heroGuard.blockAt = heroGuard.clock;
  const blow = called();
  if (!blow) return;
  if (blow.wants === "dodge") miss(blow, "blocked");
  else if (heroGuard.clock - heroGuard.raisedAt < TRIED) miss(blow, "early");
}

/** Your health, from each HUD snapshot: a real drop just after a called blow, with no guard up, is that blow. */
export function noteHealth(hp: number) {
  const lost = heroGuard.hp - hp;
  heroGuard.hp = hp;
  const blow = lost >= 3 && called();
  if (blow && heroGuard.clock - Math.max(heroGuard.blockAt, heroGuard.parryAt) > 0.4) miss(blow, "struck");
}

export function noteParry() {
  heroGuard.parries++;
  heroGuard.parryAt = heroGuard.clock;
}

/** A blow of yours connected; true if it was the riposte. */
export function noteLanded(): boolean {
  if (heroGuard.swing <= 1) return false;
  heroGuard.landed = heroGuard.swing;
  heroGuard.landAt = heroGuard.clock;
  return true;
}

/** The HUD is drawn ten times a second: a light that waited for the parry window would come on up to this late (s). */
const SNAPSHOT = 0.1;
/** The button to light for the blow in the air, "now" once a raised shield would turn it: none once it has landed, or been parried. */
export function lightFor(g: typeof heroGuard): "" | "is-dodge" | "is-parry" | "is-parry is-now" {
  if (g.call.wants === "dodge") return "is-dodge";
  const wait = g.lands - g.clock;
  if (wait <= 0 || g.call.at <= g.parryAt) return "";
  return wait <= PARRY_WINDOW + g.mark.wider + SNAPSHOT ? "is-parry is-now" : "is-parry";
}

export type GuardLine = { tone: "open" | "won" | "mark" | "flee" | "miss"; title: string; note: string; fill: number };

const WHY = {
  parry: { early: ["Too early", "Raise your shield as the star closes"], struck: ["Struck", "A star can be parried: raise as it closes"], blocked: ["Blocked", ""] },
  dodge: { early: ["Blocked", ""], struck: ["Struck", "A red cross cannot be parried: roll through it"], blocked: ["Blocked", "A red cross cannot be parried: roll through it"] },
} as const;

/** What the plaque says now: dodge, strike, what your answer did, and how far it has brought the Mark it feeds. */
export function guardLine(g: typeof heroGuard, window: number): GuardLine | null {
  // the outcome is said at once: a clean roll slows the world, and this clock with it
  if (g.call.wants === "dodge" && g.clock - g.call.at < 0.12 && g.call.at > Math.max(g.rollAt, g.miss.at)) return { tone: "flee", title: "Dodge", note: g.call.aimed ? "It falls where the ring is: roll or step out" : "This blow cannot be parried", fill: 1 - g.call.progress };
  const last = Math.max(g.parryAt, g.landAt, g.rollAt);
  if (g.miss.at > last && g.clock - g.miss.at < ERRED) {
    const [title, why] = WHY[g.miss.wants][g.miss.how];
    return { tone: "miss", title, note: g.miss.aimed ? "It falls where the ring is: roll or step out" : why, fill: 0 };
  }
  if (g.rollAt >= Math.max(g.parryAt, g.landAt) && g.clock - g.rollAt < TOLD) {
    const r = g.roll, name = `Ghoststep${r.rank ? ` ${"I".repeat(r.rank)}` : ""}`;
    return { tone: "mark", title: "Dodged", note: r.rank >= 3 ? `${name} · lightest roll` : `${name} · ${Math.min(r.have, r.need)} of ${r.need} clean rolls to a lighter roll`, fill: r.rank >= 3 ? 1 : Math.min(1, r.have / r.need) };
  }
  const parried = g.clock - g.parryAt, won = g.clock - g.landAt;
  const m = g.mark, held = m.rank ? ` ${"I".repeat(m.rank)}` : "";
  const top = m.rank >= 3;
  const note = top ? `Still Hand${held} · widest parry` : `Still Hand${held} · ${Math.min(m.have, m.need)} of ${m.need} parries to a wider window`;
  const fill = top ? 1 : Math.min(1, m.have / m.need);
  if (g.landAt >= g.parryAt && g.landAt > 0) return won >= LANDED ? null : { tone: "won", title: `Riposte ×${g.landed}`, note, fill };
  if (parried < window) return { tone: "open", title: "Strike now", note: "Parried: your next light blow hits harder", fill: 1 - parried / window };
  if (parried < TOLD) return { tone: "mark", title: "Parried", note, fill };
  return null;
}

/**
 * What a fight paid, told once when the blows have stopped: its words fly by one at a time while the next foe leaps.
 * Read from the words the game itself floats, so it can say nothing the game did not. Experience is only ever
 * floated for a foe, and what drops from the foe lands just after it.
 */
const spoils = { xp: 0, goods: new Map<string, number>(), counts: new Map<string, string>(), xpAt: -99, at: -99, from: -99 };
/** A count is this fight's if a blow was in the air this lately, and goods are a foe's this long after its experience (s). */
const FOUGHT = 8, FALLS = 2.5;
/** Blows must have stopped this long before it is told, and goods, or experience still waiting for its goods, have landed this long; it stands so long (s). */
const QUIET = 1.5, DOWN = 0.5, FALLING = 1.7, STANDS = 3;
function clearSpoils() {
  spoils.xp = 0; spoils.goods.clear(); spoils.counts.clear();
  spoils.xpAt = spoils.at = spoils.from = -99;
}
/** One word the game has just floated: "+12 XP", "+2 Bone", "Thin the Pack 2/5". */
export function noteSpoil(text: string) {
  const now = heroGuard.clock, got = /^\+(\d+) (.+)$/.exec(text), count = /^(\D.*) (\d+\/\d+)$/.exec(text);
  if (spoils.at > now || (spoils.from >= 0 && now - spoils.from >= STANDS)) clearSpoils();
  if (got?.[2] === "XP") { spoils.xp += +got[1]; spoils.xpAt = now; }
  else if (got && now - spoils.xpAt >= 0 && now - spoils.xpAt < FALLS) spoils.goods.set(got[2], (spoils.goods.get(got[2]) ?? 0) + +got[1]);
  else if (count && now - heroGuard.call.at < FOUGHT) spoils.counts.set(count[1], count[2]);
  else return;
  spoils.at = now;
}
/** A bounty's last foe floats no count: a banner says the bounty is ready ("Thin the Pack · claim it in the journal"). */
export function noteBounty(banner: { title: string; sub: string; at: number } | null) {
  if (!banner || banner.at === bountyAt) return;
  bountyAt = banner.at;
  if (banner.title.toLowerCase() !== "bounty ready" || heroGuard.clock - heroGuard.call.at >= FOUGHT) return;
  spoils.counts.clear();
  spoils.counts.set(banner.sub.split(" · ")[0], "complete");
  spoils.at = heroGuard.clock;
}
let bountyAt = -1;

/** The fight's reward, once it is quiet enough to read it. */
export function spoilsLine(): { title: string; note: string } | null {
  const now = heroGuard.clock;
  if (spoils.at < 0 || spoils.at > now) return null;
  if (now - heroGuard.call.at < QUIET) { spoils.from = -99; return null; } // another foe: told after it
  if (spoils.from < 0) {
    if (now - spoils.at < (spoils.at === spoils.xpAt ? FALLING : DOWN)) return null;
    spoils.from = now;
  } else spoils.from = Math.max(spoils.from, spoils.at); // more of it: the line grows where it stands
  if (now - spoils.from >= STANDS) { clearSpoils(); return null; }
  const goods = [...spoils.goods].map(([name, n]) => `+${n} ${name}`), rest = goods.splice(3).length;
  return {
    title: spoils.xp ? "Spoils" : "Foes felled",
    note: [...goods, ...(rest ? [`${rest} more`] : []), ...(spoils.xp ? [`+${spoils.xp} XP`] : []), ...[...spoils.counts].slice(-1).map(([name, n]) => `${name} ${n}`)].join(" · "),
  };
}
