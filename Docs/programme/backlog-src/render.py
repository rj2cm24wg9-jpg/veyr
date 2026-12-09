import json, os
HERE = os.path.dirname(os.path.abspath(__file__))
D = json.load(open(os.path.join(HERE, 'tasks.json')))
T, ORDER, RET, DEF = D['tasks'], D['order'], D['retired'], D['deferred']
ST = D.get('status', {})
STAGES = {
 0: ('Verification, safety, benchmarks and save fixtures',
     'None (start here).',
     '<ul><li>BENCH-01 baseline filed (cold, all tiers and viewports; HEADLESS or DESKTOP labels) and BENCH-02 attribution filed.</li><li>CI runs on agent branches with the smoke test, the fixture tests (P0-11) and EC-00.</li><li>E2E-02 fixtures from today\'s build are committed.</li><li>T-00 seeded RNG.</li><li>MP-T0, MP-T1 and MP-T3 filed.</li><li>E2E-01 and E2E-03 baseline filed.</li><li>CP-02, CP-06 and CP-08 merged.</li><li>P0-03a evidence on PR #1.</li></ul>',
     'P0-03b/c (D3), P0-09 (D6), P0-10 (D7), MP-T2 (D9), P0-01 (D2). Stage 0 can close without them; they are tracked into later stages'),
 1: ('Core movement, input and combat',
     'Stage 0 exit; T-00 and P0-06 merged.',
     '<ul><li>T-01 and T-02 extracted with identical seeded logs.</li><li>IN-01 action map; CB-00 contract.</li><li>N-00 and N-02 markers.</li><li>CB-01..CB-07 and GX-01 behind flags.</li><li>**The CB-08 feel gate passed (human)** and CT-01..CT-09 green (automated).</li><li>MP-01..MP-03 merged.</li><li>U-01 and U-20 merged.</li></ul>',
     'IN-01\'s new pad layout needs D20 (Classic stays the default without it)'),
 2: ('Resource management, rendering foundations, character and animation',
     'Stage 1 exit (combat contract stable); BENCH-02 filed.',
     '<ul><li>P0-12, PERF-03, PERF-04, G-13 and G-12a merged.</li><li>**Every benchmark view inside its Low per-pass budget in counts.**</li><li>G-01..G-04, G-10 and G-11 merged.</li><li>N-01 and N-03 merged.</li><li>A-10, A-11 and A-20..A-22 merged.</li><li>MP-04..MP-08 and MP-10a..MP-10e merged.</li><li>Device frame times inside budget on the reference devices (P0-09; open until D6).</li></ul>',
     'A-01 (D4), A-02/A-03 (D4, D5), MP-04 (D8), MP-06 (D13), MP-10d (D14), MP-10e (D9), G-03 fallback (D21), P0-09 (D6)'),
 3: ('Enemies and bosses',
     'Stage 1 exit; BS-00 merged before any boss change.',
     '<ul><li>EN-01, EN-02, I-01 and I-02 merged.</li><li>BS-00..BS-05 merged, each boss passing BT-*-01..06 and the per-phase checks solo and at n = 2, 3, 4.</li><li>CB-09..CB-14 and CB-16 merged.</li><li>MP-11..MP-15 and MP-30..MP-34 merged.</li><li>Human boss sessions filed.</li></ul>',
     'Story text only: BS-03 (D18), BS-04 (D15). Mechanics never wait'),
 4: ('World, campaign, progression and endgame',
     'Stage 3 exit for boss-dependent work; CP-09, CP-10 and EX-01 can start after Stage 2\'s kit assets.',
     '<ul><li>CP-01, CP-03..CP-05, CP-09 and CP-10 merged.</li><li>RG-01, RG-03, RG-04 and EX-01 merged.</li><li>EC-02..EC-04 merged; R-01 merged if D1 is approved.</li><li>MP-10f done if D14 is approved.</li><li>The E2E Test A bot completes without a level lock.</li><li>EC-00 bands met.</li></ul>',
     'CP-01 (D17), CP-04 (D16), CP-05 (D18 for proposals only), EC-01 (D19), R-01 (D1), MP-10f (D14)'),
 5: ('Interface, audio, presentation and co-op content',
     'Stage 3 exit; Stage 4 in progress (they run in parallel lanes).',
     '<ul><li>U-04..U-23, AU-01..AU-03 and AU-06, F-01, F-02 and F-09 merged.</li><li>CO-02, CO-03, CO-06 and CO-07 merged.</li><li>MP-20..MP-24, MP-50 and MP-51 done.</li><li>CL, VR-02, AU-T and AX tests green.</li></ul>',
     'MP-51 (D11 final values)'),
 6: ('Full verification',
     'Stages 0–5 exits.',
     '<ul><li>E2E-04..E2E-07 and E2E-09 reports.</li><li>MP-T4..MP-T6 reports.</li><li>Q-02..Q-04 reports.</li><li>**The game-complete gate (Part C) holds.**</li></ul>',
     'Q-02 (D6)')}
