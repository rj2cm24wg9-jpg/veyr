"""Rigs and animates the boar and the mire crocodile (both shipped still) and writes one file for each.

blender --background --python scripts/beasts/animate.py -- <models dir> <stage dir> [<preview dir>]

The boar gets a skeleton and skin weights; the crocodile keeps its own. Both get the clips play/mobs.ts already asks an
animal for: Idle, Walk, Gallop, Eating, Attack, Idle_HitReact_Left, Death. Textures, and the boar's lighter mesh for Low, are pack.mjs.
The crocodile's lighter mesh is made here and needs <models dir>/caiman_coat.png (coat.mjs).
In Blender both animals face -Y, with +X on their left.
"""
import bmesh, bpy, math, sys
from mathutils import Matrix, Vector

args = sys.argv[sys.argv.index("--") + 1:]
SRC, OUT, PREVIEW = args[0], args[1], (args[2] if len(args) > 2 else None)
FPS = 24
TAU = math.tau
sin, cos = math.sin, math.cos


def ease(t, a, b):
    t = max(0.0, min(1.0, (t - a) / (b - a)))
    return t * t * (3 - 2 * t)


def bump(t, a, m, b):
    """0 at a, 1 at m, 0 at b."""
    return ease(t, a, m) * (1 - ease(t, m, b))


# ---------------------------------------------------------------- the boar's skeleton: name, parent, head, tail, reach
def boar_bones():
    b = [
        ("root", None, (0, .1, 0), (0, .1, .15), 0),
        ("hips", "root", (0, .18, .66), (0, .55, .68), .24),
        ("chest", "hips", (0, .18, .66), (0, -.2, .66), .24),
        ("head", "chest", (0, -.3, .7), (0, -.62, .58), .15),
        ("snout", "head", (0, -.62, .56), (0, -.82, .5), .06),
        ("tail", "hips", (0, .7, .72), (0, .77, .55), .02),
        ("tail2", "tail", (0, .77, .55), (0, .82, .37), .02),
    ]
    for s, x in (("L", .12), ("R", -.12)):
        b += [
            (f"fore{s}", "chest", (x, -.17, .56), (x, -.12, .36), .075),
            (f"foreLow{s}", f"fore{s}", (x, -.12, .36), (x, -.11, .1), .035),
            (f"foreHoof{s}", f"foreLow{s}", (x, -.11, .1), (x, -.16, 0), .03),
            (f"hind{s}", "hips", (x, .48, .62), (x, .43, .42), .1),
            (f"hindLow{s}", f"hind{s}", (x, .43, .42), (x, .65, .26), .05),
            (f"hindHoof{s}", f"hindLow{s}", (x, .65, .26), (x, .59, 0), .035),
        ]
    return b


def segment_distance(p, a, b):
    ab = b - a
    t = max(0, min(1, (p - a).dot(ab) / ab.length_squared))
    return (p - (a + ab * t)).length


def rig_boar(mesh):
    bones = boar_bones()
    arm = bpy.data.objects.new("rig", bpy.data.armatures.new("rig"))
    bpy.context.scene.collection.objects.link(arm)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="EDIT")
    for name, parent, head, tail, _ in bones:
        e = arm.data.edit_bones.new(name)
        e.head, e.tail = head, tail
        if parent:
            e.parent = arm.data.edit_bones[parent]
    bpy.ops.object.mode_set(mode="OBJECT")
    groups = {n: mesh.vertex_groups.new(name=n) for n, *_ in bones}
    for v in mesh.data.vertices:
        p = v.co
        w = {}
        for name, _, a, b, reach in bones:
            if not reach:
                continue
            leg = name.startswith(("fore", "hind"))
            if leg and (p.x > 0) != name.endswith("L"):
                continue
            d = max(.004, segment_distance(p, Vector(a), Vector(b)) - reach)
            k = d ** -2.6
            if leg:
                k *= 1 - ease(p.z, .42, .64)  # the shoulder and the flank move with the body
            elif name in ("hips", "chest"):
                k *= ease(p.z, .2, .44)
            elif name.startswith("tail"):
                k *= ease(p.y, .7, .75)
            else:
                k *= 1 - ease(p.y, -.42, -.26)
            w[name] = k
        top = sorted(w.items(), key=lambda i: -i[1])[:4]
        total = sum(k for _, k in top)
        for name, k in top:
            if k / total > .01:
                groups[name].add([v.index], k / total, "REPLACE")
    mesh.parent = arm
    mesh.modifiers.new("rig", "ARMATURE").object = arm
    return arm


