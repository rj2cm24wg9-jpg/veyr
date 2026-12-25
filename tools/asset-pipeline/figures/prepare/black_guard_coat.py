"""The knight's own coat, painted black where it lies on the body: surcoat soot black with a worn grey hem, shield near-black, its cross old gold. The mesh is untouched.

python3 black_guard_coat.py <raw>/mint_medieval-knight-character.glb <raw>/prepared/black_guard_coat.glb      (needs numpy and Pillow)
"""
import json,struct,io,sys,numpy as np
from PIL import Image, ImageFilter
b=open(sys.argv[1],'rb').read(); n=struct.unpack('<I',b[12:16])[0]; j=json.loads(b[20:20+n]); B=b[28+n:]
def acc(i):
    a=j['accessors'][i]; v=j['bufferViews'][a['bufferView']]; t=np.dtype({5126:'f4',5125:'u4',5123:'u2'}[a['componentType']]); c={'VEC3':3,'VEC2':2,'SCALAR':1}[a['type']]
    return np.ndarray((a['count'],c),t,B,v.get('byteOffset',0)+a.get('byteOffset',0),(v.get('byteStride') or t.itemsize*c,t.itemsize)).copy()
p=j['meshes'][0]['primitives'][0]; P=acc(p['attributes']['POSITION']); uv=acc(p['attributes']['TEXCOORD_0']); I=acc(p['indices']).astype(int).reshape(-1,3); P[:,1]-=P[:,1].min()
im=j['images'][j['textures'][j['materials'][0]['pbrMetallicRoughness']['baseColorTexture']['index']]['source']]; bv=j['bufferViews'][im['bufferView']]; o=bv.get('byteOffset',0); tex=Image.open(io.BytesIO(B[o:o+bv['byteLength']])).convert('RGB'); S=tex.size[0]
W=np.full((S,S,3),np.nan,np.float32); gap=np.full((S,S),9.,np.float32)
for t in I:
    x=uv[t]*S-.5; d=(x[1,1]-x[2,1])*(x[0,0]-x[2,0])+(x[2,0]-x[1,0])*(x[0,1]-x[2,1])
    if abs(d)<1e-9: continue
    x0,y0=np.maximum(np.floor(x.min(0)).astype(int)-10,0); x1,y1=np.minimum(np.ceil(x.max(0)).astype(int)+11,S); X,Y=np.meshgrid(np.arange(x0,x1),np.arange(y0,y1))
    a=((x[1,1]-x[2,1])*(X-x[2,0])+(x[2,0]-x[1,0])*(Y-x[2,1]))/d; c=((x[2,1]-x[0,1])*(X-x[2,0])+(x[0,0]-x[2,0])*(Y-x[2,1]))/d; w=np.stack([a,c,1-a-c],-1); out=np.maximum(-w.min(-1),0)*np.sqrt(abs(d))
    q=np.clip(w,0,1); q/=q.sum(-1,keepdims=True); g=gap[y0:y1,x0:x1]; m=(out<10)&(out<g); g[m]=out[m]; W[y0:y1,x0:x1][m]=(q@P[t])[m]
c=np.asarray(tex).astype(np.float32)/255; soft=np.asarray(tex.filter(ImageFilter.GaussianBlur(5))).astype(np.float32)/255; x,z,f=W[...,0],W[...,1],W[...,2]; z=np.nan_to_num(z,nan=9); x=np.nan_to_num(x,nan=9); f=np.nan_to_num(f)
st=lambda a,b,v:(lambda t:t*t*(3-2*t))(np.clip((v-a)/(b-a),0,1)); lum=lambda c:c@np.array([.3,.59,.11],np.float32); sat=lambda c:(c.max(-1)-c.min(-1))/np.maximum(c.max(-1),1e-3)
rng=np.random.default_rng(3); field=[rng.random((40,40,40)).astype(np.float32) for _ in range(3)]
def grain(p,f,q):
    g=np.nan_to_num(p,nan=0.)*f%38; i=np.floor(g).astype(int); u=g-i; u=u*u*(3-2*u); r=0
    for a in (0,1):
        for b in (0,1):
            for c in (0,1): r=r+q[i[...,0]+a,i[...,1]+b,i[...,2]+c]*np.abs(1-a-u[...,0])*np.abs(1-b-u[...,1])*np.abs(1-c-u[...,2])
    return r
nz=grain(W,9,field[0])*.5+grain(W,23,field[1])*.3+grain(W,61,field[2])*.2
shield=(x>.36)&(z<1.43)&(z>.7)&~((x<.42)&(f<.02)&(z>1.05)&(x*.907+(-f)*-.42*-1<.0))
body=(np.abs(x-.025)<.31)&(z<1.63)&~shield|(z>8)
cloth=body*st(.42,.62,soft.max(-1))*(1-st(.22,.38,sat(soft)))
hem=(1-st(.36,.82,z+(nz-.5)*.34))*.8; to=np.array([.135,.13,.145])[None,None]*(1-hem[...,None])+np.array([.27,.245,.22])[None,None]*hem[...,None]
new=to*(.35+.75*lum(c)[...,None]); c=c*(1-cloth[...,None])+new*cloth[...,None]
blue=shield*st(.25,.4,sat(soft))*st(.25,.4,soft.max(-1)); cross=shield*st(.40,.52,lum(soft)/1)*(1-st(.25,.36,sat(soft)))*(z>.88)*(z<1.32)*(x>.42)
raw=np.asarray(tex).astype(np.float32)/255; l=lum(raw)[...,None]; c=c*(1-blue[...,None])+np.array([.11,.112,.13])*(.5+1.1*l)*blue[...,None]
c=c*(1-cross[...,None])+np.array([.50,.42,.27])*(.55+.45*l)*(.82+.36*nz[...,None])*cross[...,None]
buf=io.BytesIO(); Image.fromarray((np.clip(c,0,1)*255).astype(np.uint8)).save(buf,'PNG'); png=buf.getvalue(); B=B+b'\0'*(-len(B)%4); j['bufferViews'].append({'buffer':0,'byteOffset':len(B),'byteLength':len(png)}); B+=png+b'\0'*(-len(png)%4)
im['bufferView']=len(j['bufferViews'])-1; im['mimeType']='image/png'; j['buffers'][0]['byteLength']=len(B); js=json.dumps(j).encode(); js+=b' '*(-len(js)%4)
open(sys.argv[2],'wb').write(struct.pack('<4sII',b'glTF',2,28+len(js)+len(B))+struct.pack('<I4s',len(js),b'JSON')+js+struct.pack('<I4s',len(B),b'BIN\0')+B); print('cloth',cloth.mean(),'blue',blue.mean(),'cross',cross.mean())
