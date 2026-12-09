from model import T

T('GP-base-stations', pri='P2', stage=4, lane='GP',
  outcome='Return to your homestead to craft optional gear and supplies',
  behaviour='Five buildable solo stations, each with two tiers. Personal chests supply base recipes; town recipes and the main road stay available as before.',
  files=['web/src/game/Game.ts', 'web/src/game/systems/homestead.ts', 'web/src/net/homestead-save.ts'],
  deps=['P0-11'],
  accept='Build a forge from gathered materials and craft with chest stock; show station, tier and online lock in the recipe book; verify old saves and rollback; compare campaign simulation before and after.',
  tests='npm test; npm run sim; node scripts/homestead-forge.mjs',
  visual='HEADLESS/SwiftShader forge-to-craft screenshots; no real-device evidence',
  saves='Additive homestead piece tier, default 1; no backup version change',
  security='Solo only; no realm schema or migration changes')
W = 'web/src/game/'
QM = 'Quest map'
GD = 'Gameplay design'
# ---------------- Stage 4: world, campaign, progression and endgame ----------------
T('GP-mining', pri='P1', stage=4, lane='GP', outcome='Swing a pick to split open stone and ore seams',
  problem='Gathering ore gives one item per tap; walls break once and only in solo play.',
  behaviour='Equipped picks crack and deplete respawning seams across the surface and in Lanternvein Mine. Deeper seams need higher tiers. Holt smelts iron and coal into steel.',
  approach='Shared pick and drop catalog, instanced rock meshes and an additive per-character realm RPC.',
  files=[W + 'data/mining.ts', W + 'Game.ts', W + 'world/nodes.ts', 'web/server/schema.sql', 'web/server/seed.sql'],
  deps=[], accept='Mine with multiple visible hits, harvest tier-gated ore once, smelt it, and reload the same character without losing progress.',
  tests='Mining unit tests, realm RPC and old-save fixtures, scripts/mining.mjs.',
  visual='Scripted entrance, cave, crack stages, ore drop and smelting screenshots.',
  device='Headless browser evidence only; device budget not claimed.',
  perf='At most two instanced rock meshes per zone, no per-seam mesh or shadow pass.',
  saves='Additive; old characters start with untouched seams.',
  security='Realm validates position, equipped pick, rates and server-side rewards; accepted strike IDs cannot replay.',
  flag='The client detects vm_mine; a realm without the migration retains its legacy gathering.',
  done='Local checks green; host migration is separate.')
def full(id, pri, title, prob, beh, appr, files, deps, accept, dec=(), saves='Additive; E2E-04 (Test B) passes on every fixture', flag=None, lane='GP', new=()):
    T(id, pri=pri, stage=4, lane=lane, decisions=list(dec), outcome=title, problem=prob, behaviour=beh, approach=appr, files=files, new=list(new), deps=deps, accept=accept,
      tests='A.1 + E2E PM/RT tests named in the acceptance', visual='Screenshots of the new content at 844×390 and 1280×720', device='Human check at the next E2E milestone (E2E-07)', perf='Region views within budget',
      saves=saves, security='Server validates any new reward or step (no client-decided outcome)', flag=flag or '`veyrmarch.ff.' + id.lower().replace('-', '') + '`', done='A.1')
full('CP-09', 'P1', 'New players are playing within three taps', 'The title asks for world choices before play', 'Begin / Play with friends; a first character skips world creation; link-join (' + GD + ' §2)',
     '`App.tsx` title flow; `net/solo.ts` default world.', ['web/src/App.tsx', 'web/src/net/solo.ts'], ['P0-06', 'IN-01'], '≤ 3 taps to control (CL-01); old worlds still listed', lane='UI')
full('CP-10', 'P1', 'The first hour teaches roll, block, parry and lock without a manual', 'Tutorialising is text-heavy', GD + ' §3–§4 sequence: cold open prompts, the sheep-pen wolf, Mara\'s forge lesson, the Redcap as parry',
     'Quest steps and prompts in `data/quests.ts` (data contract, quest map §10); `Game.ts` prompt hooks.', [W + 'data/quests.ts', W + 'Game.ts'], ['CP-09', 'CB-08', 'E2E-02'], 'Human testers use roll, block, parry and lock unprompted (E2E-07); fixtures mid-`q_bell` still finish (Test B)')
