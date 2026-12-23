"""The three outlaws who share the masked bandit's camp, in place of the big-headed Gobkit bodies.

blender --background --python scripts/beasts/outlaws.py -- <models dir> <stage dir> [ragged,cutthroat,packman]

<models dir> holds skeleton_warrior.glb, adv_knight.glb and, each with its <name>_coat.png (coat.mjs):
  shared_mob_outlaw_ragged_a.glb     the Patchwork Wanderer as downloaded (Meshy library)
  shared_mob_outlaw_cutthroat_a.glb  a copy of shared_npc_weary_a.glb
  shared_mob_outlaw_packman_a.glb    a copy of shared_npc_outrider_a.glb
pack.mjs does the rest. All three get the masked bandit's clip names, hand slots for their weapons and a coat of their own,
so nobody in the camp can be taken for the villager his body was made for.
"""
import bpy, os, sys
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from animate import OUT, SRC, args
from foes import M, bring, fresh, retarget
from men import finish, hand_slots, leg, stock

TALL = 1.8


def metres(arm, mesh):
    """Some of these are measured in centimetres; the hand slots and the bake want metres."""
    k = TALL / max((mesh.matrix_world @ v.co).z for v in mesh.data.vertices) * arm.scale.x
    arm.scale = (k, k, k)
    bpy.ops.object.select_all(action="DESELECT")
    arm.select_set(True)
    mesh.select_set(True)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    for act in bpy.data.actions:
        for bag in (b for l in act.layers for s in l.strips for b in s.channelbags):
            for f in (f for f in bag.fcurves if f.data_path.endswith("location")):
                for key in f.keyframe_points:
                    key.co.y *= k
                    key.handle_left.y *= k
                    key.handle_right.y *= k
    bpy.context.view_layer.update()


def dye(mesh, src, dst, colour, lift=.74):
    """Repaints a coat by where each texel lies on the body: `colour`(x, y, z of a man 1 tall, rgb) gives the new rgb."""
    img = bpy.data.images.load(src)
    w, h = img.size
    px = np.empty(w * h * 4, np.float32)
    img.pixels.foreach_get(px)
    px = px.reshape(h, w, 4)
    place = np.full((h, w, 3), np.nan, np.float32)
    mesh.data.calc_loop_triangles()
    at = np.array([(mesh.matrix_world @ v.co)[:] for v in mesh.data.vertices], np.float32) / TALL
    uv = mesh.data.uv_layers.active.data
    for t in mesh.data.loop_triangles:
        q = np.array([uv[i].uv[:] for i in t.loops]) * (w, h) - .5
        lo, hi = np.floor(q.min(0) - 1.5).astype(int), np.ceil(q.max(0) + 1.5).astype(int)
        gx, gy = np.meshgrid(np.arange(lo[0], hi[0] + 1), np.arange(lo[1], hi[1] + 1))
        (ax, ay), (bx, by), (cx, cy) = q
        area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay)
        if abs(area) < 1e-9:
            continue
        v = ((gx - ax) * (cy - ay) - (cx - ax) * (gy - ay)) / area
        u = ((bx - ax) * (gy - ay) - (gx - ax) * (by - ay)) / area
        edge = 1.5 / max(1, abs(area) ** .5)  # a little past the edge, so no old colour shows at a seam
        near = (v > -edge) & (u > -edge) & (u + v < 1 + edge)
        p = at[list(t.vertices)]
        place[gy[near] % h, gx[near] % w] = p[0] + v[near, None] * (p[1] - p[0]) + u[near, None] * (p[2] - p[0])
    known = ~np.isnan(place[..., 0])
    x, y, z = place[known].T
    px[known, :3] = np.clip(colour(x, y, z, px[known, :3].copy()), 0, 1) ** lift  # near black in the game's shade otherwise
    img.pixels.foreach_set(px.ravel())
    img.filepath_raw, img.file_format = dst, "PNG"
    img.save()


light = lambda rgb: rgb @ np.array([.3, .55, .15], np.float32)
skin = lambda rgb: np.clip((rgb[:, 0] - rgb[:, 2] - .13) * 14, 0, 1) * np.clip((light(rgb) - .3) * 9, 0, 1)
step = lambda v, a, b: np.clip((v - a) / (b - a), 0, 1)
mix = lambda rgb, to, k: rgb * (1 - k[:, None]) + to * k[:, None]


