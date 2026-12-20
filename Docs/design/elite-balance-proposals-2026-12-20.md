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
