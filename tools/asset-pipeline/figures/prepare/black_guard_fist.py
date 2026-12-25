"""blender --background --python black_guard_fist.py -- <raw>/prepared/black_guard_coat.glb <raw>/prepared/black_guard.glb : takes the sculpted sword out of the right hand and closes the mitten into a fist"""
import bpy,bmesh,sys,json,struct,numpy as np
SRC,OUT=sys.argv[-2:]
b_=open(SRC,'rb').read(); CR=json.loads(b_[20:20+struct.unpack('<I',b_[12:16])[0]])['asset'].get('copyright','')
from mathutils import Vector
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=SRC)
o=[x for x in bpy.data.objects if x.type=='MESH'][0]; bpy.context.view_layer.objects.active=o
M=o.matrix_world.copy(); bm=bmesh.new(); bm.from_mesh(o.data); bm.transform(M); z=min(v.co.z for v in bm.verts); off=Vector((-.025,-.07,-z)); bmesh.ops.translate(bm,verts=bm.verts,vec=off)
bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=1e-5)
a,b=np.array([-.59,-.39,.22]),np.array([-.18,.227,1.161]); ax=(b-a)/np.linalg.norm(b-a); L=np.linalg.norm(b-a)
C=np.array([f.calc_center_median()[:] for f in bm.faces]); t=(C-a)@ax/L; d=np.linalg.norm(C-a-np.outer(t*L,ax),axis=1)
k=(t>-.05)&(t<.55)&(d<.1)&(C[:,0]<-.3); m=C[k].mean(0); u,s,vh=np.linalg.svd(C[k]-m); ax=vh[0]*np.sign(vh[0]@ax); n=vh[2]; w=vh[1]; print('blade',k.sum(),'mid',m.round(3),'axis',ax.round(3),'normal',n.round(3),'width',w.round(3),'spread',(s/np.sqrt(k.sum())).round(3))
h=(C-m)@n; q=(C-m)@w; T=(C-m)@ax


D=np.array([0,-.42,-.9075]); D/=np.linalg.norm(D); G=np.array([0,-.9075,.42]); G/=np.linalg.norm(G); X=np.array([1.,0,0]); K=np.array([-.31,-.03,.965]); P0=K+D*.02
blade=(T<.42)&(abs(h)<.03)&(abs(q)<.07)&(C[:,0]<-.29)
grip=(T>=.42)&(T<.86)&(h>-.02)&(h<.024)&(q>-.1)&(q<.14)&(C[:,0]<-.12)&((C-K)@D>-.09)&((C[:,1]>.03)|((C-K)@D>-.01))
hand=((C-K)@D>-.004)&(C[:,0]<-.24)&(C[:,2]>.78)&(C[:,1]>-.16)&(C[:,1]<.12)
gone=blade|grip|hand
bm.faces.ensure_lookup_table(); F=list(bm.faces); uv=bm.loops.layers.uv.active
back=[f for f,c in zip(F,C) if c[0]<-.33 and abs((c-K)@D+.03)<.02 and -.08<c[1]<.03]; ref=np.mean([l[uv].uv[:] for l in sorted(back,key=lambda f:abs(f.calc_center_median().y+.02))[0].loops],axis=0); print('ref',ref,len(back))
bmesh.ops.delete(bm,geom=[F[i] for i in np.flatnonzero(gone)],context='FACES')
seen=set(); parts=[]
for f in bm.faces:
    if f in seen: continue
    st=[f]; seen.add(f); p=[]
    while st:
        g=st.pop(); p.append(g)
        for e in g.edges:
            for x in e.link_faces:
                if x not in seen: seen.add(x); st.append(x)
    parts.append(p)
parts.sort(key=len); print('PARTS',[(len(p),[round(x,2) for x in p[0].calc_center_median()]) for p in parts])
for p in parts[:-1]: bmesh.ops.delete(bm,geom=p,context='FACES')
bmesh.ops.delete(bm,geom=[v for v in bm.verts if not v.link_faces],context='VERTS')
made=bmesh.ops.holes_fill(bm,edges=[e for e in bm.edges if e.is_boundary],sides=0)['faces']; print('FILLED',[(len(f.verts),[round(x,2) for x in f.calc_center_median()]) for f in made])
made=bmesh.ops.triangulate(bm,faces=made)['faces']
for f in made:
    for l in f.loops: l[uv].uv=ref
def skinfaces(fs,sc=.16):
    for f in fs:
        for l in f.loops: d_=np.array(l.vert.co)-P0; l[uv].uv=(ref[0]+np.clip(d_@G*sc,-.008,.008),ref[1]+np.clip((d_@D+d_[0])*sc,-.008,.008))
def tube(pts,rad,ns=8):
    pts=np.array(pts); R=[]
    for i,p in enumerate(pts):
        t_=pts[min(i+1,len(pts)-1)]-pts[max(i-1,0)]; t_/=np.linalg.norm(t_); a_=G-(G@t_)*t_
        if np.linalg.norm(a_)<.3: a_=X-(X@t_)*t_
        a_/=np.linalg.norm(a_); b_=np.cross(t_,a_); rr=rad[i]
        R.append([bm.verts.new(Vector(p+rr*(np.cos(u_)*a_+np.sin(u_)*b_))) for u_ in np.arange(ns)*2*np.pi/ns])
    fs=[]
    for A_,B_ in zip(R,R[1:]):
        for i in range(ns): fs.append(bm.faces.new((A_[i],A_[(i+1)%ns],B_[(i+1)%ns],B_[i])))
    fs.append(bm.faces.new(R[0][::-1])); fs.append(bm.faces.new(R[-1])); fs=bmesh.ops.triangulate(bm,faces=fs)['faces']; skinfaces(fs)
for i in range(4):
    g=.036-.0235*i; k=(.96,1,.97,.88)[i]; pts=[]
    for th in np.radians(np.linspace(-38,212,11)):
        c_,s_=np.cos(th),np.sin(th); ro=.0315*k/(abs(c_)**3.2+abs(s_)**3.2)**(1/3.2); pts.append(P0+g*G-X*ro*c_+D*ro*s_)
    rad=[.0135*k]*9+[.0125*k,.008*k]; tube(pts,rad)
tube([P0+.02*G-.052*D+.012*X,P0+.036*G-.032*D+.036*X,P0+.04*G-.006*D+.05*X,P0+.032*G+.02*D+.05*X,P0+.02*G+.041*D+.034*X,P0+.012*G+.05*D+.014*X],[.018,.0175,.0155,.014,.013,.008])
o2=bmesh.ops.create_icosphere(bm,subdivisions=2,radius=1)['verts']; 
for v in o2: c=v.co.copy(); v.co=Vector(P0-.036*D-.004*X+c.x*.043*X+c.y*.05*G+c.z*.026*D)
skinfaces({f for v in o2 for f in v.link_faces}); print('fist',P0.round(3),'G',G.round(3))
print('open',sum(e.is_boundary for e in bm.edges))
bmesh.ops.translate(bm,verts=bm.verts,vec=-off); bmesh.ops.recalc_face_normals(bm,faces=bm.faces)
for f in bm.faces: f.smooth=True
me=bpy.data.meshes.new('body'); bm.to_mesh(me); me.materials.append(o.data.materials[0]); ob=bpy.data.objects.new('body',me); bpy.context.scene.collection.objects.link(ob); bpy.data.objects.remove(o)
bpy.ops.export_scene.gltf(filepath=OUT,export_format='GLB',export_image_format='AUTO',export_copyright=CR); print('WROTE',len(me.polygons))
