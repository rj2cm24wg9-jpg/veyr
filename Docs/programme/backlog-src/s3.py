from model import T
W = 'web/src/game/'
GD = 'Gameplay design'
SEED = 'Seeded harness identical'
# ---------------- Stage 3: enemies and bosses ----------------
T('BS-00', pri='P0', stage=3, lane='GP', outcome='None (boss numbers become data that can be tuned and tested)',
  problem='Boss attack numbers are literals inside `play/boss.ts`, `play/bosses/boe.ts`, `play/bosses/finlay.ts`',
  behaviour='`data/bossTables.ts` holds every attack\'s tell, active, recovery, damage, range, phase, parryability and immunity; modules read it; behaviour identical',
  approach='Extract literals (e.g. Cookie peck 14 / 0.6 s tell; Finlay rite 42) one boss per PR; implement the CB-00 timing interface from the table.', files=[W + 'play/boss.ts', W + 'play/bosses/boe.ts', W + 'play/bosses/finlay.ts'], new=[W + 'data/bossTables.ts'], deps=['T-00', 'CB-00'],
  accept=SEED + ' for every boss harness (`web/scripts/boss.mjs`, `bossfight.mjs`); the gameplay design §13.6 tables match the data (a test prints them)', tests='Unit + harness', visual='—', device='—', perf='—', saves='—', security='—', flag='—', done='A.1')
T('EN-01', pri='P1', stage=3, lane='GP', outcome='Each region\'s fights feel different', supersedes='I-04, K-04 (tell minimum)',
  problem='Most foes share one approach-and-swing loop', behaviour=GD + ' §6A roles and §13.5 rules: each region mixes ≥ 3 roles; every attack has a tell ≥ 0.35 s and a sound; new behaviours (croc surface tell, drowned grab, necromancer raise)',
  approach='Role data on `MOBS[kind]` in `play/mobs.ts`; behaviours as small state functions.', files=[W + 'play/mobs.ts'], deps=['CB-03', 'BS-00'],
  accept='A static check: every attack has `tell ≥ 0.35` and a sound id; each region ≥ 3 roles; one unit test per new behaviour', tests='Unit + static', visual='Tell strips', device='—', perf='≤ 0.05 ms per foe', saves='—', security='—', flag='`veyrmarch.ff.roles`', done='A.1')
T('I-02', pri='P1', stage=3, lane='GP', outcome='Groups are dangerous but fair', problem='Any number of foes can attack at once', behaviour='At most 2 committed attackers per player; others circle, feint or reposition (MP design §13.4)',
  approach='Token pool per player in `play/mobs.ts`.', files=[W + 'play/mobs.ts'], deps=['EN-01'], accept='Unit: never > 2 attackers per player; bot run shows circling', tests='Unit + bot', visual='—', device='—', perf='—', saves='—', security='—', flag='`veyrmarch.ff.tokens`', done='A.1')
T('EN-02', pri='P1', stage=3, lane='GP', outcome='Foes see, hear, search, patrol and ambush', supersedes='I-03, I-05',
  problem='Foes aggro by radius only', behaviour=GD + ' §13.5 perception rules; night variants', approach='Sight cone + line of sight via `world/collide.ts`; hearing radius from sprint and combat; search state 8 s; return home.', files=[W + 'play/mobs.ts', W + 'world/collide.ts'], deps=['EN-01'],
  accept='Sneaking up on a camp works; breaking line of sight ends a chase within 8 s; harness per rule', tests='Unit + harness', visual='—', device='—', perf='Line-of-sight checks ≤ 0.1 ms per frame (budgeted round-robin)', saves='—', security='—', flag='`veyrmarch.ff.perception`', done='A.1')
T('I-01', pri='P1', stage=3, lane='GP', outcome='Foes path round obstacles indoors', problem='Straight-line steering', behaviour='Navmesh pathing in interiors and towns', approach='recast-navigation-js (MIT) baked at zone build; register licence.', files=[W + 'play/mobs.ts', W + 'world/zones/kennel.ts', W + 'world/zones/keep.ts'], new=[W + 'engine/nav.ts'], deps=['EN-02', 'P0-04'],
  accept='Kennels and Keep harness: no foe stuck > 3 s', tests='Harness watchdog', visual='—', device='—', perf='Bake ≤ 200 ms per zone (DESKTOP)', saves='—', security='Licence', flag='`veyrmarch.ff.nav`', done='A.1')