def cloth(rgb, hue, lift=1.0):
    return light(rgb)[:, None] * np.array(hue, np.float32) * lift


def ragged(x, y, z, rgb):
    """Bone and olive rags go to soot-stained umber, and soot is rubbed round the eyes."""
    red = np.clip((rgb[:, 0] - rgb[:, 1]) * 9 - .3, 0, 1)  # his patches and belt, and the skin of his arms
    out = mix(rgb, cloth(rgb, (.94, .76, .58)), ((z < .8) | (np.abs(x) > .06)) * (1 - red) * .8)
    return mix(out, np.array([.1, .08, .07], np.float32), step(-y, .02, .05) * step(z, .897, .904) * (1 - step(z, .914, .921)) * .55)


def cutthroat(x, y, z, rgb):
    """An oxblood cloth over nose and jaw, a sooty jerkin, and a shirt and hose gone to dirty hide."""
    out = mix(rgb, cloth(rgb, (.92, .75, .57)), (z < .84) * (1 - skin(rgb)) * .85)
    out = mix(out, cloth(rgb, (.62, .54, .5)), (z < .84) * (light(rgb) < .3) * (z > .5) * .8)
    fold = .82 + .18 * np.sin(z * 520 + np.abs(x) * 260)
    mask = (y < .012) * (z > .815) * (z < .897 - .35 * np.abs(x)) * (np.abs(x) < .062)
    return mix(out, np.array([.36, .1, .075], np.float32) * (fold * (.75 + light(rgb)))[:, None], mask.astype(np.float32))


def packman(x, y, z, rgb):
    """Green coat to rust-brown leather and grey linen to moss; the sack of other people's goods stays."""
    green = np.clip((rgb[:, 1] - rgb[:, 0]) * 14 + .55, 0, 1) * (1 - skin(rgb))
    grey = np.clip(1 - np.abs(rgb[:, 0] - rgb[:, 2]) * 14, 0, 1) * np.clip((light(rgb) - .16) * 9, 0, 1)
    out = mix(rgb, cloth(rgb, (1.42, .8, .5)), green * (z < .88))
    out = mix(out, cloth(rgb, (.86, .95, .58)), grey * (1 - green) * (z < .8))
    return mix(out, np.array([.09, .07, .06], np.float32), step(-y, .03, .05) * step(z, .909, .915) * (1 - step(z, .925, .931)) * .5)


def outlaw(name, coat, strike, own, low):
    arm, (mesh,) = fresh(f"shared_mob_outlaw_{name}_a")
    metres(arm, mesh)
    tracks = arm.animation_data.nla_tracks if arm.animation_data else []
    for tr in list(tracks):  # its own walk and run, under the game's names; the rest goes
        if tr.name in own:
            tr.name = tr.strips[0].name = own[tr.name]
        else:
            tracks.remove(tr)
    kit = stock()
    hand_slots(arm, kit)
    long = leg(arm, kit)
    clips = {"Idle": "Idle", "Idle_Combat": "Idle_Combat", strike: "Attack", "Hit_A": "Hit", "Death_A": "Death"}
    if "Run" not in own.values():
        clips["Running_A"] = "Run"
    retarget(arm, mesh, kit, clips, long, level=True)
    if "Walk" not in own.values():  # the knight's stride: the skeletons only shamble
        bpy.data.objects.remove(kit)
        kit, parts = bring("adv_knight")
        for o in parts:
            bpy.data.objects.remove(o)
        retarget(arm, mesh, kit, {"Walking_A": "Walk"}, long, level=True)
    dye(mesh, f"{SRC}/{name}_coat.png", f"{OUT}/{name}_coat.png", coat)
    finish(name, arm, mesh, kit, f"{OUT}/{name}_coat.png", low, layers=True)


GAIT = {"Walking": "Walk", "Running": "Run"}
ALL = {
    "ragged": (ragged, "1H_Melee_Attack_Chop", GAIT, 2520),
    "cutthroat": (cutthroat, "1H_Melee_Attack_Stab", {}, 2600),
    "packman": (packman, "1H_Melee_Attack_Slice_Diagonal", GAIT, 2460),
}
for one in (args[2].split(",") if len(args) > 2 else ALL):
    outlaw(one, *ALL[one])
