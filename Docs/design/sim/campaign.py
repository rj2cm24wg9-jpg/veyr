"""Veyrmarch campaign XP/crown simulator (V5). Reads shipped data: web/server/seed.sql (spawns, mob XP, loot)
and the quest/boss/progression TS data dumped to /tmp/data.json. Deterministic expected values."""
import json, sys, itertools, os
OUT = os.environ.get('VEYR_SIM_OUT', '/tmp/veyr-sim')
seed = json.load(open(OUT + '/seed.json'))
D = json.load(open(OUT + '/data.json'))
Q = {q['id']: q for q in D['quests']}
LEVEL_XP = D['LEVEL_XP']
BOSS = {b['id']: b for b in D['bosses']}
SP = seed['spawns']
crown_ev = {}
for kind, item, n, ch in seed['loot']:
    if item == 'coin_crown': crown_ev[kind] = n * ch

def level_of(xp):
    l = 1
    for i, t in enumerate(LEVEL_XP):
        if xp >= t: l = i + 1
    return min(l, len(LEVEL_XP))

ACTS = [
    ('I',   ['over', 'castle'],            ['q_bell', 'q_cookie', 'q_gate'], ['q_wolves', 'q_mara', 'q_penn'], ['cookie']),
    ('II',  ['kingdom', 'hunt', 'kennel'], ['q_oath', 'q_collar'],            ['q_coal', 'q_patrol', 'q_hounds', 'q_stew', 'q_hides'], ['boe']),
    ('III', ['mire', 'keep'],              ['q_causeway', 'q_keep'],          ['q_witches'], ['finlay']),
    ('IV',  ['waste', 'citadel'],          ['q_wasteland'],                   ['q_last_rites'], ['grave_king']),
]
GATE_CHECK = {  # main quest -> zones whose spawns are already (partly) cleared before the start check
    'q_collar': ['over', 'castle', 'kingdom'], 'q_causeway': ['over', 'castle', 'kingdom', 'hunt', 'kennel'],
    'q_keep': ['over', 'castle', 'kingdom', 'hunt', 'kennel', 'mire'], 'q_wasteland': ['over', 'castle', 'kingdom', 'hunt', 'kennel', 'mire', 'keep'],
}

def run(k, sides, mob_xp, quest_xp, label, reclear=0.0):
    """k = fraction of each zone's spawns killed once; reclear = extra fraction of respawning spawns killed again."""
    xp = 0; cr = 0; done = set(); zone_xp = {}
    rows = []
    def zone_gain(z):
        g = 0; c = 0
        for s in SP:
            if s['zone'] != z: continue
            n = k + (reclear if s['respawns'] == 'true' else 0)
            g += n * mob_xp.get(s['kind'], 0); c += n * crown_ev.get(s['kind'], 0)
        return g, c
    # quest-required kills beyond k (respawning foes) are added when the quest completes
    def extra_kills(qid):
        g = 0; c = 0
        for st in Q[qid]['steps']:
            if st['k'] == 'kill':
                have = sum(1 for s in SP if s['kind'] == st['kind']) * k
                need = max(0, st['n'] - have)
                g += need * mob_xp.get(st['kind'], 0); c += need * crown_ev.get(st['kind'], 0)
        return g, c
    gates = []
    for act, zones, mains, side_all, bosses in ACTS:
        start = xp
        mid_done = False
        for i, z in enumerate(zones):
            g, c = zone_gain(z); xp += g; cr += c
            if i == len(zones) // 2 - (0 if len(zones) > 2 else 0) and not mid_done:
                pass
        mid = (start + xp) / 2
        for qid in mains + [s for s in side_all if s in sides]:
            g, c = extra_kills(qid); xp += g; cr += c
            xp += quest_xp.get(qid, Q[qid]['rewards']['xp']); cr += Q[qid]['rewards']['crowns']
        for b in bosses:
            xp += BOSS[b]['xp']; cr += BOSS[b]['crowns']
        rows.append((act, round(start), round(xp), level_of(start), level_of(xp), round(cr)))
    # gate check, recomputed in order
    return rows

