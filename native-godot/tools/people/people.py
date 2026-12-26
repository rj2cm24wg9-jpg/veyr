"""The people of Hearthfen for the Godot game: a sculpt from Drive becomes a rigged body with the clips a villager needs.

blender --background --python native-godot/tools/people/people.py -- <figures dir> <people.json> <name,name> <raw dir> <donor dir> <stage dir>

The cutting, skinning and fitting of clips is figure.py's (tools/asset-pipeline/figures, the graphics lane's): this file only
gives it another set of clips to play from. The stock clips there are drawn for a toy; these are the ones the live game's
archer and talkers already have, whose skeleton has the build of a man.
"""
import bmesh, bpy, json, os, sys
import numpy as np
from mathutils import Matrix, Vector

figures, specs, only, raw, donors, stage = sys.argv[sys.argv.index("--") + 1:][:6]
sys.path.insert(0, figures)
import figure as F

NAMES = {"Hips": "hips", "Spine": "spine", "Spine1": "chest", "Neck": "neck", "Head": "head"}
for s, side in (("l", "Left"), ("r", "Right")):
    for a, b in (("Shoulder", "clavicle"), ("Arm", "upperarm"), ("ForeArm", "lowerarm"), ("Hand", "hand"), ("UpLeg", "upperleg"), ("Leg", "lowerleg"), ("Foot", "foot"), ("ToeBase", "toes")):
        NAMES[side + a] = f"{b}.{s}"
CLIPS = {"Idle": "Idle_6", "Look": "Idle_11", "Walk": "Walking", "Talk": "Talk"}
RUN = {"Run": "Running"}  # for those whose round has them run: "clips": "runs"


def curves(act):
    for layer in act.layers:
        for strip in layer.strips:
            for bag in strip.channelbags: yield from bag.fcurves


def donor(_models, _name):
    """The archer's skeleton under figure.py's names, with the talker's clip beside his own."""
    old = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=f"{donors}/talk.glb"); bpy.ops.import_scene.gltf(filepath=f"{donors}/archer.glb")
    new = [o for o in bpy.data.objects if o not in old]; arm = [o for o in new if o.type == "ARMATURE"][-1]
    for o in new:
        if o is not arm: bpy.data.objects.remove(o)
    arm.animation_data_create()
    for t in list(arm.animation_data.nla_tracks): arm.animation_data.nla_tracks.remove(t)
    for b in list(arm.data.bones):
        short = b.name.replace("mixamorig:", "")
        if short in NAMES: b.name = NAMES[short]
    for act in bpy.data.actions:
        for c in curves(act):
            for a, b in NAMES.items(): c.data_path = c.data_path.replace(f'"mixamorig:{a}"', f'"{b}"')
    at = lambda b: np.array(arm.matrix_world @ arm.data.bones[b].head_local)
    j = {"hips": at("hips"), "spine": at("spine"), "chest": at("chest"), "neck": at("neck"), "top": np.array(arm.matrix_world @ arm.data.bones["mixamorig:HeadTop_End"].head_local)}
    for s in "lr":
        for a, b in (("shoulder", "upperarm"), ("elbow", "lowerarm"), ("wrist", "hand"), ("hip", "upperleg"), ("knee", "lowerleg"), ("ankle", "foot"), ("toe", "toes")): j[f"{a}.{s}"] = at(f"{b}.{s}")
        j[f"fist.{s}"] = j[f"wrist.{s}"] + F.unit(j[f"wrist.{s}"] - j[f"elbow.{s}"]) * .09
    # what a hand holds: its handle lies along the slot's Y, out past the thumb
    bpy.context.view_layer.objects.active = arm; bpy.ops.object.mode_set(mode="EDIT"); inv = arm.matrix_world.inverted()
    for s in "lr":
        e = arm.data.edit_bones.new(f"handslot.{s}"); e.head = inv @ Vector(j[f"fist.{s}"]); e.tail = inv @ Vector(j[f"fist.{s}"] + (0, -.1, 0)); e.roll = 0; e.parent = arm.data.edit_bones[f"hand.{s}"]
    bpy.ops.object.mode_set(mode="OBJECT")
    for pb in arm.pose.bones: pb.custom_shape = None
    ground(arm)
    return arm, j


def ground(arm):
    """Some of the clips were drawn a hand's breadth off the floor, and figure.py would take that for a jump: each is set down."""
    sc = bpy.context.scene; feet = [f"{b}.{s}" for b in ("foot", "toes") for s in "lr"]; rest = {b: (arm.matrix_world @ arm.data.bones[b].head_local).z for b in feet}
    for clip in [*CLIPS.values(), *RUN.values()]:
        act = bpy.data.actions[clip]; arm.location = (0, 0, 0); arm.animation_data.action = act
        if act.slots: arm.animation_data.action_slot = act.slots[0]
        first, last = (int(f) for f in act.frame_range); up = []
        for f in range(first, last + 1, 3): sc.frame_set(f); up.append(min((arm.matrix_world @ arm.pose.bones[b].head).z - rest[b] for b in feet))
        arm.location.z = -max(0, min(up)); arm.keyframe_insert("location", frame=first); print("GROUND", clip, round(min(up), 3))
    arm.animation_data.action = None; arm.location = (0, 0, 0); sc.frame_set(1)


plain = F.load


def load(path, spec):
    o, k, fix, look = plain(path, spec); h = spec.get("hair")
    for a in list(bpy.data.actions): bpy.data.actions.remove(a)  # a sculpt's own clips, by the same names as the donor's
    if h:  # locks that stand out like spikes are laid closer to the head
        for v in o.data.vertices:
            x = v.co.x / k
            if v.co.z / k > h["z"] and abs(x) > h["x"]: v.co.x = k * (1 if x > 0 else -1) * (h["x"] + (abs(x) - h["x"]) * h["by"])
    c = spec.get("cap")
    if c:  # whatever is worn on the head is drawn in to a cap that fits it
        at, r = Vector(c["at"]), Vector(c["r"])
        for v in o.data.vertices:
            p = v.co / k
            if p.z < c["from"]: continue
            d = Vector([(p[i] - at[i]) / r[i] for i in range(3)])
            if d.length > 1: d.normalize(); v.co = Vector([(at[i] + d[i] * r[i]) * k for i in range(3)])
    if "weld" in spec:  # a mesh thinned plate by plate comes apart at the seams: one skin again, so that no shard goes with the wrong bone
        bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=spec["weld"]); F.crumbs(bm, spec.get("shards", 12)); bm.to_mesh(o.data); bm.free()
    return o, k, fix, look


F.kit, F.load = donor, load
F.LOOPS = F.LOOPS + ("Look", "Talk")
F.SETS["folk"] = ("folk", tuple(CLIPS)); F.SETS["runs"] = ("folk", (*CLIPS, *RUN))
if __name__ == "__main__":
    book = json.load(open(specs)); os.makedirs(stage, exist_ok=True)
    for name in only.split(","):
        spec = {"clips": "folk", "from": {**CLIPS, **RUN}, "narrow": 0, "calm": 0, **book[name]}
        F.make(name, spec, raw, "", stage)
