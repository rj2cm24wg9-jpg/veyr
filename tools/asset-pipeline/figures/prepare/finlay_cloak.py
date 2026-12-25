"""blender --background --python finlay_cloak.py -- <raw>/mint_fantasy-warrior-character.glb <raw>/prepared/finlay.glb : cuts the captain's flat cloak finer, lays folds into it and frays its hem"""
import bpy, bmesh, sys, numpy as np
a, out = sys.argv[-2:]
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=a)
o = max((o for o in bpy.data.objects if o.type == "MESH"), key=lambda o: len(o.data.vertices)); me = o.data; me.transform(o.matrix_world); o.parent = None; o.matrix_world.identity()
for x in [x for x in bpy.data.objects if x is not o]: bpy.data.objects.remove(x)
bpy.context.view_layer.objects.active = o
if me.has_custom_normals: bpy.ops.mesh.customdata_custom_splitnormals_clear()
bm = bmesh.new(); bm.from_mesh(me); low = min(v.co.z for v in bm.verts); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
def cape(p): z = p.z - low; return .135 < z < 1.32 and p.y > .165 + (1.2 - z) * .17
for _ in range(3):
    long = [e for e in bm.edges if all(cape(v.co) for v in e.verts) and e.calc_length() > .034]
    if long: bmesh.ops.subdivide_edges(bm, edges=long, cuts=1, use_grid_fill=False); bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 3])
V = [v for v in bm.verts if cape(v.co)]; X = np.array([v.co.x for v in V]); Z = np.array([v.co.z - low for v in V])
grid = np.linspace(-.54, .54, 55); H = np.array([Z[abs(X - g) < .02].min() if (abs(X - g) < .02).any() else 1.2 for g in grid])
smooth = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
half = np.interp(Z, [.4, .5, .8, 1.3], [.52, .52, .47, .42]); u = X / half; ramp = smooth(1.28, .55, Z)
fold = .030 * np.sin(2 * np.pi * 2.6 * u + .7 + .5 * Z) + .014 * np.sin(2 * np.pi * 5.3 * u + 2.1 - .8 * Z)
rng = np.random.default_rng(7); kn = np.linspace(-.56, .56, 34); J = rng.uniform(0, 1, 34) ** 1.6 * .075; J[[6, 13, 24]] = .11
d = Z - np.interp(X, grid, H); lift = np.interp(X, kn, J) * np.clip(1 - d / .24, 0, 1)
for v, f, r, l in zip(V, fold, ramp, lift): v.co.y -= f * r; v.co.z += l
bm.to_mesh(me); bm.free(); print("CLOAK", len(V), "corners")
bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", export_yup=True, export_animations=False)