LANES = {'QA': 'tests, tools, CI, docs', 'GP': 'gameplay (`systems/combat`, `play/`, `content.ts`, `data/`)', 'RN': 'rendering and animation (`engine/`, `world/`)', 'SV': 'server and multiplayer (`web/server`, `web/src/net`, `systems/net`)', 'UI': 'interface (`web/src/ui`, `App.tsx`, styles)', 'ART': 'assets and pipeline (`web/public`, `tools/assets`)'}

def topo(ids):
    out, seen = [], set()
    def v(n):
        if n in seen or n not in ids: return
        seen.add(n)
        for d in T[n]['deps']: v(d)
        out.append(n)
    for n in [i for i in ORDER if i in ids]: v(n)
    return out

L = []
w = L.append
w('# Veyrmarch transformation backlog (V5, authoritative)\n')
w('V5, 29 November 2026, against production `eb6ca56` (deployment `dpl_3ByAL6yFN85Dz34oVKUksU7Qd4pN`, re-verified the same day).\n')
w('**This file is the only active definition of every task.** It is generated from `Docs/programme/backlog-src/` (edit the data there and re-run `build.py` and `render.py`) and checked by script:')
w('')
w('- every ID is unique;')
w('- every dependency exists, comes from the same or an earlier stage, and there are no cycles;')
w('- every file named under "Files" exists at `eb6ca56` or is created by one of the task\'s dependencies;')
w('- every file under "New" does not exist yet, unless the task has a recorded status (A.5);')
w('- every P0/P1 card fills all 18 fields.')
w('')
w('The V1–V4 tables are in `Docs/programme/history/TRANSFORMATION_BACKLOG_V4.md`. **They are history, not work.**\n')
w('**How to read it.**')
w('')
w('| Part | Contents |')
w('| --- | --- |')
w('| A | Defaults, the stage map with entry and exit criteria, the parallel lanes, the decision index |')
w('| B | Task cards by stage |')
w('| C | Game-complete gate |')
w('| D | Retired and deferred IDs, mapped to their successors |')
w('')
w('Priorities:')
w('')
w('- **P0:** foundation or blocker.')
w('- **P1:** transforms the game.')
w('- **P2:** content and polish, defined by outcome, dependencies and acceptance.')
w('')
w('P3 items are deferred (Part D). They are not active.\n')
w('## A.1 Defaults (every card inherits these where it says "A.1")\n')
w('| Field | Default |')
w('| --- | --- |')
for k, v in [('Automated tests', '`npx tsc --noEmit`, `npm test`, `npm run build`, the smoke test (P0-06); plus the E2E-04 fixture run when the task touches saves, quests, items, progression or SQL'),
             ('Visual evidence', 'Before/after screenshots at the affected benchmark views (`Docs/perf/README.md` §4, §7) at 844×390 and 1280×720, Low and High; UI tasks use VR-02'),
             ('Device / human', 'None unless the card says so. Human evidence is always reported separately from automated evidence (E2E spec §14)'),
             ('Performance', 'No benchmark view may exceed its per-pass tier budget (graphics spec §4.3) by more than it did before the task; programs within the tier target; JS heap within 5% on the traversal run. Every figure labelled SIM, HEADLESS, DESKTOP or DEVICE'),
             ('Save compatibility', 'Additive fields only; every E2E-02 and v1 fixture loads and plays; stored XP, crowns and items are never reduced'),
             ('Security', 'No new client-decided outcome; any outcome RPC is idempotent with an intent id (MP design §2.3); claims follow MP design §13.2'),
             ('Rollback / flag', 'Visible or feel-changing behaviour sits behind `localStorage` `veyrmarch.ff.<name>`, off until accepted, then on; rollback = flag off or revert the PR'),
             ('Definition of done', 'Acceptance met; defaults met; merged; a `DEVELOPMENT_LOG.md` entry that says what was and was **not** tested')]:
    w(f'| {k} | {v} |')
