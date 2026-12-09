import re, json, os, sys
ROOT=os.environ.get('VEYR_ROOT','.')
OUT=os.environ.get('VEYR_SIM_OUT','/tmp/veyr-sim')
os.makedirs(OUT,exist_ok=True)
SEED=ROOT+'/web/server/seed.sql'
s=open(SEED).read()
def block(name):
    i=s.index('insert into '+name+' ')
    j=s.index(';\n',i)
    body=s[s.index('values',i)+6:j]
    return body
def tuples(body):
    out=[]
    for m in re.finditer(r"\(((?:[^()']|'(?:[^']|'')*')*)\)",body):
        row=[]
        for mm in re.finditer(r"'((?:[^']|'')*)'|(-?\d+(?:\.\d+)?)|\b(true|false|null)\b",m.group(1)):
            if mm.group(1) is not None: row.append(mm.group(1))
            elif mm.group(2) is not None: row.append(float(mm.group(2)))
            else: row.append(mm.group(3))
        out.append(row)
    return out
spawns=[dict(key=t[0],kind=t[1],dungeon=t[2],respawns=t[3],zone=t[4]) for t in tuples(block("vm_mob_spawns")) if len(t)>=5]
kinds={t[0]:int(t[1]) for t in tuples(block('vm_mob_kinds')) if len(t)>=2}
loot=[t for t in tuples(block('vm_loot')) if len(t)>=4]
json.dump(dict(spawns=spawns,kinds=kinds,loot=loot),open(OUT+'/seed.json','w'))
from collections import Counter
c=Counter((x['zone'],x['kind']) for x in spawns)
for (z,k),n in sorted(c.items()): print(z,k,n,kinds.get(k))
print(len(spawns)); print([l for l in loot if l[1]=='coin_crown'][:40])