# ---------------------------------------------------------------- clips: a pose is {bone: (pitch, yaw, roll) degrees, "@": (x, y, z)}
def boar_clips():
    def gait(t, reach, lift, order, body):
        pose = {}
        for leg, phase in order.items():
            a = TAU * (t + phase)
            fold = max(0, cos(a)) * lift  # the leg folds while it swings forward
            fore = leg.startswith("fore")
            pose[leg] = (sin(a) * reach, 0, 0)
            pose[leg[:4] + "Low" + leg[4:]] = (fold if fore else -fold * .8, 0, 0)
            pose[leg[:4] + "Hoof" + leg[4:]] = (fold * .7, 0, 0)
        pose.update(body(t))
        return pose

    walk = {"foreL": 0, "hindR": .06, "foreR": .5, "hindL": .56}
    run = {"foreL": 0, "foreR": .12, "hindL": .5, "hindR": .62}

    def idle(t):
        s = sin(TAU * t)
        flick = bump(t, .55, .6, .65) + bump(t, .66, .7, .75)
        return {"chest": (s * .8, 0, 0), "head": (3 + s * 2, sin(TAU * t * 1) * 5, 0), "tail": (0, flick * 40, 0), "tail2": (0, flick * 30, 0), "@": (0, 0, s * .004)}

    def eating(t):
        root = sin(TAU * t * 4)
        side = sin(TAU * t)
        return {"chest": (7, 0, 0), "head": (34 + root * 4, side * 14, 0), "snout": (root * 6 - 4, 0, 0), "foreL": (-7, 0, 0), "foreR": (-7, 0, 0), "tail": (0, sin(TAU * t * 2) * 22, 0), "@": (0, 0, -.012)}

    def attack(t):
        # to 0.35 it sinks and paws, then drives up through the tusks (mobs.ts strikes from 0.35 to 0.8)
        down = ease(t, 0, .3) * (1 - ease(t, .35, .46))
        up = bump(t, .35, .5, .95)
        paw = sin(TAU * t * 10) * ease(t, .04, .1) * (1 - ease(t, .28, .34))
        return {
            "hips": (-3 * down - 4 * up, 0, 0), "chest": (9 * down - 9 * up, 0, 0), "head": (24 * down - 40 * up, 14 * up, -10 * up),
            "foreL": (-10 * down - 20 * up, 0, 0), "foreLowL": (4 * down + 16 * up, 0, 0),
            "foreR": (-10 * down + 16 * paw - 24 * up, 0, 0), "foreLowR": (4 * down + 20 * max(0, paw) + 20 * up, 0, 0),
            "hindL": (8 * down + 18 * up, 0, 0), "hindR": (8 * down + 14 * up, 0, 0), "tail": (50 * down + 70 * up, 0, 0), "@": (0, .05 * down - .12 * up, -.03 * down + .015 * up),
        }

    def hit(t):
        k = bump(t, 0, .22, 1)
        return {"hips": (0, -6 * k, 5 * k), "chest": (-5 * k, 10 * k, 6 * k), "head": (-16 * k, 26 * k, 10 * k), "foreL": (12 * k, 0, 0), "foreR": (-10 * k, 0, 0), "tail": (40 * k, 0, 0), "@": (-.03 * k, .04 * k, -.02 * k)}

    def death(t):
        buckle, fall, rest = ease(t, 0, .35), ease(t, .25, .75), bump(t, .72, .8, .95)
        limp = ease(t, .5, 1)
        pose = {"root": (0, 0, 86 * fall - 5 * rest), "head": (20 * buckle - 12 * limp, 0, 10 * limp), "tail": (20 * buckle, 0, 0), "@": (0, 0, .285 * fall - .1 * buckle * (1 - fall))}
        for leg, a, b in (("foreL", -34, 58), ("foreR", -22, 40), ("hindL", 20, -34), ("hindR", 30, -50)):
            pose[leg] = (a * buckle * (1 - .5 * limp), 0, 0)
            pose[leg[:4] + "Low" + leg[4:]] = (b * buckle * (1 - .6 * limp), 0, 0)
        return pose

    return {
        "Idle": (3.0, True, idle), "Eating": (3.2, True, eating),
        "Walk": (.9, True, lambda t: gait(t, 21, 34, walk, lambda t: {"chest": (sin(TAU * 2 * t) * 1.5, 0, sin(TAU * t) * 2), "head": (4 - sin(TAU * 2 * t + .6) * 3, 0, 0), "tail": (0, sin(TAU * t) * 18, 0), "@": (0, 0, sin(TAU * 2 * t) * .008)})),
        "Gallop": (.46, True, lambda t: gait(t, 40, 62, run, lambda t: {"hips": (sin(TAU * t + 2.6) * 8, 0, 0), "chest": (sin(TAU * t) * 9, 0, 0), "head": (10 - sin(TAU * t + .5) * 9, 0, 0), "tail": (58 + sin(TAU * t) * 12, 0, 0), "@": (0, 0, .03 + sin(TAU * t + 1) * .035)})),
        "Attack": (1.0, False, attack), "Idle_HitReact_Left": (.6, False, hit), "Death": (1.3, False, death),
    }


