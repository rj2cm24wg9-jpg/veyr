"""A figure that comes with bones and clips of its own, but in a dozen paints and far too many triangles, becomes a body for the game.

blender --background --python tools/asset-pipeline/figures/rigged.py -- <figures.json> <name,name> <raw dir> <stage dir>

Writes <stage dir>/<name>.glb as figure.py does, and <name>.coat.glb with its paints baked into one coat, which pack.mjs then paints on.
"""
import bmesh, bpy, json, math, os, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from figure import crumbs, shade, within

BONES = {"Hips": "hips", "Spine": "spine", "Spine1": "belly", "Spine2": "chest", "Neck": "neck", "Head": "head", "Jaw": "jaw"}
for side, s in (("Left", "l"), ("Right", "r")):
    for a, b in (("Shoulder", "collar"), ("Arm", "upperarm"), ("ForeArm", "lowerarm"), ("Hand", "hand"), ("UpLeg", "upperleg"), ("Leg", "lowerleg"), ("Foot", "foot")): BONES[side + a] = f"{b}.{s}"


def load(path):
    bpy.ops.wm.read_factory_settings(use_empty=True); bpy.context.scene.render.fps = 30
    bpy.ops.import_scene.gltf(filepath=path); arm = next(o for o in bpy.data.objects if o.type == "ARMATURE")
    parts = [o for o in bpy.data.objects if o.type == "MESH" and any(m.type == "ARMATURE" for m in o.modifiers)]
    for o in [o for o in bpy.data.objects if o.type == "MESH" and o not in parts]: bpy.data.objects.remove(o)
    for pb in arm.pose.bones: pb.custom_shape = None
    return arm, parts


def only(*objs):
    bpy.context.view_layer.update()
    for o in [o for o in bpy.context.view_layer.objects if o]: o.select_set(o in objs)
    bpy.context.view_layer.objects.active = objs[-1]


def one(parts, arm):
    """All its parts as one skin in the pose it was modelled in."""
    only(*parts); bpy.ops.object.join(); o = bpy.context.view_layer.objects.active; o.modifiers.clear(); w = o.matrix_world.copy(); o.parent = None; o.data.transform(w); o.matrix_world.identity(); return o


def light(high, spec):
    """The same skin with a tenth of the triangles, unfolded on one sheet."""
    o = high.copy(); o.data = high.data.copy(); bpy.context.scene.collection.objects.link(o); me = o.data
    if me.has_custom_normals: only(o); bpy.ops.mesh.customdata_custom_splitnormals_clear()
    bm = bmesh.new(); bm.from_mesh(me); paints = [m.name if m else "" for m in me.materials]
    gone = [f for f in bm.faces if any(d.get("of", paints[f.material_index]) == paints[f.material_index] and within(d, np.array(f.calc_center_median())[None])[0] for d in spec.get("drop", []))]; bmesh.ops.delete(bm, geom=gone, context="FACES")
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=2e-5); crumbs(bm, spec.get("crumbs", 12)); bm.to_mesh(me); bm.free()
    m = o.modifiers.new("fewer", "DECIMATE"); m.ratio = spec.get("tris", 10000) / sum(len(p.vertices) - 2 for p in me.polygons); m.use_collapse_triangulate = True
    only(o); bpy.ops.object.modifier_apply(modifier="fewer"); me = o.data; me.materials.clear()
    for p in me.polygons: p.use_smooth = True; p.material_index = 0
    while me.uv_layers: me.uv_layers.remove(me.uv_layers[0])
    me.uv_layers.new(name="coat"); bpy.ops.object.mode_set(mode="EDIT"); bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(spec.get("fold", 72)), island_margin=.0035, area_weight=.0, correct_aspect=True, scale_to_bounds=False); bpy.ops.object.mode_set(mode="OBJECT"); return o


def bake(high, low, size=2048):
    sc = bpy.context.scene; sc.render.engine = "CYCLES"; sc.cycles.device = "CPU"; sc.cycles.samples = 1; sc.cycles.use_denoising = False
    mat = bpy.data.materials.new("coat"); mat.use_nodes = True; low.data.materials.append(mat); T = mat.node_tree; node = T.nodes.new("ShaderNodeTexImage"); T.nodes.active = node; got = {}
    for kind, colour in (("DIFFUSE", True), ("NORMAL", False), ("ROUGHNESS", False)):
        img = bpy.data.images.new(kind.lower(), size, size, alpha=False, is_data=not colour); node.image = img; only(high, low)
        bpy.ops.object.bake(type=kind, pass_filter={"COLOR"}, use_selected_to_active=True, cage_extrusion=.012, max_ray_distance=.03, margin=10, margin_type="EXTEND", normal_space="TANGENT"); got[kind] = img
    px = np.empty(size * size * 4, np.float32); got["ROUGHNESS"].pixels.foreach_get(px); px = px.reshape(-1, 4); px[:, 0], px[:, 2] = 1, 0; got["ROUGHNESS"].pixels.foreach_set(px.ravel())  # roughness in green, no metal
    bsdf = next(n for n in T.nodes if n.type == "BSDF_PRINCIPLED"); T.nodes.remove(node); tex = {k: T.nodes.new("ShaderNodeTexImage") for k in got}
    for k, n in tex.items(): n.image = got[k]; got[k].pack()
    T.links.new(tex["DIFFUSE"].outputs[0], bsdf.inputs["Base Color"]); nm = T.nodes.new("ShaderNodeNormalMap"); T.links.new(tex["NORMAL"].outputs[0], nm.inputs["Color"]); T.links.new(nm.outputs[0], bsdf.inputs["Normal"])
    sep = T.nodes.new("ShaderNodeSeparateColor"); T.links.new(tex["ROUGHNESS"].outputs[0], sep.inputs[0]); T.links.new(sep.outputs[1], bsdf.inputs["Roughness"]); T.links.new(sep.outputs[2], bsdf.inputs["Metallic"])


