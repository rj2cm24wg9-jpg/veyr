import os, sys, re
sys.path.insert(0, os.path.dirname(__file__))
from model import TASKS, ORDER, T
import s0, s1, s2, s3, s4, s5
from status import STATUS
HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(HERE, '../../..'))
# extra P2 / retired / deferred
T('GX-01b', pri='P2', stage=4, lane='GP', decisions=['D19'], outcome='Vault and drop at authored ledges', behaviour='Context vault or drop at authored ledges only; no free jump', deps=['GX-01', 'N-01'], accept='Harness at each authored ledge')
RETIRED = {
 'K-01': 'CB-01', 'K-02': 'CB-02 + CB-09..CB-11 + CB-13', 'K-03': 'CB-03', 'K-04': 'EN-01 (0.35 s tell rule) + AU-03', 'K-05': 'CB-04', 'K-06': 'CB-06', 'K-07': 'CB-15', 'K-08': 'EN-03',
 'K-09': 'CB-12', 'K-10': 'CB-14 + CB-15', 'GX-02': 'CB-07', 'P0-14': 'P0-04', 'G-12': 'G-12a + G-12b', 'I-03': 'EN-02', 'I-04': 'EN-01', 'I-05': 'EN-02', 'I-06': 'EX-02',
 'E-01': 'EX-01', 'E-02': 'EX-02', 'E-03': 'EX-01', 'EC-06': 'R-01', 'R-03': 'EC-05', 'EC-07': '— (withdrawn in V5: changes no gate; quest map §5.1)', 'MP-10': 'MP-10a..MP-10f',
}
DEFERRED = {'N-07': 'Blink, look-at, jaw for player and named NPCs', 'E-07': 'Hearthfen rebuilds as bosses fall', 'E-08': 'Companion hound', 'R-06': 'Cooking and timed draughts',
            'EG-04': 'The Unshriven mode; New Game Plus', 'MP-38': 'Co-op optional boss: the Twin Wardens', 'Q-07': 'Unity re-evaluation report (plan §9)'}
DECISIONS = {f'D{i}' for i in range(1, 22)}
errs = []
for k, t in TASKS.items():
    for d in t['deps']:
        if d not in TASKS: errs.append(f'{k}: dep {d} missing')
        elif TASKS[d]['stage'] > t['stage']: errs.append(f'{k} (stage {t["stage"]}) depends on {d} (stage {TASKS[d]["stage"]})')
    for d in t['decisions']:
        if d not in DECISIONS: errs.append(f'{k}: decision {d} unknown')
    if t['pri'] in ('P0', 'P1'):
        for f in ['outcome', 'problem', 'behaviour', 'approach', 'accept', 'tests', 'visual', 'device', 'perf', 'saves', 'security', 'flag', 'done']:
            if not t[f]: errs.append(f'{k}: empty {f}')
        if not t['files'] and not t['new'] and k not in ('P0-03b', 'P0-03c', 'CB-08'):
            errs.append(f'{k}: no files')
    else:
        for f in ['outcome', 'accept']:
            if not t[f]: errs.append(f'{k}: P2 empty {f}')
    def anc(n, acc):
        for d in TASKS[n]['deps']:
            if d in TASKS and d not in acc: acc.add(d); anc(d, acc)
        return acc
    created = {x.rstrip('/') for a in anc(k, set()) for x in TASKS[a]['new']}
    for f in t['files']:
        p = f.split(' ')[0].rstrip('/')
        if '<' in p: continue
        if not os.path.exists(os.path.join(REPO, p)) and p not in created: errs.append(f'{k}: file missing {p} (not created by any dependency)')
    for f in t['new']:
        p = f.rstrip('/')
        if '<' in p: continue
        if os.path.exists(os.path.join(REPO, p)) and k not in STATUS: errs.append(f'{k}: "new" already exists {p}')
    if k in RETIRED or k in DEFERRED: errs.append(f'{k}: active and retired/deferred')
for k, v in STATUS.items():
    if k not in TASKS: errs.append(f'status for unknown task {k}')
    elif v[0] not in ('done', 'partial'): errs.append(f'{k}: bad status {v[0]}')
# cycles
seen, stack = set(), set()
def visit(n, path):
    if n in stack: errs.append('cycle: ' + ' -> '.join(path + [n])); return
    if n in seen: return
    stack.add(n); seen.add(n)
    for d in TASKS[n]['deps']:
        if d in TASKS: visit(d, path + [n])
    stack.discard(n)
for n in TASKS: visit(n, [])
print('\n'.join(errs) if errs else 'NO ERRORS')
if errs: sys.exit(1)
print(len(TASKS), 'active;', sum(1 for t in TASKS.values() if t['pri'] in ('P0', 'P1')), 'P0/P1')
import json
json.dump(dict(tasks=TASKS, order=ORDER, retired=RETIRED, deferred=DEFERRED, status=STATUS), open(os.path.join(HERE, 'tasks.json'), 'w'), indent=1)