full('CP-03', 'P1', 'Main quests have a reason, a memorable activity and a conclusion', 'Several main steps are "go there, kill N"', QM + ' §2 rewrites using the §10 data contract and step mapping table',
     'Per quest one PR: data in `data/quests.ts` + mirrored `vm_quests` via `gen-seed.mjs`; `retired` steps mapped.', [W + 'data/quests.ts', 'web/server/gen-seed.mjs', 'web/server/seed.sql'], ['E2E-02', 'P0-11', 'CP-08'], 'Every fixture at every step loads and finishes (E2E-04); EC-00 shows the XP change is ≥ 0 at every gate')
full('CP-04', 'P1', 'Side quests worth doing', 'Several side quests are filler', QM + ' §3 keep/rewrite/cut; cut quests auto-complete with their old reward', 'As CP-03.', [W + 'data/quests.ts', 'web/server/seed.sql'], ['E2E-02', 'CP-03'], 'No in-progress quest strands (Test B); EC-00 shows no main-path XP loss', dec=['D16'])
full('CP-05', 'P1', 'Six authored side stories', 'Side content lacks people and turns', QM + ' §3 six stories using approved or shipped lore only; proposals behind `lore_*` flags (' + GD + ' §9A)', 'Quest data + NPC dialogue.', [W + 'data/quests.ts', W + 'play/npcs.ts'], ['CP-04', 'RG-01'], 'Each has a place, a person and a turn (human review); RT-10 passes', dec=['D18'])
full('CP-01', 'P0', 'A real ending after the Grave King', 'The campaign stops at a title card', GD + ' §8 epilogue using only the approved elements of §9A by default; proposals behind flags', '`q_epilogue` quest + ending sequence with C-01 shots; village changes from flags.',
     [W + 'data/quests.ts', 'web/src/App.tsx', W + 'world/overworld.ts'], ['BS-01', 'C-01', 'CP-02'], 'The ending plays after the Grave King, solo and online; RT-10 passes', dec=['D17'])
