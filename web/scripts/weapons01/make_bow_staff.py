"""Models the hunting bow and the ash staff (own work, licence "project") and exports them as glTF.

Run:  ~/workspace/tools/blender/blender --background --python web/scripts/weapons01/make_bow_staff.py -- web/public/models

Contract shared with the other held weapons (weapons01.ts): standing along +Y in glTF (Blender +Z), the foot on
y = 0, metres, one grip point (bow 0.70 m up, staff 0.80 m up). The bow's belly bulges to +Z in glTF
(away from the archer) and its string is the flat side facing the archer. No textures: flat material colours.
"""
import bpy, bmesh, math, sys, os

out_dir = sys.argv[sys.argv.index("--") + 1] if "--" in sys.argv else "."
bpy.ops.wm.read_factory_settings(use_empty=True)

def mat(name, rgb, rough=0.7, metal=0.0, emit=None):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*rgb, 1)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    if emit:
        b.inputs["Emission Color"].default_value = (*emit, 1)
        b.inputs["Emission Strength"].default_value = 2.5
    return m

def tube(name, pts, radii, material, sides=8, cap=True):
    """A lofted tube along a polyline of (x, y, z) Blender points, radius per point."""
    bm = bmesh.new()
    rings = []
    for i, p in enumerate(pts):
        a = pts[min(i + 1, len(pts) - 1)]
        b = pts[max(i - 1, 0)]
        d = [a[k] - b[k] for k in range(3)]
        n = math.sqrt(sum(x * x for x in d)) or 1
        d = [x / n for x in d]
        # a frame perpendicular to d
        up = (1, 0, 0) if abs(d[0]) < 0.9 else (0, 1, 0)
        u = [d[1] * up[2] - d[2] * up[1], d[2] * up[0] - d[0] * up[2], d[0] * up[1] - d[1] * up[0]]
        un = math.sqrt(sum(x * x for x in u)); u = [x / un for x in u]
        v = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]]
        ring = []
        for s in range(sides):
            t = 2 * math.pi * s / sides
            ring.append(bm.verts.new(tuple(p[k] + radii[i] * (math.cos(t) * u[k] + math.sin(t) * v[k]) for k in range(3))))
        rings.append(ring)
    for i in range(len(rings) - 1):
        for s in range(sides):
            bm.faces.new((rings[i][s], rings[i][(s + 1) % sides], rings[i + 1][(s + 1) % sides], rings[i + 1][s]))
    if cap:
        bm.faces.new(rings[0][::-1])
        bm.faces.new(rings[-1])
    bm.normal_update()
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    ob.data.materials.append(material)
    bpy.context.scene.collection.objects.link(ob)
    return ob

def finish(parts, name, path):
    bpy.ops.object.select_all(action="DESELECT")
    for p in parts:
        p.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    ob = bpy.context.active_object
    ob.name = name
    bpy.ops.object.shade_smooth()
    # triangle count and foot on the floor
    me = ob.data
    tris = sum(len(p.vertices) - 2 for p in me.polygons)
    zmin = min(v.co.z for v in me.vertices)
    for v in me.vertices:
        v.co.z -= zmin
    print(f"MODEL {name}: {tris} tris, height {max(v.co.z for v in me.vertices):.3f} m")
    bpy.ops.export_scene.gltf(filepath=os.path.join(out_dir, name + ".glb"), export_format="GLB", use_selection=True, export_apply=True)
    bpy.ops.object.delete()

wood = mat("bow_wood", (0.42, 0.26, 0.12), 0.65)
leather = mat("grip_leather", (0.18, 0.1, 0.06), 0.85)
string = mat("bowstring", (0.86, 0.82, 0.7), 0.9)
# ---- bow: 1.40 m, grip at 0.70 m, limbs sweep back towards the archer (Blender -Y is glTF +Z)
H, G, BULGE = 1.40, 0.70, 0.17
def arc(z):  # belly offset in Blender -Y
    u = (z - G) / G
    return -BULGE * (1 - u * u) ** 1.2
zs = [i * H / 14 for i in range(15)]
limb = [(0, arc(z), z) for z in zs]
rad = [0.010 + 0.016 * (1 - abs((z - G) / G)) for z in zs]
bow = tube("bow_limbs", limb, rad, wood, sides=6)
grip = tube("bow_grip", [(0, arc(z), z) for z in (G - 0.085, G - 0.04, G, G + 0.04, G + 0.085)], [0.0225] * 5, leather, sides=8)
tip = limb[0][1]
st = tube("bowstring", [(0, 0.0, 0.0), (0, 0.0, G), (0, 0.0, H)], [0.0035] * 3, string, sides=4, cap=False)
finish([bow, grip, st], "shared_weapon_bow_hunting", out_dir)

# ---- staff: 1.70 m, grip at 0.80 m, a crook at the top holding an ember stone
ash = mat("staff_ash", (0.5, 0.38, 0.24), 0.7)
iron = mat("staff_iron", (0.22, 0.22, 0.25), 0.45, 0.8)
ember = mat("ember_stone", (0.9, 0.35, 0.08), 0.35, 0.0, emit=(1.0, 0.4, 0.08))
shaft = tube("staff_shaft", [(0, 0, 0), (0, 0, 0.5), (0, 0, 1.1), (0, 0, 1.5)], [0.016, 0.019, 0.02, 0.024], ash, sides=8)
# crook: the shaft splits into a ring of three claws round the stone
claws = []
for k in range(3):
    a = 2 * math.pi * k / 3
    pts = []
    for i in range(5):
        f = i / 4
        r = 0.02 + 0.055 * math.sin(f * math.pi * 0.9)
        pts.append((r * math.cos(a), r * math.sin(a), 1.5 + 0.2 * f))
    claws.append(tube(f"claw{k}", pts, [0.012, 0.011, 0.009, 0.008, 0.006], ash, sides=5))
orb = bpy.data.meshes.new("orb")
bm = bmesh.new()
bmesh.ops.create_icosphere(bm, subdivisions=2, radius=0.042)
for v in bm.verts:
    v.co.z += 1.62
bm.to_mesh(orb); bm.free()
orbob = bpy.data.objects.new("orb", orb)
orbob.data.materials.append(ember)
bpy.context.scene.collection.objects.link(orbob)
ferrule = tube("ferrule", [(0, 0, 0), (0, 0, 0.07)], [0.021, 0.021], iron, sides=8)
band = tube("band", [(0, 0, 1.46), (0, 0, 1.52)], [0.03, 0.03], iron, sides=8)
finish([shaft, *claws, orbob, ferrule, band], "shared_weapon_staff_ash", out_dir)