CROC_LEGS = {"FL": ("Bone_028", "Bone_027", "Bone_026"), "FR": ("Bone_033", "Bone_032", "Bone_031"), "HL": ("Bone_012", "Bone_011", "Bone_010"), "HR": ("Bone_017", "Bone_016", "Bone_015")}
CROC_TAIL = ("Bone_023", "Bone_022", "Bone_021", "Bone_020", "Bone_019")


def croc_clips():
    def tail(pose, swing, lag, t, lift=0):
        for i, b in enumerate(CROC_TAIL):
            pose[b] = (lift, swing * sin(TAU * t - i * lag), 0)

    def crawl(t, reach, lift, sway):
        pose = {"Bone_007": (0, sin(TAU * t) * sway, 0), "Bone_006": (0, sin(TAU * t) * sway, 0), "Bone_005": (0, sin(TAU * t) * sway * .6, 0), "Bone_038": (0, -sin(TAU * t) * sway * 1.6, 0), "@": (0, 0, .1 + abs(sin(TAU * t)) * .05)}
        for leg, phase in (("FL", 0), ("HR", .05), ("FR", .5), ("HL", .55)):
            a = TAU * (t + phase)
            side = 1 if leg.endswith("L") else -1
            up = max(0, cos(a)) * lift
            hip, knee, _ = CROC_LEGS[leg]
            pose[hip] = (0, -side * sin(a) * reach, -side * up)
            pose[knee] = (0, -side * sin(a) * reach * .35, side * up * .5)
        tail(pose, sway * 1.5, .7, t)
        return pose

    def idle(t):
        s = sin(TAU * t)
        pose = {"Bone_006": (s * .8, 0, 0), "Bone_038": (s * -1.5, sin(TAU * t) * 4, 0), "@": (0, 0, 0)}
        tail(pose, 3, .8, t)
        return pose

    def eating(t):
        g = sin(TAU * t * 3)
        pose = {"Bone_038": (12 + g * 5, sin(TAU * t) * 9, 0), "Bone_037": (g * 5, 0, sin(TAU * t * 2) * 9)}
        tail(pose, 4, .8, t)
        return pose

    def attack(t):
        back = ease(t, 0, .3) * (1 - ease(t, .35, .44))
        snap = bump(t, .35, .48, .95)
        shake = sin(TAU * (t - .48) * 7) * ease(t, .48, .54) * (1 - ease(t, .74, .92))
        pose = {
            "Bone_006": (-5 * back + 2 * snap, 10 * back - 6 * snap, 0), "Bone_005": (-9 * back + 5 * snap, 12 * back - 8 * snap, 0),
            "Bone_038": (-17 * back + 10 * snap, 13 * back - 14 * snap + shake * 13, 0), "Bone_037": (-12 * back + 9 * snap, shake * 8, shake * 9),
            "@": (0, .35 * back - .75 * snap, .16 * back + .1 * snap),
        }
        for leg in ("HL", "HR"):
            side = 1 if leg == "HL" else -1
            pose[CROC_LEGS[leg][0]] = (0, side * (14 * back - 26 * snap), 0)
        for leg in ("FL", "FR"):
            side = 1 if leg == "FL" else -1
            pose[CROC_LEGS[leg][0]] = (0, side * (-12 * back + 24 * snap), 0)
        for i, b in enumerate(CROC_TAIL):  # the tail winds up one way and lashes round the other
            pose[b] = (0, -15 * back + 21 * bump(t, .35 + i * .02, .52 + i * .03, .98), 0)
        return pose

    def hit(t):
        k = bump(t, 0, .22, 1)
        pose = {"Bone_005": (-5 * k, 9 * k, 0), "Bone_038": (-10 * k, 17 * k, 9 * k), "@": (-.08 * k, .14 * k, 0)}
        for b in CROC_TAIL:
            pose[b] = (0, 8 * k, 0)
        return pose

    def death(t):
        rear, roll, limp = bump(t, 0, .2, .45), ease(t, .2, .72), ease(t, .6, 1)
        pose = {"Bone_000": (0, 0, 172 * roll), "Bone_038": (-18 * rear + 9 * limp, 12 * limp, 0), "@": (0, 0, .55 * bump(t, .15, .45, .8) - .12 * roll)}
        for leg, (hip, knee, _) in CROC_LEGS.items():
            side = 1 if leg.endswith("L") else -1
            pose[hip] = (0, 0, side * (26 * sin(TAU * t * 3) * (1 - limp) + 10 * limp) * roll)
            pose[knee] = (0, 0, -side * 22 * limp)
        for i, b in enumerate(CROC_TAIL):
            pose[b] = (0, 16 * sin(TAU * t * 1.5 - i * .7) * (1 - limp) + 7 * limp, 0)
        return pose

    return {
        "Idle": (4.0, True, idle), "Eating": (3.0, True, eating), "Walk": (1.5, True, lambda t: crawl(t, 24, 20, 6)), "Gallop": (.75, True, lambda t: crawl(t, 32, 26, 9)),
        "Attack": (1.2, False, attack), "Idle_HitReact_Left": (.6, False, hit), "Death": (1.8, False, death),
    }


