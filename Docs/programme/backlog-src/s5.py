from model import T
W = 'web/src/game/'
T('GP-building', pri='P2', stage=5, lane='GP',
  outcome='Build and return to a personal Hearthfen homestead in Single Player',
  behaviour='Fenced snap grid with functional props, material costs and partial salvage across keyboard, touch and pad',
  accept='Verify placement, salvage, chest storage and an additive per-character save; capture desktop and phone layouts and measure Low instancing')
def ui(id, pri, title, prob, beh, files, deps, accept, dec=(), stage=5, lane='UI', new=()):
    T(id, pri=pri, stage=stage, lane=lane, decisions=list(dec), outcome=title, problem=prob, behaviour=beh,
      approach='React components in `web/src/ui/` and `App.tsx` using U-01 tokens; game state through the existing `Game` API.', files=files, new=list(new), deps=deps, accept=accept,
      tests='Playwright screen tests; VR-02 pixel diff', visual='The screen at 390×844, 844×390, 1280×720 and 1920×1080', device='One phone and one pad pass (CL-03/CL-04)', perf='UI work ≤ 1 ms per frame on the HUD (DESKTOP)',
      saves='Settings additive under existing keys', security='—', flag='`veyrmarch.ff.' + id.lower().replace('-', '') + '`', done='A.1')
ui('U-01', 'P1', 'Every screen looks like the same game', 'Screens use ad-hoc styles', 'Design system: tokens, type scale, motion, focus ring, controller navigation model, `?ui=sheet` component page', ['web/src/styles.css', 'web/src/App.tsx'], ['P0-05'], 'All screens use tokens; the sheet renders every component', stage=1)
ui('U-20', 'P0', 'Nothing overlaps on a phone', 'The vitals panel, hint banner and interact prompt overlap the objective and action cluster at 390×844/844×390', 'Safe-area layout grid; the prompt never covers the attack cluster', ['web/src/App.tsx', 'web/src/ui/Controls.tsx', 'web/src/styles.css'], ['U-01'], 'CL-03 bounding-box test at 390×844 and 844×390 with notch insets', stage=1)
ui('U-06', 'P1', 'A clearer HUD and boss bar', 'HUD is busy and the boss bar has no phases', 'HUD redesign; boss bar with phase pips and revive pool', ['web/src/App.tsx'], ['U-20'], 'No overlap (CL-03); boss phases readable at 844×390')
ui('U-07', 'P1', 'Touch controls fit every hand', 'Fixed layout', 'Layout editor, size slider 0.8–1.5×, mirror; multi-touch stress', ['web/src/ui/Controls.tsx'], ['U-01', 'IN-01'], 'CL-02 4 simultaneous touches; layout persists')
ui('U-08', 'P1', 'The bag shows what matters', 'Item cards lack deltas and art', 'Bag and equipment with item cards, stat deltas, character preview; family move preview (U-23)', ['web/src/App.tsx'], ['U-01'], 'VR-02; pad reachable in ≤ 3 presses')
ui('U-10', 'P1', 'The journal is easy to navigate', 'Flat journal', 'Two-level navigation (L opens; tabs)', ['web/src/App.tsx'], ['U-01', 'IN-01'], 'Every tab reachable by pad in ≤ 3 presses')
ui('U-15', 'P1', 'Settings cover comfort and access', 'Few settings', 'Tiers with preview, FPS cap, reduced motion, subtitles, text size, colour-blind tells, remap (IN-01 UI), haptics, toggles from gameplay design §13.2 rule 5', ['web/src/App.tsx'], ['U-01', 'IN-01'], 'Settings persist; remap works for keyboard and pad')
ui('U-04', 'P1', 'Character creation shows the character', 'No live preview', 'Creator with live 3D preview, body type, face presets, randomise', ['web/src/App.tsx', W + 'engine/models.ts'], ['U-01'], 'Choices persist into the world (fixture test)')
ui('U-18', 'P1', 'Menus are accessible', 'No audit', 'Contrast ≥ 4.5:1, focus order, aria labels, reduced motion', ['web/src/App.tsx', 'web/src/styles.css'], ['U-01', 'U-06', 'U-08', 'U-10', 'U-15'], 'axe-core clean on menus (AX-01)')
ui('U-21', 'P1', 'The objective line says why', 'Objectives say only where', 'Text for every main step', [W + 'data/quests.ts', 'web/src/App.tsx'], ['CP-03'], 'Every main step has a why line (static check)')
ui('U-22', 'P1', 'Quick bar for weapons and items', 'No quick slots', 'Main, alt, Ember, heal; touch weapon icon swaps (gameplay design §13.2)', ['web/src/App.tsx', 'web/src/ui/Controls.tsx'], ['IN-01', 'CB-16'], 'CL-03; swap via the icon works')
ui('U-23', 'P1', 'Item cards preview how a weapon plays', 'Cards show numbers only', 'Card art, stat deltas, family move preview', ['web/src/App.tsx'], ['U-08', 'CB-02'], 'VR-02')
ui('MP-39', 'P1', 'Partners\' state is readable', 'No party frame', 'Party frame with Marks, down and revive indicators', ['web/src/App.tsx'], ['MP-14', 'U-06'], 'Readable at 844×390', lane='UI')
ui('CO-07', 'P1', 'Co-op works without voice chat', 'No pings', 'Pings (G / D-pad down / long-press map) and audio cues for co-op mechanics', ['web/src/App.tsx', W + 'systems/net/events.ts'], ['U-06', 'IN-01', 'T-01'], 'A human party completes boss mechanics without voice')
def au(id, title, beh, deps):
    T(id, pri='P1', stage=5, lane='RN', outcome=title, problem='Audio is largely procedural and generic', behaviour=beh,
      approach='Recorded CC0 or licensed sets registered in P0-04; played through `engine/audio.ts` using CB-00 timing (`sfxAt`, `steps`).', files=[W + 'engine/audio.ts', W + 'engine/music.ts'], deps=deps,
      accept='The AU-T test for it passes (E2E spec §13)', tests='AU-T tests', visual='—', device='Phone speaker and headphones check', perf='Audio decode ≤ 2 MB per zone resident', saves='—', security='Licences registered', flag='`veyrmarch.ff.' + id.lower().replace('-', '') + '`', done='A.1')