T('BS-01', pri='P0', stage=3, lane='GP', outcome='The final boss is a different fight: a seated court, braziers, a commanding duel, a mass call',
  problem='`play/bosses/graveking.ts` (23 lines) constructs a `Finlay` with new colours',
  behaviour=GD + ' §13.6 default fight (approved canon and shipped content only); naming pay-off reduces the roll-call cap; tells non-verbal; all D18 extras off',
  approach='New `GraveKing` class implementing `Boss` (`play/bossapi.ts`) with states `throne`, `rollcall`, `descend`, `duel`, `masscall`, `ward`, `final`, `dying`; courtiers are `skeleton` mobs flagged `courtier`; niches, braziers and dais built in `world/zones/citadel.ts`; laid names read from the Codex (solo) or server (MP-10d); numbers in `bossTables.ts`; placeholder `skeleton_warrior.glb` with the crown until A-08.',
  files=[W + 'play/bosses/graveking.ts', W + 'play/bossapi.ts', W + 'world/zones/citadel.ts', W + 'data/bossTables.ts', W + 'data/naming.ts', W + 'Game.ts'], deps=['BS-00', 'CB-01', 'CB-03', 'EN-01'],
  accept='BT-GRAVEKING-01..06 + the §13.6 per-phase checks (including the roll-call cap table); humans: "different from Finlay" ≥ 4/5 for every tester', tests='Boss harness solo and n = 2, 4 (after MP-30); unit for phase triggers and the cap', visual='Each phase at 844×390 and 1280×720',
  device='—', perf='Arena ≤ Medium budget with 4 courtiers', saves='Worlds where `grave_king` is set stay finished; id, HP (1,800) and rewards unchanged', security='Online hits still priced by `vm_boss_hit` (id `grave_king`)', flag='`veyrmarch.ff.gk2` (old fight when off)', done='A.1 + human test filed')
T('BS-02', pri='P1', stage=3, lane='GP', outcome='Cookie teaches parry and spacing', problem='Cookie\'s fight is good but has no dizzy window or capped spin', behaviour=GD + ' §13.6 Cookie changes (slide dizzy 1.5 s, spin cap 3 ticks)',
  approach='`play/boss.ts` reading `bossTables.ts`.', files=[W + 'play/boss.ts', W + 'data/bossTables.ts'], deps=['BS-00', 'CB-03'], accept='BT-COOKIE-01..06 + per-phase checks', tests='Boss harness', visual='Phase screenshots', device='—', perf='—', saves='`cookie` flag unchanged', security='—', flag='`veyrmarch.ff.cookie2`', done='A.1')
T('BS-03', pri='P1', stage=3, lane='GP', decisions=['D18'], outcome='Boe teaches rolling through and punishing dizziness', problem='No weak point', behaviour=GD + ' §13.6 Boe changes (collar weak point 2 s after each pulse ×1.5); ending text as shipped until D18 (P3)',
  approach='`play/bosses/boe.ts`.', files=[W + 'play/bosses/boe.ts', W + 'data/bossTables.ts'], deps=['BS-00'], accept='BT-BOE-01..06 + per-phase checks', tests='Boss harness', visual='Phase screenshots', device='—', perf='—', saves='`boe` flag unchanged', security='—', flag='`veyrmarch.ff.boe2`', done='A.1 (mechanics do not wait for D18)')
T('BS-04', pri='P1', stage=3, lane='GP', decisions=['D15'], outcome='Finlay punishes button-mashing', problem='No arena change between phases', behaviour=GD + ' §13.6 Finlay change: two of eight floor segments fall at each phase change; kneel ending as shipped until D15',
  approach='`play/bosses/finlay.ts`, `world/zones/keep.ts`.', files=[W + 'play/bosses/finlay.ts', W + 'world/zones/keep.ts', W + 'data/bossTables.ts'], deps=['BS-00'], accept='BT-FINLAY-01..06 + per-phase checks', tests='Boss harness', visual='Phase screenshots', device='—', perf='—', saves='`finlay` flag unchanged', security='—', flag='`veyrmarch.ff.finlay2`', done='A.1 (mechanics do not wait for D15)')
