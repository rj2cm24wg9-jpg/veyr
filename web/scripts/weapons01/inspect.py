import bpy, sys, numpy as np
from mathutils import Vector
for f in sys.argv[sys.argv.index("--")+1:]:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    try:
        bpy.ops.import_scene.gltf(filepath=f)
    except Exception as e:
        print("IMPORT FAIL", f, e); continue
    print("==", f.split("/")[-1])
    for o in bpy.data.objects:
        print(" obj", o.name, o.type, "loc", tuple(round(v,3) for v in o.location), "rot", tuple(round(v,3) for v in o.rotation_euler), "scale", tuple(round(v,3) for v in o.scale))
        if o.type != "MESH": continue
        P = np.array([o.matrix_world @ v.co for v in o.data.vertices])
        print("  verts", len(P), "tris", sum(len(p.vertices)-2 for p in o.data.polygons), "min", P.min(0).round(3), "max", P.max(0).round(3))
        c = P.mean(0); w, v = np.linalg.eigh(np.cov((P-c).T)); ax = v[:,2]; ax = ax if ax[2]>0 else -ax
        print("  centroid", c.round(3), "long axis (blender Z-up)", ax.round(3), "tilt deg", round(float(np.degrees(np.arccos(abs(ax[2])))),1))
        t = (P-c)@ax
        for q in (0,5,25,50,75,95,100):
            lo = np.percentile(t,q)
            sl = P[np.abs(t-lo)<0.02*(t.max()-t.min())+1e-6]
            r = np.linalg.norm((sl-c)-np.outer((sl-c)@ax,ax),axis=1)
            print("   along %3d%%: t=%.3f radius max %.3f n=%d centre %s"%(q,lo,r.max() if len(r) else 0,len(sl), sl.mean(0).round(3) if len(sl) else None))
        print("  mats", [(m.name, [n.type+":"+(n.image.name+" %dx%d"%tuple(n.image.size) if n.type=="TEX_IMAGE" and n.image else "") for n in m.node_tree.nodes]) for m in o.data.materials])
