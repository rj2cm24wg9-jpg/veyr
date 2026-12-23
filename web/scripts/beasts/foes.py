"""The feral hound's second body and the skeleton raider: both shipped, but neither loaded nor had every clip the game asks for.

blender --background --python scripts/beasts/foes.py -- <models dir> <stage dir>

<models dir> holds the shipped shared_mob_amberfang_a.glb and shared_mob_raider_a.glb, amberfang_coat.png and
raider_coat.png (coat.mjs) and skeleton_warrior.glb. pack.mjs does the rest.

Hound: the model is a fox. It gets a thin tail, folded ears, a heavier muzzle, a grizzled coat, and Idle, Eating and
Idle_HitReact_Left beside its own Walk, Gallop, Attack and Death.
Raider: takes the stock skeletons' clips, bone by bone, and their hand slots, so it fights, falls and holds a weapon as they do.
In Blender both face -Y, with +X on their left.
"""
import bpy, math, os, sys
import numpy as np
from mathutils import Matrix, Quaternion, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from animate import FPS, OUT, SRC, TAU, bake, bump, ease, export, light_copy, sin, tris


def fresh(name):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.render.fps = FPS
    return bring(name)


def bring(name):
    old = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=f"{SRC}/{name}.glb")
    new = [o for o in bpy.data.objects if o not in old]
    for o in [o for o in new if o.type == "MESH" and o.name.startswith("Icosphere")]:
        new.remove(o)
        bpy.data.objects.remove(o)
    arm = next(o for o in new if o.type == "ARMATURE")
    for pb in arm.pose.bones:
        pb.custom_shape = None
    return arm, [o for o in new if o.type == "MESH"]


# ---------------------------------------------------------------- the hound
TAIL = ["tail_01", "tail1", "tail_03", "tail2", "tail3", "tail4", "tail_07", "tail_08"]
EARS = {-1: ["head_09", "head_08", "head_07"], 1: ["head_12", "head_11", "head_10"]}


def reshape(arm, mesh):
    at = arm.matrix_world
    head = lambda b: at @ arm.data.bones[b].head_local
    to, back = mesh.matrix_world, mesh.matrix_world.inverted()
    groups = {g.index: g.name for g in mesh.vertex_groups}
    line = [head(b) for b in TAIL]
    for v in mesh.data.vertices:
        w = {groups[g.group]: g.weight for g in v.groups}
        p = to @ v.co
        tail = sum(w.get(b, 0) for b in TAIL)
        if tail > .01:  # draw the brush in to a whip round the tail's own line
            near, best = None, 9e9
            for a, b in zip(line, line[1:]):
                k = max(0, min(1, (p - a).dot(b - a) / max(1e-9, (b - a).length_squared)))
                q = a.lerp(b, k)
                if (p - q).length < best:
                    near, best = q, (p - q).length
            p = p.lerp(near + (p - near) * .34, min(1, tail))
        for side, bones in EARS.items():
            ear = sum(w.get(b, 0) for b in bones)
            if ear > .01:  # shorter, and folded out and down
                base = head(bones[0])
                turn = Matrix.Rotation(math.radians(78 * side), 3, "Y") @ Matrix.Rotation(math.radians(-18), 3, "X")
                p = p.lerp(base + turn @ ((p - base) * .62), min(1, ear))
        snout = ease(-p.y, .7, .84) * ease(p.z, .7, .76)
        if snout:  # a hound's blunt muzzle
            p.x *= 1 + .42 * snout
            p.z = .86 + (p.z - .86) * (1 + .2 * snout)
            p.y += .05 * snout * ease(-p.y, .8, .95)
        v.co = back @ p
    if mesh.data.has_custom_normals:
        bpy.context.view_layer.objects.active = mesh
        bpy.ops.mesh.customdata_custom_splitnormals_clear()


def grizzle(src, dst):
    """Fox red to a worn grey-brown; the dark legs and the lights and darks painted into the coat stay."""
    img = bpy.data.images.load(src)
    w, h = img.size
    px = np.empty(w * h * 4, np.float32)
    img.pixels.foreach_get(px)
    px = px.reshape(-1, 4)
    rgb = px[:, :3]
    light = rgb @ np.array([.38, .47, .15], np.float32)
    red = np.clip((rgb[:, 0] - rgb[:, 2]) * 1.6, 0, 1)
    value = np.clip(light * (1.32 - .1 * red), 0, 1)
    value = np.where(value > .62, .62 + (value - .62) * .4, value)  # the white bib and tail tip go to old bone
    px[:, :3] = np.clip(value[:, None] * np.array([1.1, 1.0, .86], np.float32), 0, 1)
    img.pixels.foreach_set(px.ravel())
    img.filepath_raw, img.file_format = dst, "PNG"
    img.save()