def gate_report(k, sides, mob_xp, quest_xp, reclear=0.0):
    """XP available when each main quest with a level gate is offered."""
    out = []
    order = [q for a in ACTS for q in a[2]]
    for gq, zones_before in GATE_CHECK.items():
        xp = 0
        for z in zones_before:
            for s in SP:
                if s['zone'] == z:
                    n = k + (reclear if s['respawns'] == 'true' else 0)
                    xp += n * mob_xp.get(s['kind'], 0)
        prior_acts = [a for a in ACTS if all(z in zones_before for z in a[1])]
        for a in prior_acts:
            for qid in a[2] + [s for s in a[3] if s in sides]:
                xp += quest_xp.get(qid, Q[qid]['rewards']['xp'])
                for st in Q[qid]['steps']:
                    if st['k'] == 'kill':
                        have = sum(1 for s in SP if s['kind'] == st['kind']) * k
                        xp += max(0, st['n'] - have) * mob_xp.get(st['kind'], 0)
            for b in a[4]: xp += BOSS[b]['xp']
        # partial acts: quests whose zones are all already counted (e.g. q_causeway before q_keep)
        for a in ACTS:
            if a in prior_acts: continue
            if gq not in a[2]: continue
            for qid in a[2]:
                if qid == gq: break
                xp += quest_xp.get(qid, Q[qid]['rewards']['xp'])
                for st in Q[qid]['steps']:
                    if st['k'] == 'kill':
                        have = sum(1 for s in SP if s['kind'] == st['kind']) * k
                        xp += max(0, st['n'] - have) * mob_xp.get(st['kind'], 0)
        need = LEVEL_XP[Q[gq]['level'] - 1]
        out.append((gq, Q[gq]['level'], need, round(xp), round(xp - need), level_of(xp)))
    return out

if __name__ == '__main__':
    base_mob = dict(seed['kinds'])
    ec07_mob = dict(base_mob)
    for kd, v in {'skeleton': 58, 'zombie': 64, 'ghost': 77, 'necromancer': 120, 'undead_knight': 112}.items(): ec07_mob[kd] = v
    ALL = {s for a in ACTS for s in a[3]}
    NORMAL = {'q_wolves', 'q_mara', 'q_patrol', 'q_hounds', 'q_hides', 'q_witches'}
    variants = {'shipped': (base_mob, {}), 'EC-07 (V4 proposal)': (ec07_mob, {'q_wasteland': 3200})}
    for vname, (mx, qx) in variants.items():
        print(f'\n=== {vname} ===')
        for label, k, sides, rc in [('main only, k=0.5', 0.5, set(), 0), ('main only, k=0.75', 0.75, set(), 0), ('main only, k=1', 1.0, set(), 0),
                                    ('normal: k=1 + 6 sides', 1.0, NORMAL, 0), ('completionist: k=1 + all sides + 0.5 re-clear', 1.0, ALL, 0.5)]:
            rows = run(k, sides, mx, qx, label, rc)
            g = gate_report(k, sides, mx, qx, rc)
            print(f'{label:48s} | ' + '  '.join(f'{a}: L{ls}->L{le} ({s}->{e} xp, {c} cr)' for a, s, e, ls, le, c in rows))
            print(' ' * 50 + 'gates: ' + '  '.join(f'{q}(L{l} {need}) have {h} [{m:+d}]' for q, l, need, h, m, lv in g))

def boss_levels(k, sides, mob_xp, quest_xp=None, reclear=0.0):
    quest_xp = quest_xp or {}
    def zx(z): return sum((k + (reclear if s['respawns']=='true' else 0)) * mob_xp.get(s['kind'],0) for s in SP if s['zone']==z)
    def qx(q):
        g = quest_xp.get(q, Q[q]['rewards']['xp'])
        for st in Q[q]['steps']:
            if st['k']=='kill':
                have = sum(1 for s in SP if s['kind']==st['kind'])*k
                g += max(0, st['n']-have)*mob_xp.get(st['kind'],0)
        return g
    xp = 0; out = []
    seq = [('zones',['over','castle']),('q','q_bell'),('sides',ACTS[0][3]),('boss','cookie'),('q','q_cookie'),('q','q_gate'),
           ('zones',['kingdom','hunt','kennel']),('q','q_oath'),('sides',ACTS[1][3]),('boss','boe'),('q','q_collar'),
           ('zones',['mire','keep']),('q','q_causeway'),('sides',ACTS[2][3]),('boss','finlay'),('q','q_keep'),
           ('zones',['waste','citadel']),('sides',ACTS[3][3]),('boss','grave_king'),('q','q_wasteland')]
    for t, v in seq:
        if t=='zones': xp += sum(zx(z) for z in v)
        elif t=='q': xp += qx(v)
        elif t=='sides': xp += sum(qx(s) for s in v if s in sides)
        else: out.append((v, level_of(xp), round(xp))); xp += BOSS[v]['xp']
    return out
if __name__ == '__main__':
    print('\nlevel when each boss fight starts (shipped data)')
    ALL = {s for a in ACTS for s in a[3]}; NORMAL = {'q_wolves','q_mara','q_patrol','q_hounds','q_hides','q_witches'}
    for label,k,s,rc in [('main k=0.5',0.5,set(),0),('main k=0.75',0.75,set(),0),('main k=1',1,set(),0),('normal',1,NORMAL,0),('completionist',1,ALL,0.5)]:
        print(f'{label:16s}', boss_levels(k,s,dict(seed['kinds']),None,rc))
