import os
import json
exec(open(os.path.join(os.path.dirname(__file__),'campaign.py')).read().split("if __name__ == '__main__':")[0])
exec(open(os.path.join(os.path.dirname(__file__),'campaign.py')).read().split("if __name__ == '__main__':")[1].split('def boss_levels')[0].replace('\n    ','\n')[:0])
def boss_levels(*a,**k): pass
src=open(os.path.join(os.path.dirname(__file__),'campaign.py')).read()
exec(src[src.index('def boss_levels'):src.rindex("if __name__ == '__main__':")])
mob=dict(seed['kinds'])
ALL={s for a in ACTS for s in a[3]}; NORMAL={'q_wolves','q_mara','q_patrol','q_hounds','q_hides','q_witches'}
profiles=[('A. Main quests only, 50% of foes',0.5,set(),0),('B. Main quests only, 75% of foes ("typical")',0.75,set(),0),('C. Main quests only, every foe once',1,set(),0),
 ('D. Normal: every foe once + 6 side quests',1,NORMAL,0),('E. Completionist: all side quests + half the respawns again',1,ALL,0.5)]
def mid_levels(k,sides,rc):
    # XP after each act's first zone and first main quest = "middle" of the act
    xp=0; out=[]
    for act,zones,mains,side_all,bosses in ACTS:
        z0=zones[0]
        g=sum((k+(rc if s['respawns']=='true' else 0))*mob.get(s['kind'],0) for s in SP if s['zone']==z0)
        m=xp+g+Q[mains[0]]['rewards']['xp']
        out.append(level_of(m))
        # advance to act end
        for z in zones: xp+=sum((k+(rc if s['respawns']=='true' else 0))*mob.get(s['kind'],0) for s in SP if s['zone']==z)
        for q in mains+[s for s in side_all if s in sides]:
            xp+=Q[q]['rewards']['xp']
            for st in Q[q]['steps']:
                if st['k']=='kill':
                    have=sum(1 for s in SP if s['kind']==st['kind'])*k; xp+=max(0,st['n']-have)*mob.get(st['kind'],0)
        for b in bosses: xp+=BOSS[b]['xp']
    return out
print('| Profile | Act I start / mid / end | Act II | Act III | Act IV | XP at campaign end | Crowns (quests, bosses, foe loot) by act end |')
print('| --- | --- | --- | --- | --- | ---: | --- |')
for lab,k,s,rc in profiles:
    rows=run(k,s,mob,{},lab,rc); mids=mid_levels(k,s,rc)
    cells=[f'L{r[3]} / L{m} / L{r[4]}' for r,m in zip(rows,mids)]
    print(f'| {lab} | '+' | '.join(cells)+f' | {rows[-1][2]:,} | '+' / '.join(f'{r[5]:,}' for r in rows)+' |')
print()
print('| Profile | q_collar (L5 = 800) | q_causeway (L8 = 2,310) | q_keep (L11 = 4,900) | q_wasteland (L15 = 10,500) |')
print('| --- | --- | --- | --- | --- |')
for lab,k,s,rc in profiles:
    g=gate_report(k,s,mob,{},rc)
    print(f'| {lab.split(":")[0].split(",")[0]} | '+' | '.join(f'{h:,} ({m:+,})' for q,l,need,h,m,lv in g)+' |')
print()
print('| Profile | Cookie | Boe | Finlay | Grave King |'); print('| --- | --- | --- | --- | --- |')
for lab,k,s,rc in profiles:
    b=boss_levels(k,s,mob,None,rc); print(f'| {lab.split(":")[0].split(",")[0]} | '+' | '.join(f'L{l} ({x:,} XP)' for _,l,x in b)+' |')
# EC-07 comparison
ec=dict(mob); ec.update({'skeleton':58,'zombie':64,'ghost':77,'necromancer':120,'undead_knight':112})
print()
for lab,k,s,rc in profiles:
    a=run(k,s,mob,{},lab,rc)[-1]; b=run(k,s,ec,{'q_wasteland':3200},lab,rc)[-1]
    ga=gate_report(k,s,mob,{},rc)[-1]; gb=gate_report(k,s,ec,{'q_wasteland':3200},rc)[-1]
    print(lab.split(':')[0][:2], 'end L',a[4],'->',b[4],'xp',a[2],'->',b[2],'| wasteland gate',ga[4],'->',gb[4])