def hound_clips():
    def tail(pose, swing, t, lift=0):
        for i, b in enumerate(("tail1", "tail2", "tail3", "tail4")):
            pose[b] = (lift, swing * sin(TAU * t - i * .7), 0)

    def idle(t):
        breath = sin(TAU * 2 * t)
        pose = {"spine_04": (1.2 * breath, 0, 0), "neck1": (12 - 1.5 * breath, 5 * sin(TAU * t), 0), "head": (-6, 9 * sin(TAU * t + .4), 0), "jaw": (5 + 4 * breath, 0, 0)}
        tail(pose, 5, t)
        return pose

    def eating(t):
        chew = sin(TAU * 4 * t)
        pose = {"spine_05": (22, 0, 0), "neck1": (44, 6 * sin(TAU * t), 0), "neck2": (8, 0, 0), "head": (-30 + 4 * chew, 0, 5 * sin(TAU * 2 * t)), "jaw": (9 + 8 * chew, 0, 0)}
        tail(pose, 8, t)
        return pose

    def hit(t):
        k = bump(t, 0, .22, 1)
        pose = {"@": (.05 * k, .1 * k, -.05 * k), "root": (-4 * k, 0, 7 * k), "spine_04": (0, 14 * k, 0), "neck1": (-14 * k, 26 * k, 0), "head": (10 * k, 18 * k, -12 * k), "jaw": (26 * k, 0, 0)}
        tail(pose, 0, t, 24 * k)
        for s in ("L", "R"):
            pose[f"rearUpr.{s}"] = (12 * k, 0, 0)
        return pose

    return {"Idle": (3.2, True, idle), "Eating": (2.4, True, eating), "Idle_HitReact_Left": (.7, False, hit)}


def hound():
    arm, (mesh,) = fresh("shared_mob_amberfang_a")
    reshape(arm, mesh)
    grizzle(f"{SRC}/amberfang_coat.png", f"{OUT}/hound_coat.png")
    bake(arm, hound_clips(), "root")
    mesh.data.materials.clear()
    export(f"{OUT}/hound.glb")
    print("FOE hound", tris(mesh), "triangles", len(arm.animation_data.nla_tracks), "clips")


# ---------------------------------------------------------------- the raider
CLIPS = ["Idle", "Idle_Combat", "Walking_D_Skeletons", "Running_A", "1H_Melee_Attack_Chop", "1H_Melee_Attack_Slice_Diagonal", "1H_Melee_Attack_Stab", "Hit_A", "Death_A"]
M = "mixamorig:"
FROM = {M + "Hips": "hips", M + "Spine": "spine", M + "Spine2": "chest", M + "Head": "head"}
for side, s in (("Left", "l"), ("Right", "r")):
    for b, k in (("Arm", "upperarm"), ("ForeArm", "lowerarm"), ("Hand", "hand"), ("UpLeg", "upperleg"), ("Leg", "lowerleg"), ("Foot", "foot"), ("ToeBase", "toes")):
        FROM[M + side + b] = f"{k}.{s}"
FROM["Bone_020"], FROM["Bone_025"] = "hand.l", "hand.r"  # a second pair of hand bones, beside the named ones


def level_arms(arm):
    """What turns each arm bone from a lowered rest pose to the stock skeleton's level one."""
    at = lambda b: arm.matrix_world @ arm.data.bones[b].head_local
    turn = {}
    for side, x in (("Left", 1), ("Right", -1)):
        chain = [M + side + b for b in ("Arm", "ForeArm", "Hand", "HandMiddle4")]
        for a, b in zip(chain, chain[1:]):
            turn[a] = (at(b) - at(a)).rotation_difference(Vector((x, 0, 0))) if b in arm.data.bones else turn[chain[1]]  # no fingers: as the forearm
    return turn


