# The buildings' scanned surfaces (web/src/game/look/fabric.ts), step 1 of 2: Poly Haven scans (CC0) to a colour graded to
# the game's painted palette, and a relief (normal in RGB, roughness multiplier in A), as png.
#   python -I building-scans.py SCANS OUT      SCANS/<poly haven id>/{diff,nor_gl,rough}.jpg at 1K; OUT for building-scans.mjs
import numpy as np, sys, os
from PIL import Image, ImageFilter
SRC,OUT=sys.argv[1:3]
def lin(a): return np.where(a<=.04045,a/12.92,((a+.055)/1.055)**2.4)
def srgb(a): a=np.clip(a,0,1); return np.where(a<=.0031308,a*12.92,1.055*a**(1/2.4)-.055)
def blur(a,r):  # wrapped box blur x3
    for _ in range(3):
        for ax in (0,1):
            c=np.cumsum(np.concatenate([np.take(a,range(-r-1,0),ax),a,np.take(a,range(0,r),ax)],ax),ax)
            n=a.shape[ax]; a=(np.take(c,range(2*r+1,2*r+1+n),ax)-np.take(c,range(0,n),ax))/(2*r+1)
    return a
def kuwahara(a,r):  # painterly: each pixel takes the calmest of four quadrants
    l=a.mean(-1,keepdims=True); m=[];v=[]
    def box(x): 
        o=np.zeros_like(x)
        for dy in range(r+1):
            for dx in range(r+1): o+=np.roll(x,(dy,dx),(0,1))
        return o/(r+1)**2
    ma=box(a); ml=box(l); va=box(l*l)-ml*ml
    for sy in (0,-r):
        for sx in (0,-r): m.append(np.roll(ma,(sy,sx),(0,1))); v.append(np.roll(va,(sy,sx),(0,1)))
    k=np.argmin(np.stack(v),0); return np.take_along_axis(np.stack(m),k[None],0)[0]
# id: name, target mean sRGB, contrast, chroma kept, paint amount, flatten large tone (radius share), rough centre
SPEC={
 'medieval_blocks_05':('masonry',(188,177,156),.8,.55,.5,.7),
 'medieval_blocks_03':('ashlar',(146,143,134),.95,.5,.5,.5),
 'thatch_roof_angled':('thatch',(150,124,80),.85,.25,.3,.6),
 'roof_slates_02':('shingle',(104,94,82),.8,.5,.35,.6),
 'brown_planks_03':('boards',(122,96,68),.85,.3,.35,.5),
 'rough_wood':('timber',(188,184,178),.75,.5,.35,.75),
 'plastered_stone_wall':('plaster',(214,203,183),.42,.3,.35,.5),
 'monastery_stone_floor':('flags',(140,130,114),.9,.5,.4,.5),
}
for id,(name,mean,con,chroma,paint,flat) in SPEC.items():
    d=SRC+'/'+id+'/'
    a=lin(np.asarray(Image.open(d+'diff.jpg').convert('RGB'),float)/255)
    l=a@np.array([.2126,.7152,.0722]); L=np.log(l+.003)
    big=blur(L,a.shape[0]//10); L=L-big*flat; L=L-L.mean()
    c=a/(l[...,None]+1e-4); cm=c.reshape(-1,3).mean(0); c=1+(c/cm-1)*chroma
    t=lin(np.array(mean)/255.)
    o=np.exp(L*con)[...,None]*c
    o=o/o.reshape(-1,3).mean(0)*t
    o=o*(1-paint)+kuwahara(o,3)*paint
    os.makedirs(OUT,exist_ok=True)
    Image.fromarray((srgb(o)*255+.5).astype('uint8')).save(OUT+f'/{name}_color.png')
    n=np.asarray(Image.open(d+'nor_gl.jpg').convert('RGB')); r=np.asarray(Image.open(d+'rough.jpg').convert('L'),float)/255
    r=np.clip(.84+(r-r.mean())*1.1,.5,1)
    Image.fromarray(np.dstack([n,(r*255).astype('uint8')])).save(OUT+f'/{name}_relief.png')
    print(name,o.reshape(-1,3).mean(0),'rough mean',r.mean())