w('')
w('**Rule for conflicting text.** Where a card and a design document disagree on *what* to build, the design document section the card cites wins; on *order, dependencies and acceptance* the card wins. Report any conflict in the PR instead of choosing silently.\n')
w('## A.2 Stage map\n')
for s, (name, entry, exit_, blocked) in STAGES.items():
    ids = [i for i in ORDER if T[i]['stage'] == s]
    w(f'### Stage {s} — {name}\n')
    w(f'**Entry:** {entry}\n')
    w(f'**Exit (all must hold):**\n')
    w(exit_.replace('<ul>', '').replace('</ul>', '').replace('<li>', '- ').replace('</li>', '\n'))
    w('')
    w(f'**Blocked by owner decisions (all other work continues):** {blocked}.\n')
    w('| Lane | Tasks (P0 **bold**; arrows give the order within the lane; cross-lane dependencies are on each card) |')
    w('| --- | --- |')
    for lane in LANES:
        li = [i for i in topo(set(ids)) if T[i]['lane'] == lane]
        if li: w(f'| {lane} | ' + ' → '.join(f'**{i}**' if T[i]['pri'] == 'P0' else i for i in li) + ' |')
    w('')
w('## A.3 Parallel lanes and conflict rules\n')
w('| Lane | Owns |')
w('| --- | --- |')
for k, v in LANES.items(): w(f'| {k} | {v} |')
w('')
w('1. One agent per lane at a time. Lanes run in parallel.')
w('2. **`Game.ts` is a shared file.** Until T-01 and T-02 merge, only one PR at a time may edit it. After them, combat lives in `systems/combat/` (GP), networking in `systems/net/` (SV) and input in `systems/input/` (UI). `Game.ts` edits are then limited to wiring.')
w('3. `web/server/schema.sql` and `seed.sql` belong to SV. A GP or UI task that needs a SQL change opens it as an SV sub-PR, merged first.')
w('4. Data files (`data/*.ts`) belong to GP. Changes that alter XP, loot or prices must show the EC-00 before/after table.')
w('5. A task never starts before its dependencies are merged. A task blocked by a decision is skipped, not guessed.\n')
w('## A.4 Decision index (decisions in the plan §6; all unapproved)\n')
w('| Decision | Tasks it blocks (wholly or in part) |')
w('| --- | --- |')
for d in [f'D{i}' for i in range(1, 22)]:
    ts = [i for i in ORDER if d in T[i]['decisions']]
    w(f'| {d} | ' + (', '.join(ts) if ts else '— (affects design text only)') + ' |')
w('')
w('## A.5 Verified status\n')
w('From `backlog-src/status.py`. A task that is not listed is open. "Done" means every acceptance criterion on the card was checked; a build, a preview or a screenshot alone never counts.\n')
w('| Task | Status | Where | Verified / missing |')
w('| --- | --- | --- | --- |')
for i in ORDER:
    if i in ST: w(f'| {i} | {ST[i][0]} | {ST[i][1]} | {ST[i][2]} |')
w('')
w('# Part B — Task cards\n')
FN = [('Priority', 'pri'), ('Player-visible outcome', 'outcome'), ('Existing problem', 'problem'), ('Intended behaviour', 'behaviour'), ('Implementation approach', 'approach'),
      ('Files (verified)', 'files'), ('New files', 'new'), ('Assets', 'assets'), ('Dependencies', 'deps'), ('Owner decisions', 'decisions'), ('Acceptance criteria', 'accept'),
      ('Automated tests', 'tests'), ('Visual evidence', 'visual'), ('Device / human testing', 'device'), ('Performance', 'perf'), ('Save compatibility', 'saves'),
      ('Security', 'security'), ('Rollback / flag', 'flag'), ('Definition of done', 'done')]
def cell(t, k):
    v = t[k]
    if isinstance(v, list): v = ', '.join(f'`{x}`' if '/' in x or '.' in x else x for x in v) if v else '—'
    if k == 'assets' and not v: v = 'None' if not t['new'] or not any('models' in x or 'public' in x for x in t['new']) else 'As listed under New files'
    if k == 'supersedes': return v
    return (v or '—').replace('|', '\\|').replace('\n', ' ')