def retarget(arm, mesh, kit, clips, scale, level=False, spread=0):
    """Plays the stock skeleton's clips ({its name: ours}) on another body and keys the result. `scale`: leg length over the skeleton's."""
    inv = arm.matrix_world.inverted()
    source = {a.name.split("|")[-1]: a for a in bpy.data.actions}
    if not arm.animation_data:
        arm.animation_data_create()
    for tr in arm.animation_data.nla_tracks:
        tr.mute = True
    kit.animation_data_create()
    for tr in list(kit.animation_data.nla_tracks):
        kit.animation_data.nla_tracks.remove(tr)
    rot = lambda m: m.to_3x3().normalized().to_quaternion()
    kw, aw = rot(kit.matrix_world), rot(arm.matrix_world)
    rest = lambda o, w, b: w @ rot(o.data.bones[b].matrix_local)
    flat = level_arms(arm) if level else {}
    order = [b.name for b in arm.data.bones]
    hips = M + "Hips"
    sc = bpy.context.scene
    for clip, called in clips.items():
        src = source[clip]
        kit.animation_data.action = src
        if hasattr(kit.animation_data, "action_slot") and src.slots:
            kit.animation_data.action_slot = src.slots[0]
        first, last = src.frame_range
        n = max(6, round((last - first) / 2))
        act = bpy.data.actions.new(f"{arm.name}_{called}")
        act.use_fake_user = True
        for i in range(n + 1):
            f = first + (last - first) * i / n
            sc.frame_set(int(f), subframe=f - int(f))
            kit.update_tag()
            bpy.context.view_layer.update()
            arm.animation_data.action = None
            world = {}
            for name in order:
                bone = arm.data.bones[name]
                mine = rest(arm, aw, name)
                if name in FROM:
                    k = FROM[name]
                    q = kw @ rot(kit.pose.bones[k].matrix) @ rest(kit, kw, k).inverted() @ flat.get(name, Quaternion()) @ mine
                    if spread and any(name.endswith(e) for e in ("Arm", "Hand")):  # arms clear of a broad chest
                        q = Quaternion((0, 1, 0), math.radians(-spread if "Left" in name else spread)) @ q
                elif bone.parent:
                    q = world[bone.parent.name] @ rest(arm, aw, bone.parent.name).inverted() @ mine
                else:
                    q = mine
                world[name] = q
                up = world[bone.parent.name] @ rest(arm, aw, bone.parent.name).inverted() @ mine if bone.parent else mine
                pb = arm.pose.bones[name]
                pb.rotation_mode = "QUATERNION"
                basis = up.inverted() @ q
                if i and basis.dot(pb.rotation_quaternion) < 0:
                    basis.negate()
                pb.rotation_quaternion = basis
            shift = (kit.matrix_world @ kit.pose.bones["hips"].head - kit.matrix_world @ kit.data.bones["hips"].head_local) * scale
            root = arm.pose.bones[hips]
            put = lambda d: setattr(root, "location", arm.data.bones[hips].matrix_local.to_3x3().inverted() @ (inv.to_3x3() @ d))
            put(shift)
            bpy.context.view_layer.update()
            seen = mesh.evaluated_get(bpy.context.evaluated_depsgraph_get())
            low = min((seen.matrix_world @ v.co).z for v in seen.data.vertices)
            put(shift - Vector((0, 0, low)))  # its soles, or its back, on the ground
            arm.animation_data.action = act
            for name in order:
                if name in FROM:
                    arm.pose.bones[name].keyframe_insert("rotation_quaternion", frame=1 + f - first)
            root.keyframe_insert("location", frame=1 + f - first)
        tr = arm.animation_data.nla_tracks.new()
        tr.name = called
        tr.strips.new(called, 1, act)
        tr.mute = True
    arm.animation_data.action = None
    for pb in arm.pose.bones:
        pb.matrix_basis = Matrix()


def raider():
    arm, (mesh,) = fresh("shared_mob_raider_a")
    kit, parts = bring("skeleton_warrior")
    for o in parts:
        bpy.data.objects.remove(o)
    slots = {s: kit.matrix_world @ kit.data.bones[f"handslot.{s}"].matrix_local for s in "lr"}
    grip = {s: slots[s].translation - kit.matrix_world @ kit.data.bones[f"hand.{s}"].head_local for s in "lr"}
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="EDIT")
    inv = arm.matrix_world.inverted()
    for s, side in (("l", "Left"), ("r", "Right")):
        eb = arm.data.edit_bones
        b = eb.new(f"handslot.{s}")
        b.head, b.tail = (0, 0, 0), (0, .1, 0)
        hand = eb[M + side + "Hand"]
        place = slots[s].to_3x3().normalized().to_4x4()
        place.translation = arm.matrix_world @ hand.head + Vector((grip[s].x * 1.3, grip[s].y, -.03))
        b.matrix = inv @ place
        b.parent = hand
    bpy.ops.object.mode_set(mode="OBJECT")

    arm.animation_data_clear()
    retarget(arm, mesh, kit, {c: c for c in CLIPS}, 1.75)
    bpy.data.objects.remove(kit)
    mesh.data.materials.clear()
    export(f"{OUT}/raider.glb")
    print("FOE raider", tris(mesh), "triangles", len(arm.animation_data.nla_tracks), "clips")
    # like the crocodile, its texture is cut into thousands of patches
    low = light_copy(mesh, 2980, f"{SRC}/raider_coat.png", f"{OUT}/raider_light.png", up=2, reach=.025)
    export(f"{OUT}/raider_lod1.glb")
    print("FOE raider light", tris(low))


if __name__ == "__main__":
    hound()
    raider()