def bake(arm, clips, root):
    """Keys every bone a clip uses. Turns are about the animal's own axes: pitch (nose down +), yaw (to its left +), roll."""
    arm.animation_data_create()
    names = {b for _, _, f in clips.values() for i in range(5) for b in f(i / 4) if b != "@"} | {root}
    inv = arm.matrix_world.to_3x3().normalized().inverted()
    to_local = arm.matrix_world.inverted().to_3x3()
    for clip, (seconds, loop, f) in clips.items():
        action = bpy.data.actions.new(clip)
        action.use_fake_user = True
        arm.animation_data.action = action
        steps = max(8, round(seconds * (12 if seconds > .8 else 20)))
        for i in range(steps + 1):
            t = i / steps
            pose = f(0.0 if loop and i == steps else t)
            frame = 1 + t * seconds * FPS
            for name in sorted(names):
                pb = arm.pose.bones[name]
                pitch, yaw, roll = (math.radians(a) for a in pose.get(name, (0, 0, 0)))
                turn = Matrix.Rotation(yaw, 3, "Z") @ Matrix.Rotation(pitch, 3, "X") @ Matrix.Rotation(roll, 3, "Y")
                rest = inv @ Matrix.Identity(3)
                world = rest @ turn @ rest.inverted()
                bone = pb.bone.matrix_local.to_3x3()
                pb.rotation_mode = "QUATERNION"
                q = (bone.inverted() @ world @ bone).to_quaternion()
                if i and q.dot(pb.rotation_quaternion) < 0:
                    q.negate()
                pb.rotation_quaternion = q
                pb.keyframe_insert("rotation_quaternion", frame=frame)
                if name == root:
                    pb.location = bone.inverted() @ (to_local @ Vector(pose.get("@", (0, 0, 0))))
                    pb.keyframe_insert("location", frame=frame)
        track = arm.animation_data.nla_tracks.new()
        track.name = clip
        track.strips.new(clip, 1, action)
        track.mute = True
    arm.animation_data.action = None
    for pb in arm.pose.bones:
        pb.matrix_basis = Matrix()


