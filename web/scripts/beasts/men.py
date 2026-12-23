"""The masked road bandit and the orc warlord: the clips their models came without.

blender --background --python scripts/beasts/men.py -- <models dir> <stage dir>

<models dir> holds the shipped shared_mob_pathfinder_a.glb and shared_boss_warlord_ironclad.glb, pathfinder_coat.png and
warlord_coat.png (coat.mjs) and skeleton_warrior.glb. pack.mjs does the rest. Both keep their own clips.

Bandit: Idle, Idle_Combat, Attack and Hit from the stock skeletons, a hand slot for its weapon, and its blue parka and white
hood repainted as umber wool and worn hide. Warlord: Idle, Idle_Combat, Hit_A and Death_A, arms held clear of its armour.
"""
import bpy, os, sys
import numpy as np
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from animate import OUT, SRC, export, light_copy, tris
from foes import M, bring, fresh, level_arms, retarget


def stock():
    kit, parts = bring("skeleton_warrior")
    for o in parts:
        bpy.data.objects.remove(o)
    return kit


def leg(arm, kit):
    return (arm.matrix_world @ arm.data.bones[M + "Hips"].head_local).z / (kit.matrix_world @ kit.data.bones["hips"].head_local).z


def hand_slots(arm, kit):
    """The stock hand slots, turned to lie in hands that rest lowered."""
    turn, inv = level_arms(arm), arm.matrix_world.inverted()
    place = {}
    for s, side in (("l", "Left"), ("r", "Right")):
        hand = M + side + "Hand"
        slot = kit.matrix_world @ kit.data.bones[f"handslot.{s}"].matrix_local
        grip = slot.translation - kit.matrix_world @ kit.data.bones[f"hand.{s}"].head_local
        back = turn[hand].inverted()
        at = (back @ slot.to_3x3().normalized().to_quaternion()).to_matrix().to_4x4()
        at.translation = arm.matrix_world @ arm.data.bones[hand].head_local + back @ Vector((grip.x, grip.y, -.02))
        place[s] = (hand, inv @ at)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="EDIT")
    for s, (hand, at) in place.items():
        b = arm.data.edit_bones.new(f"handslot.{s}")
        b.head, b.tail = (0, 0, 0), (0, .1, 0)
        b.matrix = at
        b.parent = arm.data.edit_bones[hand]
    bpy.ops.object.mode_set(mode="OBJECT")


def repaint(src, dst):
    img = bpy.data.images.load(src)
    w, h = img.size
    px = np.empty(w * h * 4, np.float32)
    img.pixels.foreach_get(px)
    px = px.reshape(-1, 4)
    rgb = px[:, :3].copy()
    light = (rgb @ np.array([.3, .55, .15], np.float32))[:, None]
    blue = np.clip((rgb[:, 2:3] - rgb[:, :1]) * 9 - .5, 0, 1)
    pale = np.clip((light - .42) * 6, 0, 1) * np.clip(1 - np.abs(rgb[:, :1] - rgb[:, 2:3]) * 7, 0, 1)
    out = rgb * (1 - blue) + light * np.array([1.12, .74, .47], np.float32) * blue  # umber wool
    pale *= 1 - blue
    out = out * (1 - pale) + light * np.array([.86, .71, .51], np.float32) * pale  # worn hide
    px[:, :3] = np.clip(out, 0, 1) ** .78 * np.array([1.06, 1, .9], np.float32)  # lifted: near black in the game otherwise
    px[:, :3] = np.clip(px[:, :3], 0, 1)
    img.pixels.foreach_set(px.ravel())
    img.filepath_raw, img.file_format = dst, "PNG"
    img.save()


def finish(name, arm, mesh, kit, coat, target, **how):
    bpy.data.objects.remove(kit)
    mesh.data.materials.clear()
    export(f"{OUT}/{name}.glb")
    print("MAN", name, tris(mesh), "triangles", [t.name for t in arm.animation_data.nla_tracks])
    low = light_copy(mesh, target, coat, f"{OUT}/{name}_light.png", **{"up": 2, "reach": .03, **how})
    export(f"{OUT}/{name}_lod1.glb")
    print("MAN", name, "light", tris(low))


def bandit():
    arm, (mesh,) = fresh("shared_mob_pathfinder_a")
    kit = stock()
    hand_slots(arm, kit)
    retarget(arm, mesh, kit, {"Idle": "Idle", "Idle_Combat": "Idle_Combat", "1H_Melee_Attack_Slice_Diagonal": "Attack", "Hit_A": "Hit"}, leg(arm, kit), level=True)
    coat = f"{OUT}/bandit_coat.png"
    repaint(f"{SRC}/pathfinder_coat.png", coat)
    finish("bandit", arm, mesh, kit, coat, 2980)


def warlord():
    arm, (mesh,) = fresh("shared_boss_warlord_ironclad")
    kit = stock()
    retarget(arm, mesh, kit, {c: c for c in ("Idle", "Idle_Combat", "Hit_A", "Death_A")}, leg(arm, kit), spread=14)
    finish("warlord", arm, mesh, kit, f"{SRC}/warlord_coat.png", 5400)


if __name__ == "__main__":
    bandit()
    warlord()