au('AU-01', 'Footsteps by surface', 'Grass, dirt, stone, wood, water, ash, straw via `surfaceAt`; on `steps` markers', ['N-02', 'P0-04'])
au('AU-02', 'Impacts by material', 'Flesh, bone, wood, metal, shield, toy', ['CB-01'])
au('AU-03', 'Every tell has a sound', 'A distinct cue per foe and boss attack', ['BS-00', 'EN-01'])
au('AU-06', 'Victory and reward stings', 'Stings for boss kills, rewards, rank-ups', ['BS-05'])
for fid, title, beh, deps in [('F-01', 'Impacts look like what was hit', 'Surface-specific impact particles and decals', ['CB-01']),
                              ('F-02', 'Dust and prints', 'Roll and landing dust; footprints in mud and snow (pooled decals)', ['N-02']),
                              ('F-09', 'Impacts read on Low', 'Low-tier variants for every effect (graphics spec §6)', ['F-01'])]:
    T(fid, pri='P1', stage=5, lane='RN', outcome=title, problem='Effects are generic', behaviour=beh, approach='`engine/fx.ts`, `engine/particles.ts`; one call per system.', files=[W + 'engine/fx.ts', W + 'engine/particles.ts'], deps=deps,
      accept='Effect visible at Low and High (screenshots); call count unchanged per system', tests='Bench', visual='Strips', device='—', perf='≤ 1 call per system', saves='—', security='—', flag='`veyrmarch.ff.fx2`', done='A.1')
for cid, title, beh, deps in [('CO-02', 'Quest credit is fair in a party', 'MP design §11 credit rules', ['MP-15']),
                              ('CO-03', 'No soft locks across mixed quest stages', 'Mixed progression and finished-world rules', ['CO-02']),
                              ('CO-06', 'Everyone sees the ending', 'Epilogue for every participant and late arrivals', ['CP-01', 'CO-03'])]:
    T(cid, pri='P0', stage=5, lane='SV', outcome=title, problem='Co-op campaign rules are not implemented (MP design §11)', behaviour=beh, approach='Server quest logic + client prompts.', files=['web/server/schema.sql', W + 'systems/quests.ts'], deps=deps,
      accept='E2E Tests C and E scenarios for it pass at n = 2, 3, 4; solo unchanged', tests='MP driver + E2E', visual='—', device='—', perf='—', saves='Fixtures load; mixed-stage fixtures from E2E-02', security='Server-validated', flag='`veyrmarch.ff.coop`', done='A.1')
