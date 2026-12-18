# STEVIE-01: rig the static Meshy mesh on the KayKit adventurer skeleton (CC0, adv_knight.glb) and bake its clips.
# Static source mesh: git show 3e18df3:web/public/models/shared_boss_stevie_a.glb > <dir>/boss_stevie_static.glb (the shipped file of that name is this script's rigged output).
# Usage: blender -b --python scripts/stevie-rig.py -- <dir with adv_knight.glb and boss_stevie_static.glb>/ <out base> "<clips,comma>" [armpit]; then node scripts/build-stevie.mjs --src <out base>.glb
import bpy, sys, math
from mathutils import Vector, Matrix, Quaternion
argv=sys.argv[sys.argv.index('--')+1:]
W,OUT=argv[0],argv[1]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=W+'adv_knight.glb')
src=[o for o in bpy.data.objects if o.type=='ARMATURE'][0]
acts={a.name:a for a in bpy.data.actions}
bpy.ops.object.select_all(action='DESELECT')
bpy.ops.import_scene.gltf(filepath=W+'boss_stevie_static.glb',merge_vertices=True)
st=[o for o in bpy.context.selected_objects if o.type=='MESH'][0]
bpy.context.view_layer.objects.active=st; st.select_set(True)
bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)

# --- separate the arms from the torso/thighs where the scan fused them, and cap the openings
import bmesh
bm=bmesh.new(); bm.from_mesh(st.data); bm.verts.ensure_lookup_table()
print('BOUNDARY before',sum(1 for e in bm.edges if e.is_boundary),'verts',len(bm.verts))
ARMPIT=float(argv[3]) if len(argv)>3 else 1.40
SPL=None
def is_arm(co): return co.z<ARMPIT and co.z>0.7 and abs(co.x)>(0.213 if co.z<0.98 else 0.195)
uvl=bm.loops.layers.uv.active
old=set(e for e in bm.edges if e.is_boundary)
dele=[f for f in bm.faces if max(v.co.z for v in f.verts)<ARMPIT and len({is_arm(v.co) for v in f.verts})==2]
print('BRIDGE faces',len(dele))
bmesh.ops.delete(bm,geom=dele,context='FACES')
before=set(bm.faces)
edges=[e for e in bm.edges if e.is_boundary and e not in old]
r=bmesh.ops.holes_fill(bm,edges=edges,sides=0)
for f in r['faces']:
    f.smooth=True
    for l in f.loops:
        for ol in l.vert.link_loops:
            if ol.face not in r['faces']: l[uvl].uv=ol[uvl].uv; break
bmesh.ops.triangulate(bm,faces=r['faces'])
# leftover open loops: fan to the centroid
left=[e for e in bm.edges if e.is_boundary and e not in old]
seen=set(); fans=0
for e0 in left:
    if e0 in seen: continue
    comp=[]; stack=[e0]
    while stack:
        e=stack.pop()
        if e in seen: continue
        seen.add(e); comp.append(e)
        for v in e.verts:
            for e2 in v.link_edges:
                if e2.is_boundary and e2 not in seen and e2 not in old: stack.append(e2)
    c=Vector((0,0,0)); vv={v for e in comp for v in e.verts}
    for v in vv: c+=v.co
    cv=bm.verts.new(c/len(vv)); uvc=None
    for e in comp:
        l=e.link_loops[0]; a,b2=e.verts
        # keep winding opposite to the neighbouring face across the edge
        va,vb=(l.link_loop_next.vert,l.vert)
        try: f=bm.faces.new((va,vb,cv))
        except ValueError: continue
        f.smooth=True; fans+=1
        for fl in f.loops:
            src_v=fl.vert if fl.vert is not cv else va
            for ol in src_v.link_loops:
                if ol.face is not f and ol.vert is not cv and len(ol.face.verts)==3 and cv not in ol.face.verts: fl[uvl].uv=ol[uvl].uv; break
print('FANS',fans)
newf=[f for f in bm.faces if f not in before]
for f in newf:
    uv=None
    for l in f.loops:
        for ol in l.vert.link_loops:
            if ol.face in before and ol.face.is_valid: uv=ol[uvl].uv.copy(); break
        if uv: break
    if uv:
        for l in f.loops: l[uvl].uv=uv
print('NEWFACES',len(newf))
# hand skin the scan left on the hips: repaint those faces with a jeans texel
import numpy as np
img=[n.image for n in st.data.materials[0].node_tree.nodes if n.type=='TEX_IMAGE' and n.image and n.image.colorspace_settings.name=='sRGB'][0]
print('IMG',img.name,img.size[:],img.channels,len(img.pixels)); px=np.empty(len(img.pixels),dtype=np.float32); img.pixels.foreach_get(px); px=px.reshape(img.size[1],img.size[0],img.channels)
def tex(uv): return px[int((uv.y%1)*(img.size[1]-1)),int((uv.x%1)*(img.size[0]-1))]
ref=min((f for f in bm.faces if f in before and f.is_valid),key=lambda f:(f.calc_center_median()-Vector((0.19,0.02,0.62))).length)
refuv=ref.loops[0][uvl].uv.copy(); print('JEANS',tex(refuv)[:3])
rep=0
for f in bm.faces:
    c=f.calc_center_median()
    if 0.74<c.z<1.0 and 0.15<abs(c.x) and not any(is_arm(v.co) for v in f.verts):
        u=sum((l[uvl].uv for l in f.loops),Vector((0,0)))/len(f.loops); cr,cg,cb=tex(u)[:3]
        if cr>cb*1.15 and cr>0.25:
            rep+=1
            for l in f.loops: l[uvl].uv=refuv
