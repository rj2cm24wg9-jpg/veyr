extends SceneTree
## Turns what `run.mjs --only held` read off the browser game into art/held: every weapon, tool and shield as it lies in a hand.
##   godot --headless --path native-godot --script res://tools/heroes/bake_held.gd -- <OUT folder>
## A thing with a maker of its own is <item>.res, the plain shapes made for this game are together in plain.scn, a mesh each.
## The pictures have to be in art/held and imported before.

const TO := "res://art/held/"
## Without a picture, and yet not made here.
const FOUND: Array[String] = ["wpn_steel_dagger", "arm_home_band_shield", "wpn_oak_longbow", "wpn_horn_recurve", "wpn_ironwood_warbow", "wpn_ember_bow", "arrow"]
## The browser game's hunting bow lies in the hand by its string: here by its wood, like the other four.
const MOVED: Dictionary[String, Vector3] = {"wpn_hunting_bow": Vector3(0, 0, -0.165)}

var _raw: PackedByteArray
var _arrays: Dictionary
var _plain: Dictionary[String, StandardMaterial3D] = {}


func _init() -> void:
	var from := OS.get_cmdline_user_args()[0].path_join("raw/held")
	var meta: Dictionary = JSON.parse_string(FileAccess.get_file_as_string(from + ".json"))
	_raw = FileAccess.get_file_as_bytes(from + ".bin")
	_arrays = meta.arrays
	var set_ := Node3D.new()
	set_.name = "Plain"
	var ids: Array = meta.things.keys()
	ids.sort()
	var count := {}
	for id: String in ids:
		var parts: Array = meta.things[id]
		var painted: bool = parts.any(func(p: Dictionary) -> bool: return p.map)
		var mesh := _painted(id, parts) if painted else _shapes(id, parts)
		count[id] = 0
		for i in mesh.get_surface_count():
			count[id] += mesh.surface_get_array_index_len(i) / 3
		if painted or id in FOUND:
			ResourceSaver.save(mesh, TO + id + ".res", ResourceSaver.FLAG_COMPRESS)
			print(id, " ", count[id])
			continue
		var n := MeshInstance3D.new()
		n.name = id
		n.mesh = mesh
		set_.add_child(n)
		n.owner = set_
		count["plain"] = count.get("plain", 0) + count[id]
	var scene := PackedScene.new()
	scene.pack(set_)
	ResourceSaver.save(scene, TO + "plain.scn", ResourceSaver.FLAG_COMPRESS)
	print("plain ", count.plain, " in ", set_.get_child_count())
	set_.free()
	quit()


func _cut(key: String) -> PackedByteArray:
	var a: Array = _arrays[key]
	return _raw.slice(int(a[1]), int(a[1]) + int(a[2]) * (1 if a[0] == "Uint8Array" else 4))


func _shine(m: StandardMaterial3D, p: Dictionary, picture: Texture2D) -> void:
	if p.glow > 0.0:
		m.emission_enabled = true
		m.emission_energy_multiplier = p.glow
		if picture:
			m.emission_texture = picture
			m.emission_operator = BaseMaterial3D.EMISSION_OP_MULTIPLY
			m.emission = Color.WHITE
		else:
			m.emission = Color(p.light[0], p.light[1], p.light[2])


