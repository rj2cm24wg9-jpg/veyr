# AWS6 Boss Order Draft

**PROPOSED** — for Charlie approval, not implemented, no code changed.

Only 6 bosses exist today in `bosses.ts`, so slots 1–14 cannot all be filled without new bosses, which this draft does not invent.

---

## 1. Evidence: existing bosses

| id          | Name                              | Zone     | Zone level | HP    | XP    | Crowns |
|-------------|-----------------------------------|----------|------------|-------|-------|--------|
| cookie      | Evil Toy Penguin Caller Cookie    | castle   | 3          | 380   | 400   | 80     |
| bram        | Bram, Warden of the Giant Forest  | over     | 1          | 600   | 700   | 150    |
| boe         | Boe, the Collared Hound           | kennel   | 8          | 720   | 900   | 200    |
| stevie      | Stevie, Lord of Burger Land       | burger   | 6          | 900   | 1 100 | 250    |
| finlay      | Finlay, Captain of the March      | keep     | 14         | 1 500 | 2 500 | 600    |
| grave_king  | The Grave King                    | citadel  | 18         | 2 600 | 4 200 | 1 000  |

---

## 2. Proposed slot order (1–15)

| Slot | Boss id    | Name / status                     | Evidence / notes                                                        |
|------|------------|-----------------------------------|-------------------------------------------------------------------------|
| 1    | cookie     | Evil Toy Penguin Caller Cookie    | Lowest HP (380), lowest XP (400), lowest crowns (80). Zone level 3.     |
| 2    | bram       | Bram, Warden of the Giant Forest  | Second-lowest HP (600), XP 700, crowns 150. Zone level 1.               |
| 3    | —          | OPEN                              | No boss exists for this band yet.                                       |
| 4    | —          | OPEN                              | No boss exists for this band yet.                                       |
| 5    | boe        | Boe, the Collared Hound           | HP 720, XP 900, crowns 200. Zone level 8.                               |
| 6    | —          | OPEN                              | No boss exists for this band yet.                                       |
| 7    | —          | OPEN                              | No boss exists for this band yet.                                       |
| 8    | —          | OPEN                              | No boss exists for this band yet.                                       |
| 9    | —          | OPEN                              | No boss exists for this band yet.                                       |
| 10   | —          | OPEN                              | No boss exists for this band yet.                                       |
| 11   | finlay     | Finlay, Captain of the March      | HP 1 500, XP 2 500, crowns 600. Zone level 14.                         |
| 12   | —          | OPEN                              | No boss exists for this band yet.                                       |
| 13   | —          | OPEN                              | No boss exists for this band yet.                                       |
| 14   | grave_king | The Grave King                    | Hardest existing boss: HP 2 600, XP 4 200, crowns 1 000. Zone level 18.|
| 15   | stevie     | Stevie, Lord of Burger Land       | **Fixed by Charlie directive.** Final main boss, slot 15.               |

---

## 3. Flags

### (a) Stevie stat mismatch

Stevie's current stats (HP 900, XP 1 100, zone level 6) sit mid-table, well below Grave King.
Making him the hardest and final boss will require a future stat retune that Charlie must approve.
This draft changes no stats.

### (b) Cookie vs Bram ordering tension

Cookie has the lowest stats of any boss, which argues for slot 1.
However, Bram sits in the starting zone (over, level 1) while Cookie is in castle (level 3), so a player meets Bram's zone first.
Swapping slots 1 and 2 is a reasonable alternative; it is a Charlie call.

### (c) Nine OPEN slots

Only 5 non-Stevie bosses exist. Slots 3, 4, 6, 7, 8, 9, 10, 12 and 13 are empty.
Zones with no boss today: kingdom (level 5), hunt (level 7), mire (level 11), waste (level 16), mine (level 5).
Filling those slots would require new boss definitions, which this draft does not propose.

---

## 4. Decision asked of Charlie

1. **Approve the relative order** cookie → bram → boe → finlay → grave_king for the 5 non-Stevie bosses.
2. **Confirm Stevie at slot 15** as the final main boss (and accept a future stat retune).
3. **Decide the cookie/bram swap** — keep cookie at 1 (by stats) or move bram to 1 (by zone level)?
4. **Decide whether OPEN slots** should receive new bosses in a later sprint.