print('REPAINT',rep)
print('boundary after',sum(1 for e in bm.edges if e.is_boundary))
bm.to_mesh(st.data); bm.free()
vs=[v.co.copy() for v in st.data.vertices]
def cen(f):
    p=[v for v in vs if f(v)]; s=Vector((0,0,0))
    for v in p: s+=v
    return s/len(p)
def band(z,f=lambda v:True,h=0.03): return cen(lambda v: abs(v.z-z)<h and f(v))
L=lambda v: v.x>0.02
torso=lambda v: abs(v.x)<0.15
arm=lambda v: v.x>0.21
# landmarks (left side; right is mirrored)
ty=band(1.25,torso).y
hip=Vector((0.095,band(0.9,torso).y,0.93)); knee=band(0.5,L); ankle=band(0.1,L); ankle.y=band(0.14,L).y+0.03
knee.z=0.5; ankle.z=0.09
toe=Vector((ankle.x,ankle.y-0.13,0.03)); toeT=Vector((ankle.x,ankle.y-0.25,0.03))
sh=Vector((0.185,ty,1.47)); elb=band(1.2,arm); elb.z=1.21; wr=band(0.95,arm); wr.z=0.95
hd=band(0.88,arm); hd.z=0.89; ht=band(0.8,arm,0.02); ht.z=0.79
print('LM hip',hip,'knee',knee,'ankle',ankle,'sh',sh,'elb',elb,'wr',wr,'hand',hd,ht,'ty',ty)
def mir(v): return Vector((-v.x,v.y,v.z))
P={'root':(Vector((0,0,0)),Vector((0,0,0.3))),
 'hips':(Vector((0,hip.y,0.95)),Vector((0,hip.y,1.08))),'spine':(Vector((0,hip.y,1.08)),Vector((0,ty,1.3))),
 'chest':(Vector((0,ty,1.3)),Vector((0,ty,1.55))),'head':(Vector((0,ty+0.01,1.6)),Vector((0,ty+0.01,1.9))),
 'upperarm.l':(sh,elb),'lowerarm.l':(elb,wr),'wrist.l':(wr,hd),'hand.l':(hd,ht),
 'upperleg.l':(hip,knee),'lowerleg.l':(knee,ankle),'foot.l':(ankle,toe),'toes.l':(toe,toeT)}
for k in list(P):
    if k.endswith('.l'): P[k[:-2]+'.r']=(mir(P[k][0]),mir(P[k][1]))
KEEP=list(P)+['handslot.l','handslot.r']
# target armature = copy of the source rig, refitted
tgt=src.copy(); tgt.data=src.data.copy(); tgt.name='StevieRig'; tgt.animation_data_clear()
bpy.context.scene.collection.objects.link(tgt)
rest_src={b.name:b.matrix_local.copy() for b in src.data.bones}
bpy.ops.object.select_all(action='DESELECT'); bpy.context.view_layer.objects.active=tgt; tgt.select_set(True)
bpy.ops.object.mode_set(mode='EDIT')
eb=tgt.data.edit_bones
for b in list(eb):
    if b.name not in KEEP: eb.remove(b)
for b in eb: b.use_connect=False
new={}
for n,(h,t) in P.items():
    m=rest_src[n]; d0=(m.to_3x3()@Vector((0,1,0))).normalized(); d1=(t-h).normalized()
    q=d0.rotation_difference(d1)
    nm=Matrix.Translation(h)@(q.to_matrix()@m.to_3x3()).to_4x4()
    new[n]=(nm,(t-h).length)
for s in 'lr':  # weapon slots ride rigidly with the hand
    hm=rest_src['hand.'+s]; sm=rest_src['handslot.'+s]; new['handslot.'+s]=(new['hand.'+s][0]@hm.inverted()@sm, eb['handslot.'+s].length)
for n,(nm,l) in new.items():
    eb[n].matrix=nm; eb[n].length=l
bpy.ops.object.mode_set(mode='OBJECT')
for b in tgt.data.bones: b.use_deform = b.name in P and b.name!='root'
# bind
bpy.ops.object.select_all(action='DESELECT'); st.select_set(True); tgt.select_set(True); bpy.context.view_layer.objects.active=tgt
bpy.ops.object.parent_set(type='ARMATURE_AUTO')
print('GROUPS',len(st.vertex_groups), 'unweighted', sum(1 for v in st.data.vertices if not v.groups))

