# Elite / boss balance proposals — Muse coding lane B (20 Dec 2026)

Proposal only. No DB, seed or migration. Identities, art and rewards are Charlie's.
Branch-only while PR slots are occupied; nothing here changes shipped numbers.

Yardstick (main): bosses Cookie 380 / Bram 600 / Boe 720 / Finlay 1500 /
Grave King 2600 solo HP, party scale 0.60–0.65 per extra fighter (x2.8–2.95 at
four), pressure damage 14–30, minimum pressure tell 1.2s. Shipped elite
precedent: Warlord 300 HP, 20/26 damage, weaker than Kennelmaster (420).
Player max HP is 100 + 9/level (235 at level 16, the Wasteland entry level).

## Slice 1 — Cairnclasp, the Counterweight (devin-b2-elite-cairnclasp @34c2ed0)

As proposed on its branch: 172 HP, party scale 0.32 (172/227/282/337 at
1–4 fighters), Winch Pull 24 damage / 1.62s tell, Hauler Cut 16 / 1.08s,
phase 2 at 55% HP, enrage (x1.3 damage, x1.22 speed) at 20% HP or 75s,
arena in the southeastern Undead Wasteland (zone level 16, after Finlay,
before the Grave King).

Finding: severely undertuned for its zone. 172 HP is below an ordinary
zombie (210) and necromancer (260), barely above a skeleton (150), and is
11% of Finlay / 7% of the Grave King. Its 24/16 damage is below a skeleton's
26/28 and far below the zone's undead knight (380 HP, 42/34), standard
bearer (900 HP, 48/40) and grave confessor (1100 HP, 46/38). Even enraged
(31/21) it hits softer than ordinary Wasteland mobs. The test asserting its
4-fighter HP sits below every boss's solo HP locks in the undertuning.

What is right: party scale 0.32 is exactly the elite band (below boss
0.60–0.65, so co-op elites stay the shorter fight), both tells are generous
and readable, and the phase/enrage triggers are clean.

Proposal (numbers only, identity unchanged):
- HP 172 -> 620: above undead knight (380), below standard bearer (900) and
  grave confessor (1100), 41% of Finlay, 24% of Grave King. At party scale
  0.32 that is 620/818/1017/1215 — a real co-op fight that still ends well
  before a boss does.
- Winch Pull 24 -> 38 (enraged 49, matching standard bearer's 48 plant, on a
  much longer 1.62s tell with a jam counter). Hauler Cut 16 -> 28 (enraged
  36, in line with undead knight sweep 34).
- Keep tells, phase threshold, party scale. Consider enrage timer 75s -> 90s
  at the higher HP so the timer is a soft anti-stall, not the usual trigger.
- Update the branch test band: assert solo HP between undead knight and
  standard bearer, and 4-fighter HP below Finlay's 4-fighter pool (4425),
  instead of below every boss's solo HP.

## Slice 2 — Reedshank (@f83a198) and Gloamspoke (@cb0a3ec)

Both branches are stock-encounter baselines only (dodge fixtures against the
authored bandit `kb1` and goblin `g1`); neither proposes elite stats yet, and
both correctly note a new spawn key needs synchronised realm data. So this
slice sets the stat bands before anyone builds them, using Cairnclasp's
lesson: anchor to the zone's ordinary mobs and the nearest elite/boss, not
to an absolute HP number.

Gloamspoke (Giant Forest, zone level 1; goblin 30 HP 9/7 dmg, redcap 90 HP
18/12, Warlord elite already there at 300 HP 20/26, Bram 600):
- HP 140–180. Above redcap so it reads as named, well below Warlord so the
  forest keeps one clear top elite and a new player (100–127 HP) is not
  walled by two.
- Damage 14 light / 18 heavy, tells at least 0.6s / 0.85s (redcap parity).
  No enrage damage multiplier this early; a speed-only phase change is
  enough teaching.
- Party scale 0.32 if it gets a pool (150 -> 294 at four, still under
  Warlord solo).

Reedshank (Kingsroad / Medieval Kingdom, zone level 5; bandit 55 HP 11/13,
player ~136 HP, Cookie 380 behind, Bram 600 ahead):
- HP 220–260: roughly 4–5x a bandit, below Cookie, the first elite that
  can carry a two-phase fight.
- Damage 16 light / 20 heavy, tells at least 0.55s / 0.9s; enrage at most
  x1.2 damage (24 top hit, under Boe pressure-plus territory for its tier).
- Party scale 0.32 (240 -> 470 at four, under Bram solo 600).
- Slot6/slot10/P01 and identity remain Charlie's; no spawn key or realm
  data change is proposed here.

## Slice 3 — Keeper of the Dry Page, slot #8 (devin/devin-a3-flooded-archive @b7424c7)

As proposed: 1340 solo HP, party scale 0.615 (1340/2164/2988/3813), phases
at 65%/35%, recovery speedup at 15% without shortening tells. Rising Ink
25 damage / 1.35s tell, unblockable, with walkway-safe disks; Copied-action
echo 22 / 0.9s; Quill Cut 22 / 1.05s. Preview-only, no flags or payout;
merge only one Keeper/Istren as slot #8 (identity is Charlie's).

What is right: party scale sits in the boss band (0.60–0.65), HP sits
between the Reed Marshal draft (1300) and Widow draft (1380) at every party
size, and ink's tell clears the 1.2s minimum with a readable safe route.

Two flags:
1. HP plateau. Slot #7 1300 -> Keeper 1340 -> Widow 1380 -> Finlay 1500 is
   +3%/+3%/+9% per boss, against Cookie->Bram +58% and Finlay->Grave King
   +73%. Strict boss order should feel harder each time; at this spacing
   the difficulty step has to come entirely from mechanics. Proposal:
   either widen the mid-game ladder (e.g. slot #7 ~1050, Keeper ~1200,
   Widow ~1350, keeping Finlay 1500 as a clear step) or explicitly accept
   a mechanics-led plateau and differentiate by damage/pace instead.
   Coordinating predecessor/successor numbers is for the three owners
   together, not a unilateral retune.
2. Echo tell 0.9s is below PRESS_MIN_TELL (1.2s, "a lone player can always
   walk out of one") and its dodge disk radius is 1.75m. Proposal: raise
   echo tell to 1.2s, or shrink the dodge disk to ~1.35m (the move disk's
   radius) if 0.9s is the intended reaction test. Quill Cut at 1.05s is
   borderline for the same reason; 1.2s parity is safer.
   Damage itself is in band: 22–25 against Finlay pressure 26 and Grave
   King 30, with ink unblockable but fully avoidable via walkways.

## Slice 4 — Mid-game boss ladder spacing, slots 6–11

Anchors are shipped and fixed: slot 5 Boe 720 HP (scale 0.60, pressure 18,
dmg x1.25, pace 0.85, 900 XP / 200 crowns) and slot 11 Finlay 1500 HP
(scale 0.65, pressure 26, dmg x1.25, pace 0.80, 2500 XP / 600 crowns).
Five unshipped bosses must fill a 2.08x HP gap. Even geometric spacing is
+13% HP per boss — gentler than every shipped step (Cookie->Bram +58%,
Bram->Boe +20%, Finlay->Grave King +73%), which fits a long mid-game where
player power also grows between bosses.

Proposed ladder (solo HP / party scale / pressure dmg / pace / XP / crowns):

| Slot | HP | Scale | Pressure | Pace | XP | Crowns |
|------|----|-------|----------|------|----|--------|
| 5 Boe (shipped) | 720 | 0.60 | 18 | 0.85 | 900 | 200 |
| 6 | 815 | 0.60 | 19 | 0.84 | 1050 | 240 |
| 7 | 920 | 0.60 | 21 | 0.83 | 1250 | 290 |
| 8 | 1040 | 0.615 | 22 | 0.82 | 1500 | 345 |
| 9 | 1175 | 0.625 | 23 | 0.815 | 1800 | 415 |
| 10 | 1330 | 0.64 | 25 | 0.805 | 2100 | 500 |
| 11 Finlay (shipped) | 1500 | 0.65 | 26 | 0.80 | 2500 | 600 |

Notes:
- Own-blow damage multiplier stays x1.25 across the whole span (Boe and
  Finlay already share it); difficulty growth comes from HP, pressure
  damage (+1–2 per slot) and pace, not a hidden multiplier climb.
- Pressure tells stay 1.35s -> 1.3s across slots 6–10, never below the
  1.2s PRESS_MIN_TELL floor; pressure cadence 8.5–10s as shipped.
- Party scale rises in small steps so 4-fighter pools grow smoothly:
  2016 (Boe) -> ~2280 -> ~2580 -> ~2960 -> ~3380 -> ~3880 -> 4425 (Finlay).

Conflict with current drafts: slot #7 ~1300, Keeper #8 1340 and Widow
~1380 sit 40%/29%/17% above this ladder. Kept as-is they force an +81%
jump from Boe to slot 7 (with slot 6 squeezed underneath), then a +3%
plateau, and slot 10 would need ~1440, leaving Finlay a +4% step. Either
(a) adopt the geometric ladder and retune those three drafts down before
they merge, or (b) explicitly accept a front-loaded mid-game where slots
7–10 are mechanics-led and Finlay's step is mostly his kit. Recommendation
is (a): Charlie's order says bosses get harder one after another, and HP
is the one difficulty lever every player feels. No shipped number changes
either way; identities and slot assignment remain Charlie's.

## Slice 5 — Elite standard (one-page rule set)

Anchor every elite to its zone, never to an absolute number (Cairnclasp
lesson): state zone level, the zone's ordinary-mob HP/damage, the nearest
elite and the nearest boss before proposing stats.

1. HP band: above the zone's toughest ordinary mob, below the nearest
   boss; roughly 40–80% of that boss solo (Warlord 300 = 79% of Cookie;
   proposed Cairnclasp 620 = 41% of Finlay). One clear top elite per zone;
   a second elite sits clearly below it (Gloamspoke 140–180 vs Warlord 300).
2. Party scale 0.32 per extra fighter, capped at 4 — deliberately below
   the boss band 0.60–0.65, so a co-op elite is always the shorter fight
   and its 4-fighter pool stays under the nearest boss's 4-fighter pool.
   An elite with no party pool is a solo wall and a 4-player speed bump.
3. Damage: top hit at or below the zone's toughest ordinary mob, and
   never above ~1.6x the nearest boss's pressure damage (Warlord slam 26
   vs Bram pressure 16 is the ceiling precedent), and then only on a
   >=1.0s tell. Light hit ~70–75% of heavy.
4. Tell floors: light >=0.55s (early zones 0.6s), heavy >=0.85–0.9s, any
   ground circle / walk-out mechanic >=1.2s (PRESS_MIN_TELL parity).
   Shorter tells must shrink the danger radius to match (Keeper echo
   flag: 0.9s needs ~1.35m, not 1.75m).
5. Phases/enrage: two-phase fights from Reedshank tier up; enrage at
   <=20% HP or a soft anti-stall timer (90s at Cairnclasp HP), damage
   multiplier <=x1.3 (<=x1.2 before Boe tier, none in the starting zone —
   speed-only phase change there). Enrage never shortens tells.
6. Rewards: below the nearest boss's XP/crowns, above zone mobs; no
   unique boss-tier reward, no world flag. Exact rewards Charlie's.
7. Tests: assert the band, not a point — solo HP between zone-mob ceiling
   and nearest boss, 4-fighter pool below that boss's 4-fighter pool.
   (Cairnclasp's old test, 4-fighter HP below every boss's solo HP,
   locked in undertuning.)
8. Bosses are not elites: boss party scale 0.60–0.65, pressure tells
   >=1.2s, and ladder spacing ~+13% HP per slot in the mid-game
   (slice 4) so each boss is measurably harder than the last.

Worked checks: Warlord passes (300 HP, 20/26, tells 0.7/1.0s — slam tell
is the minimum for its damage ratio). Cairnclasp as drafted fails rules
1/3, passes 2/4/5; proposed 620 HP, 38/28 passes all. Gloamspoke and
Reedshank bands in slice 2 already follow this standard.

## Slice 6 — Shipped elites vs the standard: Warlord and Kennelmaster

Read from main (web/src/game/play/mobs.ts, data/progression.ts,
data/world.ts). Docs only; no shipped retune without Charlie's approval.

Warlord (Giant Forest, zone 1): 300 HP, chop 20 / 0.7s, ground slam
26 / 1.0s (size 2.8), 120 XP, 60 crowns. Passes rules 1/3/6: 79% of
Cookie, top hit 1.63x Bram pressure is the ceiling precedent, rewards
well under any boss. Two flags: (a) no party pool (rule 2) — 300 HP at
four fighters is a speed bump next to Cookie's ~1064-1121 pool;
(b) ground slam tell 1.0s is under the 1.2s walk-out floor (rule 4).

Kennelmaster (Kennels, levels 7-10, before Boe): 420 HP, whip 18 / 0.75s
(range 4.2), ground slam 22 / 1.0s (size 2.8), 220 XP, 80 crowns.
Passes rules 1/3/6 against Boe: 58% of Boe's 720, damage in band
(whip is the pull, slam the punish), rewards under Boe's 900/200.
Note it already exceeds Cookie's 380 solo — correct for its tier, and a
reminder that "below the nearest boss" means the next boss ahead, not
every boss behind. Same two flags: no party pool (420 at four vs Boe
2016), slam tell 1.0s under the 1.2s floor.

Proposal (one change covers both, when Charlie approves shipped retunes):
- Add the elite party pool 0.32 to both: Warlord 300/396/492/588,
  Kennelmaster 420/554/689/823 — still far under Cookie/Boe pools at
  every size, so co-op elites stay the shorter fight (rule 2).
- Either raise both slam tells 1.0s -> 1.2s, or formally exempt
  melee-range ground slams (size <=2.8, recover 1.3s) from the walk-out
  floor in rule 4, since the player is already inside the circle when
  the tell starts. Recommendation: exempt and document — raising the
  tell makes the early game's two teaching elites feel sluggish, and
  the 1.3s recovery already pays the player for dodging.
- No HP/damage/reward change to either; both are the standard's
  precedents, not exceptions to it.

## Slice 7 — Stevie final-boss band check (slot 15)

Read from main (web/src/game/data/bosses.ts, data/bosstune.ts).
Proposal only: no DB/seed/migration, and no shipped retune without
Charlie's approval. Note: the lane log's earlier "3200 HP migration"
line was wrong — no such number exists in the repo; shipped Stevie is
900 HP, and STEVIE-01.sql carries that same 900.

Shipped today Stevie is a mid-game optional boss, not a finale:
900 HP, scale 0.60, own-blow x1.05 (the lowest of any boss), pace
0.95 (the slowest), pressure "split" 16 dmg / 1.5s tell / 10s cadence,
1100 XP, 250 crowns. Against the approved order (1 Cookie 380,
2 Bram 600, 5 Boe 720, 11 Finlay 1500, 14 Grave King 2600,
15 Stevie final and hardest) he sits between Boe and Finlay solo,
and his 4-fighter pool (2520) is below the Grave King's solo HP.
That is coherent for the current Burger Land encounter and incoherent
for slot 15 — the retune must land with finale gating, not before it,
or Burger Land becomes an early-game wall.

Finale band, extrapolated from the shipped anchors: Grave King ->
Stevie is one slot, so slice 4's ~+13% HP step gives ~2940; the
Finlay -> Grave King span actually shipped steeper (~+20%/slot over
slots 12-14), which would give ~3120. Proposed band 2900-3200 HP,
point 3050, scale 0.65 (Finlay/Grave King parity; 4-fighter pool
~9000 vs Grave King 7670). Tune: own-blow x1.45 (Grave King x1.40),
pace 0.72 (Grave King 0.75), pressure 34 dmg (Grave King 30) on a
1.25s tell — never under the 1.2s PRESS_MIN_TELL floor — cadence 9s,
split pattern kept (it is his identity: counter and back door at
once). Rewards 5200 XP / 1250 crowns (+~25% on Grave King, matching
the HP step; the current 1100/250 would pay a finale like a side
boss). Stevie's Flipper stays post-victory only and must not be
needed to beat him (E01 audit rule).

Sequencing flag for Charlie: two states, one switch. Until Burger
Land is gated as the finale (and the STEVIE-01 live migration is
approved/applied), keep 900; apply the 3050 band in the same change
that gates him last, with seed/migration regenerated then — not as a
standalone numbers bump players meet mid-game.

## Slice 8 — Late ladder, slots 12–14 (Finlay -> Grave King)

Anchors are shipped and fixed (web/src/game/data/bosses.ts,
data/bosstune.ts): slot 11 Finlay 1500 HP, scale 0.65, own-blow
x1.25, pace 0.80, pressure "volley" 26 dmg / 1.3s tell / 10s
cadence / chain 2 from phase 2, 2500 XP / 600 crowns; slot 14
Grave King 2600 HP, scale 0.65, x1.40, pace 0.75, pressure
"tide" 30 / 1.25s / 9s / chain 2 from phase 1, 4200 XP /
1000 crowns. Only slots 12 and 13 sit between them, so this
span is steeper than the mid-game: 2600/1500 over three steps
is +20% HP per boss, against slice 4's +13% for slots 6–11.
That steepening is right for a late game — player power, gear
tiers and party coordination all jump faster here — but it
leaves no room for a plateau: either unshipped boss drafted
near 1500 or near 2600 breaks the "harder one after another"
order at one end or the other.

Proposed ladder (solo HP / scale / pressure / pace / XP / crowns):

| Slot | HP | Scale | Pressure | Pace | XP | Crowns |
|------|----|-------|----------|------|----|--------|
| 11 Finlay (shipped) | 1500 | 0.65 | 26 | 0.80 | 2500 | 600 |
| 12 | 1800 | 0.65 | 27 | 0.785 | 3000 | 700 |
| 13 | 2160 | 0.65 | 29 | 0.77 | 3550 | 850 |
| 14 Grave King (shipped) | 2600 | 0.65 | 30 | 0.75 | 4200 | 1000 |
| 15 Stevie (slice 7 band) | 3050 | 0.65 | 34 | 0.72 | 5200 | 1250 |

Notes:
- Own-blow multiplier climbs here, unlike the flat mid-game:
  x1.25 -> x1.30 (12) -> x1.35 (13) -> x1.40 (Grave King).
  HP +20% and damage +4% per slot compound, so total threat
  rises ~+25%/slot; do not also shorten tells below 1.25s or
  the last three bosses become reaction tests, not fights.
- Pressure tells: 1.3s (12), 1.25s (13 and Grave King) — the
  1.2s PRESS_MIN_TELL floor is never the target, it is the
  limit. Cadence 10s -> 9.5s -> 9s, chain 2 throughout.
  Grave King is the only shipped boss whose pressure starts
  in phase 1; keep that unique to him (slots 12–13 from
  phase 2, like Finlay), so slot 14 still introduces a new
  rule, not just bigger numbers.
- Party pools at four fighters (scale 0.65, x2.95): 4425 ->
  5310 -> 6372 -> 7670 -> ~9000 (Stevie band). Smooth at
  every party size because scale is flat across the span.
- Rewards grow ~+19%/slot, matching HP; crowns per 100 HP
  stays ~40 (Finlay 40, Grave King 38), so no late boss is
  a crown farm relative to its neighbours.
- Poise precedent: only Bram (320) and Grave King (520)
  have BOSS_POISE entries. If slots 12–13 get poise, band
  420–480 max between them, never above Grave King's 520,
  or a stagger window makes the nominally harder boss the
  easier kill.