for mid, pri, title, beh, deps in [('MP-20', 'P1', 'Remote attacks start on time', 'Urgent action-start events; send-on-change', ['MP-02']),
                                   ('MP-21', 'P1', 'Partners move smoothly', 'Sender-time interpolation, 150 ms extrapolation clamp', ['MP-02']),
                                   ('MP-22', 'P1', 'Zones do not flood each other', 'Per-zone topics', ['MP-04']),
                                   ('MP-23', 'P1', 'Reconnects recover cleanly', '`sync?` resync; fetch world JSON on reconnect', ['MP-02']),
                                   ('MP-24', 'P1', 'The project never hits its message quota', 'Per-world message cap and project warning', ['MP-20']),
                                   ('MP-50', 'P0', 'Balance is measured', 'Encounter log + `balance-report.mjs`', ['MP-30', 'MP-14']),
                                   ('MP-51', 'P0', 'Co-op numbers set by playtests', 'Human sessions per party size per boss; Config A vs B', ['MP-31', 'MP-32', 'MP-34', 'MP-50'])]:
    T(mid, pri=pri, stage=5, lane='SV', decisions=(['D11'] if mid == 'MP-51' else []), outcome=title, problem='MP design §7 and §9', behaviour=beh, approach='`systems/net/*`, `web/src/net/room.ts`, SQL where needed.', files=[W + 'systems/net/events.ts', 'web/src/net/room.ts'], deps=deps,
      accept='The MPT scenarios for it pass at n = 1–4 on L3/L4' if mid != 'MP-51' else 'MP design §9 bands met or the owner accepts the deviation; solo within ±5%', tests='MP driver', visual='—', device='Two phones in the soak' if mid in ('MP-21', 'MP-23') else '—', perf='Project peak ≤ 80% of quota in the soak' if mid == 'MP-24' else '—',
      saves='—', security='—', flag='`veyrmarch.ff.mpSync`', done='A.1')
for pid, title, beh, deps, dec in [('U-02', 'Living title screen', 'Parallax and embers ≤ 2 ms', ['U-01'], []), ('U-03', 'Character cards with portraits', 'Portrait render', ['U-01'], []),
                                   ('U-05', 'Loading screens with region art', 'Zone painting and a lore line (approved lore only)', ['U-01'], []), ('U-09', 'Crafting recipe book', '—', ['U-08'], []),
                                   ('U-11', 'Painted map with discovery', 'Fog and pins', ['U-01'], []), ('U-12', 'Dialogue with portraits', 'Choice layout', ['C-04'], []), ('U-13', 'Shop comparison', '—', ['U-08'], []),
                                   ('U-14', 'Online worlds polish', 'Every error state in plain text', ['U-01'], []), ('U-16', 'Death and respawn screen', '—', ['U-01'], []), ('U-17', 'Reward reveal', '—', ['C-05'], []),
                                   ('U-19', 'Haptics', '`navigator.vibrate` on Android; iOS unsupported (documented)', ['U-15'], []), ('C-02', 'Authored boss intros', 'All four with C-01', ['C-01'], []),
                                   ('C-03', 'Region reveals', 'First-entry shots', ['C-01'], []), ('C-04', 'Dialogue camera', 'Over-shoulder', ['C-01'], []), ('C-05', 'Ceremonies', 'Rank-up and reward', ['C-01'], []),
                                   ('F-03', 'Fire light', 'Flicker light capped per tier', ['G-06'], []), ('F-04', 'Ember spell effects', 'Trail, light, scorch', ['F-01'], []),
                                   ('AU-04', 'Armour sounds', 'Leather, mail, plate', ['AU-01'], []), ('AU-05', 'Region ambience', 'Layers', ['AU-01'], []),
                                   ('CO-01', 'Personal cold open online', 'For each new online character', ['CP-10'], []), ('CO-04', 'Choice consequences in shared worlds', '—', ['CP-05'], []),
                                   ('CO-05', 'Shared intros, personal skip', '—', ['C-01'], []), ('MP-40', 'Server codex', 'Server-observed counters; one-time import', ['MP-12'], ['D1']),
                                   ('MP-41', 'Hidden finds online', '`vm_member_flag`', ['MP-40'], []), ('MP-42', 'Mining walls online', 'World state', ['MP-11'], []),
                                   ('MP-43', 'Hunts online', 'Party kills count', ['MP-12', 'EX-02'], []), ('MP-44', 'Boss rematches online', 'Server boss JSON', ['MP-13'], []),
                                   ('MP-45', 'Shared Oath token', 'Co-op token with a per-boss cap', ['MP-13'], []), ('MP-25', 'Mark visuals on partners', '—', ['MP-40'], []),
                                   ('MP-35', 'Normal pack scaling', 'Support foes and roles', ['MP-30', 'EN-01'], ['D1']), ('MP-36', 'Two-lever co-op doors', '—', ['MP-30'], []),
                                   ('MP-37', 'The Long Night scaled by party', '—', ['MP-30', 'E-06'], []), ('MP-30S', 'Stage C host study', 'Options, costs, one boss prototype', ['MP-31'], ['D10'])]:
    T(pid, pri='P2', stage=5, lane='UI' if pid[0] in 'UC' and not pid.startswith('CO') else ('SV' if pid.startswith(('MP', 'CO')) else 'RN'), decisions=dec, outcome=title, behaviour=beh, deps=deps, accept='Outcome demonstrated; budgets and saves unaffected')
