# Author a looping "Talk" clip on the Meshy archer skeleton: Idle_11 as the base, with additive hand gestures,
# head nods and a little spine turn layered on in armature space.
# Run from the repository root:
#   blender --background --python web/scripts/talk.py -- [source.glb] [output.glb]
# Defaults: web/public/models/shared_player_archer_a.glb -> web/public/models/shared_npc_anim_talk.glb.
import bpy, math, sys
from pathlib import Path
from mathutils import Matrix, Quaternion, Vector

args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
render = "--render" in args
paths = [arg for arg in args if arg != "--render"]
repo = Path(__file__).resolve().parents[2]
source = Path(paths[0]).resolve() if paths else repo / "web/public/models/shared_player_archer_a.glb"
output = Path(paths[1]).resolve() if len(paths) > 1 else repo / "web/public/models/shared_npc_anim_talk.glb"
output.parent.mkdir(parents=True, exist_ok=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(source))
arm = [o for o in bpy.data.objects if o.type == "ARMATURE"][0]
sc = bpy.context.scene; sc.render.fps = 24
base = bpy.data.actions["Idle_11"]; BL = int(base.frame_range[1])  # 45
N = 2 * BL  # 90 frames = 3.75 s, two idle cycles so the loop closes on itself
arm.animation_data.action = base
P = "mixamorig:"
order = [b.name for b in arm.data.bones]

def ss(x):
    x = max(0.0, min(1.0, x))
    return x * x * (3 - 2 * x)

def env(f, a, b, ramp=9):
    return ss((f - a) / ramp) * (1 - ss((f - (b - ramp)) / ramp))

def rot(axis, deg):
    return Quaternion(Vector(axis).normalized(), math.radians(deg)).to_matrix().to_4x4()

def gestures(f):
    t = f / sc.render.fps
    R = {}
    r = env(f, 6, 46); l = env(f, 50, 86)
    beat_r = math.sin(2 * math.pi * 1.6 * t) * 7 * r
    beat_l = math.sin(2 * math.pi * 1.6 * t + 1) * 6 * l
    R[P+"RightArm"] = [((1,0,0), -22 * r), ((0,1,0), -8 * r)]
    R[P+"RightForeArm"] = [((1,0,0), -62 * r + beat_r), ("bone", 55 * r)]
    R[P+"RightHand"] = [((1,0,0), 12 * r)]
    R[P+"LeftArm"] = [((1,0,0), -24 * l), ((0,1,0), 8 * l)]
    R[P+"LeftForeArm"] = [((1,0,0), -66 * l + beat_l), ("bone", -55 * l)]
    R[P+"LeftHand"] = [((1,0,0), 10 * l)]
    nod = sum(math.exp(-((f - c) / 4.0) ** 2) for c in (18, 32, 62, 76)) * 5
    R[P+"Head"] = [((1,0,0), nod), ((0,0,1), 6 * (l - r))]
    R[P+"Neck"] = [((1,0,0), nod * 0.4)]
    R[P+"Spine2"] = [((0,0,1), 5 * (l - r)), ((1,0,0), 2.5 * max(r, l))]
    return R

rest = {b.name: b.matrix_local.copy() for b in arm.data.bones}
parent = {b.name: (b.parent.name if b.parent else None) for b in arm.data.bones}
frames = []
for f in range(N + 1):
    sc.frame_set(f % BL); bpy.context.view_layer.update()
    old = {n: arm.pose.bones[n].matrix.copy() for n in order}
    new = {}
    G = gestures(f)
    for n in order:
        p = parent[n]
        M = (new[p] @ old[p].inverted() @ old[n]) if p else old[n].copy()
        head = M.translation.copy()
        for axis, deg in G.get(n, []):
            if abs(deg) < 1e-6: continue
            ax = (M.to_3x3() @ Vector((0, 1, 0))) if axis == "bone" else Vector(axis)
            M = Matrix.Translation(head) @ rot(ax, deg) @ Matrix.Translation(-head) @ M
        new[n] = M
    basis = {}
    for n in order:
        p = parent[n]
        restRel = (rest[p].inverted() @ rest[n]) if p else rest[n]
        parentM = new[p] if p else Matrix.Identity(4)
        basis[n] = (parentM @ restRel).inverted() @ new[n]
    frames.append(basis)
arm.animation_data.action = None
for f, basis in enumerate(frames):
    for n in order:
        pb = arm.pose.bones[n]; pb.rotation_mode = "QUATERNION"
        loc, q, _ = basis[n].decompose()
        pb.rotation_quaternion = q; pb.keyframe_insert("rotation_quaternion", frame=f)
        if n == P + "Hips": pb.location = loc; pb.keyframe_insert("location", frame=f)
talk = arm.animation_data.action; talk.name = "Talk"
if render:
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam")); sc.collection.objects.link(cam); sc.camera = cam
    cam.location = (1.5, -3.2, 1.4); d = Vector((0, 0, 1.0)) - cam.location; cam.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN")); sc.collection.objects.link(sun); sun.rotation_euler = (0.8, 0.2, 0.6)
    sc.render.engine = "BLENDER_WORKBENCH"; sc.render.resolution_x = 360; sc.render.resolution_y = 480
    for f in (0, 14, 26, 40, 66, 78):
        sc.frame_set(f); sc.render.filepath = str(output.parent / f"{output.stem}_{f:02d}.png"); bpy.ops.render.render(write_still=True)
for a in list(bpy.data.actions):
    if a != talk: bpy.data.actions.remove(a)
for o in list(bpy.data.objects):
    if o.type != "ARMATURE": bpy.data.objects.remove(o, do_unlink=True)
bpy.ops.export_scene.gltf(filepath=str(output), export_format="GLB", export_animations=True, export_animation_mode="ACTIONS", export_skins=True, export_morph=False)
print("DONE frames", N + 1, "dur", N / sc.render.fps, "output", output)