# --- clean the automatic weights by body part
ARM=lambda s:['upperarm.'+s,'lowerarm.'+s,'wrist.'+s,'hand.'+s]
LEG=lambda s:['upperleg.'+s,'lowerleg.'+s,'foot.'+s,'toes.'+s]
gi={g.index:g.name for g in st.vertex_groups}; gn={g.name:g for g in st.vertex_groups}
def segd(p,a,b):
    ab=b-a; t=max(0,min(1,(p-a).dot(ab)/ab.length_squared)); return (p-(a+ab*t)).length
def nearest(co,names): return min(names,key=lambda n:segd(co,*P[n]))
fixed=0
for v in st.data.vertices:
    co=v.co; w={gi[g.group]:g.weight for g in v.groups if g.weight>1e-4}
    side='l' if co.x>0 else 'r'; other='r' if side=='l' else 'l'
    if is_arm(co): allow=set(ARM(side))
    else:
        allow=set(P)-{'root'}-set(ARM(other))-set(LEG(other) if co.z<0.72 else [])
        if co.z<ARMPIT: allow-=set(ARM(side))
        if co.z<1.0: allow-={'chest','head'}
        if co.z>1.2: allow-=set(LEG('l'))|set(LEG('r'))
    nw={k:x for k,x in w.items() if k in allow}
    if not nw: nw={nearest(co,sorted(allow)):1.0}
    if nw.keys()!=w.keys(): fixed+=1
    t=sum(nw.values())
    for g in list(v.groups): st.vertex_groups[g.group].remove([v.index])
    for k,x in nw.items(): gn[k].add([v.index],x/t,'REPLACE')
print('WEIGHTS cleaned',fixed)
st.name='Stevie'
# bake clips: world rotations copied bone for bone; hips translation scaled by leg length
CLIPS=argv[2].split(',')
rest_t={b.name:b.matrix_local.copy() for b in tgt.data.bones}
order=[b.name for b in tgt.data.bones]  # parents first
par={b.name:(b.parent.name if b.parent else None) for b in tgt.data.bones}
kleg=(rest_t['hips'].translation.z)/(rest_src['hips'].translation.z)
src.animation_data_create(); tgt.animation_data_create()
sc=bpy.context.scene
for pb in tgt.pose.bones: pb.rotation_mode='QUATERNION'
for name in CLIPS:
    a=acts[name]; src.animation_data.action=a
    try: src.animation_data.action_slot=a.slots[0]
    except Exception: pass
    f0,f1=int(round(a.frame_range[0])),int(math.ceil(a.frame_range[1]))
    na=bpy.data.actions.new('S_'+name); tgt.animation_data.action=na
    prevq={}
    for f in range(f0,f1+1):
        sc.frame_set(f)
        pose={}
        for n in order:
            sm=src.pose.bones[n].matrix
            rot=sm.to_quaternion() if n!='root' else rest_t[n].to_quaternion()
            if n in ('handslot.l','handslot.r'):
                pose[n]=pose[par[n]]@rest_t[par[n]].inverted()@rest_t[n]
            else:
                p=par[n]
                if n=='hips':
                    d=sm.translation-rest_src[n].translation; pos=rest_t[n].translation+Vector((d.x*kleg,d.y*kleg,d.z*kleg))
                elif p: pos=(pose[p]@rest_t[p].inverted()@rest_t[n]).translation
                else: pos=rest_t[n].translation
                pose[n]=Matrix.LocRotScale(pos,rot,None)
            pm=pose[par[n]].inverted()@pose[n] if par[n] else pose[n]
            rm=rest_t[par[n]].inverted()@rest_t[n] if par[n] else rest_t[n]
            basis=rm.inverted()@pm
            pb=tgt.pose.bones[n]
            if n in ('handslot.l','handslot.r','root'): continue
            q=basis.to_quaternion()
            if n in prevq and prevq[n].dot(q)<0: q.negate()
            prevq[n]=q.copy(); pb.rotation_quaternion=q; pb.keyframe_insert('rotation_quaternion',frame=f)
            if n=='hips': pb.location=basis.translation; pb.keyframe_insert('location',frame=f)
    na.name=name+'_tmp'
# drop source rig + its meshes + its actions, rename baked
for o in list(bpy.data.objects):
    if o not in (tgt,st): bpy.data.objects.remove(o,do_unlink=True)
for a in list(bpy.data.actions):
    if not a.name.endswith('_tmp'): bpy.data.actions.remove(a)
for a in bpy.data.actions: a.name=a.name[:-4]
tgt.animation_data.action=None
for pb in tgt.pose.bones: pb.rotation_quaternion=(1,0,0,0); pb.location=(0,0,0)
bpy.ops.wm.save_as_mainfile(filepath=OUT+'.blend')
bpy.ops.export_scene.gltf(filepath=OUT+'.glb',export_format='GLB',export_animations=True,export_animation_mode='ACTIONS',export_force_sampling=False,export_optimize_animation_size=True,export_skins=True,export_yup=True,export_def_bones=False,export_normals=True,export_tangents=False)
print('DONE',[a.name for a in bpy.data.actions])
