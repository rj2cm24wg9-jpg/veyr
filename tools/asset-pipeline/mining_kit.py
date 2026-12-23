"""Mining kit, modelled from scratch: an ore lump cluster, a loose spoil chunk and a miner's lamp.

    blender --background --python tools/asset-pipeline/mining_kit.py -- <out-dir>

No textures: the lump and the chunk are tinted per instance by the game, the lamp carries plain materials.
"""
import math, random, sys
from pathlib import Path
import bpy, bmesh
from mathutils import Vector, noise

OUT = Path(sys.argv[sys.argv.index("--") + 1]); OUT.mkdir(parents=True, exist_ok=True)

def fresh():
    bpy.ops.wm.read_factory_settings(use_empty=True)

def material(name, color, rough=0.8, metal=0.0, glow=0.0):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*color, 1); b.inputs["Roughness"].default_value = rough; b.inputs["Metallic"].default_value = metal
    if glow:
        b.inputs["Emission Color"].default_value = (*color, 1); b.inputs["Emission Strength"].default_value = glow
    return m

def crystal(bm, at, lean, size, rng, sides=5):
    """A stubby faceted lump that stands out of the rock."""
    base, mid = [], []
    turn = rng.random() * math.tau
    for k in range(sides):
        a = turn + k / sides * math.tau; r = size * (0.8 + 0.35 * rng.random())
        base.append(bm.verts.new(at + Vector((math.cos(a) * r, math.sin(a) * r, -size * 0.35))))
        r *= 0.72 + 0.2 * rng.random()
        mid.append(bm.verts.new(at + lean * 0.5 + Vector((math.cos(a + 0.3) * r, math.sin(a + 0.3) * r, size * (0.45 + 0.3 * rng.random())))))
    tip = bm.verts.new(at + lean + Vector((0, 0, size * 1.05)))
    for k in range(sides):
        n = (k + 1) % sides
        bm.faces.new((base[k], base[n], mid[n])); bm.faces.new((base[k], mid[n], mid[k])); bm.faces.new((mid[k], mid[n], tip))

def finish(bm, name, mats):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    for m in mats: me.materials.append(m)
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
    return o

def export(name):
    low = min((o.matrix_world @ v.co).z for o in bpy.data.objects for v in o.data.vertices)
    for o in bpy.data.objects:
        for v in o.data.vertices: v.co.z -= low
    path = OUT / f"{name}.glb"
    bpy.ops.export_scene.gltf(filepath=str(path), export_format="GLB", export_apply=True, export_yup=True)
    print("KIT", name, sum(len(p.vertices) - 2 for o in bpy.data.objects for p in o.data.polygons), "triangles")

# --- ore: one large lump and four companions, scattered so a face of the block reads as a vein
fresh(); rng = random.Random(11); bm = bmesh.new()
for x, y, s in ((0.02, 0.0, 0.17), (0.25, 0.13, 0.11), (-0.22, 0.2, 0.12), (-0.17, -0.24, 0.1), (0.2, -0.25, 0.085)):
    crystal(bm, Vector((x, y, 0)), Vector((x * 0.22, y * 0.22, 0)), s, rng)
finish(bm, "ore_lump", [material("ore", (0.8, 0.8, 0.8), 0.45, 0.2)]); export("over_ore_lump_a")

# --- spoil: a broken chunk, what a dug block leaves when the bag is full
fresh(); bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=2, radius=0.2)
for v in bm.verts:
    d = v.co.normalized(); v.co = d * 0.2 * (0.86 + 0.42 * noise.noise(d * 1.9 + Vector((3, 1, 7)))); v.co.z *= 0.72
bmesh.ops.dissolve_limit(bm, angle_limit=math.radians(17), verts=bm.verts, edges=bm.edges); bmesh.ops.triangulate(bm, faces=bm.faces)
finish(bm, "spoil_chunk", [material("spoil", (0.8, 0.8, 0.8), 0.95)]); export("over_rock_spoil_a")

# --- lamp: an iron-caged candle lantern with a ring, hung or stood in a tunnel
fresh()
iron = material("iron", (0.09, 0.085, 0.09), 0.55, 0.7); wax = material("wax", (0.75, 0.62, 0.42), 0.8); flame = material("flame", (1.0, 0.55, 0.16), 1.0, 0, 6.0)
bm = bmesh.new()
def tube(r1, r2, z1, z2, sides, mat, x=0.0, y=0.0):
    before = set(bm.faces)
    bmesh.ops.create_cone(bm, cap_ends=True, segments=sides, radius1=r1, radius2=r2, depth=z2 - z1)
    fresh_faces = [f for f in bm.faces if f not in before]
    for v in {v for f in fresh_faces for v in f.verts}: v.co += Vector((x, y, (z1 + z2) / 2))
    for f in fresh_faces: f.material_index = mat
tube(0.105, 0.115, 0.0, 0.03, 8, 0); tube(0.115, 0.085, 0.03, 0.05, 8, 0)
for k in range(4):
    a = math.pi / 4 + k * math.pi / 2; tube(0.009, 0.009, 0.045, 0.27, 4, 0, math.cos(a) * 0.082, math.sin(a) * 0.082)
tube(0.115, 0.05, 0.265, 0.325, 8, 0); tube(0.03, 0.022, 0.325, 0.35, 6, 0)
tube(0.03, 0.027, 0.05, 0.13, 7, 1); tube(0.017, 0.022, 0.13, 0.155, 6, 2); tube(0.022, 0.0, 0.155, 0.215, 6, 2)
o = finish(bm, "miner_lamp", [iron, wax, flame])
bpy.ops.mesh.primitive_torus_add(major_segments=10, minor_segments=4, major_radius=0.04, minor_radius=0.007, location=(0, 0, 0.385), rotation=(math.pi / 2, 0, 0))
ring = bpy.context.object; ring.data.materials.append(iron)
bpy.ops.object.select_all(action="DESELECT"); ring.select_set(True); o.select_set(True); bpy.context.view_layer.objects.active = o
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True); bpy.ops.object.join(); export("shared_prop_lamp_miner")
