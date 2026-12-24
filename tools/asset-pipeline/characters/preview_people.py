"""Quick look at the people: face and full body in one light. blender -b -P preview_people.py -- OUT id[,id] [dress,dress]"""
import bpy, json, math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from mathutils import Vector
from people_lib import DATA, make_person, quiet

quiet()
args = sys.argv[sys.argv.index("--") + 1:]
out, ids = args[0], args[1].split(",")
dress = [d for d in (args[2].split(",") if len(args) > 2 else []) if d]
people = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "people.json")))


def stage():
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"; sc.cycles.device = "CPU"; sc.cycles.samples = 24; sc.cycles.use_denoising = True
    sc.view_settings.view_transform = "AgX"; sc.view_settings.look = "AgX - Medium High Contrast"
    w = bpy.data.worlds.new("w"); sc.world = w; w.use_nodes = True
    bg = w.node_tree.nodes["Background"]; bg.inputs[0].default_value = (0.2, 0.21, 0.25, 1); bg.inputs[1].default_value = 0.8
    for n, e, r, c in (("key", 4.2, (55, 0, -40), (1, .93, .82)), ("rim", 3.2, (60, 0, 155), (.75, .8, 1)), ("fill", .5, (75, 0, 60), (.8, .85, 1))):
        l = bpy.data.lights.new(n, "SUN"); l.energy = e; l.angle = .15; l.color = c
        o = bpy.data.objects.new(n, l); sc.collection.objects.link(o); o.rotation_euler = [math.radians(x) for x in r]
    cam = bpy.data.cameras.new("c"); cam.clip_start = .01
    co = bpy.data.objects.new("c", cam); sc.collection.objects.link(co); sc.camera = co
    return sc, cam, co


for pid in ids:
    bpy.ops.wm.read_factory_settings(use_empty=False)
    bpy.ops.preferences.addon_enable(module="bl_ext.user_default.mpfb")
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o)
    spec = people[pid]
    got = make_person(spec, dress=dress)
    for im in bpy.data.images:
        if im.filepath and "_eye" in im.filepath:
            im.filepath = os.path.join(DATA, "eyes", "materials", spec["eyes"] + "_eye.png"); im.reload()
    sc, cam, co = stage()
    bpy.context.view_layer.update()
    head = got["rig"].matrix_world @ got["rig"].data.bones["mixamorig:Head"].head_local
    top = got["rig"].matrix_world @ got["rig"].data.bones["mixamorig:Head"].tail_local
    face = Vector((0, head.y, head.z + (top.z - head.z) * .42))
    print("PERSON", pid, "head", round(head.z, 3), "top", round(top.z, 3), {k: len(v.data.vertices) for k, v in got.items() if getattr(v, "type", "") == "MESH"})
    for tag, tgt, ang, dist, lens, res in (("face", face, 28, .95, 75, (560, 680)), ("full", Vector((0, 0, .92)), 20, 4.6, 62, (400, 680))):
        t = math.radians(ang); cam.lens = lens; sc.render.resolution_x, sc.render.resolution_y = res
        co.location = tgt + Vector((math.sin(t), -math.cos(t), .02)) * dist
        co.rotation_euler = (tgt - co.location).to_track_quat("-Z", "Y").to_euler()
        sc.render.filepath = f"{out}/{pid}_{tag}.png"; bpy.ops.render.render(write_still=True)
