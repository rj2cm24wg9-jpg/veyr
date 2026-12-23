# Blender step of bake.mjs: one closed low-poly skin around a dense, layered animal mesh.
#   blender --background --python reduce.py -- in.json out.json voxel_m triangles
import bpy, json, sys
src, dst, voxel, tris = sys.argv[sys.argv.index("--") + 1:]
bpy.ops.wm.read_factory_settings(use_empty=True)
d = json.load(open(src))
P, I = d["pos"], d["index"]
me = bpy.data.meshes.new("a")
me.from_pydata([P[i:i + 3] for i in range(0, len(P), 3)], [], [I[i:i + 3] for i in range(0, len(I), 3)])
ob = bpy.data.objects.new("a", me)
bpy.context.collection.objects.link(ob)
bpy.context.view_layer.objects.active = ob
ob.select_set(True)
# feather cards are open sheets: a little thickness lets the remesher keep them
s = ob.modifiers.new("thick", "SOLIDIFY"); s.thickness = float(voxel) * 1.4; s.offset = 0
r = ob.modifiers.new("skin", "REMESH"); r.mode = "VOXEL"; r.voxel_size = float(voxel); r.adaptivity = 0
for m in ("thick", "skin"): bpy.ops.object.modifier_apply(modifier=m)
# drop anything the remesher left loose inside the body
bpy.ops.object.mode_set(mode="EDIT"); bpy.ops.mesh.separate(type="LOOSE"); bpy.ops.object.mode_set(mode="OBJECT")
parts = sorted((o for o in bpy.data.objects if o.type == "MESH"), key=lambda o: -len(o.data.vertices))
ob = parts[0]
for o in parts[1:]: bpy.data.objects.remove(o)
bpy.context.view_layer.objects.active = ob
ob.data.calc_loop_triangles()
k = ob.modifiers.new("dec", "DECIMATE"); k.ratio = min(1, float(tris) / len(ob.data.loop_triangles)); k.use_collapse_triangulate = True
bpy.ops.object.modifier_apply(modifier="dec")
me = ob.data; me.calc_loop_triangles()
json.dump({"pos": [c for v in me.vertices for c in v.co], "index": [v for t in me.loop_triangles for v in t.vertices]}, open(dst, "w"))
print(json.dumps({"parts": len(parts), "vertices": len(me.vertices), "triangles": len(me.loop_triangles)}))