T('BS-05', pri='P1', stage=3, lane='UI', outcome='Boss moments land', problem='Intros and defeats are minimal', behaviour='Intros, defeat sequences, reward cards and world-change beats per boss with the shot system',
  approach='C-01 shots; reward card in `App.tsx`.', files=['web/src/App.tsx'], new=[W + 'engine/shots.ts'], deps=['C-01', 'BS-01', 'BS-02', 'BS-03', 'BS-04'], accept='Each world change in campaign §7 visible after the kill (screenshots); skippable after the first view', tests='Harness', visual='Each beat', device='—', perf='—', saves='Seen-flags additive', security='—', flag='`veyrmarch.ff.bossshots`', done='A.1')
T('BS-06', pri='P2', stage=3, lane='GP', decisions=['D18'], outcome='Optional Grave King lore extras', behaviour='The D18 proposals behind `veyrmarch.ff.gk_lore`: spoken roll words, the dais naming, "last roll", the P2 ending', deps=['BS-01'],
  accept='Flag off: no proposal string appears (RT-10); flag on: each extra works and difficulty is unchanged (BT-GRAVEKING-04 within ±10%)')
T('C-01', pri='P1', stage=3, lane='RN', outcome='Cinematic moments use one reliable system', problem='Boss reveals are hand-coded camera moves', behaviour='Shot system: camera keys, letterbox (2.35:1 wide, 2:1 phones), hold, skip after first view; never hides a tell',
  approach='`engine/shots.ts` data-driven; existing reveals ported.', files=[W + 'Game.ts'], new=[W + 'engine/shots.ts'], deps=['T-02'], accept='Existing boss reveals ported with identical framing (screenshots)', tests='Harness', visual='Reveal frames', device='—', perf='—', saves='—', security='—', flag='—', done='A.1')
for cid, title, beh, deps in [
    ('CB-09', 'Daggers play close and sneaky', 'Dagger moveset (' + GD + ' §13.3), quickstep, backstab ×2.0', ['CB-08']),
    ('CB-10', 'Axes break groups and shields', 'Axe moveset; cleave ignores 40% of frontal guard', ['CB-08']),
    ('CB-11', 'Greatswords trade through hits', 'Greatsword moveset; hyper-armour in the heavy; shieldless block', ['CB-08']),
    ('CB-12', 'Armour weight costs roll timing, not defence', 'Equip load bands (light/medium/heavy) changing roll time and i-frames as §13.1', ['CB-08']),
    ('CB-13', 'Charged and running attacks', 'Per family; sprint + light = running attack', ['CB-09', 'CB-10', 'CB-11']),
    ('CB-14', 'Crits break poise; backstabs', 'Crit as a poise hit; back attacks on unaware foes', ['CB-08']),
    ('CB-16', 'Swap between two weapons', 'Two quick slots; 0.3 s swap; `alt_uid` saved (additive column)', ['CB-08', 'E2E-02'])]:
    T(cid, pri='P1', stage=3, lane='GP', outcome=title, problem='Not in the MVP (gameplay design §13.3)', behaviour=beh, approach='Moveset data + `systems/combat/*` using the CB-00 types.',
      files=[W + 'data/items.ts', W + 'systems/combat/attack.ts'] + (['web/server/schema.sql'] if cid == 'CB-16' else []) + ([W + 'play/gear.ts'] if cid == 'CB-12' else []), deps=deps,
      accept='CT-03 for the family or feature; DPS within ±12% of the sword; CT-09 regression', tests='Unit + bot', visual='Clip strips', device='Human check in the next playtest milestone', perf='—',
      saves='Additive (`alt_uid`); fixtures load' if cid == 'CB-16' else 'None', security='Server multipliers updated with MP-07' if cid in ('CB-13', 'CB-14') else '—', flag='`veyrmarch.ff.' + cid.lower().replace('-', '') + '`', done='A.1')
for pid, pri, title, beh, deps in [('CB-15', 'P2', 'Finishers on staggered humanoids', 'Under 30% HP while staggered; invulnerable during; never on bosses (CT-06)', ['CB-03', 'CB-05']),
                                  ('EN-03', 'P2', 'Foe mix-ups', '≥ 3 attack patterns per family', ['EN-01']),
                                  ('K-11', 'P2', 'Mastery shows', 'Earlier tell cue at bestiary "Mastered"', ['EN-01']),
                                  ('K-12', 'P2', 'Fights adapt', 'Within-fight adaptation (' + GD + ' §13.5)', ['EN-01']),
                                  ('A-05', 'P2', 'Cookie model upgrade', 'Asset #11 (route C; D5)', ['BS-02']),
                                  ('A-06', 'P2', 'Boe model upgrade', 'Asset #10 (route C; D5)', ['BS-03', 'N-06']),
                                  ('A-07', 'P2', 'Finlay model upgrade', 'Asset #9 (route C; D5)', ['BS-04', 'A-01']),
                                  ('A-08', 'P2', 'Grave King model and arena art', 'Asset #8 (arena route D; King route C; D5)', ['BS-01'])]:
    T(pid, pri=pri, stage=3, lane='ART' if pid.startswith('A-') else 'GP', decisions=(['D5'] if pid.startswith('A-') else []), outcome=title, behaviour=beh, deps=deps, accept='As behaviour; boss or combat tests unchanged or improved')