Flags: identities for 12/13 are Charlie's approved names
(#12 The Musterer, #13 Keeper of the Last Toll, 20 Dec) —
this slice proposes numbers only, no kit, zone, seed or
migration. Any draft for 12/13 already carrying HP outside
1700–1900 / 2050–2280 should be retuned to this band before
merge, for the same reason as slice 4's drafts. No shipped
number changes.

## Slice 9 — Early ladder, slots 1–5 (Cookie -> Bram -> Boe)

Anchors are shipped and fixed (web/src/game/data/bosses.ts,
data/bosstune.ts): slot 1 Cookie 380 HP, scale 0.60, own-blow
x1.20, pace 0.85, pressure "far" 14 dmg / 1.5s tell / 9s
cadence from phase 2, 400 XP / 80 crowns; slot 2 Bram 600 HP,
scale 0.60, x1.15, pace 0.90, pressure "near" 16 / 1.5s / 10s
from phase 2, 700 XP / 150 crowns, poise 320 (one of only two
poise bosses shipped); slot 5 Boe 720 HP, scale 0.60, x1.25,
pace 0.85, pressure "all" 18 / 1.35s / 8.5s from phase 2,
900 XP / 200 crowns. Slots 3 and 4 are unshipped (#4 Rusk, the
Peatbound is Charlie's approved identity, 20 Dec).

Two spacing facts drive this slice:
1. Cookie -> Bram is +58% HP, the largest single step in the
   shipped ladder (mid-game +13%, late +20% per slice 8). That
   is defensible only because Cookie is the teaching boss and
   his rewards (blade + iron pick) are the gear jump that pays
   for Bram; do not "fix" it by raising Cookie, or the first
   boss stops teaching. Flag for playtest, not retune: if Bram
   walls new players, soften Bram's kit, never Cookie's pool.
2. Bram -> Boe is only 600 -> 720 with two bosses between:
   +6.3% HP per boss, the flattest span in the game. Slots 3–4
   therefore cannot be HP-led; like Bram himself (softer x1.15
   and pace 0.90 than Cookie either side of him), their step
   must come from mechanics, pressure pattern and cadence.

Proposed ladder (solo HP / scale / pressure / pace / XP / crowns):

| Slot | HP | Scale | Pressure | Pace | XP | Crowns |
|------|----|-------|----------|------|----|--------|
| 1 Cookie (shipped) | 380 | 0.60 | 14 | 0.85 | 400 | 80 |
| 2 Bram (shipped) | 600 | 0.60 | 16 | 0.90 | 700 | 150 |
| 3 | 640 | 0.60 | 17 | 0.88 | 760 | 165 |
| 4 Rusk | 680 | 0.60 | 17 | 0.86 | 830 | 180 |
| 5 Boe (shipped) | 720 | 0.60 | 18 | 0.85 | 900 | 200 |

Notes:
- Own-blow multiplier recovers Bram's dip gradually: x1.15 ->
  x1.18 (3) -> x1.22 (4) -> x1.25 (Boe). Jumping straight to
  x1.25 at slot 3 would make it hit harder than its HP step
  justifies against early player HP pools.
- Pressure damage plateaus at 17 for both slots on purpose;
  differentiate by pattern and cadence instead (slot 3 single-
  target 9.5s, slot 4 wider/all-fighter 9s, Boe shipped "all"
  8.5s). Tells 1.45s -> 1.4s, still well clear of the 1.2s
  PRESS_MIN_TELL floor — early bosses teach reading tells, so
  no tell in slots 1–5 should approach the floor.
- Party pools at four fighters (scale 0.60, x2.8): 1064 ->
  1680 -> 1792 -> 1904 -> 2016. Smooth; keep scale flat 0.60
  across the whole early span, as shipped.
- Rewards grow slower than Cookie -> Bram (+75% XP) and match
  the flat HP: +9%/+9%/+8% XP, crowns per 100 HP ~26 (Bram 25,
  Boe 28), so neither new boss is a farm relative to neighbours.
- Poise: Bram's 320 is an early-game exception, not a band to
  fill. If slots 3–4 get poise, cap at 340–360 and keep the
  stagger window no longer than Bram's 1.5s, or the flat HP
  span inverts and slot 4 becomes the easier kill.

Flags: numbers only — no kit, zone, seed, spawn key or
migration proposed, and no shipped number changes. Any draft
for slot 3/4 carrying HP outside 620–660 / 660–700, pressure
above 17, or a tell under 1.4s should be retuned to this band
before merge; above 700 slot 4 crowds Boe, below 620 it
undercuts Bram and breaks the approved harder-each-time order.

## Slice 10 — Boss rewards curve vs HP (whole ladder, slots 1–15)

Method: shipped anchors from web/src/game/data/bosses.ts, proposed
slots from slices 4, 7, 8 and 9. Rewards are granted once per
character per world (bosses.ts header), so this curve prices
progression, not farming — a generous boss cannot be re-run for
XP/crowns, but it can still skip a level band or flood the crown
economy once.

| Slot | HP | XP | Crowns | XP/100 HP | Crowns/100 HP |
|------|----|----|--------|-----------|---------------|
| 1 Cookie (shipped) | 380 | 400 | 80 | 105 | 21 |
| 2 Bram (shipped) | 600 | 700 | 150 | 117 | 25 |
| 3 (slice 9) | 640 | 760 | 165 | 119 | 26 |
| 4 Rusk (slice 9) | 680 | 830 | 180 | 122 | 26 |
| 5 Boe (shipped) | 720 | 900 | 200 | 125 | 28 |
| 6 (slice 4) | 815 | 1050 | 240 | 129 | 29 |
| 7 (slice 4) | 920 | 1250 | 290 | 136 | 32 |
| 8 (slice 4) | 1040 | 1500 | 345 | 144 | 33 |
| 9 (slice 4) | 1175 | 1800 | 415 | 153 | 35 |
| 10 (slice 4) | 1330 | 2100 | 500 | 158 | 38 |
| 11 Finlay (shipped) | 1500 | 2500 | 600 | 167 | 40 |
| 12 (slice 8) | 1800 | 3000 | 700 | 167 | 39 |
| 13 (slice 8) | 2160 | 3550 | 850 | 164 | 39 |
| 14 Grave King (shipped) | 2600 | 4200 | 1000 | 162 | 38 |
| 15 Stevie (slice 7 band) | 3050 | 5200 | 1250 | 170 | 41 |

Findings:
- Rewards deliberately outgrow HP: XP/100 HP climbs 105 -> ~165
  and crowns/100 HP 21 -> ~39 across the ladder, i.e. late bosses
  pay ~55% more XP and ~85% more crowns per unit of pool than
  Cookie. That is the right shape — player DPS grows faster than
  boss HP, so time-to-kill falls late; paying more per HP keeps
  reward per minute from collapsing. Do not flatten this to a
  constant rate.
- The proposed slots already interpolate monotonically between
  the shipped anchors in both ratios; no proposed slot is a
  reward spike or dip versus its neighbours. Stevie's shipped
  900 HP / 1100 XP / 250 crowns (122 / 28) sits exactly on the
  early curve, confirming slice 7: shipped Stevie is priced as a
  slot-5-era optional, and only the finale band (170 / 41) puts
  him at the top of both ratios.
- XP per crown drifts 5.0 (Cookie) -> 4.2 (Grave King/Stevie
  band): crowns get relatively more generous late. Flag, not
  fix: if crown sinks (building, vendors) do not scale into the
  late game, the last four bosses inject 1000–1250 each into an
  economy priced for 80–200; check sink prices before slot 12
  ships, not after.
- Whole-ladder totals if all proposed slots ship: 29,740 XP and
  6,965 crowns from bosses alone, of which slots 12–15 are
  14,950 XP / 3,800 crowns — half the boss economy in the last
  four kills. Any XP-to-level curve should be checked against
  that back-loading before tuning quest/elite XP (slice 11).

Rule proposed for any future boss draft: pick HP from its slot
band first, then XP = HP x era rate (early 1.15–1.25, mid
1.30–1.60 rising, late 1.60–1.70) and crowns = HP x era rate
(early 0.25–0.28, mid 0.30–0.38 rising, late 0.38–0.41), round
XP to 50 and crowns to 5–25. A draft more than 10% above its
era rate in either currency needs a stated reason (gear gate,
key boss); item rewards are priced separately and never traded
against XP/crowns below the band, or the boss reads as a tax.

Flags: proposal only — no shipped number, seed, DB or migration
change. Item-reward power (Finlay's full armour set, Grave King's
blade + pick) is outside this slice and may already be the real
late-game reward; if so, crown rates above are the ceiling, not
the target.

## Slice 11 — Elite rewards curve vs HP (and vs bosses)

Method: shipped anchors from web/src/game/play/mobs.ts (HP),
data/progression.ts MOB_XP and data/world.ts MOB_LOOT (crowns are a
guaranteed coin_crown roll for every elite below). Unlike bosses
(slice 10: once per character per world), placed mobs respawn after
150s (play/mobs.ts), so elite rewards price farming, not progression:
the rate per HP must stay well under the boss rate, or the best XP in
the game is standing next to one elite.

| Elite | HP | XP | Crowns | XP/100 HP | Crowns/100 HP |
|-------|----|----|--------|-----------|---------------|
| Witch (Mire, 10-13) | 140 | 80 | 30 | 57 | 21 |
| Warlord (Giant Forest, 1) | 300 | 120 | 60 | 40 | 20 |
| Kennelmaster (Kennels, 7-10) | 420 | 220 | 80 | 52 | 19 |
| Standard bearer (Wasteland) | 900 | 420 | 160 | 47 | 18 |
| Grave confessor (Wasteland) | 1100 | 600 | 220 | 55 | 20 |

Findings:
- The shipped elite curve is flat where the boss curve climbs:
  XP/100 HP 40-57 and crowns/100 HP 18-21 from zone 1 to the
  Wasteland, against bosses at 105 -> 167 XP and 21 -> 40 crowns
  (slice 10). That is correct for repeatable kills — an elite pays
  roughly one third of a boss's XP rate and, late, half its crown
  rate — and it should stay flat. Do not apply slice 10's era-rate
  climb to elites.
- Elites are not actually paid a premium over ordinary mobs per HP:
  a redcap pays 50 XP / 28 crowns per 100 HP, a necromancer 58 XP
  per 100 HP (150 XP, 260 HP), an undead knight 37 / 13. The elite
  premium is in the absolute payout, the guaranteed crowns and the
  item loot (steel, grave iron, last rites), not the rate. That is
  healthy: farming ordinary packs stays competitive, elites are a
  detour worth taking, neither dominates.
- Farming ceiling to watch: at a 150s respawn plus kill time, a
  grave confessor cycle is worth up to 600 XP / 220 crowns every
  few minutes once a player out-gears the Wasteland. If late-game
  crown sinks are thin (slice 10 flag), this repeatable 220 — not
  the one-time boss crowns — is the inflation risk. Proposal if it
  bites: diminishing guaranteed crowns on repeat elite kills within
  a session, never an XP cut (XP farming is the point of an elite).
- Warlord is the one rate outlier (40 XP/100 HP, the lowest elite):
  deliberate for zone 1 teaching, keep. Witch at 57 is the ceiling
  precedent; no new elite should exceed ~60 XP or ~22 crowns per
  100 HP without a stated reason.

Proposed rewards for the unshipped elites in slices 1-2, priced on
the flat elite rate (XP ~0.45-0.55/HP, crowns ~0.19-0.21/HP, rounded,
always below the zone's top elite and the nearest boss — rule 6):
- Gloamspoke (~160 HP, Giant Forest): 75 XP / 30 crowns — above a
  redcap (45/25), well below Warlord (120/60), so the forest's
  second elite never out-pays its top elite.
- Reedshank (~240 HP, Kingsroad): 115 XP / 45 crowns — below Cookie
  (400/80) by a wide margin, above a bandit pack's rate for the
  detour.
- Cairnclasp (620 HP proposed, Wasteland): 300 XP / 125 crowns —
  above undead knight (140/50), below standard bearer (420/160),
  keeping the Wasteland order knight < Cairnclasp < bearer <
  confessor in pay as in HP.

Rule proposed for any future elite draft: XP = HP x 0.45-0.55 and
guaranteed crowns = HP x 0.18-0.21, flat at every level; item loot
priced separately. A draft above 0.60 XP/HP or 0.22 crowns/HP is a
farm spot, not an elite, and needs Charlie's explicit say-so.

Flags: proposal only — no shipped number, loot table, seed, DB or
migration change. Side note from the same read: Game.ts's ELITES set
(kennelmaster, horse, standard_bearer, grave_confessor, witch) does
not include warlord, so whatever deeds/marks key off that set treat
the Warlord as an ordinary mob; worth the owner's eye, not changed
here.

## Slice 12 — Party-scaling reward split check (bosses vs mobs/elites)

Method: read-only check of the shipped split rules — boss pool
`bossHp` (data/bosses.ts) and full grant in `vm_boss_hit`, mob/elite
personal claims in `vm_mob_reward` with `vm_xp_split`
(web/server/schema.sql). No number changed; proposals only.

| Fighters | Boss pool x (scale 0.60 / 0.65) | Boss reward each | Mob XP each | Mob XP minted total | Material chance each | Crown chance each |
|----------|--------------------------------|------------------|-------------|---------------------|----------------------|-------------------|
| 1 | 1.00 / 1.00 | 100% | 100% | 100% | 100% | 100% |
| 2 | 1.60 / 1.65 | 100% | 62.5% | 125% | 50% | 100% |
| 3 | 2.20 / 2.30 | 100% | 47.6% | 143% | 40% | 100% |
| 4 | 2.80 / 2.95 | 100% | 38.5% | 154% | 40% | 100% |

Findings:
- Bosses: reward is never split — every eligible fighter gets the
  full XP, crowns and item set once per character, while the pool
  only grows x2.8–2.95 at four. Per-player reward per unit of own
  damage therefore rises x1.43 (scale 0.60) / x1.36 (0.65) at four
  versus solo: co-op is strictly the better-paid way to kill a boss.
  That is correct for once-per-character progression (slice 10) —
  splitting would punish grouping on the game's headline fights,
  and the minted total (x4 crowns in a four-player world) lands in
  four separate personal economies with personal sinks. Keep.
- Mobs/elites: XP divisor 1 / 1.6 / 2.1 / 2.6 is well shaped.
  Shipped mob HP does not scale with party size, so kill time falls
  roughly as 1/n and XP per minute per player still rises
  x1.25 / x1.43 / x1.54 at 2/3/4 fighters — grouping pays, but
  nobody gets solo XP for a quarter of the work. Total minted XP
  caps at 154%, so a party cannot quadruple progression. Keep the
  divisor; it also matches the boss pool shape (x1.6 at two), so
  both systems teach the same "second fighter adds ~60%" rule.
- FLAG — crowns are not split at all. In `vm_mob_reward` only
  `mat`-kind drops get the chance factor `max(1/n, 0.4)`;
  `coin_crown` is kind `coin`, so every eligible claimer rolls the
  full loot table chance for crowns (and consumables). For elites
  whose crowns are guaranteed (slice 11), that means a grave
  confessor pays 220 crowns to EACH of four fighters — 880 minted
  per kill, on a 150s respawn, killed roughly four times faster
  than solo — while its XP correctly falls to 231 each. This is
  the sharpest crown-inflation path found in slices 10–12, worse
  than the solo repeat-kill flagged in slice 11.
- Proposal (owner's call, needs a server change — not done here):
  split the crown AMOUNT by the same `vm_xp_split(n)` divisor,
  rounded, minimum 1 — grave confessor 220 / 138 / 105 / 85 each,
  minted total 220 / 275 / 315 / 340, mirroring the XP shape.
  Do not split by chance: a guaranteed drop becoming a coin-flip
  in a party reads as theft, while a smaller guaranteed share
  reads as a split purse. Consumables can stay unsplit (small,
  self-limiting); materials already split by chance with the 0.4
  floor, total minted 100% / 100% / 120% / 160% — generous at
  four but materials feed crafting sinks, keep.
- Legacy `vm_loot` path pays the claimer in full and only shares
  quest kill credit; fine while it remains the solo/legacy path,
  but if a shared world ever falls back to it, the first claimer
  takes the whole elite purse — worth a guard note for MP owners.

Rule proposed: any future party reward follows one of the two
shipped shapes — once-per-character rewards pay in full to each
fighter (bosses), repeatable rewards split by `vm_xp_split(n)`
(XP today, crowns proposed). Nothing repeatable should pay in
full per claimer; that combination (repeatable + unsplit +
guaranteed) is the inflation signature to reject in review.

Flags: proposal only — no shipped number, loot table, seed, DB or
migration change; the crown-split proposal touches server SQL and
needs its owner's approval and migration route before anyone
implements it.

## Slice 13 — Elite item-loot value check

Method: read-only pricing of shipped `MOB_LOOT` (data/world.ts) at
shop `value` (data/items.ts; selling pays 30%), expected value over
drop chance. Crowns from slice 11 for comparison. No number changed.

| Elite | HP | Crowns | Item EV (shop value) | Item EV / 100 HP | Total value / 100 HP | Liquid if vendored* |
|-------|----|--------|----------------------|------------------|----------------------|---------------------|
| Warlord | 300 | 60 | 45 (2 iron, ½ steel, ½ draught) | 15 | 35 | 74 |
| Witch | — | 30 | 11 (0.6 widowsveil, 0.2 ember shard) | — | — | 33 |
| Kennelmaster | 420 | 80 | 150 (2 steel, 2 draughts, 3 hound hide) | 36 | 55 | 125 |
| Standard Bearer | 900 | 160 | 360 (3 grave iron, banner, last rites) | 40 | 58 | 268 |
| Grave Confessor | 1100 | 220 | 500 (3 grave iron, 5 grave dust, 2 last rites) | 45 | 65 | 370 |

*Liquid = crowns + 30% of item EV, i.e. what a farmer who vendors
everything actually mints. Crafting use is worth more than vendor.

Findings:
- Item loot, not crowns, is the larger half of a late elite's pay:
  item EV is 75% of crowns for the Warlord but 188% (Kennelmaster),
  225% (Bearer) and 227% (Confessor). Slice 11's flat crown rate is
  therefore only half the reward curve — total value per 100 HP
  climbs 35 -> 65, an era climb like the bosses', hidden in items.
  That is defensible (items feed crafting sinks, crowns don't), but
  it should be a stated choice, not an accident of loot tables.
- The real farm risk is guaranteed rare materials, not value: both
  Wasteland elites drop 3 grave iron at chance 1 on a 150s respawn.
  One kill is a grave-iron helm (3) or three quarters of a grave
  weapon (4); two kills fund a weapon plus change, bypassing the
  tier-7 graveiron veins (yield 2, Soulbreaker-gated) and the
  one-time caches. The Confessor also guarantees 2 epic Last Rites
  draughts (140 shop value each) per kill — the best heal in the
  game becomes a respawn timer, undercutting its level-14 recipe.
- Party play multiplies this (slice 12 mechanics): materials split
  by chance with a 0.4 floor, so four fighters mint an expected
  4.8 grave iron per Confessor kill versus 3 solo; consumables are
  unsplit, so each fighter gets both Last Rites — 8 epic draughts
  minted per kill. Combined with slice 12's unsplit 220 crowns
  each, a four-player Confessor farm is the single richest repeatable
  loop found in slices 10–13.
- Early elites are healthy: Warlord/Witch items are chance-based,
  tier-appropriate and worth less than their crowns; Kennelmaster's
  guaranteed steel/hide is generous but feeds level-7 crafting the
  player is actively doing, and hound hide has no other rich source.

Proposals (owner's call; no shipped retune without approval):
- Rule for future elite drafts: item EV at shop value <= 150% of
  guaranteed crowns, and at most ONE guaranteed rare-tier material;
  further copies at chance <= 0.5. Guaranteed epic consumables:
  at most 1, and only on the zone's top elite.
- If the Confessor/Bearer farm bites, the smallest change that
  preserves the kill feel: keep 2 grave iron + 1 last rites
  guaranteed, move the 3rd grave iron and 2nd last rites to 0.5
  chance (Confessor item EV 500 -> 400, still the richest elite).
- Unshipped elites from slices 1–2, priced inside the rule:
  Gloamspoke ~30 crowns of items (e.g. 1 ember shard at 0.5 +
  widowsveil), Reedshank ~45 (1 steel at 0.5 + draught at 0.5),
  Cairnclasp <= 180 (2 grave iron guaranteed is over the one-rare
  rule — propose 1 guaranteed + 1 at 0.5, plus grave dust).

Flags: proposal only — no shipped loot table, seed, DB or migration
change. Item values are shop prices; if vendor sell rate or recipe
costs move, re-price this slice before acting on it.

## Slice 14 — Quest XP vs boss/elite rates

Method: read-only pricing of shipped `QUESTS` (data/quests.ts, 31
quests) against `LEVEL_XP` steps (data/progression.ts) and slices
10–11 boss/elite rates. No number changed.

| Band | Quests | XP | Crowns | Typical pay vs one level step at gate |
|------|--------|----|--------|---------------------------------------|
| Main road (7) | bell→wasteland | 6,030 | 1,660 | 80–250% early, 96–181% from Causeway on |
| Side (24, one Ashen branch exclusive) | levels 1–17 | 6,460–6,660 achievable | 1,706–1,826 | 35–70% at levels 1–11, decaying to 20–29% in chapter 2 (levels 15–17) |
| All one-time quests | — | 12,490–12,690 achievable | 3,366–3,486 | alone reaches level 16 (12,350) |
| Shipped bosses (6, slice 10) | Cookie→Grave King + Stevie | 9,800 | 2,430 | — |
| Quests + bosses | — | ~22,300–22,500 | ~5,800–5,900 | reaches level 20 (21,850) |

Findings:
- The one-time economy is front-loaded by design or accident:
  every quest and boss in the game funds level 20 of a 100 cap
  (1,261,330 total XP). Levels 21–100 are therefore almost
  entirely repeatable mob/elite XP at slice 11's flat
  0.45–0.55 XP/HP — at level 24's 4,010 step that is roughly
  7,300–8,900 HP of kills per level, before party split. If the
  100 cap is meant to be reachable in hundreds of hours, quest
  XP cannot stay a level-1–17 system; future chapters need
  main-road quests paying 100%+ of a step at their gate, or the
  cap is a grind wall. Stated, not solved, here.
- Main-road pay is healthy and deliberately spiky: Caller Cookie
  250 XP at level 1 is 2.5 level steps, and it stacks with
  Cookie's own 400 boss XP — the teaching arc catapults the
  player to the level-5 Kennelmaster gate, which is correct.
  The same double-dip at the finale (q_wasteland 3,000 + Grave
  King 4,200 = 7,200, about 4.3 steps at level 14) is the
  richest one-time moment in the game; keep, it is the ending.
- Quest pay dwarfs the elite it sends you to: q_collar pays 600
  XP for a Kennelmaster worth ~210 elite XP (slice 11 rate), and
  q_witches 500 for two witches. That is right for one-time
  content — the quest, not the kill, is the reward — but it
  means elite XP tuning (slice 11) barely moves levelling speed
  while quests remain; it only governs the post-quest grind.
- Chapter-2 side quests decay: Last Drummer / Rib Causeway /
  Bone Gate Watch pay 480/420/650 at levels 15–17, only
  20–29% of a step versus 35–70% for levels 1–11 side work.
  Their crown rate decays the same way (80–120 vs q_last_rites
  300 at level 15). Either they are intended filler, or they
  were priced before the step curve steepened.
- The Ashen branch is a clean stated trade: truth 300 XP/180
  crowns vs mercy 500 XP/60 crowns — XP for crowns at roughly
  1.7 crowns per 10 XP forgone. No change proposed; it is the
  only quest choice priced as a choice.

Proposals (owner's call; no shipped retune without approval):
- Rule for future quest drafts: main-road 100–150% of one level
  step at gate level (teaching quests may exceed), side quests
  35–55%, chapter finales may double-dip with their boss.
- If chapter-2 side pay is not deliberate filler, lift to the
  40% line: Last Drummer 480→740, Rib Causeway 420→820, Bone
  Gate Watch 650→900 XP, crowns pro-rata (~140/160/165). Seed
  change, owner's approval and migration route required.
- Any chapter-3 quest plan should state its level funding
  explicitly (which levels its XP buys), given the level-20
  one-time ceiling above.

Flags: proposal only — no shipped quest, seed, DB or migration
change. Mob-kill XP earned during quests is excluded throughout,
so real levelling is somewhat faster than the table.

## Slice 15 — Crown sinks vs minted totals

Method: read-only pricing of shipped `SHOPS` (data/shops.ts, 7
shops) and item values (data/items.ts) against slices 10/12/14
minted totals. No number changed.

| Source / sink | Crowns | Notes |
|---------------|--------|-------|
| Quests (slice 14) | 3,366–3,486 | one-time, achievable |
| Shipped bosses (slice 10) | 2,430 | one-time per character |
| Caches (data/explore.ts, 15) | 935 | one-time |
| Vein walls (data/mining.ts, 5) | 690 | one-time |
| One-time minted subtotal | ~7,420–7,540 | before mob coin, elite crowns, sales |
| Repeatable minted | elite 60–220/kill (slice 11), mob coin, selling loot at 30% of value | uncapped; grave confessor 220 per 150s respawn is the extreme (slices 12–13) |
| One of everything in every shop | 1,910 | Corrin 45, market 34, Holt 859, Brannoc 610, Ox 55, Maree 77, Liss 230 |
| Plausible one-time kit | ~860 | steel sword 320 + iron set 420 + iron shield 120 |
| Priciest repeatable shop item | 90 | greater draught at Liss; rot tonic 40, draught 28 |
| Other shipped sinks | 25-crown road toll (optional, fight instead) | enchanting costs materials only; crafting, repair and reforging charge no crowns |

Findings:
- The sink side is roughly a quarter of one-time minting, and
  almost all of it sits in Harrenvale (Holt + Brannoc = 1,469 of
  the 1,910 basket). No shop exists in hunt, waste or citadel
  zones, so crowns earned from Boe onward — including the Grave
  King's 1,000 and q_wasteland's 800 — have literally nothing
  new to buy. This confirms the gameplay audit's "no sink after
  Harrenvale's steel" with current numbers.
- The design target of unspent crowns ≤ 3,000 at the epilogue
  (quest map §7) is unreachable by spending: a completionist who
  buys one of everything still holds ~5,500 one-time crowns,
  before any repeatable income. Either the target assumes sinks
  that were never shipped (reforging 200/400/800/1,600 and
  enchanting 60–300 in the same document), or it should be
  restated. Do not tune minting down to meet it — slices 10/14
  show quest/boss crown rates are internally consistent; the
  missing side is sinks.
- Consumables cannot close the gap at current prices: burning
  the ~4,600-crown surplus after a full kit would take ~51
  greater draughts bought at Liss, in a game whose shipped
  bosses pay 80–1,000 crowns once. Late-game consumable pricing
  (last rites value 140, not sold anywhere) is the obvious
  repeatable sink if a waste/citadel vendor is added.
- Selling is a second mint, not a sink: at 30% of value, the
  guaranteed elite items of slice 13 convert straight back into
  crowns (grave iron 60 → 18 each), so item-loot generosity and
  crown inflation are the same lever.

Proposals (owner's call; no shipped retune without approval):
- Add the missing late sink before adding more crown sources:
  a waste/citadel vendor selling last rites (~140), greater
  draughts and grave-iron-tier consumables, priced so a Grave
  King kill (1,000) funds roughly one boss attempt's supplies,
  not a stockpile.
- Give enchanting a crown component alongside materials
  (design doc already prices 60–300 by tier); it is the only
  repeatable, gear-scaled sink that grows with the player.
  Server change (vm_enchant / vm_mod_costs), owner's approval
  and migration route required — not done here.
- Restate or retire the ≤ 3,000 unspent target once a late sink
  ships; until then, treat ~5,500 unspent as the honest
  completionist baseline and do not cut quest/boss crowns.
- Rule for future content: any new one-time crown source over
  ~300 should name its intended sink in the same proposal
  (extends slice 10's crown-sink check before slot 12).

Flags: proposal only — no shipped shop, price, seed, DB or
migration change. Basket assumes one of each stocked item at
listed price or item value; duplicate consumable purchases and
mob-coin income excluded, both of which widen the surplus.

## Slice 16 — Ordinary mob XP/HP curve

Method: read-only join of shipped HP (play/mobs.ts, mirrored in
schema vm_mob_hp) with shipped XP (seed vm_mob_kinds), 29 kinds.
Elites (slice 11) and fauna shown for ordering only. No number
changed.

| Band | Kinds (XP/100HP) | Read |
|------|------------------|------|
| Early ordinary | soldier 33, wolf 35, boar 37, deserter 42, blackwolf 42, kennel hound 42, bandit 44, hound 44, goblin 47, redcap 50 | median ~42 |
| Mid ordinary | croc 39, drowned 40, black guard 41, keep knight 42 | flat |
| Late ordinary | undead knight 37, zombie 38, crypt dead 46, skeleton 48, necromancer 58, ghost 74 | two outliers |
| Fauna | deer 25, horse 29, mouse 33, rabbit 0 | below ordinary, correct |
| Elites (slice 11) | warlord 40 – witch 57, rule 45–55 | above ordinary median |

Findings:
- The ordinary curve is flat by design and that is right: median
  ~42 XP/100HP from wolf (34 HP) to undead knight (380 HP), so
  XP per kill grows through HP (10–14 early, 140 late) while the
  repeatable rate never climbs. That matches slices 11/14 —
  bosses carry the era climb (105→167) because they are
  once-per-character; anything on a 150s respawn must not.
- Ghost is the best XP/HP in the game: 96 XP on 130 HP = 74,
  a third above the grave confessor's 55, with 6 respawning
  waste spawns. Necromancer is next at 58 (150/260, 4 spawns).
  Both are keep-distance casters with high fire weakness
  (1.5/1.3), so some premium over the 42 median is earned —
  but an ordinary respawning mob paying above the elite ceiling
  inverts slice 11's ordering and makes ghost the default
  levels-21–100 grind target regardless of intent.
- The low end is coherent: wolf/soldier 33–35 are teaching
  kills, zombie 38 is slow and fire-weak (1.6). Undead knight
  at 37 is the one inversion — the toughest ordinary mob
  (380 HP, guard, hyper) pays below median; fine if it is a
  gatekeeper, wrong if the citadel is meant as a grind route.
- Consistency flag: rabbit has an XP row (0) and 6 spawns but
  no vm_mob_hp row (client HP 6) — the only kind missing from
  the server HP table. Harmless at 0 XP, but the plausibility
  bound's handling of an unknown kind should be confirmed.

Proposals (owner's call; seed change, no shipped retune without
approval):
- Cap ordinary XP at the elite ceiling: ghost 96→72 (55/100HP),
  necromancer 150→140 (54). Caster premium survives; inversion
  does not.
- Rule for future kinds: ordinary 35–50 XP/100HP, caster/keep
  premium to 55 maximum, fauna ≤33, elites 45–55 (slice 11),
  one-time bosses on their own climbing curve (slice 10).
- Undead knight 140→160 (42, the median) only if citadel
  grinding is intended; otherwise document it as a gatekeeper.
- Add the missing rabbit vm_mob_hp row (6) with the next
  approved seed/migration change — not done here.

Flags: proposal only — no shipped mob, seed, DB or migration
change. Rates ignore kill time, travel and loot value; ghost's
keep-distance behaviour already taxes melee uptime, which is why
the proposal caps it at the ceiling rather than the median.

## Slice 17 — Consumable heal-per-crown check

Method: read-only join of shipped heal/value (data/items.ts;
value = shop price, sell-back 30%) with shop stock
(data/shops.ts) and player HP (progression.ts: 100 + 9/level,
so 100 at level 1, 181 at 10, 271 at 20). No number changed.

| Item | Heal | Price | Heal/crown | Stocked |
|------|-----:|------:|-----------:|---------|
| Bandage | 28 | 6 | 4.7 | Corrin, market, infirmary |
| Harrenvale Loaf | 30 | 8 | 3.8 | market, Ox |
| Roast Meat | 42 | 12 | 3.5 | Ox |
| Hunter's Stew | 75 | 30 | 2.5 | Ox |
| Healing Draught | 60 | 28 | 2.1 | infirmary, Liss |
| Greater Draught | 110 | 90 | 1.2 | Liss (mire) only |
| Last Rites | 160 | 140 | 1.1 | nowhere — craft/loot |
| Rot Tonic | 25 | 40 | 0.6 | infirmary, Liss (+cleanse) |

Findings:
- Heal-per-crown falls monotonically with tier, which is the
  right shape (premium buys burst, not efficiency) — but the
  slope is steep: a bandage heals 3.8x more per crown than a
  greater draught. A full level-20 refill (271 HP) costs
  ~60 crowns in bandages (one stack of 10 = 280 heal) against
  270 in greater draughts or 280 in last rites. With no use
  cooldown in the useItem path, nothing but click count and
  the 40-stack pack limit stops bandage spam being the
  optimal heal at every level; draughts are a convenience
  tax, not a tier.
- Food is the middle lane and correctly priced for it: loaf/
  roast/stew at 2.5–3.8 also carry nourish (24/28/45), so
  their heal premium over bandages is paid for by hunger.
  Crafted-only food beats shop food (bone broth 55/16 = 3.4,
  marrow pie 65/20 = 3.3, boar roast 90/36 = 2.5) — crafting
  is rewarded, consistent with makerHeal on top.
- The top of the curve is unreachable by purchase: last rites
  (160 heal, 59% of a level-20 pool) is stocked nowhere, and
  greater draughts only at Liss in the mire — there is no
  heal vendor in hunt/waste/citadel, the same late-sink gap
  as slice 15. A Grave King attempt at level 20 currently
  restocks from bandages or a trip back to the mire.
- Rot tonic at 0.6 heal/crown is fine: the price is for the
  cleanse, and it should never be compared as a heal.

Proposals (owner's call; no shipped retune without approval):
- Flatten the slope, don't invert it: bandage 6→9 crowns
  (3.1/crown) or heal 28→20 (3.3), keeping it the cheapest
  heal but not 4x the top tier. Alternatively give bandages
  a short use lockout (e.g. 3s, draughts instant) so burst
  is what the premium buys — a code change, owner's call.
- Stock last rites at the slice-15 late vendor at its shipped
  140 value; greater draughts at the same vendor at 90.
  One boss kill then funds roughly one attempt's draughts,
  as slice 15 proposed.
- Rule for future consumables: shop heal 4.5→1.0 heal/crown
  falling with tier, food priced 20–30% worse than the
  same-tier draught for its nourish, cleanse/utility priced
  on the effect with heal as a rider.

Flags: proposal only — no shipped item, price, shop, seed, DB
or migration change. Rates ignore makerHeal (crafted heals
scale up), hunger value beyond the note above, and pack-slot
pressure, which is the one real cost of bandage spam.

## Slice 18 — Weapon DPS vs mob HP time-to-kill bands

Method: read-only. Shipped weapon damage (data/items.ts) through
each family's shipped light-chain bot formula (movesets.ts for
sword/mace/spear; dagger.ts, axe.ts, greatsword.ts for their own
tempos/multipliers), against shipped mob HP (play/mobs.ts).
Perfect-uptime dummy numbers: real fights run longer (dodging,
guard, stamina delay 0.4–0.8s before 32/s regen). No number
changed.

Light-chain DPS per point of weapon damage: dagger 2.96, spear
2.06, sword 2.00, mace 1.93, axe 1.62, greatsword 1.53. The
item table already compensates: at steel tier, sword 26→52 DPS,
dagger 19→56, greatsword 35→54 — a spread of only ~8% across
families whose headline damage differs by 84%. Grave tier:
dirk 28→83, sword 39→78, axe 44→71 (axe lowest single-target,
paid for by cleave). The uniques are not a tier skip:
Crownbreaker 50→81 and Grave King's Blade 52→80 sit just
2–4% over the grave iron sword's 78.

| Era pairing | Weapon DPS | Target HP | Perfect-uptime TTK |
|-------------|-----------:|----------:|-------------------:|
| Stone knife → wolf/goblin | 30 | 34/30 | ~1.1s |
| Copper sword → bandit/boar | 28 | 55/70 | 2.0–2.5s |
| Iron sword → deserter / Warlord | 38 | 110 / 300 | 2.9s / 7.9s |
| Steel sword → witch / keep knight / Kennelmaster | 52 | 140 / 260 / 420 | 2.7 / 5.0 / 8.1s |
| Black iron → skeleton / necromancer | 66 | 150 / 260 | 2.3 / 3.9s |
| Grave iron → undead knight / bearer / confessor | 78 | 380 / 900 / 1,100 | 4.9 / 11.5 / 14.1s |
| Bosses at era weapon | 38–78 | Bram 600 → Grave King 2,600 | 15.8 / 13.8 / 22.7 / 33.3s |

Findings:
- Ordinary TTK is flat across the game by construction: weapon
  DPS grows x2.8 (copper 28 → grave 78) while era mob HP grows
  in step, holding perfect-uptime kills at ~2–5s from bandit to
  undead knight. That matches slice 16's flat XP/HP — neither
  grind speed nor kill feel inflates late; bosses and elites
  carry the escalation (8–14s elites, 14–33s bosses at perfect
  uptime, so roughly 30–90s real solo boss fights).
- Boe is the shortest boss by TTK (13.8s perfect) despite
  sitting after Bram (15.8s), because the steel jump (+37% DPS
  over iron) outruns his HP step (600→720, +20%). Consistent
  with slice 9's flat Bram→Boe span; a player who buys steel
  before Boe shortens the fight, which is a gear reward, not
  a defect — but it means Boe's difficulty must come from
  mechanics, not pool.
- Stamina does not gate the light chain at sword tempo:
  ~30 stam/s spent vs 32/s regen (after the delay), pool
  100+3/level. Dagger is the efficiency outlier at ~22 stam/s
  for the top DPS — paid for by the shortest reach (range
  1.55 + 0.4–0.55 reach) and narrowest arc, so the trade is
  positioning risk. Axe/greatsword spend ~32/s for the lowest
  single-target DPS; their payment is arc/cleave and poise.
- Headline damage misleads by family (a 35 greatsword ≈ a 26
  sword); any future weapon draft quoted on damage alone will
  misprice by up to ~90%. Drafts should quote bot DPS.

Proposals (owner's call; no shipped retune without approval):
- TTK bands for future drafts, perfect-uptime at era weapon:
  ordinary 2–5s, elite 8–15s, boss 15–35s rising by slot.
  A draft outside its band should say why (mechanics-led
  plateau, gear-gate, teaching fight).
- Family rule: same-tier light-chain DPS within ±10% of the
  tier's sword; dagger may sit at the top of that band only
  while its reach/arc stay the shortest; axe/greatsword may
  sit at the bottom only while cleave/poise stay exclusive.
- Tier rule: next weapon tier +20–30% DPS over the last
  (copper→iron +36% and iron→steel +37% are the steep steps;
  steel→black iron +27%, black iron→grave +18% are the
  template). Uniques ≤ +5% over their tier's best shop/craft
  weapon, as Crownbreaker/Grave King's Blade already are.
- Quote bot DPS (family formula) alongside damage in every
  future weapon/elite/boss draft, extending slice 5's
  state-your-context rule.

Flags: proposal only — no shipped weapon, mob, seed, DB or
migration change. Bot DPS ignores crit/backstab (dagger x2
opening), element/fire-weak, guard factors, heavies (x1.6),
enchanting (+10–18%) and party scaling; all raise real DPS
above the table, none change the ordering.

## Slice 19 — Armour defence vs mob damage: hits-to-die

Method: read-only. Shipped set defence (data/items.ts) through
armourCut = defence/(defence+60) (data/progression.ts), player
HP 100+9/level (statsFor), against shipped mob attack damage
(play/mobs.ts), rounded as Game.ts rounds. Era levels are
indicative (slice 14: quests+bosses reach ~level 20). No number
changed.

Set totals and what they buy: leather 12 (cut 17%, eHP x1.20),
iron 24 (29%, x1.40), hound 29 (33%, x1.48), steel 35 (37%,
x1.58), black knight 46 (43%, x1.77), grave iron 79 (57%,
x2.32; +sturdy on all five pieces 89, x2.48). Tier steps in
effective HP: leather->iron +17%, iron->steel +13%, steel->BK
+19%, BK->grave +31% — the grave jump is the steepest armour
step in the game, roughly double the grave weapon step (+18%,
slice 18), so the Wasteland gear gate is defensive first.

| Era pairing | HP / defence | Hit taken | Hits to die |
|-------------|-------------:|----------:|------------:|
| Lvl 2 leather vs wolf bite 8 / bandit slash 11 | 109 / 12 | 7 / 9 | 16 / 13 |
| Lvl 8 iron vs deserter 13–14 / Warlord slam 26 | 163 / 24 | 9–10 / 19 | 17–19 / 9 |
| Lvl 12 steel vs witch hex 22 / keep knight cleave 32 | 199 / 35 | 14 / 20 | 15 / 10 |
| Lvl 16 BK vs skeleton 26–28 / zombie slam 34 | 235 / 46 | 15–16 / 19 | 15–16 / 13 |
| Lvl 20 grave vs undead knight 34–42 / bearer plant 48 | 271 / 79 | 15–18 / 21 | 16–19 / 13 |
| Lvl 20 steel (skipped tiers) vs bearer plant 48 | 271 / 35 | 30 | 10 |

Findings:
- Hits-to-die is flat across the whole game by construction,
  the mirror of slices 16/18: player eHP grows x4.8 (lvl 2
  leather ~131 to lvl 20 grave ~628) while era mob damage
  grows x5.3 (wolf 8 to undead knight 42), so an era ordinary
  light hit always costs 6–8% of the bar (13–19 hits) and the
  era heavy/elite hit 8–12% (9–14 hits). Nothing shipped
  one- or two-shots an era-geared player; the single biggest
  mob hit in the game (standard bearer plant, 48) is 8% of a
  grave-geared bar and still only 11% in steel. Difficulty
  therefore has to come from tells, adds and pressure rate —
  consistent with slice 5's tell floors — never from raw hit
  size, and any future draft quoting a hit above ~15% of the
  era bar is proposing a new damage class, not a tuning tweak.
- Hound (29) sits below steel (35) at higher value (1,100 vs
  980): a deliberate sidegrade, trading ~6% eHP for Pack
  Runner's +25% stamina regen. Fine as designed; worth saying
  in the set's description so it does not read as a strict
  upgrade path.
- FLAG — shields have no tier. gearDefence() excludes the
  off-hand slot ("the shield works by blocking"), and blocking
  is a flat x0.3 damage / x0.9 stamina for any shield. So the
  stump shield (10 crowns, +6 defence), iron heater (120, +10)
  and steel kite (280, +14) are mechanically identical, and
  their "+N defence" descriptions describe a number that
  never enters the formula. Either the defence should count
  (steel set + kite = 49, cut 37%->45%, ~+15% eHP — a real
  build choice against two-handing) or block quality should
  scale by tier (e.g. x0.35/0.30/0.25), or the descriptions
  should stop quoting defence. Owner's call; no shipped
  change made here.
- Block stacking is very strong late: shield block then grave
  armour turns the 48 plant into 6 (88% total cut), bare block
  into 13. The limiter is stamina (0.9x damage: 43 of a ~157
  pool at level 20, so ~3–4 such blocks) and the guard-break
  rule restoring the full unblocked hit — the real spike in
  the system is a broken guard, not any single mob hit.

Proposals (owner's call; no shipped retune without approval):
- Hits-to-die bands for future drafts at era gear/level:
  ordinary light 13–19 hits (6–8% of bar), ordinary heavy /
  elite 9–14 (8–12%), boss pressure hits inside the elite
  band. A draft outside its band should say why.
- Armour tier rule: next set +13–20% eHP over the last (the
  shipped template except BK->grave +31%); a bigger jump
  should be named a gear gate, as grave iron in effect is.
- Resolve the shield tier flag above before any new shield is
  drafted; until then quote shields on block factor, not
  defence, extending slice 18's quote-the-real-number rule.

Flags: proposal only — no shipped armour, mob, seed, DB or
migration change. Ignores marks.guard, talents, Last Stand,
iframes and party scaling; boss attack damage lives outside
play/mobs.ts and is not covered here (proposed boss pressure
27–34 from slices 8–9 would land inside the elite band).

## Slice 20 — Bow / staff ranged DPS vs melee

Method: read-only. Shipped bow/staff damage (data/items.ts),
bow multipliers (systems/combat/bow.ts), Ember cast table
(systems/combat/staff.ts) and Game.ts swing timing. Neither
family has a movesetFamily, so both swing the old shared chain
(light 0.38/0.38/0.5s, heavy 0.62s, swingScale 1) — a staff's
moveset:"spear" item field does not reach attackOf(w.family).
Same bot convention as slice 18 (chain time + 0.45x0.25 reset
per blow), base numbers before level power. No number changed.

Bow light-chain DPS per point of damage is 1.94 (multipliers
1/1/1.1 over 1.60s), 97% of the sword's 2.00. The item table
then gives the bow MORE damage than the same-tier sword, so
ranged pays no DPS tax at all until the path ends:

| Tier | Bow DPS (range) | Sword DPS | Bow vs sword |
|------|----------------:|----------:|-------------:|
| 2 | Hunting 23 (9m) | — | — |
| 3 | Oak Longbow 33 (10.5m) | Copper 28 | +18% |
| 4 | Horn Recurve 43 (11.5m) | Iron 38 | +12% |
| 5 | Ironwood Warbow 56 (13m) | Steel 52 | +8% |
| 6 | Emberstring 64 (13.5m) | Black Iron 66 | -3% |
| 7 | — no bow — | Grave Iron 78 | archer ends at 82% |

Staff Ember is the opposite shape: burst comparable to an era
sword, sustained almost nothing. Ember damage is flat
14 x staff power (16 ash -> 28 grave; Kindling talents to x1.6
on top), cast action 0.5s, cooldown 0.6->0.4s, breath cost
8->6 against a pool of 30+2/level refilling at 1.2/s in combat:

| Staff (unlock) | Ember hit | Burst DPS | Casts/pool | Sustained DPS |
|----------------|----------:|----------:|-----------:|--------------:|
| Ash (lvl 3) | 16 | 27 | 4 | 2.4 |
| Oak (lvl 6) | 18 | 33 | 5 | 3.1 |
| Ironwood (lvl 9) | 21 | 42 | 6 | 3.6 |
| Amethyst (lvl 12) | 24 | 48 | 8 | 4.8 |
| Grave Iron (lvl 15) | 28 | 56 | 9 | 5.6 |

Staff melee is a fallback, not a rotation: old-chain factor
2.00 on 6-20 damage is 12-40 DPS, about half the era sword.

Findings:
- The bow's real price is aim, not damage: arc 0.22 rad
  (~13 degrees) against the sword's 1.2, one foe per arrow
  (two at full draw) against a cleaving sweep, and no shield.
  That may be price enough — but archery.test.ts says "a bow
  trades damage for reach: weaker than a same-tier sword"
  while only asserting warbow < steel x1.15, and the warbow
  (29) is in fact stronger than the steel sword (26). The
  stated design rule and the shipped table disagree; one of
  them should be corrected so future bow drafts price against
  the intended rule. Owner's call which.
- Full-draw spam is the bow's best single-target DPS, unlike
  melee: heavy is strikeDamage x1.6 times bow dmgMul 1.15 =
  x1.84 per 0.62s, factor 2.51 vs light 1.94 (+29%), plus
  +3m reach and pierce 2 (sword heavy is only +9% over its
  light chain). Stamina is the only brake: ~31/s at hunting
  tier against 32/s regen, ~37/s at warbow, so early bows
  full-draw forever and late bows drain the pool. If quick
  loose is meant to be the sustained shot and full draw the
  opener, the numbers currently say the reverse.
- Ember does not scale with level power (statsFor power
  x1.57 at level 20 multiplies every weapon swing, bow
  included, plus Deadeye marks to +15% for arrows), so the
  mage falls further behind the longer the game runs: grave
  Ember burst 56 base against grave sword 78 base becomes
  56 against ~123 at level 20 before talents. Kindling x1.6
  closes most of it (90) only for a fully invested mage.
  Ember is therefore an opener/burst tool (9 casts, 252
  damage, then 5.6 DPS) wearing a primary-weapon costume;
  a mage main currently needs the staff-melee fallback at
  half sword DPS for most of a long fight.
- Both ranged paths end early or thin: no tier-7 bow (the
  archer's last upgrade is tier 6, 82% of grave sword DPS,
  partly paid back by Emberstring's fire element), and the
  grave staff's 1,600-crown value is the dearest weapon in
  the table for the weakest sustained output.

Proposals (owner's call; no shipped retune without approval):
- State the ranged rule explicitly and draft to it: either
  bow light DPS 85-95% of same-tier sword (current table
  97-118%, so trim bow damage or accept and rewrite the test
  comment), with the missing tier-7 bow drafted at ~70 DPS
  (damage ~36 at the current factor) if the path is to reach
  the Wasteland era.
- Decide full draw's job: if sustained, keep and say so; if
  opener, its factor should sit at or below the light chain
  (dmgMul ~0.9 at current timing) with pierce/reach as the
  payment.
- Give Ember a scaling term before drafting mage content on
  it — e.g. emberDamage x statsFor(level).power like every
  swing, or staff power rising to x2.6 at grave — and quote
  burst and sustained DPS separately in future staff drafts,
  extending slice 18's quote-the-real-number rule. A primary
  ranged weapon should sustain at least ~50% of era sword
  DPS; Ember currently sustains 7-9%.

Flags: proposal only — no shipped bow, staff, Ember, seed, DB
or migration change. Ignores crits, fire-weak element bonus,
Wildfire splash, Kindled Blade, enchanting and party scaling;
all raise real numbers, none change the ordering. Boss/elite
poise per arrow (2 light / 5 heavy) not assessed here.

## Slice 21 — Stamina economy: swings, rolls, blocks, sprint

Pool is 100 + 3/level (100 at level 1, 157 at 20, Fleet talent
+30 more). Regen is 32/s after a delay each spend resets
(0.7s swing, 0.6s roll, 0.8s blocked hit, 0.4s sprint), 10/s
while blocking. Swing cost is round((stamLight x1.4 or
stamHeavy x1.3) x family multiplier + 2):

| Weapon (typical) | Light | Heavy | Lights/full pool lvl 1 |
|------------------|------:|------:|-----------------------:|
| Steel dagger (6/12) | 10 | 18 | 10 |
| Sword, any tier (10/20) | 16 | 28 | 6 |
| Axe (12/24) | 19 | 33 | 5 |
| Mace (12/24, x1.06/1.05) | 20 | 35 | 5 |
| Steel greatsword (15/30) | 23 | 41 | 4 |
| Grave King's Blade (11/22) | 17 | 31 | 5 |

A roll costs a flat 20 (dagger quickstep 12) with a gate of 12:
below 12 no roll at all, at 12-19 the roll clamps the pool to 0.
Blocking costs per hit 0.9 x damage with a shield, 1.1 x for a
greatsword half-guard, 1.3 x bare — so the biggest shipped mob
hit (48, slice 19) costs 43 stamina shielded, 62 bare: 43%/62%
of a level-1 pool, 27%/40% at level 20. Guard break at 0 takes
that hit uncut plus a 0.9s stagger (riposte flag). Sprinting in
combat drains 11/s (gallop 6/s), free out of combat; a full
pool is ~9s of combat sprint at level 1, ~14s at 20.

Findings:
- Stamina never paces a single chain, only chain-plus-escape:
  regen cannot start during a chain (0.7s delay vs 0.36-0.58s
  swings), so a sword's two chains cost 96 of 100 and leave
  nothing to roll with; the intended rhythm is two chains,
  ~1.1s pause for one more swing (0.7 delay + 0.4 refill),
  ~3.7s for a full pool. That is a healthy souls-like beat,
  but it means boss TTKs in slice 18 (15-35s perfect-uptime)
  are really ~40-55% uptime once rolls and pauses are priced:
  quote boss fights at 30-60s of player time, not 15-35s.
- Weapon tier does not buy stamina: stamLight/Heavy are flat
  per family across tiers (sword 10/20 copper to grave), so
  the pool growing 100 -> 157 is the only easing, worth about
  two extra sword lights by level 20. Uniques quietly break
  the family rule in the player's favour (Grave King's Blade
  17/31 vs steel greatsword 23/41; Smacko 6/13) — good reward
  design, but it should be a stated unique-weapon lever, not
  an accident future drafts copy at random.
- The roll is priced as 1.25 sword lights but gated below its
  cost, so the last roll is discounted (12 stamina buys a 20
  roll and an empty pool). Combined with Slipstream refunding
  the full roll cost on a clean dodge, skilled play makes
  rolling nearly free while blocking the same 30-damage hit
  costs 27 shielded: defence pricing currently says always
  roll, never block, unless the attack cannot be rolled.
  Bulwark (x0.55 at rank 3) and the Black Knight set (x0.5)
  stack to x0.275, making shield block 0.25 x damage — the
  only build where blocking competes, and it is a 5-piece set
  plus 3 talent points against a free discipline.
- Cost-reduction stacking has no floor and the gates do not
  scale: Light Feet x0.55 and Ghoststep mark x0.65 make a roll
  cost 7.2, but the fixed 12 gate still refuses it at 8-11
  stamina; likewise swings gate at half cost, so a discounted
  swing is refused sooner than its price implies. Minor, but
  the gate should be min(gate, actual cost) wherever a
  discount applies.
- Sprint is the cheapest stamina sink per second (11/s vs
  ~38/s gross chain drain) and the only one suppressed regen
  applies to, so kiting to refill does not work while
  sprinting — correct, and worth stating as the rule that
  keeps the 32/s regen honest.

Proposals (owner's call; no shipped retune without approval):
- State the stamina bands for future drafts: light chain
  45-55% of an era pool, heavy 25-40%, roll ~20% (quickstep
  ~12%), shield block 0.8-1.0 x damage, regen refilling a
  full pool in 3-5s after a 0.6-0.8s delay; quote boss TTK
  with stamina uptime (~50%) alongside slice 18's raw TTK.
- Decide roll-vs-block pricing deliberately: either block
  cost down (shield 0.9 -> 0.6 x damage puts a 30 hit at 18,
  just under a roll) or Slipstream refunds half, so blocking
  is a real choice before endgame set bonuses.
- Scale the roll/swing gates by the discounted cost, and
  record unique-weapon stamina discounts as an intentional
  reward lever with a cap (~25% under family cost).

Flags: proposal only — no shipped stamina, talent, mark, seed,
DB or migration change. Ignores hunger regen scaling, Fleet/
Hound/Balanced/Heavy modifiers beyond the stacking note, and
parry (free). Party play does not share stamina; each fighter
paces their own pool.

## Slice 22 — Poise / stagger thresholds vs weapon poise

Three separate poise systems ship, and they do not agree.
(1) Ordinary mobs: only 7 kinds have a bar (`POISE` in
`systems/combat/poise.ts`, bar 600, hits-to-break by class):
wolf/goblin 1 light / 1 heavy, bandit/drowned 2/1,
black_guard 3/2, keep_knight/undead_knight 5/3. A blow
takes bar/hits, mace/greatsword x1.6; regen after 3s at
50%/s (full reset ~5s disengaged); break = 0.7s stagger,
bar refills. (2) Every other mob kind — including all
shipped elites (Warlord, Kennelmaster, standard bearer,
grave confessor) — has no bar and keeps the old rule: any
heavy outside hyper-armour (tell/active for `hyper:"attack"`,
active for `hyper:"active"`) staggers 0.7s. (3) Bosses:
only Bram (320, light 6 / heavy 42) and Grave King (520,
5/46) have `BOSS_POISE`; +25% bar per phase, regen
14-16/s after 3s, 8s immunity after a break, stagger
1.5s/1.25s. Moveset poise numbers (dagger 1-2, sword 1-2,
axe 3-6, greatsword 5-6, bow 2/5, charged 11-12) are
defined per swing but neither mob nor boss poise reads
them: both read only light-vs-heavy class (+ family x1.6
for mobs, nothing for bosses).

Hits to break, from full:
| Foe | Sword light | Sword heavy | Mace/GS light | Mace/GS heavy |
|-----|------------:|------------:|--------------:|--------------:|
| Wolf/goblin | 1 | 1 | 1 | 1 |
| Bandit/drowned | 2 | 1 | 2 | 1 |
| Black guard | 3 | 2 | 2 | 2 |
| Keep/undead knight | 5 | 3 | 4 | 2 |
| Any elite (no bar) | never | 1 | never | 1 |
| Bram p1/p2/p3 | 54/67/80 | 8/10/12 | same | same |
| Grave King p1/p2/p3 | 104/130/156 | 12/15/17 | same | same |

Findings:
- The ladder is inverted at the top: a keep knight needs
  3 heavies to stagger, a 1,100 HP grave confessor needs
  1. Elites are the easiest foes in the game to interrupt
  precisely because they were never given a bar. With
  slice 18 elite TTK 8-14s and heavy cadence ~1s, a
  heavy-only player can keep an elite staggered for most
  of the fight outside its tell/active windows.
- Mace bypasses the whole system: `onMobHit` staggers any
  mob 1.4s on any mace heavy (Smacko 1.1s), after and
  regardless of poise/hyper-armour. That is double the
  normal stagger, on the family already granted x1.6
  poise, and it makes the table above moot for mace
  users — including vs elites. Greatsword, the other
  x1.6 family, gets no such bypass, so the two guard-
  breaker families are not priced alike (slice 18 DPS
  already favours mace 1.93 over greatsword 1.53 factor).
- Family x1.6 rarely crosses a threshold: it saves one
  light on black guard/knights and one heavy on knights,
  nothing elsewhere. Quoting "+60% poise" overstates a
  benefit that is 0-1 hits; the moveset poise column
  (greatsword light 5-6 vs sword 1-2, a 3-5x gap) would
  differentiate families far more if anything read it.
- Boss poise is heavy-only in practice: 54-156 lights vs
  8-17 heavies, and light poise rate (~10-12/s at chain
  cadence) is below regen (14-16/s) once a 3s gap opens,
  so light chains contribute chip, never a break. That
  is a defensible design (heavies break bosses), but it
  should be stated: a dagger/bow player (slice 20) has
  effectively no boss-stagger route except parry, and
  family identity vanishes — mace heavy = dagger heavy
  = 42/46 poise. Crit/backstab counting as heavy
  (CB-14) is the one bridge.
- Regen asymmetry: mob bars reset fully in ~5s, boss
  bars refill 320 in ~26s of no contact (3s + 320/14).
  Party play shares one boss bar with 8s immunity, so
  four fighters break Bram in ~2 heavies each but cannot
  chain it — correctly anti-stunlock, unlike elites.

Proposals (owner's call; no shipped retune without approval):
- Give shipped/proposed elites bars above knights:
  light 6-8 / heavy 3-4 (Warlord/Kennelmaster 6/3,
  bearer/confessor 8/4; proposed Cairnclasp 8/4 per
  slice 1 scale), hyper-armour unchanged. No elite
  should stagger easier than a keep knight.
- Route the mace-heavy stagger through poise (e.g. mace
  heavy = 2 heavy-class poise blows, stagger 1.0s on
  break) or cap it with an 8s per-foe immunity like
  bosses; keep Smacko as a stated unique exception.
- Either wire moveset poise into boss/mob damage
  (scale: sword light 1 = current light class) or
  delete/annotate the column so future drafts stop
  quoting numbers nothing reads. If wired, boss light
  values must rise ~3x or lights stay chip by design.
- State bands for future drafts: ordinary 1-5 lights,
  elite 6-8, boss 8-17 heavies by phase, stagger
  0.7s mob / 1.0s elite / 1.25-1.5s boss, immunity
  8s boss / 4s elite, regen delay 3s everywhere.

Flags: proposal only — no shipped poise, elite, boss,
seed, DB or migration change. Assumes poise/reacts flags
on (accepted 17 Dec); flag-off reverts mobs to
heavy-staggers-all, which widens the elite gap further.
Parry stagger (one per 8s, MP-32) and unique procs
(Lullaby/Rootbound holds) are separate routes, not priced
here. Next: 23. crit/element modifier value check;
24. dodge i-frames vs tell lengths.

## Slice 23 — Crit / element modifier value

Shipped numbers: base crit 5%, crit x1.75 (`BASE_CRIT`/
`CRIT_MUL`, `data/talents.ts`), rolled per foe per swing
in `tryHit`, stacking multiplicatively after the
0.92-1.08 damage variance and before the opening
multiplier. Killing Eye adds +5pp crit per rank (max
20%); Keen Edge adds +5% flat damage per rank;
Executioner adds +15% per rank to opening blows only.
Openings: x1.25 reeling/aware backstab, x1.5 unaware
sneak and x2.0 dagger backstab (CB-14, flag-gated;
dagger x2.0 ships regardless). Bloodrush makes the
next blow within 5s of a kill a certain crit. Fire
element exists on three weapons (Emberforged Sword,
Emberstring Bow, Rubyheart Blade) with passives
promising "every hit burns, more so against cloth
and wax" — but nothing reads the `element` field:
no burn, no cloth/wax weakness table, no resistance
anywhere in combat. Ember the spell is separate
(base 14, staff power x1.15-2.0, Kindling +20%/rank,
Ember-Touched mark +6/12/18%).

Expected value, per talent point:
| Investment | EV damage gain |
|------------|---------------:|
| Base crit (free) | +3.75% |
| Killing Eye, per rank | +3.75% |
| Killing Eye max (20% crit) | +15.0% total |
| Keen Edge, per rank | +5.0% |
| Keen Edge max | +15.0% total |
| Executioner, per rank | +15% on openings only |
| Keen modifier (enchant) | +10% |
| Heavy modifier | +18%, swings +12% stamina |

Findings:
- Killing Eye is strictly worse than Keen Edge point
  for point on damage: +3.75% expected vs +5% certain,
  and the maxed totals only tie (+15% each) because
  the free base 5% is counted in Eye's column. Eye's
  real payoffs are variance (burst kills, slice 18
  TTK thresholds) and, with CB-14 on, poise: a light
  crit breaks poise as a heavy (slice 22), so maxed
  Eye turns 1 in 5 lights into a heavy-class poise
  hit. That is a genuine identity, but the talent
  text sells only chance, so players comparing text
  will read Eye as the damage pick and be wrong.
- Stacking is fully multiplicative with no cap:
  dagger backstab x2.0 x Executioner x1.45 x crit
  x1.75 = x5.08 on one blow (x3.81 for a non-dagger
  sneak crit, x3.18 reeling crit maxed). Against
  slice 18 boss TTK that is one blow worth ~5 light
  hits; Bloodrush lets a player schedule the crit
  half of it after any add kill, including boss adds.
  Bosses take crits (only openings are excluded), so
  add phases are also crit-charge phases. Not broken
  at shipped HP, but any future "+crit damage" source
  multiplies an already x5 stack — price it against
  the stack, not against x1.
- Fire element is flavour text with a damage premium
  baked in: Emberforged 28 vs steel sword 26 (+7.7%)
  at double the value (480 vs 240); Rubyheart 35 vs
  black iron 33 (+6%); Emberstring 33 is the tier-6
  bow step over warbow 29. The premium is roughly a
  Keen modifier's worth, so the weapons are not
  underpowered — but the promised burn and cloth/wax
  weakness do not exist, the same "column nothing
  reads" pattern as moveset poise (slice 22) and
  shield defence (slice 19). A player saving the
  Emberforged for cloth foes is playing a rule the
  game does not have.
- Modifier pricing vs talents: Keen (+10%, ember
  shard + steel) is worth two Keen Edge ranks;
  Heavy (+18% for +12% stamina, slice 21 pool math
  makes that ~1 extra swing per two chains) is the
  best damage-per-cost in the game and its materials
  (3 iron, 2 coal) are the cheapest of the five.
  Balanced (-15% stamina) is worth less than one
  Light Feet rank on rolls and nothing on damage.
  Enchant choice is currently Heavy unless stamina-
  starved; the other four are dominated or niche.

Proposals (owner's call; no shipped retune without approval):
- Either raise Killing Eye to +7pp/rank (EV +5.25%,
  just over Keen Edge, paying for variance) or state
  the poise identity in its text once CB-14 is on by
  default; do not leave it a silent trap pick.
- Wire fire element or reword the passives: cheapest
  honest version is +15% vs a named cloth/wax kind
  list (the marks system already keeps kind lists);
  a burn DoT needs server/MP thought and is not a
  docs-only call. Until wired, drop "more so against
  cloth and wax" from the text.
- Cap the single-blow stack in future design at
  ~x5 (current max) and quote new crit/opening
  sources as multipliers on that stack.
- Reprice Heavy's cost up (steel-tier materials) or
  its stamina to +20% so Keen/Balanced are real
  choices; state modifier bands: damage mods
  +10-18%, stamina trade at least 1:1.

Flags: proposal only — no shipped crit, talent,
element, modifier, seed, DB or migration change.
EV ignores overkill waste (crits on near-dead foes),
rounding per step, and parry/riposte multipliers
(slice 19/21 territory). Next: 24. dodge i-frames vs
tell lengths; 25. level power curve vs era HP.

## Slice 24 — Dodge i-frames vs tell lengths

Shipped dodge (Game.ts press "dodge"; CB-09/CB-12
behind flags, off by default):

| Dodge | Duration | I-frames | Vulnerable tail |
|---|---:|---:|---:|
| Roll (default/light) | 0.46s | 0.32s | 0.14s (30%) |
| Dagger quickstep (CB-09) | 0.34s | 0.24s | 0.10s (29%) |
| Medium load (CB-12) | 0.52s | 0.30s | 0.22s (42%) |
| Heavy load (CB-12) | 0.58s | 0.28s | 0.30s (52%) |

I-frames are front-loaded from the press; the roll
also moves ~3m, so spatial escape is the primary
defence and i-frames the backstop. Cost 20 stamina,
gate 12 (slice 21); a press during the roll itself
is discarded — no input buffering — so chained rolls
need a fresh press after the action ends. A roll may
cancel an attack only after its hit has landed and
half its duration has passed, and hurt locks dodge
for 0.15s. There is no post-hit i-frame window
(only Last Stand 1.5s and revive 1.2s grant one).

Enemy side: 54 mob attacks in mobs.ts, tells
0.40-1.10s (median 0.625s), actives 0.15-1.05s
(median 0.25s). Tell bands: 10 under 0.5s, 18 at
0.5-0.7s, 14 at 0.7-0.9s, 12 at 0.9s+. Boss
pressure circles tell 1.25-1.5s with a hard floor
of 1.2s (PRESS_MIN_TELL, "a lone player can always
walk out"), chains 0.6-0.7s apart.

Findings:
- Rolling on the tell is wrong for most attacks:
  median tell 0.625s vs 0.32s i-frames means an
  instant roll's invulnerability expires ~0.3s
  before the blow lands. The skill is delaying the
  press, which is good design — but nothing teaches
  it, and the coach note fires on the tell, nudging
  exactly the early roll that gets hit in the tail.
- Full i-frame coverage of an active window, if the
  player stays inside the shape, needs
  i-frames >= active. The press window that achieves
  it is i-frames minus active: at the median active
  0.25s that is +0.07s for the light roll, -0.01s
  for quickstep and -0.03s for CB-12 heavy — i.e.
  dagger and heavy players cannot i-frame through a
  typical blow in place at all and must also move
  out of the shape. 36 of 54 actives exceed
  quickstep's 0.24s; 9 exceed even the light roll's
  0.32s (pounces 0.38s, charges 0.7-1.05s — those
  are spatial dodges by design, correctly).
- CB-12 heavy is the outlier: over half the roll
  (0.30s) is vulnerable, longer than most mob
  actives, at the same 3m distance travelled more
  slowly. Combined with slice 21 (block pricing
  already punishes heavy play), heavy armour pays
  twice for the same defence. If CB-12 ships as
  written, heavy players will feel rolls "not
  working" when they are being clipped in the tail.
- Short tells are mostly honest: the sub-0.5s
  attacks are bites/nips/stabs at 5-18 damage,
  reactable-but-tight at ~0.25s human reaction.
  Two late exceptions break the pattern: ghost
  chill (0.45s tell, 24 dmg) and necromancer claw
  (0.45s, 26 dmg) — top-third damage on a
  bottom-decile tell, in zones where slice 19 says
  a hit is ~8-10% of the bar. No other 20+ damage
  attack tells under 0.5s.
- Boss pressure is the opposite extreme: 1.2s+
  tells are walk-out design, the roll is never
  required, and chain gaps (0.6-0.7s) exceed roll
  duration (0.46s), so even a panicked roll leaves
  time to reposition before the next circle. Boss
  danger comes from the boss's own blows (mob-table
  tells), not the circles — consistent with slice 5
  tell floors, no change proposed.
- No post-hit i-frames plus no dodge buffering is
  the stunlock recipe: two mobs alternating 0.42s
  bites can re-hit during the 0.15s hurt lock and
  the unbuffered re-press gap. Slice 19's
  hits-to-die math assumes hits arrive one at a
  time; packs break that assumption, not armour.

Proposals (owner's call; no shipped retune without approval):
- Tell floor by damage for future attacks: 20+
  damage tells at least 0.55s, 35+ at least 0.75s,
  boss/elite pressure at least 1.2s (already
  shipped). Bring chill and claw to 0.55s or cut
  them to the sub-0.5s damage band (<=18).
- Cap the vulnerable tail at ~0.15s in any load
  band: CB-12 heavy 0.58s duration wants 0.43s
  i-frames, or duration 0.50s at 0.35s i-frames.
  Price heavy by distance/speed, not by a tail
  longer than enemy actives.
- Buffer dodge input for 0.15s (a press in the
  roll's tail or hurt lock fires when legal) and
  add a 0.3s post-hit i-frame window; both are
  feel fixes that make slice 19/21 numbers true
  in packs, neither changes solo balance.
- Teach the delayed roll: coach text on first
  tells should say wait for the blow, not roll on
  the warning.

Flags: proposal only — no shipped dodge, tell,
active, flag-default, seed, DB or migration change.
CB-09/CB-12 numbers are flag-off code paths, checked
as written, not as played. Next: 25. level power
curve vs era HP; 26. fall damage / hazard damage
vs HP pool.

## Slice 25 — Level power curve vs era HP

Method: read-only. statsFor (data/progression.ts) against
slice 18's era TTK table and slice 19's era levels. Slice 18
quoted weapon DPS at power 1.0; this slice applies the level
multiplier slice 18 omitted. No number changed.

What a level gives: maxHp 100+9/level, stamina 100+3,
power 1+0.03/level multiplying weapon damage (Game.ts strike
path, bow marks included), mana 30+2. At the campaign's end
(~level 20, slice 14) that is 271 HP and x1.57 damage; at
the cap, 991 HP and x3.97.

| Era pairing (slice 18/19 levels) | Power | TTK at power 1 | TTK at era level |
|----------------------------------|------:|---------------:|-----------------:|
| Lvl 8 iron sword → Warlord 300 | x1.21 | 7.9s | 6.5s |
| Lvl 12 steel → witch 140 / keep knight 260 / Kennelmaster 420 | x1.33 | 2.7 / 5.0 / 8.1s | 2.0 / 3.8 / 6.1s |
| Lvl 16 black iron → necromancer 260 | x1.45 | 3.9s | 2.7s |
| Lvl 20 grave → undead knight 380 / bearer 900 / confessor 1,100 | x1.57 | 4.9 / 11.5 / 14.1s | 3.1 / 7.3 / 9.0s |
| Bosses Bram / Boe / Finlay / Grave King | x1.21–1.57 | 15.8 / 13.8 / 22.7 / 33.3s | 13.1 / 10.4 / 15.7 / 21.2s |

Findings:
- Slice 18's bands were power-1 numbers, so they overstate
  every era fight by 21–57%. Corrected, shipped elites sit
  at 6–9s perfect-uptime (below slice 18's own 8–15s elite
  band for Warlord, Kennelmaster and bearer) and bosses at
  10–21s (Boe and Bram below the 15–35s boss band). The
  bands are not wrong as targets; they were measured
  against the wrong DPS. Any draft quoting TTK must state
  the level, extending slice 5's state-your-context rule —
  a boss drafted to 25s at power 1 is a 16s fight at era
  level.
- Ordinary TTK still holds: combined weapon-plus-power DPS
  grows x3.9 (copper at lvl 5, 31 DPS, to grave at lvl 20,
  122 DPS) against era ordinary HP growth bandit 55 to
  undead knight 380 (x6.9), so ordinary kills actually
  lengthen slightly across the game (1.8s to 3.1s) rather
  than flattening. Healthy direction; the escalation
  slices 16/18 described survives the correction.
- Both curves are linear, so each level is worth less than
  the last exactly where the XP step is largest: power
  +3.0% relative at level 2, +1.9% at 20, +0.76% at 99;
  HP +9% of bar at level 2, +0.9% at 99. The level 99 step
  is 29,500 XP (49 grave confessor kills solo at 600) for
  under 1% more damage and health. Levels 21–100 are a
  prestige grind, not a power curve, and should be sold to
  the player as such (titles, marks, cosmetics) rather
  than implying strength.
- Past level 20 there is no era left to scale against, so
  the curve only trivialises shipped content: at level
  100 a grave sword runs 310 DPS, the Grave King is an
  8.4s perfect-uptime kill, the confessor 3.5s, and the
  game's biggest mob hit (bearer, 48) takes 21 of 991 HP
  through grave armour — 47 hits to die. That is either a
  deliberate victory lap or it needs an era, a zone power
  cap, or party-scaled pools (slice 5) to mean anything;
  it cannot stay unexamined while the cap advertises 100.
- Ember does not scale with level at all: burst is a flat
  14 x talent x staff power (max 56, slice 20), so its
  sustained share of era sword DPS falls from slice 20's
  7–9% at power 1 to ~5% at level 20 and ~2% at the cap.
  Mana (+2/level) buys frequency, never size. If Ember is
  meant to stay a sidearm this is consistent; if it is
  meant to be a build, it needs the same power multiplier
  the strike path already applies to bow.

Proposals (owner's call; no shipped retune without approval):
- Restate slice 18's TTK bands at era level, perfect
  uptime: ordinary 2–4s, elite 6–10s, boss 12–25s rising
  by slot; drafts quote DPS at a stated level.
- Decide what levels 21–100 are for before advertising the
  cap: prestige rewards, a new era, or a shipped-zone
  effective-power cap (e.g. power counted to level 25,
  x1.72, in current zones). Any of the three is coherent;
  silent trivialisation is not.
- Apply statsFor power to Ember burst, or state in the
  staff descriptions that Ember does not grow with level.
- If late levels should feel like power, make power
  compounding past 25 (e.g. x1.01/level relative) instead
  of +0.03 flat — but only alongside content that needs
  it, per the era decision above.

Flags: proposal only — no shipped progression, weapon, mob,
seed, DB or migration change. Era levels are indicative
(slice 14/19), TTK perfect-uptime as slice 18. Next:
26. fall damage / hazard damage vs HP pool; 27. healing
spell / regen vs consumables.

## Slice 26 — Fall / hazard damage vs HP pool

Method: every non-mob, non-boss-blow damage source that can
reach the player, priced against the HP pool
(`statsFor`: 100 + 9/level — 100 at level 1, ~136 in the
castle era, 244–271 at Finlay era levels 17–20, 991 at
cap). All of it routes through `hurtPlayer`, so armour
(`defence / (defence + 60)`) cuts every source below
unless stated, and dodge i-frames negate all of them.

Findings:
- There is no fall damage, and structurally cannot be
  any today: the player has no jump (Space is dodge), no
  vertical velocity or gravity, and `P.y` is snapped to
  `groundAt` / `walkHeight` every frame. Knockback off a
  ledge, a cliff or a keep wall costs nothing beyond the
  blow itself, and terrain height is never a threat.
  That is coherent for a ground-hugging game, but it
  means verticality in level design (walls, drops, the
  causeway) carries no risk price — worth a deliberate
  decision before terrain work adds real height, because
  retrofitting fall damage onto shipped routes players
  already drop down will read as a nerf.
- There is also no drowning, poison, burning or lava
  damage to the player anywhere in the client: water is
  a movement/visual state only, and the only damage-over
  -time in the game is what the player deals. The whole
  environmental damage budget is two sources.
- Castle trap tiles: 12 raw, 0.6s arm tell, 2.5s
  cooldown, blockable and armour-cut. At castle era
  (~136 HP, early armour cutting roughly a tenth) that
  is ~10–11 effective, 7–8% of the bar — correctly
  priced as a teaching hazard: noticeable, never lethal
  alone, and the 0.6s tell sits inside slice 24's
  readable band. Standing on a tile through repeated
  cycles is ~4 HP/s, slower than bandage healing
  (slice 17), so it cannot soft-lock a careful player.
- Finlay's rite hazard is the only true hazard in the
  game: 42 raw, unblockable, r2.2 circle, 5s countdown,
  plus a 1.2s stagger on hit. Armour still cuts it, so
  at Finlay era it lands ~21–25 effective through
  late armour — 8–10% of a 244–271 bar. The damage is
  not the threat; the 1.2s stagger inside a boss arena
  is, and that is good design. But note the escape
  hatch: `hurtPlayer` returns early on dodge i-frames,
  so rolling at expiry negates the rite entirely
  without leaving the circle. If the rite is meant to
  force movement, i-frames should not answer it; if it
  is meant to test timing, the 5s tell makes that test
  trivial. Either way it should be a stated rule, not
  an accident of the shared damage path.
- Both sources are flat numbers against a pool that
  grows x2.7 by level 20 and x9.9 by cap, so hazards
  decay exactly like mob hits do (slices 19/25): the
  trap is 1.1% of a capped bar, the rite ~2%. Fine for
  era-locked content revisited later, but any future
  hazard meant to threaten at its own era must be
  drafted as a share of era HP, not a flat number
  copied from these two.

Proposals (owner's call; no shipped retune without
approval):
- Decide fall damage now, before terrain height ships:
  either state "no fall damage" as a design rule, or
  draft it as a share of max HP past a safe drop
  (e.g. free to 4m, then 4% of max HP per metre, capped
  at 60%, never lethal from full HP) so it scales with
  the pool instead of decaying like the flat hazards.
- State the rite rule: movement-forcing (ignores
  i-frames) or timing test (shorten the 5s tell). Keep
  the stagger; it is the real price.
- Drafting rule for future hazards: quote damage as %
  of era HP (trap ~8%, rite ~9% + stagger are the
  shipped benchmarks), state blockable/armour/i-frame
  behaviour explicitly, and give every hazard a tell
  inside slice 24's readable band.

Flags: proposal only — no shipped hazard, trap, boss,
seed, DB or migration change. Era levels indicative
(slices 14/19/25). Next: 27. healing spell / regen vs
consumables; 28. mount/steed speed vs sprint stamina.

## Slice 27 — Healing / regen vs consumables

Method: read-only join of every player healing source in
Game.ts, systems/hunger.ts, data/items.ts and
data/talents.ts against slice 17's consumable table and
slice 25's HP pool (100 at level 1, 271 at 20, ~991 at
cap). No number changed.

Findings:
- There is no healing spell. Mana exists and regenerates
  (1.2/s in combat, 3/s out), but the only cast is ember
  damage (slice 20). All sustain is passive regen,
  campfire, kill-heal, food and consumables.
- Passive regen is flat 2 HP/s, scaled only by hunger:
  3.0 well fed, 2.0 satisfied, 1.0 hungry, 0 starving.
  It runs only out of combat and only once regenT (6s
  from the last hit) expires, so the earliest tick is
  ~6s after the last blow. Full refill from empty:
  ~50s at level 1, ~136s at level 20, ~8.3 minutes at
  cap (satisfied; divide by 1.5 well fed). As a share of
  the bar it decays 2.0%/s -> 0.74%/s -> 0.2%/s, the
  same flat-number decay as hazards (slice 26) and mob
  hits (slice 19). Whether late-game downtime of two-plus
  minutes per bad fight is intended is currently an
  accident of the flat 2, not a stated rule.
- Against slice 17, consumables buy time and combat
  access, nothing else: a bandage (28) is 14 seconds of
  satisfied regen, a draught (60) 30s, greater (110) 55s,
  last rites (160) 80s. Out of combat they are pure
  convenience; in combat they are the only heal that
  works at all, instant and cooldown-free (slice 17's
  spam flag). Boss fights therefore assume potion access
  — there is no other in-fight sustain to balance around.
- The one in-combat trickle is kill-heal: wind talent
  4 HP per rank per kill, Grave King's Blade Soul
  Harvest 12 per kill, stacking. Against ordinary era
  hits of 8-19% of the bar (slice 19) that refunds
  roughly one hit per 2-4 kills at level 20 — a farming
  sustain, useless in a boss arena with no adds. Fine as
  priced, but it means add-free bosses are consumable
  checks and add-heavy ones are not; worth stating when
  drafting boss bands (slices 4/8/9).
- Campfire warm-up at the homestead: +24 HP, 12s
  cooldown, out of combat, and it does not check regenT,
  so at home it stacks with passive regen for ~4 HP/s
  effective. Flat again: 24% of a level-1 bar, 9% at
  level 20. It is a homestead comfort, not a system.
- Cooked food quietly beats draughts: meat skewer
  50 heal / 14 crowns (3.6 per crown), bone broth
  55/16 (3.4), marrow pie 65/20 (3.3), boar roast
  90/36 and stew 75/30 (2.5) all beat the healing
  draught's 60/28 (2.1) on heal-per-crown, and they
  also fill the hunger meter that drives regen (stew
  +45 nourish is ~18 minutes of meter, keeping the
  1.5x well-fed regen alive). Only the bandage (4.7,
  slice 17) beats food. If draughts are meant to be
  the premium heal, food is underpriced; if food is
  meant to be the real sustain economy, draughts are
  the convenience tax. Either reading works — pick one
  before pricing the slice-15 late vendor.
- Starving is gentle by design: meter drains 2.5/min
  (~34 minutes from full to hungry, ~40 to starving,
  x1.6 in combat), then bleed is 0.5 HP/s down to a
  25%-of-max floor and never below it — from a full
  level-20 bar that floor is ~6.8 minutes away, and it
  cannot kill. Hunger is a regen throttle, not a
  survival threat; consistent with slice 26's finding
  that the environment barely threatens the player.

Proposals (owner's call; no shipped retune without
approval):
- State the downtime rule: either regen scales with
  the pool (e.g. 1.0%/s satisfied, 1.5% well fed,
  0.5% hungry — level 20 refills in ~100s, cap in the
  same ~100s) or flat 2 HP/s is kept deliberately so
  consumables and food matter more every era. The
  current middle state is neither.
- State the in-combat sustain rule for boss drafting:
  consumables plus kill-heal only; add-free bosses are
  priced assuming instant, cooldown-free potions
  (links slice 17's bandage lockout proposal — if a
  lockout lands, boss pressure bands need rechecking).
- If a healing spell is ever added, draft it against
  the bandage, not the draught: ~40-60 HP per cast
  with a mana cost and a cooldown long enough that it
  cannot replace consumables in a boss fight, or it
  deletes slice 17's whole economy.
- Decide food-vs-draught pricing before the late
  vendor (slice 15): keep food as best heal-per-crown
  after bandages, or raise food prices ~30% so draughts
  lead. Do not stock last rites at the vendor until
  this is settled, or it lands in a broken ladder.

Flags: proposal only — no shipped heal, regen, hunger,
item, seed, DB or migration change. Next: 28. mount /
steed speed vs sprint stamina; 29. gather/craft time
vs XP-per-hour rates.

## Slice 28 — Mount / steed speed vs sprint stamina

Method: read-only join of data/steed.ts, content.ts
SPEEDS, the movement block in Game.ts, data/zones.ts
bounds and slice 21's stamina pool (100 -> 157). No
number changed.

Findings:
- The ladder: walk 4.2, sprint 6.4, trot 7.6, gallop
  10.8 m/s. Trot is +19% on sprint, gallop +69% on
  sprint and 2.57x walk. Steed unlocks at level 5,
  single-player and outdoors only, 0.7s whistle, no
  cost or cooldown; any blow throws the rider, and
  swinging, rolling, blocking or casting dismounts.
- Out of combat both sprint and gallop are free:
  stamina drains only while inCombat. So the real
  travel comparison is sprint 6.4 vs gallop 10.8, and
  a full stick (or any keyboard direction, mag = 1)
  always gallops. Trot, like walk, is reachable only
  on a part-pushed analogue stick — on keyboard the
  steed has one speed and the hero has one speed.
  Whether trot is a deliberate gamepad gait or dead
  content for most players is currently unstated.
- Crossing times make the unlock concrete: the
  Kingdom is 320x340m, so corner to corner (~467m)
  is ~111s walking, ~73s sprinting, ~61s trotting,
  ~43s galloping. Mire and Wasteland (280x320m) are
  similar. Gallop roughly halves the sprint crossing;
  that is a strong but legible level-5 reward, and it
  is why indoor zones (castle, kennel, keep, citadel,
  mine) refusing the steed is the real pacing gate.
- In combat the pricing inverts the speeds: sprint
  costs 11 stamina/s, gallop only GALLOP_STAM 6/s,
  both gated at stam > 5. From a full pool that is
  ~8.6s / ~55m of sprint at level 1 (~13.8s / ~88m
  at 157) against ~15.8s / ~171m of gallop (~25s /
  ~273m at 157 — most of a zone). The steed will not
  come into a fight, so this is purely an escape
  budget: ride in, take no blow, and gallop out at
  nearly double sprint speed for half the stamina
  rate. One landed hit ends it (thrown), which is
  the only thing pricing that escape.
- Asymmetries worth stating: the Wayfarer mark cuts
  sprint cost up to 45% (11 -> ~6.1/s, near gallop
  rate) but does not touch GALLOP_STAM, so the
  travel mark stops applying once mounted. Water
  (x0.7) and pack overload (x0.76) do apply mounted
  — wet gallop 7.6 is exactly dry trot, overloaded
  gallop 8.2 still beats dry sprint, both together
  5.7 loses to it — while action speedMul and
  Slipstream do not apply mounted. Mounted turn is
  5.5 rad/s vs 12 afoot, but at gallop that is still
  a ~2m turn radius, and acceleration (k = 10/s) is
  shared, so the horse reaches ~95% of gallop in
  ~0.3s: no weight in the launch, only in the turn.
- Online realms have no steed at all, so co-op
  travel is capped at sprint 6.4 while solo gallops
  at 10.8. That is a stated refusal message, not a
  bug, but it means any future shared-realm steed
  changes party pacing, not just solo convenience.

Proposals (owner's call; no shipped retune without
approval):
- State the gait rule: either trot gets a keyboard
  route (e.g. gallop only while Shift is held when
  mounted) or trot is documented as analogue-only.
  Same question, smaller, for walk afoot.
- Apply Wayfarer to gallop or state why not: a
  travel mark that switches off in the saddle reads
  as a bug even if the numbers are fine.
- State the escape budget deliberately: if ~170-270m
  of combat gallop is intended, keep GALLOP_STAM 6
  and say the thrown-on-hit rule is its price; if
  not, price gallop at sprint's 11/s in combat
  (still ~93-149m, still the best escape) rather
  than cutting gallop speed, which is the reward.
- Drafting rule for future mounts/zones: quote
  corner-to-corner crossing at sprint and gallop,
  keep gallop 1.5-1.8x sprint, and treat indoor
  refusal as a pacing decision per zone, not a
  default.

Flags: proposal only — no shipped steed, speed,
stamina, mark, seed, DB or migration change. Next:
29. gather/craft time vs XP-per-hour rates; 30.
inventory/pack load limit vs loot rates.

## Slice 29 — Gather / craft time vs XP-per-hour

Method: read-only join of NODE_DEFS, ORES/SEAMS,
chopSeconds/tryCraft, the gather block in Game.ts,
RECIPES, marks and progression. No number changed.

- Gathering and crafting both pay 0 level XP.
  finishGather adds 1 unit and the Trail-Counted
  counter; tryCraft consumes inputs, adds 1 output
  instantly, no XP, no timer. Only Marks progress:
  Trail-Counted 40/150/400 gathers (+15/30/45%
  hand-gather speed), Maker's Hands 8/30/80 crafts
  (food/draughts heal +10/20/30%).
- XP/hr is therefore degenerate: gather 0, craft 0,
  vs respawn-capped mob upper bounds (slice 16)
  ghost 13,824 XP/hr, necromancer 14,400 XP/hr
  before kill time/travel. Gather/craft-only play
  never levels; recipe gates (80 recipes, to level
  15) force combat/quest XP first.
- Hand gather 0.62s/unit (0.53/0.43/0.34s at Trail
  ranks 1-3); chop 1.2s, 0.9s tier-4+ axe, 0.68s
  tier 7+ — chopSeconds scans the whole bag, not
  the equipped axe. Seam swing 0.7s; equal tier =
  full hits (stone 3, graveiron 7), one over halves
  (damage cap 2); yield once per 150s.
- Regrow, not action time, bottlenecks: node 3 units
  (iron 4), regrows whole in 75s, camped node = 144
  units/hr theoretical; the 40-unit pack fills in
  ~17 min camping pre-travel. 86 nodes, 72 seams:
  wide, shallow.
- Craft cost is inputs: 80 recipes, median 5 units,
  mean 4.6, range 1-11, only 2 by hand. Maker rank
  3 via bandages = 160 fibre (~54 node-visits), no
  XP. Trail rank 3 = 400 gathers, >=134 node-visits,
  248s pure action: the Mark measures travel.

Proposals (owner's call; no shipped retune without
approval):
- Zero XP is defensible but unstated, and with
  one-time XP funding only level 20 of 100 (slice
  14) gather/craft has no route into levels 21-100.
  State the rule in codex/help, or add small rates.
- Regrow timers price added XP safely: 2 XP/unit
  camped = 288 XP/hr, ~2% of the ghost bound, <1/3
  of a level-10 step/hr; the pack caps a trip at
  40 units = 80 XP. Craft XP must scale with input
  units, never flat per click (instant craft +
  bandage-spam otherwise).
- If wanted: gather 1 XP tier 0/2, 2 XP tier 3-4,
  3 XP tier 6-7 (seam once per seam); craft XP =
  input units consumed. Server/seed change, owner
  approval + migration route required — not done.
- Drafting rule: quote regrow, units/cycle and
  median inputs with any new node/recipe.

Flags: proposal only — no shipped gather, craft,
XP, seed, DB or migration change. Next:
30. pack load limit vs loot rates; 31. respawn
timers vs party size.

## Slice 30 — Pack load limit vs loot rates

Method: read-only join of rules.ts LOAD_LIMIT /
packLoad / gatherFits / HEAL_CAP, their Game.ts
call sites, RECIPES input totals and slice 13/29
loot and node rates. No number changed.

- The pack limit is materials-only and gather-only.
  LOAD_LIMIT = 40 counts kind "mat" units (every
  unit weighs 1: a grave-iron bar = a fibre);
  gatherFits blocks gathering at 40, with a starter
  exemption (flint <2, wood <1) so a full pack can
  never soft-lock the first knife. Weapons, armour,
  consumables, keys and crowns weigh nothing.
- Everything else bypasses it. addItem caps only
  healing items (HEAL_CAP 4, all kinds together);
  mob/elite loot, quest rewards, shop buys and
  crafted mats (bronze bar, brick x4, plank x3)
  all land past 40. The only price is overload:
  packLoad > 40 multiplies move speed by 0.76,
  solo only — online load is null and neither the
  gate nor the slowdown applies in a shared realm.
- Against loot rates 40 is generous for combat,
  tight for gathering. Slice 13: a full elite kill
  drops 3 guaranteed mats, so ~13 elite kills fill
  an empty pack; ordinary mat drops are chance-
  based and slower. Slice 29: a camped node yields
  144 units/hr, so gathering fills the pack in
  ~17 min — the limit is a gathering trip timer,
  not a loot constraint.
- Against crafting it is well sized: median recipe
  5 input units, max 11, so one full pack funds
  ~8 median crafts or 3-4 top recipes; a full
  steel armour set costs 17 units, grave-iron 20 —
  either fits in one pack with room for the walk
  home. No recipe needs a second trip by itself;
  chains do (bronze set via bars: ~25 raw units
  before leather, still one pack if gathered pure).
- The bypass inverts the intent at the top end:
  the efficient farmer never gathers, loots past
  40, and pays only -24% speed — which slice 28
  shows gallop mostly erases (overloaded gallop
  8.2 still beats dry sprint 6.4). The gatherer,
  the playstyle the limit prices, is the only one
  hard-stopped.

Proposals (owner's call; no shipped retune without
approval):
- Decide what the limit is for. If it is a trip
  timer, apply it to loot/quest/shop mats too
  (overflow to ground or refused with the same
  message), and apply it online or state why solo
  only. If it is anti-hoarding, 40 is fine as-is
  and the overload slowdown is the real rule —
  then say so in codex/help.
- Weight by tier would price the top end without
  touching early trips: e.g. tier 6-7 mats weigh 2.
  A grave-iron set run (20 units) would fill the
  pack exactly; fibre/wood trips unchanged. Seed/
  server parity (vm_add_item) needs owner approval.
- Keep the starter exemption and HEAL_CAP as the
  two hard rules; they are the only caps that
  cannot be bypassed and both prevent soft-locks
  or potion spam (slice 17) rather than taxing fun.
- Drafting rule: quote pack-load in units for any
  new mat drop table; a guaranteed drop of 3+ mats
  is a pack decision, not just a loot decision.

Flags: proposal only — no shipped pack, loot,
craft, seed, DB or migration change. Next:
31. respawn timers vs party size; 32. shop sell
price (30%) vs craft input value.

## Slice 31 — Respawn timers vs party size

Method: read-only join of RESPAWN_SECONDS
(world.ts), Mob respawnT/reset (mobs.ts), wildlife
HABITATS/respawnDelay/unseen, SEAM_RESPAWN_SECONDS,
bossHp party pool (bosses.ts) and slices 11-13/29
rates. No number changed.

- One flat timer prices everything repeatable.
  Every non-wild mob — rabbit-tier fauna aside,
  ordinary mob, elite, grave confessor — respawns
  150s after death; seams also 150s, nodes regrow
  75s (slice 29). Wildlife alone varies: rabbit
  150 / deer 180 / wolf 210, plus carcass keeps
  90-120s if unstripped, floored at the server's
  150s claim window so a beast cannot return
  while its loot claim is live. Bosses and indoor
  foes never respawn (once-per-character, slice
  12) — correct.
- The timer is a floor, not a schedule. Reset also
  needs hidden: every player >45m away or in
  another zone (wildlife 35-50m unseen radius).
  A solo camper must leave and return; a party
  spread across a zone blocks respawns for each
  other — four players quartering the Wasteland
  can keep most of it suppressed indefinitely
  without killing anything. Party size thus
  lengthens effective respawn while shortening
  kill time (no elite party pool, slice 6; boss
  pool x2.8-2.95 at four), a double swing no
  number in the data states.
- Throughput is timer-capped, party or not. At
  150s a single spawn pays at most 24 kills/hr:
  slice 16 ghost bound 13,824 XP/hr solo becomes,
  at four with XP split 2.6 (slice 12), ~5,320
  XP/hr each from one ghost — the party must
  rotate spawns (4 waste ghosts, 3 necromancers)
  or accept less per head than solo. Crowns go
  the other way: unsplit (slice 12 flag), so the
  confessor mints 880/kill at four on the same
  150s — timer flat, minting x4.
- Population does not scale with party either.
  Wildlife caps are per land (deer 6/rabbit 8/
  wolf 8) times a perf population factor (1.0),
  never player count; ordinary spawns are fixed
  placements. Four hunters share a solo-sized
  world: contention, not abundance, is the party
  economy — defensible for a private co-op of
  friends, but it is a choice currently made by
  absence.

Proposals (owner's call; no shipped retune without
approval):
- Keep 150s flat for ordinary mobs (it is the
  farming price slices 11/16 rely on), but state
  the hidden gate in codex/help: "things return
  when unwatched" is a rule players can plan
  around only if told.
- If party farming should hold per-head rates,
  scale the timer, not the pool, for elites:
  150/135/120/105s at 1-4 fighters present in
  zone — still above the 150s claim floor only
  if the claim window shrinks with it (server
  change, owner approval). Otherwise accept and
  document party rotation as the intended play.
- Fix the suppression externality cheaply: hidden
  check against nearest player only beyond a
  hard cap (e.g. reset at 300s regardless,
  pop-in accepted) so a spread party cannot
  freeze a zone. Client-only, no seed change.
- Drafting rule: quote respawn, hidden radius
  and spawn count per zone with any new elite;
  kills/hr ceiling = spawns x 24 at 150s.

Flags: proposal only — no shipped respawn, loot,
claim, seed, DB or migration change. Next:
32. shop sell price (30%) vs craft input value;
33. quest repeatability / daily content gap.

## Slice 32 — Shop sell price (30%) vs craft input value

Method: read-only join of SELL_RATE/SHOPS
(shops.ts), ITEMS/RECIPES/BASE_RECIPES values
(items.ts), shop sell list (Game.ts) and the
seed sell function (server/gen-seed.mjs). All
136 recipes priced: input value, cheapest shop
input cost where stocked, floor(0.3 x out value).
No number changed.

- 30% with floor is really 17-30%. Sell pays
  floor(value x 0.3), so value-4 leather/copper
  sell for 1 (25%), value-9 iron for 2 (22%),
  and anything value 3 or under cannot be sold
  at all: wood, flint, fibre, stone, bone,
  wheat, meat, marigold, tin (11 items). The
  whole tier 0-2 gather economy pays zero crowns
  raw; crafting is the only gate that turns
  gathered units into money, which is a real
  design stance currently made by arithmetic.
- No buy-craft-sell loop exists. 37 of 80 main
  recipes have every input shop-stocked; all 37
  lose money bought-and-sold, closest draught
  (3 marigold bought for 9, sells 8) and bandage
  (bought 2, sells 1). But the guard is luck,
  not a test: shops.integrity only checks stock
  price >= 0.3 x value per item; the shops.ts
  comment claims gen-seed checks the craft loop
  and nothing in the suite prices a recipe.
  One value edit could open a loop silently.
- Crafting adds ~2.9x value at the median
  (out value / input value, 80 recipes), so the
  30% sell rate returns ~86% of input value on a
  typical craft: selling your own work roughly
  refunds the mats, never the labour. 24 recipes
  sell above input value, 29 at or above — those
  are the crown farms, and they farm gathered
  (unsellable) inputs, not bought ones.
- Outliers price the farm. Ash staff: 4 wood +
  1 flint (input value 5, both unsellable) sells
  for 12, repeatable at any forge — the best
  crowns-per-gathered-unit in the game, from
  tier-0 nodes. Hound set sells 328 total against
  196 input value (hands/feet 39 from 18), so
  hound-hide farming out-earns its own mats by
  1.7x. Amethyst staff sells 270 from 216. None
  breaks the bought-input rule; all three beat
  elite crown rates per hour if inputs respawn
  faster than elites (slices 11/31: nodes 75s).
- Buy and sell anchors differ. Shops sell mats
  at 1.5-2x value (iron 14 vs value 9, steel
  40-44 vs 26, wood/fibre/wheat 2 vs 1), so the
  real spread is wider than 30%: iron bought 14
  sells back 2 (7x), steel 40 sells back 7.
  Value is a sell-side anchor only; quoting a
  recipe's input "value" understates bought cost
  by ~1.6x and overstates gathered cost, which
  is time (slice 29), not crowns.
- Homestead recipes are tighter: only 2 of 56
  BASE_RECIPES sell above input value (spit
  haunch 7 from 6, hearth feast 18 from 16) —
  the base-station economy is priced as
  self-sufficiency, the forge economy as trade.
  If that split is intended it is worth stating;
  nothing in the data says so.

Proposals (owner's call; no shipped retune
without approval):
- Keep SELL_RATE 0.3: loop-safe, a real sink
  (slice 15), and the floor penalty on cheap
  mats is the gather-economy gate above.
- Add the missing integrity test (lane A
  territory, flagged not done): every recipe's
  sell price < cheapest shop input cost where
  all inputs are stocked. Turns the shops.ts
  comment into a checked claim.
- Cap craft-farm outliers by value, not rate:
  ash staff value 40 -> 24 (sells 7, still the
  best wood sink) or add a tier-3 input; hound
  pieces value -20% (set sells ~262, still
  above input). Drafting rule: quote sell price
  and sell/input-value with any new recipe;
  flag anything over 1.5x on gathered inputs.
- State the raw-mat rule in codex/help: common
  mats are worthless unsold — craft or carry.

Flags: proposal only — no shipped sell, shop,
recipe, seed, DB or migration change. Next:
33. quest repeatability / daily content gap;
34. enchant modifier material cost vs value.

## Slice 33 — Quest repeatability / daily gap

Method: read-only join of QUESTS (quests.ts,
31 quests), quest state (systems/quests.ts),
BOUNTIES/pickBounties (explore.ts) and the
bounty board in Game.ts. Board expected values
computed over the nearest-six pool pickBounties
draws from. No number changed.

- No quest repeats, and none can. QuestDef has
  no repeatable or cooldown field; done is
  terminal in the client book and the server
  pays each reward exactly once (slice 14:
  12,490-12,690 XP, lvl16 from quests alone).
  There is no daily quest, no weekly, and no
  reset of any kind in the quest system. When
  the 31 are done, directed content is done.
- The repeatable layer exists — it is the
  bounty board, and it is not daily. 14
  bounties (kill n of kind), three per board,
  a new board the moment all three are paid,
  seeded by board count, not by date. Nothing
  caps boards per day, so the board is an
  unlimited crown mint gated only by kill and
  travel time. Slice 15's minting total was
  one-time sources only; boards sit outside it
  and outgrow it: at lvl20 a board is worth
  ~585 crowns expected (nearest-six pool:
  knight 280, ghost 240, skeleton 210, keep
  170, croc 140, drowned 130) for ~17 kills,
  plus an item each. Two boards ≈ the whole
  plausible-kit basket from slice 15.
- Board pay climbs steeply, then flattens
  wrong. Expected board crowns by level:
  lvl1 ~112, lvl5 ~152, lvl10 ~310, lvl15
  ~422, lvl20 ~585, for a near-constant
  15-18 kills. Crowns per kill runs 5 (wolf,
  goblin) to 70 (undead knight), but the
  nearest-six pool keeps lvl11 bounties
  (130-140) in a lvl20 board, so a third of
  endgame boards pay half rate for kills the
  player outlevels by nine. The pool prefers
  near-level, it does not exclude stale.
- Bounties pay no XP. Repeatable XP is mob
  grind only (slices 14/16), and bounty kills
  pay their ordinary mob XP, so the board
  routes the grind rather than adding to it —
  good design, worth stating. But it means
  the directed repeatable loop does nothing
  for lvls 21-100, the exact span slice 14
  flagged as pure repeatable grind.
- The board is single-player only. noteBounty
  and claimBounty return early when shared,
  and the journal shows no bounties in a
  party. Shared quests are one-time, so co-op
  endgame repeatable content is elite/mob
  farming alone — including the unsplit-crown
  grave confessor of slice 12, which at four
  fighters mints faster than any board. The
  party game has the worse repeatable economy
  and no directed loop at all.
- Small mismatch: the Paid in Full deed says
  "claim all three bounties in one day", but
  boards have no day; the check is simply all
  three paid. Harmless, but the text promises
  a daily structure the game does not have.

Proposals (owner's call; no shipped retune
without approval):
- Keep story and side quests one-time; do not
  make commissions repeatable as-is — side
  quests pay tier materials (q_coal and
  q_holt_rivets each pay a steel ingot), so
  repeating them mints progression.
  The board is the right repeatable shape.
- Decide what the board is for. If it is the
  endgame crown source, slice 15's sink
  proposals become urgent, not optional:
  ~585 crowns/board with no cap against a
  1,910 one-of-everything basket. If it is a
  gentle daily nudge, cap it (one board/day
  or diminishing crowns after the first) and
  the deed text becomes true.
- Tighten the pool at the top: exclude
  bounties more than ~6 levels below the
  player once six nearer exist, so lvl20
  boards stop drawing lvl11 work. Drafting
  rule: quote board EV crowns and kills at
  the bounty level when adding one; keep
  crowns/kill inside the era band.
- Give the party a board: shared progress,
  crown reward split by vm_xp_split(n) as
  proposed in slice 12, so co-op's directed
  loop pays less per head than solo farming
  the confessor. Server change, owner call.
- Optional XP: a flat ~15% of a level step
  per board would make the board the lvls
  21-100 directed loop without touching mob
  rates. Only with the cap decision above;
  uncapped board XP would outrun slice 16's
  flat ordinary curve.

Flags: proposal only — no shipped quest,
bounty, seed, DB or migration change. Next:
34. enchant modifier material cost vs value;
35. talent point economy vs level cap.

## Slice 34 — Enchant modifier cost vs value

Method: read-only join of MODIFIERS and item
values (data/items.ts), where each modifier is
read in Game.ts, and vm_enchant / the craft proc
/ vm_sell in web/server/schema.sql. Costs below
are summed item value, the slice-32 yardstick.
No number changed.

- Five modifiers, flat prices. Keen +10% damage
  costs 56 in value (ember shard 30 + steel 26);
  Heavy +18% damage, +12% stamina cost, 37
  (3 iron + 2 coal); Balanced -15% stamina, 34;
  Sturdy +2 defence, 22; of the Fleet +10%
  stamina regen, 21. Nothing in vm_enchant
  scales price by the piece's tier or value.
- Flat price, scaling benefit, so enchanting is
  an endgame formality and an early-game trap.
  Heavy is 92% of a copper sword's whole value
  (37 of 40), 41% of an iron sword's, 15% of a
  steel sword's and 3.4% of a grave iron
  sword's — for the same +18%, which is worth
  more absolute damage the later it is bought.
  Keen on grave iron is 5% of the piece. No
  rational player enchants before steel, and by
  grave iron the price has stopped meaning
  anything. The one lectern is in the kingdom,
  so travel is not the gate either.
- Heavy strictly dominates Keen for most builds:
  nearly double the damage for two-thirds of
  the price, paid in stamina the slice-21 pool
  mostly absorbs. Keen's only edge is the
  ember-shard flavour and stamina-tight
  greatsword play. Balanced at 34 buys no
  damage at all and is priced like a damage
  modifier; its real value is enabling a chain
  the pool otherwise forbids, which no flat
  price captures.
- Armour modifiers stack per piece, and that
  is where the power hides. Sturdy on five
  pieces is +10 defence for 110 in value:
  leather 12 -> 22 (nearly double, and the
  enchanting costs more than the 70-value set),
  iron 24 -> 34, steel 35 -> 45, grave iron
  79 -> 89 for 3.4% of the set's 3,200 value.
  Fleet on five pieces is +50% stamina regen
  for 105 — double the hound set bonus (+25%
  for wearing all five) and double maxed Fleet
  talent (+24%), and it multiplies with both.
  The strongest regen source in the game is
  the cheapest modifier, five times.
- The shield counts. Shields are kind armour,
  so they take Sturdy/Fleet, and gearDefence
  excludes the off-hand's own defence but adds
  every equipped piece's modifier defence —
  a Sturdy shield is the only shield defence
  that counts (slice 19), and a sixth Fleet
  piece takes regen to +60%. Almost certainly
  unintended; either way it should be a stated
  rule, not a loop artefact.
- The free route prices the paid one. Forge,
  blacksmith and armourer crafts proc a random
  modifier of the right kind 25% of the time,
  so a chosen weapon modifier is ~1 craft in
  12 and a chosen armour one ~1 in 8, free.
  Against recrafting, the enchanter's flat
  21-56 is cheap for grave iron (inputs ~324
  in value) and dear for copper. Deterministic
  choice is what is being sold; price it as
  such.
- Enchanting is not a crown sink and adds no
  resale value: price is materials only
  (slice 15's gap stands) and vm_sell pays 30%
  of base value regardless of modifier, so the
  whole cost is sunk on a piece that will be
  replaced next tier.

Proposals (owner's call; no shipped retune
without approval):
- Scale enchanter price with piece tier, e.g.
  base cost x (0.5 + tier/4), or add a tier
  material (black iron at tier 6, grave iron
  at 7). Target: a modifier costs ~15-25% of
  the piece's value at every tier, so the
  decision exists early and late.
- Reprice the weapon three against each other:
  Heavy dearest or Keen up to +12-14%; Balanced
  cheapest of the three. Drafting rule: quote
  damage-per-value and stamina delta together;
  no modifier may dominate another on both.
- Cap Fleet stacking (diminishing after two
  pieces, or +10% once) or raise its price to
  match being the top regen source; decide
  whether the shield takes armour modifiers
  and whether Sturdy-on-shield counting is a
  feature. State both in the codex.
- Optional crown component at the lectern
  (e.g. 10% of piece value) as one of slice
  15's late sinks; seed/DB change, owner call.

Flags: proposal only — no shipped modifier,
price, seed, DB or migration change. Next:
35. talent point economy vs level cap;
36. marks (deed) reward curve vs effort.

## Slice 35 — talent point economy vs level cap (21 Dec, lane B)

Proposal only. Sources: data/talents.ts,
data/progression.ts, data/disciplines.ts;
slices 14, 20, 21, 23, 25, 34.

Shape: 12 talents x 3 ranks = 36 ranks in
four trees of 9. One point per level from 2,
stopping at TALENT_LEVEL_CAP 25, so 24 points
ever. No prerequisites, no capstone, every
rank the same size as the first, and no respec
anywhere in the client.

- The choice is thinner than it looks. 24 of
  36 ranks is 67% coverage: a finished book
  maxes eight of twelve talents, or two whole
  trees (18) plus two more talents. Builds do
  not diverge, they omit — and the omission is
  always the same tree. Might + Wayfarer (the
  trees slices 21/23 found strongest: damage,
  roll discount, kill-heal) plus Riposte/
  Bulwark leaves exactly the Ember tree
  unspent. The one real decision the economy
  offers is "skip Ember", which slice 20/25
  already made for the player: Ember sustained
  DPS is 7-9% of an era sword with no level
  scaling, so its 9 ranks buy +60% of almost
  nothing. A 67% book over one dead tree is
  effectively a 24-of-27 book — near-total.
- The last five points are grind-only. One-time
  XP (quests + shipped bosses, slice 14) is
  ~22,300, just past level 20 (21,850). Levels
  21-25 cost another 17,350 XP — at the slice
  29 ghost/necromancer ceiling (~13.8k/hr,
  perfect camp) over an hour, realistically
  several — for five points and no new content
  to spend them on. The talent road ends five
  levels after the game does.
- Then choice stops for 97% of the XP road.
  Levels 26-100 are 1,222,130 of 1,261,330
  total XP and grant no points, only the
  linear +9 HP/+3 stam/+0.03 power of slice
  25, decaying under 1%/level. Disciplines/
  Techniques (level + Mark gated, focus-swapped)
  are the intended post-25 choice layer, but
  they are unlocks, not allocation: once open,
  owned for good. Nothing a player decides
  after level 25 is permanent or scarce.
- No respec makes early points a trap. Points
  arrive from level 2, before a player can
  know Ember is weak, shields don't tier
  (slice 19) or block is mispriced vs roll
  (slice 21). Nine points into Ember at level
  10 is 37% of the lifetime budget, unrecoverable
  except by rerolling the character. cleanTalents
  trims over-spend but nothing refunds.
- Rank value is flat, so there is no depth
  reward: rank 3 of Keen Edge (+5%) costs the
  same point as rank 1 and as rank 1 of
  anything else. Combined with no prerequisites,
  optimal play is cherry-picking first ranks
  across trees; "tree identity" is a shelf label
  (disciplines.ts says as much), not a build.
- Point value vs level value: Hardy maxed is
  +36 HP = four levels of HP (13% of the level
  20 bar); Fleet maxed +30 stamina = ten levels
  of stamina. A point is worth roughly 1-4
  levels of the stat it touches — generous,
  which is why the 67% coverage feels total.

Proposals (owner's call; no shipped retune
without approval):
- Do not raise TALENT_LEVEL_CAP until ranks
  grow: add a fourth rank or a capstone per
  tree first, target coverage <=55% of ranks,
  so a book is an omission of substance.
- Add a respec as a crown sink (slice 15's
  gap): e.g. 25 crowns x level, at a shrine/
  lectern, full refund. Server-checked book
  (PROG-01) means it needs the realm to own
  the refund — owner/migration call, not done.
- Either bring the last points inside the
  content (cap 20, 19 points, coverage 53%)
  or state that 21-25 is prestige grind; the
  current shape promises a choice the shipped
  world cannot host.
- Fix Ember's base (slice 20) before judging
  its tree; if Ember stays a sidearm, cut its
  tree to two talents and give Archer (closed
  discipline) the third slot when it opens.
- Drafting rule for future talents: quote a
  point as levels-of-stat (1-4 band above);
  no talent may be strictly worse than another
  at equal ranks (slice 23's Killing Eye).

Flags: proposal only — no shipped talent,
cap, seed, DB or migration change. Next:
36. marks (deed) reward curve vs effort;
37. technique focus slots vs unlock count.

## Slice 36 — marks (deed) reward curve vs effort (21 Dec, lane B)

Proposal only. Sources: data/marks.ts,
Game.ts marked()/parry/roll/guard/gather/
sprint callsites, data/zones.ts; slices
17, 20, 21, 29, 35.

Shape: 13 marks x 3 ranks = 39 ranks, all
simultaneously earnable, no choice, no cap,
no decay. Thresholds mostly x3-4 then x2.5
(20/80/200 kills; 40/150/400 gathers;
40/160/420 arrows), bonuses mostly equal
steps (+8/+6/+6 vs-family, +6/+6/+6 warden/
ember, +15/+15/+15 wayfarer/trail).

- Effort price decays ~8x per rank. Vs-family:
  rank I is 20 kills for +8% (0.40%/kill),
  II is 60 more for +6% (0.10%), III 120 more
  for +6% (0.05%). That front-load is good
  teaching, but it means III is a completionist
  tail, not a goal: by 200 beast kills the
  player has long out-levelled most beasts.
  Same shape everywhere except the two marks
  below. State it as the drafting rule rather
  than letting future marks price III as if
  it were chased.
- Warden's Bane is the outlier bargain: 1/2/4
  distinct bosses for +6/+12/+18% heavy
  damage. Four boss kills — content the player
  does anyway, once — buys nearly a vs-III
  (200 kills) on every heavy against everything.
  And it stacks additively in marked():
  vs-III + warden-III = +38% on a heavy before
  talents, modifiers, set bonus or level power.
  Slice 18/25 TTK bands were quoted without
  marks; a marked heavy build is ~28% faster
  than those bands on its family. Either warden
  goes to 2/4/6 bosses (needs the full ladder,
  slice 4/8/9) or heavy's cap is stated and
  TTK bands re-quoted marked.
- Marks are a second talent book with no
  omission. Slice 35: talents force skipping
  ~33% of ranks. Marks force skipping nothing:
  a completionist holds +20% vs a family,
  +18% heavy, +15% bow, -35% roll cost,
  +90ms parry window (0.22 -> 0.31s, +41%),
  -9% damage taken, +30% healing, -45%
  sprint-in-fight and hand-gather time, all
  at once. That is more total power than the
  24-point talent book, earned by repetition
  rather than chosen. If marks are meant as
  identity ("no classes"), some exclusivity
  or a rank budget is the missing decision;
  if they are meant as a completionist layer,
  say so and price bosses assuming them.
- Three marks are farmable in ways that invert
  their fiction. Much-Buried: 25 falls for
  -9% damage taken — dying on purpose is the
  cheapest defensive rank in the game, and
  falls count deaths, so it can be bought in
  an afternoon at a trap tile (slice 26).
  Maker's Hands III: 80 crafts for +30%
  healing, which lands on slice 17's already
  optimal bandage spam and makes it 30%
  better again; 80 crafts is ~8 median recipes
  of materials (slice 30), not a lifetime.
  Deadeye III: 420 arrow hits (hits, not
  kills) for +15%, farmable on respawning
  low mobs at no risk once over-levelled.
  None is broken alone; together they say
  thresholds count events, not effort at era.
- Two marks pay in currency slices already
  found weak. Ember-Touched III is +18% of
  Ember's 7-9%-of-sword sustained DPS
  (slice 20): 160 burns for ~+1.4% of a sword.
  Trail-Counted III is -45% hand-gather time,
  but chopSeconds ignores forage, so the
  main gather loop (wood) is untouched; the
  boon text is honest ("by hand") and the
  value is mostly node herbs. Both read as
  equal citizens in the journal and are not.
- Wayfarer is the best-shaped mark: 3/6/9 of
  11 zones, -15/-30/-45% sprint-in-fight cost,
  earned by the campaign itself, III near
  completion. It is the template: threshold
  tied to progression, not repetition. Bosses
  (warden) could follow it; kills/gathers/
  arrows cannot without era-gating the count.

Proposals (owner's call; no shipped retune
without approval):
- Decide marks' job: identity (add a rank
  budget or family exclusivity) or completion
  layer (price boss HP/TTK assuming vs+warden
  at era rank, restate slice 18/25 bands).
- Warden to 2/4/6 distinct bosses once the
  ladder ships, or cap marked() at +30%.
- Era-gate farmable counts or accept farming:
  falls only where the foe/trap is era-level,
  arrow hits only on mobs within N levels.
  Server counts these (MARKS-02), so any
  change is a realm/migration call — not done.
- Fix Ember base first (slice 20), then
  reprice Ember-Touched; extend forage to a
  smaller chop discount or say plainly that
  Trail-Counted is a herb mark.
- Drafting rule: quote a mark rank as
  %-per-100-events at era and its stack with
  talents/modifiers; no mark may beat a
  talent point (slice 35: 1-4 levels of stat)
  for under an hour of era play.

Flags: proposal only — no shipped mark,
threshold, seed, DB or migration change.
MARKS-02 migration still awaiting approval;
nothing here applies it. Next:
37. technique focus slots vs unlock count;
38. renown score weighting vs marks/deeds.

## Slice 37 — technique focus slots vs unlock count (21 Dec, lane B)

Method: data/disciplines.ts (TECHNIQUES,
TECH, FOCUS_LEVELS), systems/techniques.ts,
mark thresholds in data/marks.ts, swap rule
in Game.ts focus(); slices 14/20/21/23/25/
35/36 for content ceiling and scaling.
Proposal only; nothing shipped retuned.

The mismatch in one table:

  level   techniques eligible*   focus slots
  1       0                      1
  5       1 (Bloodrush)          1
  6       3 (+Shockguard,        1
             Slipstream)
  8-10    6 (+Cinder Step,       1
             Seeker's Eye,
             Last Stand)
  12-14   8 (all; +Reaping Arc,  1
             Kindled Blade)
  20      8                      2
  26/40/  8                      3/4/5/6
  50/60
  *level gate only; mark gate below.

Findings:
- The slot curve is priced for a 100-level
  game (FOCUS_LEVELS [1,20,26,40,50,60])
  and the unlock curve for a 14-level one.
  One-time content ends ~lvl20 (slices
  14/35), so a normal character plays the
  whole shipped campaign holding 1 of 8
  techniques, gets the second slot as the
  content runs out, and slots 3-6 sit in
  the grind-only levels slice 35 priced at
  97% of the XP road. Even at lvl60, 2 of
  8 stay benched forever; no level ever
  holds all 8, and no new technique opens
  after 14 to fill slots 3-6 with. The two
  curves were clearly drafted against
  different games.
- The first slot is also early and empty:
  it opens at lvl1, four levels before the
  first technique can open (Bloodrush,
  lvl5). The journal shows a slot with
  nothing to put in it for the whole
  opening, then 3 candidates arrive within
  one level (5-6) for the same single slot.
- Mark gates barely ration the unlocks.
  Six of eight need only rank I (20 beast
  kills, 8 parries, 12 dodges, 15 burns,
  40 gathers, 1 boss) — all earnable
  incidentally before their level gate.
  The two rank-II gates are Last Stand
  (Much-Buried II = 10 deaths, farmable,
  slice 36) and Kindled Blade (60 burns).
  So eligibility ≈ level, and by lvl10 a
  typical character already owns ~6
  techniques and can field 1.
- Free out-of-combat swapping turns that
  scarcity into a per-fight loadout, not a
  build: focus() refuses only while
  combatT > 0, no shrine/camp/cooldown
  cost. That is a defensible design ("what
  kind of fighter to be today", per the
  file header), but it makes utility
  techniques free: Seeker's Eye (45m
  cache/rune reveal) never competes for
  the combat slot — swap it in to walk,
  swap a combat technique back before a
  fight. Any future utility technique is
  priced at zero slots by the same route.
- Within the one real slot, value is very
  uneven, so the choice collapses.
  Scaling techniques grow with the
  character: Bloodrush (guaranteed crit,
  feeds the slice-23 x5.08 stack),
  Slipstream (roll refund +20% speed;
  slice 21 already prices rolling over
  blocking), Last Stand (death cheat every
  180s). Flat ones decay: Cinder Step is
  10 flat fire damage and Kindled Blade
  bursts for 60% of Ember — both inherit
  Ember's no-level-scaling decay (slices
  20/25: ~5% of a sword at lvl20, ~2% at
  cap). Reaping Arc (light-3 arc x1.5,
  +0.4m) and Shockguard (3m parry stagger
  0.9s) sit between: real, situational.
  A rational single slot is Bloodrush,
  Slipstream or Last Stand; the two Ember
  techniques are benched by arithmetic,
  not taste — same Ember trap as slices
  35/36, third system in a row.
- Coverage gap: 2 techniques per open
  discipline (melee/guard/ember/way), none
  for Archer, which is closed ("opens when
  the bow is a weapon") while bows already
  ship at sword-level DPS (slice 20).
  Deadeye marks (slice 36) therefore gate
  no technique at all.

Proposals (owner's call; no shipped retune
without approval):
- Align the curves to the shipped game:
  e.g. FOCUS_LEVELS [1,10,16,26,40,55] —
  3 of 8 fielded by campaign's end (37%,
  a real choice), slots 4-6 as grind
  rewards, and draft techniques 9-12
  (levels 20-50) before promising slot 6.
  Or keep 1-slot scarcity deliberately and
  say so in the journal; what not to keep
  is 8 unlocks by 14 against 1 slot to 20.
- Decide the swap rule's intent: if focus
  is identity, swap only at shrine/camp;
  if it is a loadout, give utility its own
  slot type so Seeker's Eye competes with
  future utility, not with nothing.
- Fix Ember scaling first (slice 20), then
  reprice Cinder Step/Kindled Blade as
  %-of-weapon or level-scaled; until then
  no flat-damage technique can win a slot.
- Drafting rule: every technique states
  whether it scales (%/refund/cheat) or is
  flat, and flat ones carry an era-HP
  quote (slice 26 rule); unlock level and
  slot level are drafted on the same
  content ceiling (slice 35).

Flags: proposal only — no shipped
technique, slot, mark, seed, DB or
migration change. Next:
38. renown score weighting vs marks/deeds;
39. codex/journal completion % weighting.

## Slice 38 — renown weighting vs marks/deeds (21 Dec, lane B)

Method: data/renown.ts (studyRank, remark,
epithet, cardView, charms, trophies,
RUMOURS, REMATCH), thresholds in
data/marks.ts, call sites in Game.ts;
slices 14/23/36 for effort/power prices.
Proposal only; nothing shipped retuned.

Headline: there is no renown score. Every
renown surface reads mark RANK only, and
rank is unweighted — so deeds priced
wildly differently in slice 36 count
identically here.

Findings:
- Epithet and villager remark are both
  "highest rank wins, earliest-listed mark
  wins a tie" (strict > scan over MARKS
  order: beast, grave, men, toys, hand,
  step, buried, warden, maker, way,
  ember, trail, deadeye). Two distortions
  follow. (1) Order is a hidden weighting:
  beast/grave/men win every tie they enter,
  deadeye loses every tie — an archer at
  Deadeye III (420 arrows) who also has
  Beast III (200 kills) is titled "Terror
  of the Tree Line", never "The One Who
  Does Not Miss", and villagers remark on
  wolves, not the bow. (2) Effort/power
  inside a rank is invisible: Warden III
  is 4 bosses and the strongest mark
  (slice 36: +18% heavy) but loses the
  title to any earlier-listed rank III —
  Buried III (25 deaths, farmable) and
  Toys III (120 toy kills) both outrank
  it for the name, while Trail III (400
  gathers) and Deadeye III lose to it
  purely on list position. Progress
  within a rank is also invisible: 199/200
  beast kills and 80/200 are the same
  rank II to every renown surface.
- The character card's only aggregate,
  "Mark ranks n/39", weights every rank
  1/39 (2.6%) regardless of price. The
  four cheapest rank Is — Wayfarer (3
  zones), Much-Buried (3 deaths), Warden
  (1 boss), Maker (8 crafts) — are 10% of
  the card for opening-week deeds, while
  Deadeye III alone (420 arrows) is 7.7%.
  Card completion therefore front-loads:
  breadth of cheap rank Is beats depth,
  and the last ranks (200-kill marks,
  400 gathers, 420 arrows) are the
  slowest 2.6% steps in the game. Same
  shape will hit any codex % (slice 39).
- Charms repeat the flat weighting
  visually: size 1.0/1.25/1.5 and glow at
  rank III for all 13 marks, so a glowing
  Buried stone (25 deaths) and a glowing
  Warden horn (4 bosses) read as equal
  honours on the character. Defensible as
  "the March notices everything", but it
  is a choice, not a neutral default.
- Bestiary study is the one weighted-by-
  content surface, and it is flat too:
  Studied at 10 kills, Mastered at 50,
  every kind — 50 rabbits (6 HP, flees)
  costs the same mastery as 50 undead
  knights, and a boss is Mastered on its
  first kill. The information bought is
  real (studied: HP, fire weakness, loot;
  mastered: every blow + tell), so flat
  thresholds price late-game knowledge
  cheapest exactly where tells matter
  most (slice 24) and early fauna dearest
  relative to threat. Seen (rank 1) buys
  nothing but the name.
- Trophy rack: 6 pegs (Cookie, Boe, Bram,
  Finlay, Stevie, Grave King), gilded on
  the second kill. Rack order puts Stevie
  before the Grave King, against the
  Second Bell order (Grave King 14,
  Stevie 15/final) — cosmetic now, wrong
  signal once finale gating ships
  (slice 7). Gilding prices a rematch
  (HP x1.5, dmg x1.3, crowns halved) the
  same for Cookie as for the Grave King;
  no XP term in REMATCH, so gilding is
  pure honour at half crowns.
- Rumours: 11 hidden places, nextRumour
  serves this zone's first unheard cache,
  else road order — no weighting by cache
  value, distance or level, so a villager
  can point a lvl3 at the citadel ossuary
  once the local rumour is heard. Heard/
  found is binary; the card's "Hidden
  places n/11" is the only renown number
  with a true denominator besides ranks.

Proposals (owner's call; no shipped retune
without approval):
- Decide what the epithet is FOR. If it is
  identity ("what you mostly are"), break
  ties by progress fraction into the next
  rank, then by most recent rank-up, not
  list order — deadeye stops losing every
  tie and 199/200 stops equalling 80/200.
  If it is honour ("the greatest deed"),
  weight ranks by a stated deed price
  (e.g. warden/buried/way ranks x2) and
  publish the table beside slice 36.
  Either beats silent list order.
- Keep card n/39 (it is honest breadth),
  but do not reuse unweighted rank sums
  as a completion % elsewhere without the
  front-loading caveat above.
- Scale study thresholds by kind threat
  (fauna 5/20, standard 10/50, elite/boss
  1/3 via rematch) or state flat-50 as a
  deliberate "know everything equally"
  rule; give Seen one fact (family or
  weakness sign) so rank 1 is not empty.
- Reorder trophy pegs to storyline order
  when finale gating lands; consider an
  XP term for rematches so gilding late
  bosses is not honour-only at half pay.
- Drafting rule: every renown surface
  states its weighting (rank, progress,
  deed price) in one line, as slices
  35-37 required for points/slots; "no
  weighting" is itself a weighting by
  list order and must be chosen, not
  inherited.

Flags: proposal only — no shipped mark,
title, charm, trophy, seed, DB or
migration change. Next:
39. codex/journal completion % weighting;
40. bounty board reward weighting by level.

## Slice 39 — codex/journal completion % weighting (21 Dec, lane B)

Proposal only; nothing shipped retuned.

## What exists today

There is no overall completion % anywhere. The journal shows per-tab
counters (web/src/App.tsx Journal):

- Marks: ranks earned / 39 (13 marks x 3)
- Places: found / 11 (RUMOURS in data/renown.ts)
- Bestiary: kinds killed at least once / 35 (29 ordinary + 6 bosses, data/codex.ts BEASTS)
- Deeds: done / 26 (DEEDS)
- Bounties: paid / 3 on the current board (repeatable, resets)
- Quests: live count only, no denominator (31 quests exist, slice 14;
  Ashen branch is exclusive so the achievable max is below 31)
- Finds line: "N hidden caches opened, M rune stones read" — no denominator
  (actual totals: 15 caches, 11 stones in data/explore.ts FINDS)
- Explored % exists only per zone on the chart (data/discovery.ts
  exploredPercent, 32x32 = 1,024 cells per zone, floored), never aggregated.

## Findings

1. **Naive sum weights effort badly.** Adding the four tab denominators
   gives 111 units: marks 35%, bestiary 32%, deeds 23%, places 10%. One
   mark rank (e.g. Deadeye III = 420 arrows, slice 36/38) would count the
   same as one bestiary page (1 kill) or one deed (First Blood = 1 kill).
   Any future overall % built by summing counters inherits this.

2. **Bestiary counter saturates at 2.4% of its own depth.** The tab counts
   kills > 0, so 35/35 needs 35 kills. But study ranks run Seen/Known (1)/
   Studied (10)/Mastered (50), bosses mastered on 1 kill (data/renown.ts
   studyRank). Mastering all 29 ordinary kinds is 1,450 kills; the counter
   reads 100% after the first 35 and never moves again, while the per-page
   "Studied at 10 / Mastered at 50" text keeps asking for more. Seen-but-
   unkilled also counts 0 despite unlocking the name/where line.

3. **Deeds double-count and nest.** 26 deeds include chains where the
   terminal deed auto-completes the earlier ones (First Blood/Hunter/
   Reaper; Scholar/Naturalist; Wanderer/Cartographer; Seeker/Nothing Left
   Buried; Maker/Artisan; Seasoned/Veteran/Unmarked No Longer) and
   re-count other tabs (4 boss deeds = bestiary pages, cache deeds =
   finds, Naturalist = whole bestiary). Deeds are a highlight reel, not an
   independent completion axis; weighting them equally double-pays the
   same play.

4. **Deeds 100% is not reachable on one-time content.** Unmarked No Longer
   needs level 25, but slice 14 put the one-time XP ceiling at ~level 20;
   Reaper (250 kills), Stubborn (10 deaths) and Paid in Full (full bounty
   board in a day) are grind/failure-gated. A completion % including deeds
   at full weight caps a thorough campaign player well below 100% with no
   explanation in the UI.

5. **Exploration is split across three unlinked systems.** Places 11
   (rumour chests), finds 15 caches + 11 stones (no denominator shown),
   and survey % per zone. Survey cells are equal-count per zone but zones
   differ ~40x in area (Kingdom 320x340 m vs Lanternvein Mine 30x87 m,
   data/zones.ts), so averaging zone % weights the mine the same as the
   Kingdom; area-weighting is the honest aggregate. Radius-26 reveal on a
   32x32 grid also means edge/unreachable cells may make a true 100%
   survey impossible in some zones — worth verifying before ever showing
   an aggregate.

6. **Quests have no denominator for a good reason, keep it that way.**
   Branch exclusivity (slice 14) means "31" would be a lie; live-count
   only is correct unless the denominator becomes "achievable on this
   character's branch".

## Proposals (none applied)

- **Option A (preferred, fits tone): no overall %.** Fix the counters
  instead: finds line gains denominators (x/15 caches, y/11 stones);
  bestiary tab counts rank points (Seen 1, Known 2, Studied 3, Mastered 4
  = /140) so it keeps moving to mastery; quests stay live-count only.
- **Option B: weighted completion**, if a % is ever wanted for the card:
  quests (branch-achievable) 25, bosses/trophies 15, bestiary rank points
  15, places+finds 15, marks (effort-weighted per slice 38) 10, deeds
  terminal-only 10, survey area-weighted 10. Exclude bounties (repeatable)
  and level (cap 100 vs content 20, slice 25).
- Either way: state the rule in the journal sub-line so 100% is a promise
  the shipped content can actually keep.

Flags: proposal only — no shipped journal,
codex, deed, seed, DB or migration change.
Next: 40. bounty board reward weighting;
41. shrine/fast-travel spacing vs zone size.

## Slice 40 — bounty board reward weighting by level (21 Dec, lane B)

Method: BOUNTIES/pickBounties (data/explore.ts),
board/claim in Game.ts, MOB_XP (data/progression.ts),
MOB_LOOT and spawn counts (data/world.ts), item values
(data/items.ts). Board EV simulated exactly over 2,000
board stamps per level. Slice 33 covered repeatability
and the pool; this slice prices each bounty. Proposal
only; nothing shipped retuned.

Headline: crowns are only ~60% of board pay. The item
leg is 20-40% of every bounty's total value, so a lvl20
board is worth ~944 in total (585 crowns + ~359 item
value), not the 585 slice 33 quoted in crowns alone. Two
boards ≈ the whole one-of-everything basket from slice
15, items included.

Findings:

- Item leg is unweighted and late-game epic. Skeleton
  and ghost bounties each pay a Last Rites (value 140,
  epic, stocked nowhere per slice 17); at lvl17+ the
  pool holds both, so a board mints ~1.0 Last Rites
  expected, uncapped, on top of the grave confessor's
  guaranteed pair (slice 13). The board is a second
  repeatable epic-consumable faucet, and nobody priced
  it as one. Greater draughts ride along the same way
  (croc/keep/knight).

- Crowns per 100 mob XP is mostly a clean era band,
  ~45-50 (wolf 42, bandit 49, deserter 46, hound 47,
  drowned 45, knight 50), with three rich outliers: boar
  91, toys 89, croc 75; and two poor ones: skeleton 28,
  keep 35. Boar and croc also drop no crowns, so the
  bounty is their whole crown rate; knight stacks 70
  bounty + 50 guaranteed loot crowns = 120/kill, the
  richest ordinary kill in the game once boarded.

- Mixed-kind bounties pay flat for unequal work, so the
  cheap kind is the bounty: toys = 8 mice (4 XP) not
  soldiers, keep = 6 crypt dead (60 XP, no crown loot)
  not keep knights (110 XP, 40 crowns), ghost = 5 ghosts
  not necromancers (150 XP, 60 crowns). The stated level
  prices the hardest kind; the paid effort is the
  easiest. Hound is the honourable exception (22-36 XP
  spread).

- Three bounties ask for more kills than exist: redcap
  n=2 from 1 spawn, goblin n=6 from 3, deserter n=4 from
  3. With 150s respawn (slice 31) those boards cannot
  finish in one pass, and there is no abandon or reroll
  — a board refreshes only when all three are paid, so
  one scarce bounty gates the other two slots. Early
  boards are the worst hit: at lvl1 the pool is only
  wolf/goblin/redcap/toys, so ~3 boards in 4 carry a
  respawn-gated bounty.

- Pay freezes at lvl20. Board EV crowns by level: lvl1
  113, lvl5 153, lvl8 222, lvl11 310, lvl14 360, lvl17
  495, lvl20 585 — then identical at lvl25, 40 and 100,
  pool still drawing lvl11 drowned/croc work. Against a
  level step that keeps growing (slice 25), the board's
  relative value decays to nothing across exactly the
  21-100 span slice 33 wanted it to serve. Kills per
  board stay 15-18 throughout, so effort is flat while
  pay first climbs 5x then stops.

- The +2 level gate cuts both ways: a lvl1 board can
  draw lvl3 toys, and pickBounties sorts by distance
  only, so at lvl14 the pool still includes lvl6
  deserter. Nearness is a preference, never a floor
  (slice 33); priced per kill, a stale slot pays a third
  of the era rate for the same slot.

Proposals (owner's call; no shipped retune without
approval):

- Price the item leg: quote bounty total value (crowns +
  item) in the drafting rule, keep items at or under
  ~25% of total, and take Last Rites off repeatable
  bounties (greater draught is enough) unless the board
  is deliberately the epic faucet — then cap boards
  (slice 33) and say so.

- Drafting band: crowns per 100 mob XP 40-55 at the
  bounty's level, loot crowns counted. That trims
  boar/toys/croc toward the band and lifts
  skeleton/keep; knight's stacked 120/kill is the
  ceiling case to check first.

- Mixed kinds: either single-kind bounties, or weight n
  by kind (e.g. keep knight counts 2), or price to the
  easiest kind and lower the stated level. Do not price
  the hardest and pay for the easiest.

- Scarcity rule: n at or under the placed spawn count of
  its kinds, or add spawns. Redcap 2-from-1 is the fix-
  first case. Add abandon/reroll (one slot, crown cost —
  a small sink for slice 15) so a gated board is a
  choice, not a lock.

- Past lvl20, scale board pay or retire the board
  honestly: e.g. crowns x(1 + 0.02 x (level-20)) capped
  at x2, pool floor rising with level, so the directed
  loop keeps pace with the grind it routes. Only with
  slice 33's cap decision; uncapped scaling is a bigger
  mint.

Flags: proposal only — no shipped bounty, item, spawn,
seed, DB or migration change. Next: 41. shrine/fast-
travel spacing vs zone size; 42. death penalty vs
crown/XP loss.

## Slice 41 — shrine/fast-travel spacing vs zone size (21 Dec, lane B)

Method: SHRINES/ZONES/PORTALS (data/zones.ts),
restAtShrine/fastTravel (Game.ts), speeds from slice 28
(walk 4.2, sprint 6.4, gallop 10.8 m/s, all free out of
combat). Straight-line distances; paths/terrain add.
Proposal only; nothing shipped retuned.

Headline: 6 shrines cover 5 outdoor zones, none indoors.
Spacing is generous but uneven: every outdoor zone's
worst corner is 242-305m from its shrine (38-48s sprint,
22-28s gallop), yet shrines sit near zone entries, so the
walk that matters — shrine to next dungeon door — grows
through the campaign: forest->castle 62m (10s sprint),
lodge->kennel 206m (32s), drear->keep 195m (31s),
caldus->citadel 237m (37s). Death in a dungeon wakes you
at its door (slice 42), so each boss attempt re-pays that
leg plus the dungeon itself; late-game retry cost is
~4x the castle's before the fight starts.

Findings:

- Density: over 348x284m/2 shrines, kingdom 320x340/1,
  hunt 240x300/1, mire and waste 280x320/1 each. One
  shrine per ~7-11ha outdoor zone; worst-corner sprint
  38-48s is a sane band for a world this size, and the
  steed (slice 28) halves it. No zone is stranded.
- Placement is entry-weighted, not centre-weighted:
  caldus is 56m from the waste entry but 237m from the
  citadel; lodge 68m from hunt entry, 206m to kennel;
  drear 99m from mire entry, 195m to keep. First arrival
  is well served; the repeat trip (boss retries, bounty
  boards slice 33, elite farming slice 11) pays full
  zone length every time. Harrenvale is the exception —
  central, 152-177m to all three exits, the model case.
- Rest is free, instant, full HP/mana/stamina, no
  cooldown, no enemy respawn/reset on rest. Combined
  with slice 27 (regen 2 HP/s, bandage spam), a shrine
  within ~60m of a fight is an infinite free refill;
  only placement keeps that in check. Forest shrine is
  62m from the castle door — fine for a teaching boss,
  but the rule should be stated before a shrine lands
  next to a late boss.
- Travel is free and shrine-to-shrine only, discovered
  shrines only, must stand at one (mapHere). No cost,
  no cooldown: correct for 6 nodes, but it makes the
  entry-weighted placement the whole travel economy —
  there is no paid shortcut to price against (slice 15
  crown sinks). Homestead Waystone/Home Stone recall is
  behind a localStorage flag and solo-only, so online
  parties have no home node at all (slice 28 party
  pacing again).
- First rest does not open the map (banner only); the
  player must interact again to travel. Minor, but the
  discovery moment is exactly when travel is wanted.
- Pilgrim deed = rest at 4 of 6 shrines (slice 39
  weighting): reachable by the mire, before the waste —
  well placed.
- Indoor zones (castle/kennel/keep/citadel/mine/burger,
  80-150m deep) have no shrine by design; wake-at-door
  is the checkpoint. That plus the outdoor leg above is
  the real death tax, priced in slice 42.

Proposals (owner's call; no shipped change without
approval):

- Drafting band for new zones: worst corner <=300m
  from a shrine (<=47s sprint), shrine-to-next-dungeon
  <=180m, or add a second shrine. Waste/citadel leg
  (237m) is the one current breach; a mid-waste shrine
  or moving caldus north ~60m fixes it without touching
  first-arrival pacing much.
- State the rest rule: free full refill is deliberate,
  so no shrine within ~50m of a boss door past the
  teaching tier, and rest never resets a live fight.
- Decide the Home Stone: ship it for all (solo and
  online) as the seventh node, or remove the flag.
  A hidden localStorage feature is neither balance nor
  a secret worth keeping.
- Open the map on first rest too, after the banner.

Flags: proposal only — no shrine, portal, seed, DB or
migration change (shrines are seed rows via gen-seed;
moving one is a migration-class change). Next: 42. death
penalty vs crown/XP loss; 43. quest objective distance/
backtracking.

## Slice 42 — death penalty vs crown/XP loss (21 Dec, lane B)

Proposal only; nothing shipped retuned.

Headline: death costs no crowns, no XP, no items and no
durability (there is none). vm_died only increments the
deaths counter and restores hp = max_hp; wake() refills
HP/stamina/mana in full and floors hunger at 50
(HUNGER_RESPAWN), so a starving player wakes better fed
than they fell. The whole penalty is time: the walk back
(slice 41), the boss resetting to full, and whatever
consumables were spent on the failed attempt. Death is
also mildly rewarded — Much-Buried pays +3/6/9% guard at
3/10/25 falls (slice 36), so the first 25 deaths are an
investment, not a tax.

Findings:

- Material cost is zero by construction, at every level.
  Against slice 15 (~7,500 one-time crowns minted, ~5,500
  unspendable) and slice 14 (lvl20 one-time ceiling),
  that is arguably right: a crown/XP death tax would tax
  the scarcest currencies to solve an inflation problem
  death did not cause, and XP loss would push players
  below era bands (slice 25) for learning a boss.
- The time tax is uneven and grows backwards. Dungeon
  death wakes outside the door (castle: only until
  Cookie falls), so retry = outdoor leg (62m castle to
  237m citadel, slice 41) + dungeon depth + boss intro.
  Outdoor death wakes at the last shrine rested at —
  which may be zones away if the player pushed on
  without resting. Early deaths are cheap, late deaths
  dear, purely from geography.
- Solo homestead bed overrides everything: wake() checks
  home before door and shrine, so a solo player with a
  built bed who dies in the citadel wakes at home in the
  overworld, not outside the citadel door. Building a bed
  can make boss retries longer, which is the opposite of
  what a bed should mean. (homeReady is solo-only, so
  online realms never see this.)
- Boss reset is total: arena empty 6s (online runner) or
  re-entry resets the fight via vm_boss_reset, no partial
  credit, adds and phases restart. Combined with slice
  25 era TTK (bosses 10-21s perfect uptime), a failed
  attempt costs far more travel than fight. Consumables
  spent are the only sunk material cost, and slice 17
  bandage spam makes even that ~6 crowns a heal.
- Co-op is the one place death has teeth: downed bleed
  30s (20s in a boss arena), halved if downed again
  within 60s, revive channel 3s (4s arena) interrupted
  by a hit, a per-fight revive pool, and 10-15s shaken
  after standing. Solo has no equivalent escalation —
  the 1st and 50th death at the same boss cost the same.
- No death spiral guard is needed (nothing is lost), but
  there is also no mercy mechanic: no boss HP shave, no
  hint escalation, no shrine-side refill of spent
  consumables. A stuck player pays full travel every
  attempt forever.

Proposals (owner's call; no shipped change without
approval):

- State the rule: death taxes time only, never crowns/
  XP/items. If a material sink is ever wanted, price it
  as an optional offering at shrines (slice 15 sink),
  not a death fine.
- Fix wake priority: dungeon door before homestead bed
  (bed only for outdoor deaths), so building a bed never
  lengthens a boss retry. Client-only ordering change,
  but shipped behaviour — needs approval.
- Cap the retry tax per slice 41's band (shrine-to-
  dungeon <=180m) rather than adding penalties; the
  citadel leg is the current outlier.
- Optional mercy after repeated falls to the same boss
  (e.g. 5 deaths: boss starts at 90%, or a one-line
  tell hint at the door). Proposal only; Much-Buried
  already softens damage, so this may be unnecessary.
- Keep co-op bleed/pool as the model if solo escalation
  is ever wanted; do not import crown/XP loss to match.

Flags: proposal only — no wake-order, seed, DB or
migration change made. Next: 43. quest objective
distance/backtracking; 44. NPC/shop opening hours vs
day cycle.

## Slice 43 — quest objective distance / backtracking (21 Dec, lane B)

Proposal only; nothing shipped retuned.

Headline: travel is the quest system's real cost and it
is mostly well shaped. 31 quests, 84 steps (reach 24,
talk 20, kill 17, give 12, flag 4, boss 4). The main
road chains forward zone to zone with almost no return
leg; side quests are out-and-back to the giver, with
one-way objective legs of 71-136m in the early/mid game
(11-21s sprint, 7-13s gallop, slice 28 speeds) — a
round trip is 25-45s of walking around a 2-5 kill or
single-reach objective. That ratio is healthy. The
exceptions are all late: chapter-2 Caldus quests run
101-211m one-way with no shortcut home, and two
story returns re-walk whole zones.

Findings:

- Main road: forward-only by design and it works.
  q_bell/q_cookie/q_gate/q_keep/q_wasteland never send
  the player back to the giver; the reward lands where
  the work ended and the next giver is ahead. Only
  q_collar breaks the pattern (Boe in the kennel, then
  give the collar to Elspeth in Harrenvale: kennel ->
  hunt -> kingdom, the longest single return in the
  game) and q_causeway loops on Phem in Drear
  (talk/give/kill/talk, all local — fine).
- Side quests: out-and-back, legs priced above.
  Longest early/mid: patrol beacon 136m, Holt's quarry
  135m, lamps camp 126m, first-hearth chain 71+91+122
  = 284m triangle (the only true multi-leg tour, and
  it teaches the forest shrine — keep). No shrine sits
  near any kingdom objective (Harrenvale shrine is the
  giver end), so both legs are walked; gallop halves
  it once a steed is owned, which quietly makes the
  steed the quest-speed upgrade.
- Chapter 2 is where backtracking doubles. Caldus is
  giver, shrine and camp at waste (-26,-96) and the
  waste has no second shrine (slice 41), so shrine
  travel cannot shorten a return to him — there is
  nowhere to travel from. Rib causeway is a 419m loop
  (121 out, 89 north, 208 back) for 420 XP; bone-gate
  watch is 211m out plus citadel entry, then 211m+
  back, for 650 XP. Against slice 14 (chapter-2 side
  quests already decay to 20-29% of a level step),
  these pay the least XP per metre in the game:
  ~1.0-1.5 XP/m vs ~2.6 XP/m patrol, ~1.3 lamps.
  The walk is the content (scouting quests), but the
  return leg is pure repeat of the ash road.
- q_ashen_truth is the other full re-walk: mire chapel
  to Voss in Harrenvale, no objective en route, 300 XP
  /180 crowns. The mercy branch stays at the chapel
  (500 XP/60 crowns) — so the truth branch pays more
  crowns for ~3x the travel and less XP. That may be
  deliberate (law costs shoe leather), but it is
  currently unstated; players choosing blind get the
  worse rate.
- Give-only quests (mara, penn, coal, stew, hides)
  are pre-stockable: zero forced travel if carrying,
  which rewards hoarding exactly as slice 30's pack
  limit tries to tax. q_last_rites splits two gives to
  the same NPC into sequential steps (tallow, then
  dust): carrying both costs two talks in one spot,
  carrying one costs a second trip into the waste.
  Same shape in q_causeway's rotcap give.
- Kill steps carry no coordinates; the objective text
  names a place ("north-west fields", "witch pools")
  and spawn density decides the real leg. Combined
  with slice 31 (150s respawn, >45m hidden gate), a
  kill-5/6 step at a thin spawn can cost more waiting
  than walking — unpriced in quest data.

Proposals (owner's call; no shipped change without
approval):

- Drafting band: side-quest one-way leg <=150m
  (<=23s sprint) or the return leg must differ (new
  route, escort, ambush, second objective). Current
  breaches: rib causeway and bone-gate returns,
  q_collar return, q_ashen_truth.
- Cheapest chapter-2 fix is slice 41's mid-waste
  shrine: it halves every Caldus return and the
  citadel retry leg at once. Alternatively let Caldus
  quests complete by letter/campfire report once the
  reach/kill steps pass (talk step auto-passes at any
  shrine) — data-only, but shipped behaviour.
- State the ashen branch rates in the offer text
  (truth = crowns + travel, mercy = XP + local), or
  lift truth to ~450 XP so the branches price alike.
- Merge same-NPC sequential gives into one step with
  two items (needs a step-kind extension) or accept
  both orders; do not leave the second-trip trap.
- Quote XP/metre alongside XP in future quest drafts;
  floor ~2 XP/m for out-and-back side quests at era
  level, scouting quests excepted if stated.

Flags: proposal only — no quest, shrine, seed, DB or
migration change made (quests are seeded from
quests.ts; any step change is a reseed). Next: 44.
NPC/shop opening hours vs day cycle; 45. weather/
season effect on travel/combat.

## Slice 44 — NPC/shop hours vs day cycle (21 Dec)

Proposal only; nothing shipped changed. Sources:
Game.ts (hour advance, NPC night gate, rest, talk
interact), play/npcs.ts, data/shops.ts, keeper defs
in kingdom/mire npcs, systems/encounters.ts,
play/npc-dialogue.ts.

The clock: 1 game hour = 90s real (hour += dt/90),
so a full day is 36 real minutes, starting 06:36.
NPC night is 21:00-05:36 — 8.6 game hours, 12.9
real minutes, 35.8% of every day. In that window
every NPC with a night home walks there (5-13m for
shopkeepers), turns invisible (indoors) and loses
their Talk prompt (label gated on rig visibility).
There is no explicit opening-hours system: closing
is a side effect of the keeper leaving.

- 6 of 7 shops therefore close at 21:00: Corrin,
  Wenna, Holt, Brannoc, Odo, Maree. The exception
  is Liss (night: "stay") — the Mire boat-shop, the
  only greater-draught source (slice 17), trades at
  03:00 while the Harrenvale infirmary does not.
  That may be characterful (boat trader, no home),
  but it is currently accidental-looking: no line
  states it, and the map still marks all 7 shops
  identically at night, so a player following the
  marker at 22:00 finds an empty counter with no
  "closed, back at dawn" signal.
- Quest NPCs close on the same gate, so turn-ins
  and offers are unavailable 36% of the day. Solo
  the tax is small: bed rest jumps >18:00/<06:00
  straight to 06:36 (and heals, slice 42). Online
  rest only moves the world clock if nobody else
  is in the realm — a party that needs bandages
  at 21:30 waits up to ~13 real minutes, plays
  night content, or travels to Liss. Co-op is
  exactly where a closed infirmary bites (revive
  consumables, slice 42 bleed pool), and exactly
  where the skip is disabled.
- Walk-home/return adds soft edges: keepers leave
  at 21:00 but stay talkable (and sell) until they
  reach home and vanish — Wenna's home is 12.5m
  from her counter, ~9s at 1.35m/s, longer if the
  player body-blocks (NPCs stop within 1.3m).
  Dawn return is the mirror: prompt reappears
  only when visible again. Effective hours are
  thus ~21:00-05:36 plus a walk, unstated anywhere.
- Five different "nights" coexist: encounters
  20:30-05:30, ambient/fireflies 20:00-05:30,
  NPCs 21:00-05:36, dialogue remarks 21:00-04:30
  (dawn 04:30-06:30), rest-skip >18:00/<06:00.
  A night encounter can start at 20:30 while
  shops are still open, and an NPC can remark
  "dawn" at 05:00 while still indoors/invisible
  for another 36 game-minutes. Each is locally
  sensible; together they make "night" unlearnable
  as a single rule.

Proposals (owner's call; no shipped change without
approval):

- State hours where the player looks: shop map
  markers dim/label "closed till dawn" 21:00-05:36,
  and one keeper line each naming closing time.
  Keep Liss 24h but say so in her lines — a stated
  exception reads as character, an unstated one
  as a bug.
- Decide the co-op case explicitly: either one
  24h consumable source per era zone (infirmary
  night bell / vending crate at shrine, bandages
  only, slice 17 prices), or party rest vote.
  Current state (closed shops + no clock skip)
  is the worst combination and looks unintended.
- Unify night definitions behind one isNightHour
  (encounters.ts already exports one) with named
  offsets only where deliberate (dialogue dawn).
  Drafting band: service availability >=60% of
  the day cycle, or a stated night alternative;
  current 64.2% passes solo only because rest
  skips the closed window for free.
- Quest turn-in grace: allow completing a ready
  give/talk step at the NPC's door at night (talk
  prompt, no shop), so a finished quest never
  waits 13 minutes on geography. Offers can
  still wait for morning.

Flags: proposal only — no NPC, shop, clock, seed,
DB or migration change made. Next: 45. weather/
season effect on travel/combat; 46. hunger rate
vs food prices.

## Slice 45 — weather/season effects on travel/combat (21 Dec, lane B)

Method: systems/weather.ts (WEATHER-01) + every
consumer of wx.* in Game.ts; duty cycle simulated
from weatherAt itself (3 seeds x 365 days, quarter-
hour steps, label thresholds as shipped). Proposal
only; no code/DB change.

Duty cycle (% of hours by label; means cloud/
precip/storm/fog/wind):

- over:    clear 45.9, overcast 22.3, rain 23.1,
  storm 2.1, fog 6.6; means .51/.19/.02/.13/.38
- kingdom: clear 54.0, overcast 23.0, rain 19.0,
  storm 0.9, fog 3.2; means .45/.14/.01/.08/.44
- hunt:    clear 38.7, overcast 20.8, rain 26.9,
  storm 2.4, fog 11.2; means .55/.23/.03/.19/.36
- mire:    clear 31.3, overcast 19.9, rain 33.1,
  storm 3.3, fog 12.5; means .62/.29/.04/.22/.31
- keep:    rain 74.2, storm 25.8 (floor 0.7);
  means .97/.84/.25/.27/.76 — never clear, as
  authored.
- waste:   clear 81.6, overcast 14.4, fog 4.0,
  no precip (ash instead); wind mean .57, the
  windiest open land.

Findings:

- Weather is cosmetic-plus-wildlife, nothing else.
  Consumers: sun/hemi dimming (sun up to -62% at
  full cover), fog density (x(1+2.4*fog+0.7*precip),
  capped 0.04), sky/grade tint, rain/snow draw,
  lightning flash+thunder (no damage), audio
  rain/wind loops, NPC weather remarks, and
  LIVING-02 wildlife: sight x(1-0.3*foul) and prey
  sheltering p=0.6 when foul>0.5. No effect on
  player/mob speed, stamina, damage, fire/Ember
  (slice 23: fire already read by nothing), bow
  arc, gathering, prices or spawn rates. Travel
  and combat numbers are weather-invariant.
- The one gameplay lever is therefore hunting:
  foul>0.5 holds 25.0% of hours in over, 16.8%
  kingdom, 33.5% hunt, 41.8% mire, 100% keep,
  3.6% waste. In the Mire two hours in five prey
  sight is cut up to 30% and calm prey mostly
  bed down — a real, unstated hunting window.
  Waiting for it is cheap: fronts are ~5 game-
  hours wide (7.5 real min) and bed-rest jumps
  the clock (slice 44), so weather is farmable
  by sleeping until the label suits.
- Storm is rare everywhere except the Keep
  (0.9-3.3% of hours; label needs storm>0.45,
  mean storm only .01-.04). Thunder/lightning
  content most players see only at the Keep,
  where it is permanent — the label there is
  storm a quarter of the time, so the "storm
  breaking" line (45s cooldown) fires on label
  flips inside one unbroken storm.
- Snow is unreachable in live play: no CLIMATE
  entry sets cold:true, so precip always draws
  as rain; snow exists only via forced
  ?weather=/setWeather. Likewise no seasons:
  weatherAt takes (seed, hours, climate) with no
  day-of-year term, and nothing else reads a
  season. The Second Bell's five acts currently
  have no seasonal lever to pull.
- Fog label (fog>0.45) is dawn-gated mist plus
  precip*0.32, so rain suppresses the fog label
  (mist x(1-precip)) even as fog density rises —
  the murkiest Mire hours read "rain", and the
  "mist rising" line never announces them.
- Determinism is a feature: same world+hour =
  same sky for the whole party, no sync cost.
  Any gameplay coupling added later inherits
  party-wide fairness for free — but also means
  a bad-weather penalty cannot be dodged by one
  player, only waited/slept out by all.

Proposals (owner's call; no shipped change without
approval):

- Decide the coupling explicitly: either state
  "weather is mood + hunting" in a codex line
  (cheapest, current numbers already support
  it), or add ONE symmetric lever — e.g. rain
  douses Ember/fire procs (gives slice 23's dead
  fire element a counter) or storm wind bends
  bow shots (slice 20: bow has no DPS tax).
  Do not add speed/stamina taxes: slice 28/41
  travel times are already the death tax.
- If seasons are wanted for the five acts, add
  a day-of-year term to climate wet/fog (pure
  function, same determinism) rather than a new
  system; drafting band: seasonal swing <= the
  over->mire climate gap, so no land leaves its
  identity. Assign cold:true to one land (Keep
  courts or a future high land) or delete the
  snow path — dead code reads as a promise.
- Drafting bands for future lands: rain label
  15-35% of hours, storm label <=5% outside a
  floored land, foul>0.5 <=45% (Mire is the
  ceiling), clear >=30% outside floored lands.
  Current climates all sit inside these; keep
  them as the regression test if climates retune.
- Keep label: suppress weather-change lines in
  floored lands (the storm never breaks there),
  and let fog label win over rain when fog>0.45
  and precip<0.3 so dawn mist announces itself.

Flags: proposal only — no weather, climate, code,
seed, DB or migration change made. Next: 46.
hunger rate vs food prices; 47. water/swim speed
vs land travel. Lane ends 18:21 today.

## Slice 46 — hunger rate vs food prices (21 Dec, lane B)

Proposal only. Sources: `systems/hunger.ts`
(FOODS, drain, states, effects), `data/items.ts`
(heal/value/recipes), `data/shops.ts` (stock),
`data/world.ts` (meat/wheat sources). No code,
seed, DB or migration change.

### The clock

- Drain 2.5/min out of combat, x1.6 in combat
  (4.0/min): 150 points/hour roaming, 240/hour
  fighting. Full meter (100) empties in 40 min
  roaming, 25 min fighting.
- Fresh start 80: Well fed (>=75) lasts 2 min,
  Satisfied (>=40) ends at 16 min, Hungry
  (>=15) ends at 26 min, starving bleed from
  then (0.5 hp/s to the 25% floor, slice 27).
  Even eating to a full 100 buys only 10 min
  of Well fed — its x1.5 hp-regen / x1.1 stam
  bonus is a brief post-meal window, never a
  state you can live in. That may be intended;
  if Well fed is meant as the normal fed state,
  the 75 threshold or the 2.5 drain is wrong,
  not the food.
- No drain offline, resting or dead; death
  refills to at least 50 free (HUNGER_RESPAWN,
  slice 42). Dying while starving is worth
  ~35 nourishment — more than a roast (28,
  12 crowns) — so the cheapest meal in the
  game is a fall. Acceptable anti-spiral, but
  note it caps how much pressure hunger can
  ever apply near a shrine.

### Nourishment per crown (shop-bought)

Only three cooked foods are stocked anywhere
(bread/roast/stew at the Gilded Ox, bread also
at Harrenvale Market; raw meat 5 crowns at the
Ox and Liss). No food is sold past the Kingdom
except Liss's raw meat — the slice-15 late-sink
gap again: hunger keeps draining in the hunt,
waste and citadel, but the shops that feed it
do not follow.

| food | nourish | heal | price | nourish/crown | min fed* |
|---|---|---|---|---|---|
| Harrenvale Loaf | 24 | 30 | 8 | 3.00 | 9.6 |
| Roast Meat | 28 | 42 | 12 | 2.33 | 11.2 |
| Hunter's Stew | 45 | 75 | 30 | 1.50 | 18.0 |
| Raw Meat (shop) | 6 | 0 | 5 | 1.20 | 2.4 |
| Wheat (market, 2) | 3 | 0 | 2 | 1.50 | 1.2 |

*Out of combat; divide by 1.6 in combat.

- Staying merely Satisfied costs 150
  nourishment/hour: ~50 crowns/hour in bread,
  ~64 in roast, 100 in stew. Against slice-15
  one-time minting (~7,500 total) and slice-33
  bounty income (~585 crowns/board at lvl 20),
  shop-feeding yourself is a real ongoing tax —
  roughly a bounty board every 6-12 hours of
  play just to eat bread. That is a defensible
  survival pressure IF intended; it is currently
  unstated anywhere.
- The price ladder is really a heal ladder:
  nourish/crown falls as heal rises (stew is
  bought for 75 hp, not 45 nourishment). Fine,
  but then bread is the only rational staple
  and roast/stew are potions with a side of
  food — say so in their descriptions, which
  currently quote heal only and never nourish.

### Cooking breaks the tax (by design?)

Input value vs nourishment, home recipes:
flatbread 2 wheat (value 2) -> 2x18 = 36;
roast 1 meat (3) -> 28; miner's pie
2 wheat + 1 meat (5) -> 2x40 = 80; spit
haunch haunch+marigold (6) -> 50; feast
(16) -> 80. A wheat node camped (slice 29:
3 units/75s) or one deer (2 meat guaranteed)
covers hours. So hunger prices only players
who neither hunt nor gather — a nudge to the
homestead loop, which is good design, but it
means shop prices cannot be tuned as "the cost
of eating"; they are the cost of *not* cooking.

### Flag: four cooked foods do not feed

Bone Broth (heal 55), Herbed Meat Skewer (50),
Smoked Jerky (30) and Marrow Pie (65) are
cooked at the cook station from meat/bone/
wheat, but are absent from FOODS, so they heal
and give zero nourishment — while the plainer
roast from the same meat gives 28. Either an
oversight from SURVIVAL-01 landing after the
hunt foods, or an unstated heal-only class.
Shipped nourish/heal ratios run 0.60-0.80
(stew 0.60, boar roast 0.61, roast 0.67,
spit 0.71, pie/feast 0.73, bread 0.80;
flatbread 1.00 is the outlier). At ~0.65:
broth ~36, skewer ~33, jerky ~20, marrow
pie ~42 would slot them in without touching
prices. Needs owner approval; not applied.

### Proposals (none applied)

- State the intended pressure: e.g. "a meal
  every ~15-20 min roaming, bread ~50
  crowns/hour if bought, near-free if cooked"
  — then the drain, thresholds and prices can
  be regression-checked against it.
- Add the four hunt foods to FOODS at
  nourish ~0.65x heal, or label them heal-only
  in their descriptions. Add nourish to every
  food description (heal-only text hides the
  staple/potion split above).
- Stock one staple past the Kingdom (roast at
  Liss, and at the slice-15 late vendor when it
  exists) so late lands tax crowns, not just
  pack space; keep nourish/crown 2.3-3.0 for
  staples, meals may sit lower as heal-led.
- Decide Well fed: either lower its threshold
  towards 60 (a stew from Satisfied then holds
  it ~14 min) or accept it as a post-meal
  window and stop pricing regen around it.
- Drafting bands for future foods: nourish
  0.60-0.80x heal, staple >=2.3 nourish/crown
  at shop, cooked nourish >=8x input value
  only where a station/level gates it (miner's
  pie at 16x ungated is the current ceiling).

Flags: proposal only — no hunger, food, price,
code, seed, DB or migration change made. Next:
47. water/swim speed vs land travel; 48. day
length vs quest/session pacing. Lane ends
18:21 today.

## Slice 47 — water/wading speed vs land travel (21 Dec, lane B)

Proposal only. Sources: Game.ts movement block
(wet factor, dodge, blockedAt), content.ts SPEEDS,
data/steed.ts rideSpeed, engine/terrain.ts
(creek/river fields), world/overworld.ts inRiver,
zones/mire.ts + mineLayout.ts mineWater. There is
no swimming anywhere: deep water is a wall, shallow
water is a flat speed tax. That is a defensible
scope cut, but the tax's shape has four rough edges.

### The shipped rule

One line: if waterAt(x,z) > 0.3, target speed
x0.7. It applies to every gait and to the steed
(the factor sits after rideSpeed), and stacks
multiplicatively with the slice-30 overload x0.76.

| gait | dry | wading | wading+overload |
|---|---|---|---|
| walk 4.2 | 4.20 | 2.94 | 2.23 |
| sprint 6.4 | 6.40 | 4.48 | 3.40 |
| block cap 2.0 | 2.00 | 1.40 | 1.06 |
| trot 7.6 | 7.60 | 5.32 | 4.04 |
| gallop 10.8 | 10.80 | 7.56 | 5.75 |

A 100m mire crossing at sprint costs 22.3s vs
15.6s dry (+43% time for -30% speed). Wading
sprint (4.48) is barely above dry walk (4.2), so
in the mire the sprint key buys almost nothing
over walking on the causeway — the causeway/deck
network is therefore the real mire speed system,
and its coverage, not the 0.7, decides mire pace.

### Rough edges

1. **Binary, depth-blind.** wet 0.31 and wet 1.0
   pay identically. In the mire the threshold trips
   at ~5cm of water (h < -0.048 against WATER=0),
   in the mine lake at 9cm depth — ankle water
   costs the full 30%, waist water costs no more.
   The field already carries depth (mire waterAt
   runs 0..1 with depth; mineWater is depth/0.3),
   so a graded factor is free: e.g. x(1 - 0.35*wet)
   gives 0.90 at the current threshold, 0.65 in
   the deep wade — gentler at edges, firmer in
   the middle, same average.
2. **Dodge ignores water.** The roll moves at
   9 -> 4.05 m/s regardless of wet (only blockedAt
   stops it), so rolling is the fastest way across
   any wade and the correct escape in the mire —
   slice 24's i-frame pricing assumed land. Either
   scale roll speed by the same factor or state
   "the roll is a lunge, water doesn't hold it".
3. **Mobs ignore water.** No mob movement reads
   waterAt; only the player (and steed) slow. In
   the mire that inverts slice 28's escape pricing:
   fleeing into water slows the player 30% and the
   pursuer 0%, so the swamp is a trap for the
   hunted, not the hunter — including for the
   mire's own crocs, which gain nothing from home
   water. A mob-side factor (0.85 ordinary, 1.0
   for water kinds) would make terrain read both
   ways.
4. **Coverage is per-zone and silent.** Only over,
   kingdom, mire and mine supply waterAt; hunt,
   waste, citadel, keep, kennel and burger return
   0, so any water dressing there is walk-through
   at full speed. Fine if deliberate, but it means
   "water slows you" is a mire/mine rule wearing a
   global rule's clothes — worth one line in the
   zone-authoring notes so a future lake in the
   hunt doesn't ship frictionless by accident.

### Deep water is a wall, consistently

River centreline blocks within 6.2m except decks
(bridge is the crossing); mire blocks below
h < -1.3 off-deck; no drowning, no swim stamina,
no fall-into-water case (slice 26). The creek
(1.4-4.4m field) is the one true ford: ~6.6m of
>0.3 field, ~1.5s wading sprint vs 1.0s dry —
a nudge towards the path, correctly priced.
Keep the wall; just decide it before terrain
height (slice 26) makes a lake someone expects
to swim.

### Proposals (none applied)

- Grade the factor with depth: x(1 - 0.35*wet)
  past wet 0.15, replacing the 0.3 cliff; keep
  decks/causeway at wet 0 as now.
- Apply the same factor to dodge travel speed,
  or document the exemption; apply 0.85 to
  ordinary mobs in water, 1.0 to water kinds.
- Cap combined slowdowns: wading+overload sprint
  3.40 is 53% of dry sprint and block-wading
  1.06 is near-stationary; floor total multiplier
  at ~0.6 outside blocking.
- Drafting band for future zones: wading sprint
  should stay >= dry walk (4.2) so sprinting a
  ford never feels broken — current 4.48 passes,
  graded 0.65 deep (4.16) would just fail it, so
  pair grading with a 0.7 floor at sprint or
  accept causeway-only sprinting in deep mire.
- Note waterAt coverage in zone-authoring docs:
  new water dressing needs a waterAt or an
  explicit "decorative, no slow" decision.

Flags: proposal only — no speed, water, mob,
code, seed, DB or migration change made. Next:
48. day length vs quest/session pacing; 49. save
slot count vs character builds. Lane ends 18:21
today.

## Slice 48 — day length vs quest/session pacing (21 Dec, lane B)

Proposal only. Sources: Game.ts clock
(`hour += dt / 90`, start 6.6, cold-open wake
7.5, bed rest, solo/shared sim gating), slice 41
travel, slice 43 quest legs, slice 44 NPC hours,
slice 45 weather, slice 46 hunger, slice 31
respawns. Verdict: 36 minutes is the right day
for this game; the rough edge is not its length
but that night is skippable solo and forced in
co-op, with nothing priced for the wait.

### The shipped clock

One game hour is 90 real seconds, so a full day
is 36 real minutes. NPC day (05:36-21:00) is
15.4 game hours = 23.1 real minutes; NPC night
is 8.6 hours = 12.9 minutes, 35.8% of the cycle
(slice 44). A new character wakes from the cold
open at 07:30, giving 20.3 real minutes before
shops close at 21:00 and 15.8 minutes before
the 18:00 rest threshold — a generous first
daylight window to learn in, correctly placed.

Against session lengths (bands, not measured
player data): 15 minutes is 0.42 of a day and
can sit entirely inside one daylight stretch;
30 minutes is 0.83 of a day, so most such
sessions meet one nightfall or one dawn;
60 minutes is 1.67 days (one or two nights);
two hours is 3.33 days. That cadence is good:
a short session is not forced through a night,
a normal session sees the world change state
once, and nobody waits long for a dawn they
want. Lengthening the day would not reduce the
night share (35.8% either way) and would make
the forced night wait longer in real minutes;
shortening it would make shop hours flicker.
Keep 90s/hour.

### What else is priced in days

- Hunger: slice 46 drain is 150/hour roaming,
  240/hour in combat (real hours), so one
  36-minute day costs ~90 roaming or ~144 in
  combat against a 100-point bar — roughly one
  full bar per day, ~2.7 bars per two-hour
  session. The day and the stomach agree; any
  future day-length change must re-price hunger
  or the coupling silently breaks.
- Respawns: 150s is 1.67 game hours, 14.4
  cycles per day (slice 31). A camped spawn is
  a within-day farm, never a tomorrow farm —
  consistent with bounties having no daily cap
  (slice 33): nothing in the economy actually
  resets at dawn, so the day is atmosphere and
  shop hours, not an economic boundary. Fine,
  but state it before adding daily anything.
- Weather fronts run several game hours =
  several real minutes (slice 45), so a front
  is a within-session event, not a day event;
  rain duty cycle is per-hour, unaffected by
  day length.
- Quest legs are tiny against the clock: side
  legs 71-136m are 11-21s of sprint, 0.12-0.24
  game hours (slice 43); even the worst boss
  retry walk (237m, slice 41) is 37s, 0.41 game
  hours. No quest can be failed or meaningfully
  delayed by nightfall except through closed
  shops — travel pacing and day pacing are
  decoupled, which is right at this world size.

### Rough edges

1. **Night is opt-out solo, forced in co-op.**
   Solo bed rest jumps 18:00-06:00 straight to
   06:36 (and +2 game hours, 3 real minutes,
   by day) with full heal, free and repeatable.
   In a shared realm the clock only moves when
   nobody else is present (vm_rest), and the
   shared world keeps simulating behind menus,
   while a solo world pauses outside play/dead.
   So the same 12.9-minute night is a button
   press alone and a real wait with friends,
   with 6/7 shops shut and no signage
   (slice 44). The fix is not a shorter day; it
   is a co-op answer: party rest vote at a
   shrine/bed, or night content worth the wait,
   or both. Until then co-op sessions starting
   near dusk pay a tax solo never sees.
2. **Rest is also the best heal in the game.**
   Full HP/stamina/mana, free, no cooldown,
   plus time skip (slice 27/42 pricing). At a
   36-minute day, walking home to rest is
   cheap enough that consumables compete with
   a bed, not with each other. A rest cost
   (food, crowns, once-per-day) would price
   the day properly; free rest makes day length
   nearly irrelevant solo.
3. **Five night definitions** (slice 44:
   encounters 20:30, ambient 20:00, NPC 21:00,
   dialogue dawn 04:30, rest 18:00) mean "night"
   starts across a 3-game-hour (4.5 real
   minute) smear. At this day length that smear
   is 12.5% of the cycle — players feel dusk
   as inconsistency, not transition. One
   canonical dusk/dawn pair, with offsets
   documented as deliberate, would fix it
   without touching length.
4. **No dawn reset means no daily rhythm to
   teach.** Bounties, respawns, hunger and
   shops all ignore the date. If dailies ever
   arrive, a 36-minute day makes "daily" mean
   "every half hour", which is a session timer
   wearing a calendar's clothes — decide then
   whether the reset is dawn, real-world date,
   or session start, and say so in the UI.

### Proposals (none applied)

- Keep 90s/game hour (36-minute day); do not
  lengthen to fix night — it lengthens the
  forced wait instead.
- Add a co-op rest vote (shrine or bed, all
  present agree, jump to 06:36) so shared
  night is a choice like solo night.
- Price rest lightly (a meal, or once per
  game day for the full heal; time skip stays
  free) so consumables and the clock both
  keep their value.
- Publish one canonical dusk/dawn definition
  and derive NPC/encounter/ambient/dialogue
  offsets from it explicitly.
- Drafting rule: any future day-length change
  re-prices hunger (bar/day), shop-window
  minutes and rest in the same change.

Flags: proposal only — no clock, rest, hunger,
code, seed, DB or migration change made. Next:
49. save slot count vs character builds;
50. character name/identity limits. Lane ends
18:21 today.

## Slice 49 — save slots vs character builds (21 Dec, lane B)

Proposal only. Sources: vm_create_character /
vm_import_character / vm_delete_character and
the world cap in web/server/schema.sql,
web/src/ui/Online.tsx character cards,
web/src/net/migrate.ts legacy slots, slices
12 (once-per-character boss rewards), 14
(Ashen branch), 35 (talents, no respec), 37
(technique focus). Verdict: six slots is
enough only if respec ships; without it, the
roster is the respec, and six is tight against
four trees plus the agreed ten save slots.

### The shipped roster

- Six characters per profile, enforced on the
  server for both creation and legacy import
  ("You already have six characters"), with
  the New Character button disabled at six.
  Owned worlds are also capped at six.
- Solo and online keep separate lists, so the
  real ceiling is twelve rows — but siloed: a
  solo build cannot visit a friend's world and
  an online build cannot use the solo list, so
  no player experiences twelve usable slots.
- Delete is soft (the row stays for world
  history) and frees the slot immediately.
  Duplicate names are banned per player,
  case-insensitive, non-deleted only.
- Legacy saves are three slots (slot0..2) and
  at most three imports per device; imported
  characters count against the same six, so a
  returning player can arrive with half the
  roster already spent, and an import that
  hits a full roster fails quietly and retries
  next visit (migrate.ts catch).

### What a slot actually buys

A character is not class-locked: weapon,
armour and technique focus swap freely
(slices 18/37), so an alt is not needed to
try a bow or a greatsword. What is permanent
per character is the talent book (24 points
of 36 ranks, four trees, no respec — slice
35), marks (slice 36), quest branch (the
Ashen choice is exclusive — slice 14) and
identity/look. So slot demand is: one main,
one per remaining tree a player wants to
feel (up to three more, Ember being the
experiment slice 35 says players trap points
in), one quest-branch alt, one co-op
character kept at friends' level — six before
any hardcore, fresh-start or second-look
character, and the solo/online split means
that budget is spent twice, once per list.

- The cap is not an economy control. Boss
  rewards are once per character (slice 12),
  so a full ladder is worth ~6,965 crowns and
  29,740 XP per character (slice 10) and six
  slots bound that at six ladders — but
  delete-and-reroll frees a slot at once, so
  the bound is a full playthrough of effort,
  not the number six. No shared stash or
  character-to-character transfer exists, so
  an alt cannot feed a main; each roster slot
  re-earns its own gear.
- The character card shows name, level,
  weapon, place and worn pieces — not tree,
  talent points or branch. The one thing a
  slot is for (a different build) is the one
  thing the select screen does not show, so
  alt choice is by memory and weapon icon.

### Rough edges

1. **Six shipped vs ten agreed.** The master
   storyline (Charlie, 20 Dec) sets save
   slots at ten; the server ships six. That
   is a decision conflict to settle, not a
   tuning tweak: raising it touches the
   server cap, the UI disable and the import
   cap together, and any live change rides
   the character-selection DB approval —
   nothing here applies it.
2. **Slots substitute for respec.** Slice 35
   proposed a crown-sink respec; until it
   exists, every talent mistake or curiosity
   costs a slot and a replay. Six slots with
   respec is generous; six without is the
   minimum viable roster counted above.
3. **Imports spend slots silently.** Three
   legacy imports can halve a fresh online
   roster before the player makes a character,
   with no warning at import time and no
   build shown on the card to judge them by.

### Proposals (none applied)

- Settle six vs the agreed ten explicitly.
  If no respec is coming, ten matches the
  demand (four trees, branch alt, co-op,
  experiments, per-list split); if respec
  ships, keep six and say slots are identity,
  not build storage.
- Show tree/talent summary and quest branch
  on the character card so alts are chosen by
  build, not by weapon.
- Warn before legacy import how many of the
  six slots it will occupy, and let the
  player pick which slots to bring in.
- Drafting rule: slot count, respec and
  talent coverage (slice 35) are one decision;
  never change one without re-pricing the
  other two.

Flags: proposal only — no slot cap, respec,
stash, code, seed, DB or migration change
made. Next: 50. character name/identity
limits; 51. look/appearance option counts.
Lane ends 18:21 today.

## Slice 50 — character name / identity limits (21 Dec, lane B)

Proposal only. Sources: vm_clean_name and
vm_create_character in web/server/schema.sql,
the Creator form and duplicate pre-check in
web/src/App.tsx, world naming in
web/src/ui/Online.tsx, slice 49 (slots).
Verdict: the 18-character cap is consistent
end to end, which is rare and good; the gaps
are permanence (no rename), collisions
between players, and no reserved-name rule.

### The shipped rule

- One to eighteen characters. The Creator
  input caps typing at 18 (maxLength) and
  the server truncates to 18 again in
  vm_clean_name, so client and authority
  agree — no silent shortening of a name
  the player saw fit on screen.
- Cleaning strips control characters and
  angle brackets, then trims. A name that
  cleans to empty is rejected outright
  ("Give your character a name", decided
  13 Dec) rather than silently becoming
  "Walker"; the Walker fallback survives
  only for importing a legacy save that
  legitimately carries no name.
- Uniqueness is per player, case-insensitive
  on the cleaned name, non-deleted only.
  The client pre-checks the profile list for
  immediate feedback; the server re-checks
  and is the authority. Deleting a character
  frees its name at once (soft delete,
  slice 49).
- Worlds get 32 characters, cleaned the
  same way, defaulting to "<name>'s Realm"
  and falling back to "A Realm" when blank —
  the opposite blank policy from characters,
  and defensible: a world is a place, a
  character is an identity.

### Rough edges

1. **No rename, ever.** There is no rename
   function in the schema or UI. Combined
   with slice 49 (six slots, no respec), a
   name chosen in the first minute is as
   permanent as the talent book: fixing a
   typo or outgrowing a joke name costs a
   slot and a replay, or living with it for
   the 100–200 hours the storyline targets.
   Identity permanence is currently stricter
   than build permanence was ever designed
   to be.
2. **Collisions between players are free.**
   Uniqueness stops at the player's own
   roster, so two friends can both bring an
   "Aria" into the same co-op world. With
   nameplates and party UI keyed on display
   name, that is an ambiguity the game
   creates and the players must talk around.
   Per-player uniqueness is the right call
   for a small co-op game (global uniqueness
   would make common names a land grab), but
   nothing disambiguates duplicates in-world
   — no account tag, no colour, no suffix.
3. **No reserved or profanity rule.** Any
   1–18 cleaned characters pass: NPC and
   boss names (Stevie, Cookie, Bram), system
   words, and profanity alike. In a
   friends-only co-op game that is mostly
   harmless, but a character named after a
   boss or a quest-giver will confuse quest
   text and party callouts, and there is no
   lever to pull later without invalidating
   existing names.
4. **Truncation can manufacture duplicates.**
   The duplicate check runs on the cleaned
   (already truncated) name, so two distinct
   long names sharing an 18-character prefix
   collide — correctly rejected, but the
   error quotes the truncated form, which
   the player never typed. Minor, and only
   reachable past the client's own cap via
   import.

### Proposals (none applied)

- Add a rename, priced like the respec
  slice 35 proposed (crown sink, cooldown),
  or free-but-rare (once per character).
  Either way decide name, respec and slot
  count (slice 49) as one identity decision.
- Disambiguate duplicate names in-world
  only when they actually collide in a
  party (suffix or colour), keeping
  per-player uniqueness as shipped.
- Reserve boss/NPC/system names at creation
  with a small blocklist checked in
  vm_create_character; grandfather nothing,
  since no live rename exists to fix a
  collision after the fact.
- Drafting rule: the 18 cap lives in two
  places (input maxLength, vm_clean_name);
  change both or neither, and keep the
  blank-name rejection — never reintroduce
  a silent Walker.

Flags: proposal only — no name rule,
rename, blocklist, code, seed, DB or
migration change made. Next: 51.
look/appearance option counts. Lane ends
18:21 today; this may be the final slice.

## Slice 51 — look/appearance option counts (21 Dec)

Shipped creator (`web/src/game/look.ts`, cleaned
server-side by `vm_clean_look` in
`web/server/schema.sql`, ranges kept in step by
comment and `look.integrity.test.ts`): six axes —
body 3 (Slight/Average/Broad; frame 0.9/1/1.12,
height 1.74/1.80/1.84m), skin 5, hair style 4
(tied/short/long/bald), hair colour 6, coat 6,
beard 2. Nominal combinations
3×5×4×6×6×2 = **4,320**. There is deliberately
no sex field — build is the only body axis — and
shirt, trousers, boots and belt are fixed colours
for every character, so identity lives entirely
in those six axes plus name (slice 50) and worn
armour. Defaults (body 1, skin 1, hair 0,
hairColor 1, coat 0, beard 0) are also the
server fallbacks for a missing/invalid look, so a
corrupt import degrades to a plain Average
character rather than failing.

### Effective distinctness

- **Bald collapses hair colour.** With hair 3 and
  no beard, the 6 hair colours are invisible:
  nominal 4,320 is really ~3,870 visibly distinct
  looks (bald+bearded keeps colour via the beard,
  which takes the hair colour). The creator still
  offers the colour control on a bald, clean-shaven
  head — a dead control in that one combination,
  against the CHARSELECT-01 rule in `look.test.ts`
  that every exposed option must visibly change
  the model.
- **Armour retires the coat axis.** Coat is the
  largest single colour area at creation, but
  worn armour is drawn over the body and the
  selection preview shows real gear; once a
  character is armoured, their 6-way coat choice
  mostly stops identifying them in a party.
  Long-term distinctness rests on body, skin,
  hair and beard — 3×5×4×6×2 = 720, before
  helmets cover hair too.
- **No post-creation change.** Like the name
  (slice 50), there is no barber/redye path in
  schema or UI: the look picked in minute one is
  permanent across the 100–200h target, and the
  only fix for a misclick is a fresh slot
  (slice 49's six).
- **Party collision is plausible, not rare.** Four
  friends picking independently from ~720
  armoured-visible looks collide exactly only
  ~1% of the time, but near-collisions (same
  body/hair/coat, differing only in skin shade)
  are common, and defaults cluster: anyone who
  accepts defaults is identical. Combined with
  slice 50's duplicate names, the game gives a
  party no guaranteed way to tell two members
  apart at a glance.

### Proposals (none applied)

- Hide or disable the hair-colour control when
  bald + clean-shaven, or let it dye the beard
  slot visibly; keep the no-dead-controls rule
  absolute.
- Add a cheap in-world appearance change (barber/
  dyer, crown sink like slices 35/50's respec and
  rename) rather than more creation axes: 4,320
  is plenty at creation; permanence is the gap.
  Decide name, look, respec and slot count as one
  identity package.
- If a seventh axis is ever added, spend it on
  something armour cannot cover (face marking,
  hair ornament, cloak colour worn over armour)
  and add it to `look.ts` and `vm_clean_look`
  together, with the legacy-look fallback the
  beard field modelled.
- Drafting rule: quote effective distinct looks
  (~3,870 creation / ~720 armoured), never the
  nominal 4,320, when judging whether the
  creator is rich enough.

Flags: proposal only — no look axis, barber,
code, seed, DB or migration change made. This is
the final slice: lane B's 24h mandate ends
18:21 today, 21 Dec.