full('RG-01', 'P1', 'Act I toys come alive while Cookie lives', 'Act I has no regional mechanic', 'Toy Aggro (' + GD + ' §5)', 'Mob variant `toy` in `play/mobs.ts`; world flag `cookie` ends it.', [W + 'play/mobs.ts', W + 'world/dungeon.ts'], ['EN-01'], 'Toys wake while Cookie lives and stop after (RT-01)')
full('RG-03', 'P1', 'The Mire is a place you wade through', 'Water only slows', 'Knee-deep water rules and the rot status; Rot Tonic cures', '`Game.ts` water block; status in `systems/combat/hurt.ts`.', [W + 'Game.ts', W + 'world/zones/mire.ts', W + 'data/items.ts'], ['CB-08'], 'RT-04; Rot Tonic purchasable before the Mire')
full('RG-04', 'P1', 'Naming the dead matters', 'Naming is solo-only and its pay-off is not felt', 'Naming feeds the Grave King\'s roll-call cap (BS-01); dread fields', 'Reads `data/naming.ts` state; online after MP-10d.', [W + 'data/naming.ts', W + 'world/zones/waste.ts'], ['BS-01'], 'Roll-call cap table holds (§13.6); RT-08')
full('EX-01', 'P1', 'Exploring is rewarded with places, not checklists', 'Per-zone collectible checklists', 'Three curated exceptional places per region (' + GD + ' §5), each with a hint and a reward with a job (graphics spec §3.5 dressing rule)', 'Zone builders + `data/explore.ts`.', [W + 'data/explore.ts', W + 'world/overworld.ts'], ['A-20', 'A-21', 'A-22'], 'Each place has a hint and a reward; RT-01..09 human check', lane='RN')
full('EC-02', 'P1', 'Every weapon family exists at every tier', 'Families are missing at several tiers', QM + ' §6.1 tiers', 'Item data in `data/items.ts`; shops and recipes in `data/shops.ts`, seed.', [W + 'data/items.ts', W + 'data/shops.ts', 'web/server/seed.sql'], ['CB-13', 'A-11'], 'PM-04 static check; one weapon per family per tier obtainable in its act')
full('EC-03', 'P1', 'Uniques stay useful', 'Boss uniques fall behind tier weapons', 'Reforging uniques (`vm_items.tier`) at 200/400/800/1,600 crowns per tier, unlocked by *Maren\'s Name*', 'SQL + item data.', ['web/server/schema.sql', W + 'data/items.ts'], ['CP-05', 'E2E-02'], 'PM-03; old uniques unchanged until reforged')
full('EC-04', 'P1', 'Crowns have something worth buying', 'Crowns accumulate unspent', QM + ' §7.2 sinks', 'Shop and service data.', [W + 'data/shops.ts', 'web/server/seed.sql'], ['EC-03'], 'PM-05 economy band; EC-00 shows unspent ≤ 3,000 at the epilogue')
full('EC-01', 'P1', 'Mining progression is earned', 'The Iron Pick is sold at `hv_holt`, bypassing Cookie\'s Pickaxe', 'Remove `wpn_iron_pick` from `hv_holt`; craftable after `cookie` (recipe `requires_flag` in `vm_craft`)', 'Data + SQL.', [W + 'data/shops.ts', 'web/server/schema.sql', 'web/server/seed.sql'], ['E2E-02'], 'Owned picks kept; shop test; recipe gate test', dec=['D19'])
full('R-01', 'P1', 'Levels and Marks both mean something', 'Talents and Marks overlap', 'Disciplines (D1 option c) with migration keeping spent points', 'Data + SQL; quest map §5.', [W + 'data/talents.ts', 'web/server/schema.sql'], ['E2E-02', 'P0-11'], 'Old saves keep every node; new nodes need evidence (fixture test)', dec=['D1'])
full('MP-10f', 'P0', 'Two friends can play Chapter II online', 'Chapter II is off online', 'Production rollout in an owner-approved window: backup, migrate, inventory diff, set `content_version`, two-phone check', 'Owner-run; Q-01 checklist.', ['Docs/ops/RELEASE_CHECKLIST.md'], ['MP-10e', 'Q-01'], 'Two friends reach the Wasteland online; inventory diff filed', dec=['D14'], saves='Backup before; rollback plan in Q-01', lane='SV', flag='`CHAPTER2_ONLINE` / `content_version`')
for pid, title, beh, deps, dec in [('CP-07', 'Tanic\'s reveals', 'Bible reveal 1 by default; the P4 version behind a flag', ['CP-05'], ['D18']),
                                   ('RG-02', 'Law in Harrenvale', 'Warn, fine, `q_oath` salute; never a fail state', ['EN-02'], []),
                                   ('EX-02', 'Hunts replace the bounty board', 'Nine named elites with lairs; bounty progress converted to crowns on first load', ['EN-01', 'E2E-02'], ['D19']),
                                   ('EX-03', 'Rumours at Odo\'s tavern', 'Bought hints for exceptional places', ['EX-01'], []),
                                   ('EC-05', 'Set bonuses that change play', 'Grave Iron 3-piece; Ruined Banner gets a use or is cut', ['CB-12'], []),
                                   ('R-02', 'Weapon-family Marks', 'One move per family', ['R-01', 'CB-13'], ['D1']),
                                   ('R-04', 'Boss uniques open new ways through old zones', 'e.g. Soulbreaker opens more than the ossuary', ['EX-01'], []),
                                   ('R-05', 'Hearthfen reputation', 'Reputation from help given', ['E-04'], []),
                                   ('E-04', 'Hearthfen NPC day schedules', 'Villagers sleep, work, eat', ['I-01'], []),
                                   ('E-05', 'Roaming merchant', 'On the Kingsroad', ['E-04'], []),
                                   ('E-06', 'World events', 'Goblin raid; night of the dead (party-scaled via MP-30)', ['EN-02', 'MP-30'], []),
                                   ('EG-01', 'Boss rematches', 'Warden Rematches with variants and modifiers; online via MP-44', ['BS-01', 'BS-02', 'BS-03', 'BS-04'], []),
                                   ('EG-02', 'The Ossuary Deep', 'Five floors from existing spaces; Wardens\' Rest only with P5', ['BS-01'], ['D18']),
                                   ('EG-03', 'Mark "Sworn" rank', 'A rank beyond III for mastery', ['R-01'], ['D1']),
                                   ('EG-05', 'Levels 21–25 from endgame only', 'Verified with EC-00 and the E2E bands', ['CP-08', 'EG-01'], [])]:
    T(pid, pri='P2', stage=4, lane='GP', decisions=dec, outcome=title, behaviour=beh, deps=deps, accept='Outcome demonstrated in a bot or human run; Test B passes; EC-00 shows no main-path regression')