func _painted(id: String, parts: Array) -> ArrayMesh:
	var mesh := ArrayMesh.new()
	for k in parts.size():
		var p: Dictionary = parts[k]
		if not p.map:
			push_error(id + " is part picture, part plain")
			continue
		var key := "%s/%d" % [id, k]
		var made := SurfaceTool.new()
		made.create_from_arrays(_shape(key, true))
		var m := StandardMaterial3D.new()
		m.albedo_texture = load(TO + id + "_base.webp")
		m.roughness = p.rough
		m.metallic = p.metal
		if p.shine:
			var orm: Texture2D = load(TO + id + "_orm.webp")
			m.roughness = 1.0
			m.metallic = 1.0
			m.roughness_texture = orm
			m.roughness_texture_channel = BaseMaterial3D.TEXTURE_CHANNEL_GREEN
			m.metallic_texture = orm
			m.metallic_texture_channel = BaseMaterial3D.TEXTURE_CHANNEL_BLUE
			m.ao_enabled = true
			m.ao_texture = orm
			m.ao_texture_channel = BaseMaterial3D.TEXTURE_CHANNEL_RED
		if p.normal:
			made.generate_tangents()
			m.normal_enabled = true
			m.normal_texture = load(TO + id + "_normal.webp")
		_shine(m, p, m.albedo_texture)
		made.set_material(m)
		made.commit(mesh)
	return mesh


## Colour at every point; what is metal, what is not and what glows are each one draw. A bow's string is a surface of its own,
## with that name: OwnHands draws it.
func _shapes(id: String, parts: Array) -> ArrayMesh:
	var kinds: Dictionary[String, SurfaceTool] = {}
	for k in parts.size():
		var p: Dictionary = parts[k]
		var key := "%s/%d" % [id, k]
		var a := _shape(key, false)
		var metal := _cut(key + "/metal")
		var f: PackedInt32Array = a[Mesh.ARRAY_INDEX]
		for i in range(0, f.size(), 3):
			var kind := "glow" if p.glow > 0.0 else "metal" if metal[f[i]] else "matt"
			if kind == "glow":
				kind += str(p.light) + str(p.glow)
			if p.string:
				kind = "string" + kind
			if not kinds.has(kind):
				kinds[kind] = SurfaceTool.new()
				kinds[kind].begin(Mesh.PRIMITIVE_TRIANGLES)
				kinds[kind].set_material(_material(kind, p))
			for c in 3:
				var v := f[i + c]
				kinds[kind].set_color(a[Mesh.ARRAY_COLOR][v])
				kinds[kind].set_normal(a[Mesh.ARRAY_NORMAL][v])
				kinds[kind].add_vertex(a[Mesh.ARRAY_VERTEX][v])
	var mesh := ArrayMesh.new()
	for kind in kinds:
		kinds[kind].index()
		kinds[kind].commit(mesh)
		if kind.begins_with("string"):
			mesh.surface_set_name(mesh.get_surface_count() - 1, "string")
	return mesh


func _material(kind: String, p: Dictionary) -> StandardMaterial3D:
	if not _plain.has(kind):
		var m := StandardMaterial3D.new()
		m.vertex_color_use_as_albedo = true
		m.vertex_color_is_srgb = true
		m.roughness = 0.42 if kind == "metal" else 0.84
		m.metallic = 0.85 if kind == "metal" else 0.0
		_shine(m, p, null)
		_plain[kind] = m
	return _plain[kind]


func _shape(key: String, pictured: bool) -> Array:
	var a: Array = []
	a.resize(Mesh.ARRAY_MAX)
	a[Mesh.ARRAY_VERTEX] = Transform3D(Basis.IDENTITY, MOVED.get(key.get_slice("/", 0), Vector3.ZERO)) * _cut(key + "/at").to_vector3_array()
	a[Mesh.ARRAY_NORMAL] = _cut(key + "/normal").to_vector3_array()
	if pictured:
		a[Mesh.ARRAY_TEX_UV] = _cut(key + "/uv").to_vector2_array()
	else:
		var c := _cut(key + "/colour").to_float32_array()
		var colours := PackedColorArray()
		for i in range(0, c.size(), 3):
			colours.append(Color(c[i], c[i + 1], c[i + 2]))
		a[Mesh.ARRAY_COLOR] = colours
	var f := _cut(key + "/face").to_int32_array()
	for i in range(0, f.size(), 3): # the two games see a face from opposite sides
		var b := f[i + 1]
		f[i + 1] = f[i + 2]
		f[i + 2] = b
	a[Mesh.ARRAY_INDEX] = f
	return a
