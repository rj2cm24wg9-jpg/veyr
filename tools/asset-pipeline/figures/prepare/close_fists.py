"""Closes the open hands of a suit by its own finger weights, sews its loose plates to the skin beneath, and prints its joints (Blender axes, sole at 0).

python3 close_fists.py <unpacked suit.glb> <raw>/prepared/keep_knight_a.glb 60,75,45 0.9317      (shared_armour_bk_a; keep_knight_b is shared_armour_steel_a at 0.9311)
"""
import json,struct,sys,numpy as np
f,out,deg=sys.argv[1],sys.argv[2],[float(x) for x in sys.argv[3].split(',')]
b=open(f,'rb').read(); n=struct.unpack('<I',b[12:16])[0]; j=json.loads(b[20:20+n]); B=bytearray(b[28+n:])
T={5126:'f4',5125:'u4',5123:'u2',5121:'u1',5122:'i2',5120:'i1'}; K={'VEC3':3,'VEC2':2,'SCALAR':1,'VEC4':4}
def view(i):
    a=j['accessors'][i]; v=j['bufferViews'][a['bufferView']]; t=np.dtype(T[a['componentType']]); c=K[a['type']]; o=v.get('byteOffset',0)+a.get('byteOffset',0); st=v.get('byteStride') or t.itemsize*c
    return np.ndarray((a['count'],c),t,B,o,(st,t.itemsize)),a
nd=next(x for x in j['nodes'] if 'mesh' in x); names=nd['extras']['bones']; sc=np.array(nd.get('scale',[1,1,1]))*1.0; tr=np.array(nd.get('translation',[0,0,0]))
p=j['meshes'][0]['primitives'][0]['attributes']; pv,pa=view(p['POSITION']); J=view(p['JOINTS_0'])[0].astype(int); w,wa=view(p['WEIGHTS_0']); w=w.astype(float); w/=w.sum(1,keepdims=True)
X=pv.astype(float)*sc+tr; print('node',sc,tr,'range',X.min(0),X.max(0),pa['componentType'])
P=np.stack([X[:,0],-X[:,2],X[:,1]],1); low=P[:,2].min(); P[:,2]-=low
W=np.zeros((len(P),len(names))); np.add.at(W,(np.repeat(np.arange(len(P)),4),J.ravel()),w.ravel()); ix={q.split(':')[1]:i for i,q in enumerate(names)}
def joint(a,b):
    k=W[:,ix[a]]*W[:,ix[b]]; return (P*k[:,None]).sum(0)/k.sum() if k.sum()>1e-6 else None
for a,b in (('Neck','Head'),('Spine2','Neck'),('LeftShoulder','LeftArm'),('LeftArm','LeftForeArm'),('LeftForeArm','LeftHand'),('Hips','LeftUpLeg'),('LeftUpLeg','LeftLeg'),('LeftLeg','LeftFoot'),('LeftFoot','LeftToeBase')): q=joint(a,b); print('J',a,b,None if q is None else q.round(3))
unit=lambda v:v/np.linalg.norm(v)
def rot(ax,t):
    x,y,z=ax; Kx=np.array([[0,-z,y],[z,0,-x],[-y,x,0]]); return np.eye(3)+np.sin(t)*Kx+(1-np.cos(t))*Kx@Kx
Q=P.copy(); I=view(j['meshes'][0]['primitives'][0]['indices'])[0].ravel().astype(int).reshape(-1,3)
_,weld=np.unique(np.round(P,4),axis=0,return_inverse=True); weld=weld.ravel(); part=np.arange(weld.max()+1); e=weld[np.concatenate([I[:,:2],I[:,1:]])]
while True:
    q=part.copy(); lo=np.minimum(part[e[:,0]],part[e[:,1]]); np.minimum.at(q,e[:,0],lo); np.minimum.at(q,e[:,1],lo); q=q[q]
    if (q==part).all(): break
    part=q