def bones(arm, o):
    """Fingers go with the hand and toes with the foot; the rest take the names the game's own bodies use."""
    keep = lambda b: b.name.split(":")[-1] in BONES; home = {}
    for b in arm.data.bones:
        up = b
        while up and not keep(up): up = up.parent
        home[b.name] = up.name
    idx = {g.index: g.name for g in o.vertex_groups}; W = [{} for _ in o.data.vertices]
    for v in o.data.vertices:
        for g in v.groups: q = home[idx[g.group]]; W[v.index][q] = W[v.index].get(q, 0) + g.weight
    o.vertex_groups.clear(); groups = {q: o.vertex_groups.new(name=BONES[q.split(":")[-1]]) for q in sorted(set(home.values()))}
    for i, w in enumerate(W):
        top = sorted(w.items(), key=lambda x: -x[1])[:4]; s = sum(x for _, x in top) or 1
        for q, x in top: groups[q].add([i], x / s, "REPLACE")
    only(arm); bpy.ops.object.mode_set(mode="EDIT")
    for q in [q for q, h in home.items() if q != h]: arm.data.edit_bones.remove(arm.data.edit_bones[q])
    bpy.ops.object.mode_set(mode="OBJECT")
    new = {b.name: BONES[b.name.split(":")[-1]] for b in arm.data.bones}
    for b in list(arm.data.bones): b.name = new[b.name]
    for act in bpy.data.actions:  # Blender follows a renamed bone only in the clip that is playing
        for bag in [bag for layer in act.layers for strip in layer.strips for bag in strip.channelbags]:
            for fc in list(bag.fcurves):
                q = fc.data_path.split('"')[1] if '"' in fc.data_path else None
                if q in new: fc.data_path = fc.data_path.replace(q, new[q])
                elif q not in new.values(): bag.fcurves.remove(fc)  # a finger's
    o.parent = arm; o.matrix_parent_inverse = arm.matrix_world.inverted(); o.modifiers.new("rig", "ARMATURE").object = arm


def repaint(paint):
    """Gives a cloth or a skin another colour, by the name of its paint: {"Blouse": "#59605c"}. Its weave and stains stay."""
    for name, colour in paint.items():
        m = bpy.data.materials[name]; T = m.node_tree; slot = next(n for n in T.nodes if n.type == "BSDF_PRINCIPLED").inputs["Base Color"]; n = int(colour[1:], 16); lin = [((v / 255 + .055) / 1.055) ** 2.4 if v > 10 else v / 3294 for v in (n >> 16, n >> 8 & 255, n & 255)]
        mix = T.nodes.new("ShaderNodeMix"); mix.data_type, mix.blend_type = "RGBA", "MULTIPLY"; mix.inputs[0].default_value = 1; A, B, out = mix.inputs[6], mix.inputs[7], mix.outputs[2]; B.default_value = (*lin, 1)
        if slot.links: T.links.new(slot.links[0].from_socket, A)
        else: A.default_value = slot.default_value
        T.links.new(out, slot)


def make(name, spec, raw, stage):
    arm, parts = load(f"{raw}/{spec['src']}"); repaint(spec.get("paint", {})); arm.data.pose_position = "REST"; clips = [a.name for a in bpy.data.actions]; high = one(parts, arm); was = sum(len(p.vertices) - 2 for p in high.data.polygons)
    low = light(high, spec); bake(high, low); only(low); bpy.ops.export_scene.gltf(filepath=f"{stage}/{name}.coat.glb", export_format="GLB", use_selection=True, export_animations=False, export_skins=False, export_image_format="AUTO")
    bpy.data.objects.remove(high); bones(arm, low); low.name = name; low.data.name = name; shade(low); arm.data.pose_position = "POSE"; low.data.materials.clear(); only(arm, low)
    bpy.ops.export_scene.gltf(filepath=f"{stage}/{name}.glb", export_format="GLB", use_selection=True, export_yup=True, export_animations=True, export_animation_mode="NLA_TRACKS" if arm.animation_data and arm.animation_data.nla_tracks else "ACTIONS", export_materials="NONE", export_texcoords=True, export_normals=True, export_attributes=True, export_force_sampling=True, export_frame_step=2, export_optimize_animation_size=True)
    print("FIGURE", name, was, "to", len(low.data.polygons), "triangles", len(arm.data.bones), "bones", clips, flush=True)


if __name__ == "__main__":
    spec_file, only_these, raw, stage = sys.argv[sys.argv.index("--") + 1:][:4]; specs = json.load(open(spec_file)); os.makedirs(stage, exist_ok=True)
    for name in only_these.split(","): make(name, specs[name], raw, stage)