# MP in stage 3
for mid, pri, title, beh, deps, dec, files in [
    ('MP-11', 'P0', 'Rewards know who actually fought', '`vm_mob_engage` + `vm_engagements` with spawn generations', ['MP-03', 'E2E-02'], [], ['web/server/schema.sql']),
    ('MP-12', 'P0', 'Every partner levels fairly; leeching limited', '`vm_mob_killed` (lease, minimum time to kill) + `vm_mob_reward` (personal XP split among eligible members, personal roll, kill credit); `vm_loot` kept for solo; revive pool', ['MP-11'], ['D11'], ['web/server/schema.sql', W + 'systems/net/events.ts']),
    ('MP-13', 'P0', 'Standing still in a boss fight no longer pays', 'Boss eligibility: ≥ 3% damage, or a revive, or 60% arena time', ['MP-12'], [], ['web/server/schema.sql']),
    ('MP-14', 'P0', 'Downed players can be rescued, fairly', 'Downed state and validated revive (`vm_down`, `vm_revive_start/finish/cancel`) per MP design §6', ['MP-05', 'T-02'], ['D12'], ['web/server/schema.sql', W + 'systems/net/events.ts', W + 'systems/combat/hurt.ts']),
    ('MP-30', 'P0', 'Boss fights scale with the party', 'Encounter system on `vm_boss_reset`: join, `n_locked`, 20 s grace, disconnect rule, `party` Config A as data', ['MP-03', 'BS-00'], [], ['web/server/schema.sql', W + 'data/bossTables.ts']),
    ('MP-31', 'P0', 'Bosses fight a party, not one player', 'Damage multiplier and threat with target switching; one multi-target and one arena-wide attack per phase at n ≥ 2', ['MP-30'], [], [W + 'play/boss.ts', W + 'play/bosses/finlay.ts', 'web/server/schema.sql', 'web/server/rpc.test.mjs', W + 'Game.ts', W + 'systems/net/events.ts', W + 'systems/net/revive.test.ts', W + 'play/bossapi.ts', 'web/src/net/realm.ts', 'web/scripts/mp/scenarios.mjs']),
    ('MP-32', 'P0', 'Four players cannot stun-lock a boss', 'Boss stagger immunity (one per 8 s); `vm_parry` for bosses', ['MP-30', 'CB-03'], [], ['web/server/schema.sql', W + 'data/bossTables.ts']),
    ('MP-15', 'P1', 'Partners both progress kill steps', 'Party quest credit for kill and boss steps', ['MP-12'], [], ['web/server/schema.sql', W + 'systems/quests.ts']),
    ('MP-33', 'P1', 'Mechanics that reward cooperation', 'MP design §4.4 and §13.4 mechanics, Cookie and Boe first', ['MP-31', 'BS-02', 'BS-03'], [], [W + 'play/boss.ts', W + 'play/bosses/boe.ts']),
    ('MP-34', 'P1', 'Adds and revive pool scale with the party', 'Adds by party size; revive pool on the boss bar', ['MP-30', 'MP-14'], [], [W + 'play/boss.ts', 'web/src/App.tsx'])]:
    T(mid, pri=pri, stage=3, lane='SV', decisions=dec, outcome=title, problem='See MP design §2.2, §4 and §13.1', behaviour=beh, approach='As MP design §2.3 B and §4; SQL in `schema.sql`; client glue in `systems/net/*`.', files=files, deps=deps,
      accept='The MPT and SEC scenarios named for it in the MP test spec pass at n = 1, 2, 3, 4; solo identical (MPT-26)', tests='RPC tests + MP driver at n = 1–4', visual='—', device='—', perf='Within the per-world message cap (MP-24)',
      saves='Additive tables and columns; fixtures load', security='Stage B: limits, does not eliminate, the dishonest-runner cases (MP design §13.2)', flag='`veyrmarch.ff.mpB`', done='A.1')
