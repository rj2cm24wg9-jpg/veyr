# Rig a static Meshy NPC body for free in headless Blender (no Meshy rigging, no credits). TANIC-01, NPC-RIG-02.
# The Mixamo-named skeleton of shared_player_archer_a is copied, its joints moved onto the body (positions per
# model in rigs/<name>.json, measured from the mesh: left side, mirrored for the right),
# the mesh decimated under the 12,000-tri npc gate and skinned with Blender's nearest-bone weights (bone heat fails on the armour plates).
# The game retargets Walking / Idle_11 / Talk onto it at load (dressMeshy), as for the other Meshy NPCs.
#   blender --background --python rig-meshy-npc.py -- <body.glb> <archer_plain.glb> <out.glb> <rigs/name.json>
# (or the bpy wheel: python rig-meshy-npc.py -- ...). The donor and body must be plain glTF (no Meshopt/KTX2).
import bpy, sys, json
from mathutils import Vector

body_path, donor_path, out_path, rig_path = sys.argv[sys.argv.index("--") + 1:][:4]
RIG = json.load(open(rig_path))
TARGET_TRIS = 11000

bpy.ops.wm.read_factory_settings(use_empty=True)

def imp(p):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=p)
    return [o for o in bpy.data.objects if o not in before]

body = [o for o in imp(body_path) if o.type == "MESH"][0]
donor = imp(donor_path)
arm = [o for o in donor if o.type == "ARMATURE"][0]
for o in donor:
    if o.type != "ARMATURE":
        bpy.data.objects.remove(o)
for a in list(bpy.data.actions):
    bpy.data.actions.remove(a)
arm.animation_data_clear()

# ---- mesh: apply transforms, decimate to the npc gate when over it
bpy.context.view_layer.objects.active = body
body.select_set(True)
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
tris0 = sum(len(p.vertices) - 2 for p in body.data.polygons)
if tris0 > TARGET_TRIS:
    dec = body.modifiers.new("dec", "DECIMATE")
    dec.ratio = TARGET_TRIS / tris0
    bpy.ops.object.modifier_apply(modifier="dec")
tris1 = sum(len(p.vertices) - 2 for p in body.data.polygons)

# ---- skeleton: joints placed on the body (metres, Blender Z up, character faces -Y, +X = left)
J = {k: tuple(v) for k, v in RIG["joints"].items()}
for k, v in list(J.items()):
    if k.startswith("Left"):
        J["Right" + k[4:]] = (-v[0], v[1], v[2])
TAILS = {k: tuple(v) for k, v in RIG["tails"].items()}
for k, v in list(TAILS.items()):
    if k.startswith("Left"):
        TAILS["Right" + k[4:]] = (-v[0], v[1], v[2])
HEADFRONT = RIG["headfront"]

bpy.ops.object.select_all(action="DESELECT")
bpy.context.view_layer.objects.active = arm
arm.select_set(True)
bpy.ops.object.mode_set(mode="EDIT")
inv = arm.matrix_world.inverted()
eb = arm.data.edit_bones
for b in eb:
    b.use_connect = False
for b in eb:
    key = b.name.replace("mixamorig:", "")
    if key in J:
        b.head = inv @ Vector(J[key])
for b in eb:
    key = b.name.replace("mixamorig:", "")
    if key in TAILS:
        b.tail = inv @ Vector(TAILS[key])
    elif b.children:
        kids = [c for c in b.children if c.name.replace("mixamorig:", "") in J]
        if kids:
            b.tail = kids[0].head.copy()
    if b.name == "headfront":
        b.head = inv @ Vector(HEADFRONT); b.tail = inv @ Vector((HEADFRONT[0], HEADFRONT[1] - 0.06, HEADFRONT[2]))
    if (b.tail - b.head).length < 1e-3:
        b.tail = b.head + Vector((0, 0, 0.05))
bpy.ops.object.mode_set(mode="OBJECT")

# ---- skin. Blender's bone-heat weights fail on this armour (hundreds of separate plates), so each vertex is
# weighted to its nearest bone segments by inverse-square distance, blended over the two or three nearest, with
# limb bones of the far side excluded so a thigh never follows the other leg. headfront is a marker only.
arm.data.bones["headfront"].use_deform = False
bpy.ops.object.select_all(action="DESELECT")
body.select_set(True)
arm.select_set(True)
bpy.context.view_layer.objects.active = arm
bpy.ops.object.parent_set(type="ARMATURE_NAME")
segs = []
for b in arm.data.bones:
    if not b.use_deform:
        continue
    h, t = arm.matrix_world @ b.head_local, arm.matrix_world @ b.tail_local
    if b.name.endswith("HeadTop_End"):
        continue
    side = 1 if "Left" in b.name else -1 if "Right" in b.name else 0
    segs.append((b.name, h, t, side))
def seg_dist(p, a, b):
    ab = b - a
    t = max(0.0, min(1.0, (p - a).dot(ab) / max(ab.length_squared, 1e-9)))
    return (a + ab * t - p).length
groups = {n: body.vertex_groups[n] for n, *_ in segs}
for v in body.data.vertices:
    p = body.matrix_world @ v.co
    vs = 1 if p.x > 0.03 else -1 if p.x < -0.03 else 0
    cand = []
    for n, h, t, side in segs:
        if side and vs and side != vs:
            continue
        cand.append((max(seg_dist(p, h, t), 0.005), n))
    cand.sort()
    near = [c for c in cand[:3] if c[0] <= cand[0][0] * 1.6]
    ws = [(n, 1 / d ** 4) for d, n in near]
    tot = sum(w for _, w in ws)
    for n, w in ws:
        groups[n].add([v.index], w / tot, "REPLACE")
unweighted = sum(1 for v in body.data.vertices if not any(g.weight > 1e-4 for g in v.groups))

bpy.ops.object.select_all(action="SELECT")
bpy.ops.export_scene.gltf(filepath=out_path, export_format="GLB", use_selection=True, export_skins=True,
                          export_animations=False, export_yup=True, export_apply=False)
print(json.dumps({"out": out_path, "tris_in": tris0, "tris": tris1, "verts": len(body.data.vertices),
                  "faces": len(body.data.polygons), "unweighted_verts": unweighted,
                  "groups": len(body.vertex_groups)}))