part=part[weld]; glove=lambda s: np.bincount(part,weights=W[:,ix[s+'HandMiddle3']]).argmax()
for s,sx in (('Left',1),('Right',-1)):
    F={g:[joint(s+'Hand',f'{s}Hand{g}1'),joint(f'{s}Hand{g}1',f'{s}Hand{g}2'),joint(f'{s}Hand{g}2',f'{s}Hand{g}3')] for g in ('Index','Middle','Ring','Pinky','Thumb')}
    for g in F:
        for i in range(3):
            if F[g][i] is None: k=W[:,ix[f'{s}Hand{g}{i+1}']]; print('no joint',s,g,i,k.sum())
    wrist=joint(s+'ForeArm',s+'Hand'); 
    if wrist is None: k=W[:,ix[s+'Hand']]>.9; wrist=P[k].mean(0); print('wrist guess',s,wrist)
    across=unit(F['Index'][0]-F['Pinky'][0]); along=unit(F['Middle'][1]-F['Middle'][0]); palm=unit(np.cross(across,along)); palm*=np.sign(palm@np.array([-sx,0,-.3])); axis=unit(np.cross(along,palm)) # turning about it carries `along` into `palm`
    M={}
    for g,js in F.items():
        R,t=np.eye(3),np.zeros(3)
        for i in range(3):
            if g=='Thumb': ax=-axis; th=(15,40,45)[i]
            else: ax=axis; th=deg[i]
            r=rot(ax,np.radians(th)); c=js[i]; R2=R@r; t=R@(c-r@c)+t; R=R2; M[f'{s}Hand{g}{i+1}']=(R,t)
    D=np.zeros_like(P); m=np.zeros(len(P))
    for bn,(R,t) in M.items(): k=W[:,ix[bn]]; D+=k[:,None]*(P@R.T+t-P); m+=k
    D[part!=glove(s)]=0; Q+=D
    tips=[Q[W[:,ix[f'{s}Hand{g}3']]>.8].mean(0) for g in ('Index','Middle','Ring','Pinky')]; kn=[F[g][0] for g in ('Index','Middle','Ring','Pinky')]
    mid=np.mean(tips+kn+[Q[W[:,ix[f'{s}Hand{g}2']]>.8].mean(0) for g in ('Index','Middle','Ring','Pinky')],0); print('F',s,'wrist',wrist.round(3),'fist',mid.round(3),'across',across.round(3),'along',along.round(3),'palm',palm.round(3))
# loose plates are sewn to the skin beneath (their nearest points set on it), so that the rig carries them with the limb
big=np.bincount(part).argmax()
for c in np.unique(part):
    m=np.flatnonzero(part==c)
    if len(m)>150: continue
    host=np.flatnonzero(np.isin(part,[k for k in np.unique(part) if (part==k).sum()>150])); d=np.linalg.norm(Q[m][:,None]-Q[host][None],axis=2); o=np.argsort(d.min(1)); done=set()
    for i in o:
        if weld[m[i]] in done: continue
        done.add(weld[m[i]]); Q[weld==weld[m[i]]]=Q[host[d[i].argmin()]]
        if len(done)==4: break
    print('sewn',len(m),'gap',np.sort(d.min(1))[:8].round(3)[-1])
SCALE=float(sys.argv[4]) if len(sys.argv)>4 else 1; Q*=SCALE; Y=(np.stack([Q[:,0],Q[:,2],-Q[:,1]],1)-tr)/sc
pv[:]=np.round(Y) if pv.dtype.kind in 'iu' else Y; pa['min'],pa['max']=[float(v) for v in pv.min(0)],[float(v) for v in pv.max(0)]
js=json.dumps(j).encode(); js+=b' '*(-len(js)%4); open(out,'wb').write(struct.pack('<4sII',b'glTF',2,28+len(js)+len(B))+struct.pack('<I4s',len(js),b'JSON')+js+struct.pack('<I4s',len(B),b'BIN\0')+bytes(B))
