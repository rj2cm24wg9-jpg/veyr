# pull the torn sleeve points of the maiden back on to the upper arm, then write a plain GLB
import bpy,sys,json
i,o=sys.argv[sys.argv.index("--")+1:][:2]
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=i)
b=[x for x in bpy.data.objects if x.type=="MESH"][0]
bpy.context.view_layer.objects.active=b; b.select_set(True); bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
n=0
# body is about 2.5 cm to its right (-x): centre it so mirrored joints fit
for v in b.data.vertices: v.co.x+=0.025
for v in b.data.vertices:
    x,y,z=v.co
    if 1.08<z<1.42 and abs(x)>0.27:
        s=1 if x>0 else -1; k=min(1,(abs(x)-0.27)/0.2)
        v.co.x=s*(0.255+0.02*k); v.co.z=max(z,1.2)-0.04*k; n+=1
print("PULLED",n)
bpy.ops.export_scene.gltf(filepath=o,export_format="GLB",use_selection=True,export_yup=True)