def tris(mesh):
    mesh.data.calc_loop_triangles()
    return len(mesh.data.loop_triangles)


def light_copy(mesh, target, coat, out, up=1, reach=.12, layers=False):
    """A welded, reduced copy with a clean unwrap, the old colours baked onto one small texture (`out`).
    `up`: the axis its length runs along, 1 (Y) seen from above and below, 2 (Z) seen from front and back.
    `layers`: unwrapped piece by piece instead, for a body with something worn behind or over it."""
    low = mesh.copy()
    low.data = mesh.data.copy()
    bpy.context.scene.collection.objects.link(low)
    for o in bpy.context.selected_objects:
        o.select_set(False)
    bpy.context.view_layer.objects.active = low
    low.select_set(True)
    if low.data.has_custom_normals:
        bpy.ops.mesh.customdata_custom_splitnormals_clear()
    bm = bmesh.new()
    bm.from_mesh(low.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=.002)
    bm.to_mesh(low.data)
    bm.free()
    m = low.modifiers.new("low", "DECIMATE")
    m.ratio = target / tris(low)
    bpy.ops.object.modifier_move_to_index(modifier="low", index=0)
    bpy.ops.object.modifier_apply(modifier="low")
    bpy.ops.object.shade_smooth()
    # seen flat: one face fills the left half of the texture and the other the right, one seam round the edge
    at = low.matrix_world
    pts = [at @ v.co for v in low.data.vertices]
    mid = 0 if up == 1 else (max(p.z for p in pts) + min(p.z for p in pts)) / 2
    span = max(max(abs(p.x) for p in pts) * 2, max(abs(p[up] - mid) for p in pts)) * 2.04
    turn = at.to_3x3().inverted().transposed()
    uv = low.data.uv_layers.active.data
    for f in low.data.polygons:
        n = (turn @ f.normal).normalized()
        side = .25 if (n.z > -.2 if up == 1 else n.y < .1) else .75
        for i in f.loop_indices:
            p = pts[low.data.loops[i].vertex_index]
            uv[i].uv = (side + p.x / span, .5 + (p[up] - mid) / span)
    if layers:
        bpy.ops.object.mode_set(mode="EDIT")
        bpy.ops.mesh.select_all(action="SELECT")
        bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=.006)
        bpy.ops.object.mode_set(mode="OBJECT")

    def paint(obj, image, glow):
        mat = bpy.data.materials.new(image.name)
        mat.use_nodes = True
        nodes, links = mat.node_tree.nodes, mat.node_tree.links
        node = nodes.new("ShaderNodeTexImage")
        node.image = image
        if glow:
            e = nodes.new("ShaderNodeEmission")
            links.new(node.outputs["Color"], e.inputs["Color"])
            links.new(e.outputs["Emission"], next(n for n in nodes if n.type == "OUTPUT_MATERIAL").inputs["Surface"])
        nodes.active = node
        obj.data.materials.clear()
        obj.data.materials.append(mat)

    paint(mesh, bpy.data.images.load(coat), True)
    image = bpy.data.images.new("light", 512, 512)
    paint(low, image, False)
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    sc.cycles.samples = 1
    mesh.select_set(True)
    bpy.ops.object.bake(type="EMIT", use_selected_to_active=True, cage_extrusion=reach, max_ray_distance=reach * 2.5, margin=6)
    image.filepath_raw, image.file_format = out, "PNG"
    image.save()
    called = mesh.name
    bpy.data.objects.remove(mesh)
    low.name = called
    low.data.materials.clear()
    return low