for s, (name, *_rest) in STAGES.items():
    ids = topo({i for i in ORDER if T[i]['stage'] == s})
    w(f'## Stage {s} — {name}\n')
    full = [i for i in ids if T[i]['pri'] in ('P0', 'P1')]
    for i in full:
        t = T[i]
        sup = f' (replaces {t["supersedes"]})' if t.get('supersedes') else ''
        w(f'### {i}{sup}\n')
        w('| Field | Content |')
        w('| --- | --- |')
        w(f'| ID / lane / stage | {i} / {t["lane"]} / {s} |')
        if i in ST: w(f'| Status | **{ST[i][0]}** ({ST[i][1]}): {ST[i][2]} |')
        for lab, k in FN:
            w(f'| {lab} | {cell(t, k)} |')
        w('')
    p2 = [i for i in ids if T[i]['pri'] == 'P2']
    if p2:
        w(f'#### Stage {s} P2 tasks\n')
        w('| ID | Lane | Outcome | Behaviour | Dependencies | Decisions | Acceptance |')
        w('| --- | --- | --- | --- | --- | --- | --- |')
        for i in p2:
            t = T[i]
            w(f'| {i} | {t["lane"]} | {cell(t, "outcome")} | {cell(t, "behaviour")} | {cell(t, "deps")} | {cell(t, "decisions")} | {cell(t, "accept")} |')
        w('')
w('# Part C — Game-complete gate (V5)\n')
w('The game is complete only when **every** item holds. Each item needs a filed report.')
w('')
w('- Automated evidence and human evidence are listed separately.')
w('- Performance figures carry the evidence labels.')
w('- A design, a proposal or a single run on one device does not count.\n')
for n, txt in enumerate([
    'Stages 0–5 exits met (Part A.2); every flag default-on or removed with the owner\'s agreement.',
    'Multiplayer release R2 gate met (MP design §13.5): SEC-01..18 pass on the test project; the MP-T5 soak (≥ 60 min, four players, test spec §5) was accepted. **Public matchmaking is not part of this gate**; it needs R3 and D10.',
    'Campaign (automated): the E2E Test A bot completes title → Grave King → epilogue with no main-path level lock (PM-02); act-end levels inside the quest map §5.1 bands ± 1 (PM-01); RT-10 passes with every lore proposal flag off.',
    'Combat and bosses: CT-01..CT-09 green (automated); every boss passes BT-*-01..06 and the gameplay design §13.6 per-phase checks at n = 1, 2, 3, 4 (automated); CB-08 and the boss human sessions filed (human).',
    'Graphics (counts): every benchmark view inside its per-pass budget at Low, Medium and High and all four viewports (HEADLESS or DESKTOP); disposal run passes (PF-03).',
    'Graphics (human): VR-01 and VR-04 approved by the owner; VR-03 readability.',
    'Real devices: every reference device in the plan §4 has run PF-02, PF-04 and PF-06 (DEVICE); p95 ≤ 33.3 ms on Low and Medium phones and ≤ 16.7 ms on High desktop. **Cannot pass until D6 provides devices.**',
    'Saves: E2E-04 (Test B) passes for every E2E-02 and v1 fixture; PM-06 shows no stored value reduced.',
    'Co-op: E2E Tests C–F pass (automated) and a human four-player run is filed (human).',
    'Controls and access: CL-01..CL-11 and AX-01..AX-05 pass at 390×844 and 844×390, keyboard/mouse, pad and touch.',
    'Audio: AU-T1..AU-T5 pass (automated); AU-H filed (human).',
    'Legal: the P0-04 register is complete with no "provenance: ask owner" entries left.',
    'Human: full runs by at least three people filed (E2E spec §5); the latest quality report (E2E-09) shows every criterion in the audit §11 inside its band or accepted in writing by the owner.',
    'No open P0 or P1 in `KNOWN_ISSUES.md`.'], 1):
    w(f'{n}. {txt}')
w('')
w('# Part D — Retired and deferred IDs\n')
w('Retired IDs must not be implemented. Their work lives in the successor.\n')
w('| Retired ID | Successor |')
w('| --- | --- |')
for k, v in RET.items(): w(f'| {k} | {v} |')
w('')
w('**Deferred (P3, not active; revisit after the game-complete gate):**\n')
w('| ID | Idea |')
w('| --- | --- |')
for k, v in DEF.items(): w(f'| {k} | {v} |')
w('')
w('**New IDs in V5** (checked against all earlier IDs):')
w('')
w('- IN-01, CB-00, PERF-04, G-12a, G-12b, G-17, A-24, BS-06, GX-01b;')
w('- the test IDs CL-07..CL-11, PM-06, PM-07, RT-10, PF-07 and AU-T1..AU-T5.')
w('')
w('**IDs whose content changed in V5:**')
w('')
w('- CP-08 now also sets the recommended levels;')
w('- MP-06 is bounded persistence;')
w('- G-13 now covers buildings and props, since foliage is already batched;')
w('- EC-07 is withdrawn.')
open(os.path.join(HERE, '..', 'TRANSFORMATION_BACKLOG.md'), 'w').write('\n'.join(L) + '\n')
print(len(L), 'lines')