# ---------------- Stage 6 ----------------
for eid, pri, title, beh, deps, dec in [('E2E-04', 'P0', 'Returning players keep their progress', 'Test B on every PR that touches saves, quests, items or SQL', ['E2E-02', 'P0-11'], []),
                                        ('E2E-05', 'P0', 'The co-op campaign works start to finish', 'Tests C and D: L3 nightly, L4 before release', ['E2E-01', 'MP-T2'], []),
                                        ('E2E-06', 'P0', 'Mixed progression and failures recover', 'Tests E and F', ['E2E-05'], []),
                                        ('E2E-07', 'P0', 'Humans confirm it is enjoyable', 'Playtests at each milestone (E2E spec §5); human evidence kept separate', ['CB-08'], []),
                                        ('E2E-09', 'P1', 'Quality is reported each milestone', 'Gameplay quality report (audit §11 criteria)', ['E2E-07'], []),
                                        ('E2E-08', 'P2', 'Balance from real play (opt-in)', 'Opt-in anonymous telemetry', ['E2E-07'], ['D17']),
                                        ('MP-T4', 'P0', 'Multiplayer tests run automatically', 'CI L1/L2 every PR; L3 on MP PRs; nightly L3+L4', ['MP-T0', 'MP-T2'], []),
                                        ('MP-T5', 'P0', 'Four friends can play for an hour without problems', 'Soak (test spec §5): four contexts plus two real phones, ≥ 60 minutes', ['MP-01', 'MP-02', 'MP-03', 'MP-04', 'MP-05', 'MP-06', 'MP-11', 'MP-12', 'MP-14'], []),
                                        ('MP-T6', 'P1', 'Bot balance runs', '10 per boss per party size', ['MP-30', 'MP-31', 'MP-32', 'MP-33', 'MP-34', 'MP-50'], []),
                                        ('Q-02', 'P1', 'Every stage is checked on real devices', 'Device matrix run before each stage exit', ['P0-09'], ['D6']),
                                        ('Q-03', 'P1', 'Unexpected visual changes are caught', 'Screenshot comparison in CI (README §7)', ['BENCH-01'], []),
                                        ('Q-04', 'P1', 'Long sessions stay stable', 'PF-03 and PF-07 runs', ['PERF-03'], []),
                                        ('Q-05', 'P2', 'Faster first load', 'Preload hints, chunk order, PGlite deferred', ['P0-13'], []),
                                        ('Q-06', 'P2', 'Crash-free sessions ≥ 99%', 'From error reporting over 14 days', ['P0-10'], ['D7'])]:
    if pri == 'P2':
        T(eid, pri=pri, stage=6, lane='QA', decisions=dec, outcome=title, behaviour=beh, deps=deps, accept='Report filed')
    else:
        T(eid, pri=pri, stage=6 if eid not in ('E2E-04', 'MP-T4', 'Q-03', 'E2E-07') else 1, lane='QA', decisions=dec + (['D9'] if eid in ('MP-T4', 'MP-T5', 'E2E-05') else []), outcome=title, problem='Gate evidence', behaviour=beh, approach='Per the E2E / MP test specs; reports under `Docs/perf/` or `Docs/programme/`.',
          files=['.github/workflows/ci.yml'], deps=deps, accept='Report filed and linked from the stage report; human and automated evidence separate', tests='Itself', visual='As the spec', device='As the spec', perf='Labelled per README §1', saves='—', security='—', flag='—', done='Report accepted by the owner')