def export(path):
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", export_yup=True, export_animations=True, export_animation_mode="NLA_TRACKS", export_materials="NONE", export_texcoords=True, export_normals=True, export_optimize_animation_size=True, export_force_sampling=True, export_frame_step=2)


def preview(name, arm, clips):
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    sc.cycles.samples = 4
    sc.render.resolution_x, sc.render.resolution_y = 300, 220
    sc.world = bpy.data.worlds.new("w")
    sc.world.use_nodes = True
    sc.world.node_tree.nodes["Background"].inputs[0].default_value = (.5, .5, .55, 1)
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.data.energy, sun.rotation_euler = 3, (.6, .5, 0)
    sc.collection.objects.link(sun)
    size, mid = (2.3, .5) if name == "boar" else (9.5, 1.0)
    floor = bpy.data.objects.new("floor", bpy.data.meshes.new("floor"))
    floor.data.from_pydata([(-20, -20, 0), (20, -20, 0), (20, 20, 0), (-20, 20, 0)], [], [(0, 1, 2, 3)])
    sc.collection.objects.link(floor)
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    sc.collection.objects.link(cam)
    cam.data.type, cam.data.ortho_scale, sc.camera = "ORTHO", size, cam
    d = Vector((1, -.55, .45)).normalized()
    cam.location = Vector((0, 0, mid)) + d * 30
    cam.rotation_euler = d.to_track_quat("Z", "Y").to_euler()
    for clip, (seconds, _, _) in clips.items():
        arm.animation_data.action = bpy.data.actions[clip]
        for i in range(6):
            sc.frame_set(1 + round(seconds * FPS * (i / 5 if clip in ("Death", "Attack", "Idle_HitReact_Left") else i / 6)))
            sc.render.filepath = f"{PREVIEW}/{name}_{clip}_{i}.png"
            bpy.ops.render.render(write_still=True)
    arm.animation_data.action = None


def main():
    only = args[3].split(",") if len(args) > 3 else ("boar", "caiman")
    for name, clips, root in (("boar", boar_clips(), "root"), ("caiman", croc_clips(), "Bone_000")):
        if name not in only:
            continue
        bpy.ops.wm.read_factory_settings(use_empty=True)
        bpy.context.scene.render.fps = FPS
        bpy.ops.import_scene.gltf(filepath=f"{SRC}/shared_mob_{name}_a.glb")
        for o in [o for o in bpy.data.objects if o.type == "MESH" and (o.name.startswith("Icosphere") or not o.data.uv_layers)]:
            bpy.data.objects.remove(o)
        mesh = next(o for o in bpy.data.objects if o.type == "MESH")
        mesh.data.materials.clear()
        if name == "boar":
            mesh.data.transform(mesh.matrix_world)
            mesh.matrix_world = Matrix()
            arm = rig_boar(mesh)
        else:
            arm = next(o for o in bpy.data.objects if o.type == "ARMATURE")
            arm.animation_data_clear()
            for pb in arm.pose.bones:
                pb.custom_shape = None
        bake(arm, clips, root)
        if PREVIEW:
            preview(name, arm, clips)
        else:
            export(f"{OUT}/{name}.glb")
            print("BEAST", name, tris(mesh), "triangles", "clips", len(clips), "bones", len(arm.data.bones))
            if name == "caiman":  # its texture is cut into thousands of patches, which any plain reduction tears
                low = light_copy(mesh, 2600, f"{SRC}/caiman_coat.png", f"{OUT}/caiman_light.png")
                export(f"{OUT}/caiman_lod1.glb")
                print("BEAST caiman light", tris(low))


if __name__ == "__main__":
    main()
