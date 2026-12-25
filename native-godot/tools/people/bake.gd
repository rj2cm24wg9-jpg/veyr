extends SceneTree
## Turns what run.mjs and thin.mjs read off the browser game into Godot's own files under art/people.
##   godot --headless --path native-godot --script res://tools/people/bake.gd -- <OUT folder> [regex]

const TO := "res://art/people/"
const MeshFile := preload("res://scripts/people/person_mesh.gd")
const FitFile := preload("res://scripts/people/person_fit.gd")
const DataFile := preload("res://scripts/people/person_data.gd")
const MovesFile := preload("res://scripts/people/person_moves.gd")
const WHO: Array[String] = ["hallam", "edric", "aldric", "corin", "isolde"]
## section → which of the wearer's colours it takes (PersonLook.SLOTS)
const SLOT: Dictionary[int, int] = {0: 1, 2: 1, 3: 1, 5: 1, 1: 2, 10: 3, 11: 3, 12: 4, 13: 5, 30: 6, 32: 6, 31: 6, 40: 7, 41: 7, 50: 8, 51: 8, 52: 9, 53: 10}
const HAIR: Array[int] = [50, 51, 52, 53]
## three joints of our own beside the person's: where the right hand, the left hand and the left forearm have what they hold
const HELD: Array[String] = ["GripR", "GripL", "Shield"]
const HOLDER: Array[String] = ["RightHand", "LeftHand", "LeftForeArm"]


class Raw:
	var meta: Dictionary
	var _bytes: PackedByteArray

	func _init(stem: String) -> void:
		meta = JSON.parse_string(FileAccess.get_file_as_string(stem + ".json"))
		_bytes = FileAccess.get_file_as_bytes(stem + ".bin")

	func has(key: String) -> bool:
		return (meta.arrays as Dictionary).has(key)

	func cut(key: String) -> PackedByteArray:
		var a: Array = meta.arrays[key]
		return _bytes.slice(int(a[1]), int(a[1]) + int(a[2]) * (1 if a[0] == "Uint8Array" else 4))

	func part(from: int, count: int) -> PackedInt32Array:
		return _bytes.slice(from, from + count * 4).to_int32_array()

	func floats(key: String) -> PackedFloat32Array:
		return cut(key).to_float32_array()

	func ints(key: String) -> PackedInt32Array:
		return cut(key).to_int32_array()

	## Numbers that are a little rounder than they came (1 part in `grid`): nobody sees it, and the file is half as large.
	func round_to(key: String, grid: float) -> PackedFloat32Array:
		var f := floats(key)
		for i: int in f.size():
			f[i] = roundf(f[i] * grid) / grid
		return f

	func points(key: String, grid: float) -> PackedVector3Array:
		return round_to(key, grid).to_byte_array().to_vector3_array()


var _from: String


func _init() -> void:
	var args := OS.get_cmdline_user_args()
	_from = args[0].path_join("raw")
	var only := RegEx.create_from_string(args[1] if args.size() > 1 else ".")
	DirAccess.make_dir_recursive_absolute(ProjectSettings.globalize_path(TO))
	for who: String in WHO:
		if only.search("person_" + who) and _there("person_" + who):
			_person(who)
		if only.search("moves_" + who):
			_moves(who)
	for f: String in DirAccess.get_files_at(_from):
		if f.begins_with("suit_") and f.ends_with(".thin.json") and only.search(f):
			_suit(f.trim_suffix(".thin.json"))
	quit()


func _there(id: String) -> bool:
	return FileAccess.file_exists(_from.path_join(id + ".json"))


func _save(r: Resource, id: String) -> void:
	var path := TO + id + ".res"
	var err := ResourceSaver.save(r, path, ResourceSaver.FLAG_COMPRESS)
	print("%-24s %6.2f MB%s" % [id, FileAccess.get_file_as_bytes(path).size() / 1e6, "" if err == OK else "  FAILED %d" % err])


func _mesh(raw: Raw, thin: Raw, ids: Array) -> PersonMesh:
	var m: PersonMesh = MeshFile.new()
	for step: float in thin.meta.steps:
		m.steps.append(step)
	var first := 0
	for s: Array in raw.meta.sections:
		var id := int(s[0])
		var count := int(s[1])
		if not ids.is_empty() and not ids.has(id):
			continue
		var k := "%d/" % id
		m.sections.append_array(PackedInt32Array([id, first, count]))
		m.normal.append_array(raw.points(k + "normal", 4096.0))
		m.uv.append_array(raw.round_to(k + "uv", 65536.0).to_byte_array().to_vector2_array())
		m.bones.append_array(raw.ints(k + "bone"))
		m.weights.append_array(raw.floats(k + "weight"))
		if raw.has(k + "kind"):
			m.kind.append_array(raw.cut(k + "kind"))
		var levels: Array = [raw.ints(k + "face")]
		for i: int in m.steps.size():
			var a: Array = thin.meta.faces["%d/%d" % [id, i]]
			levels.append(thin.part(int(a[0]), int(a[1])))
		for l: int in levels.size():
			var f: PackedInt32Array = levels[l]
			for i: int in f.size():
				f[i] += first
			# three goes round a face the other way than Godot does
			for i: int in range(0, f.size(), 3):
				var b := f[i + 1]
				f[i + 1] = f[i + 2]
				f[i + 2] = b
			levels[l] = f
		m.faces[id] = levels
		first += count
	return m


func _marks(raw: Raw, id: int, lift: String) -> PackedByteArray:
	var l := raw.cut(lift)
	var out := PackedByteArray()
	out.resize(l.size() * 4)
	var under := raw.cut("%d/under" % id) if raw.has("%d/under" % id) else PackedByteArray()
	var shade := raw.cut("%d/shade" % id) if raw.has("%d/shade" % id) else PackedByteArray()
	var slot: int = SLOT.get(id, 0) if raw.meta.has("who") else 0
	for i: int in l.size():
		out[i * 4] = under[i] if under.size() > 0 else 0
		out[i * 4 + 1] = shade[i] if shade.size() > 0 else 0
		out[i * 4 + 2] = l[i]
		out[i * 4 + 3] = slot
	return out


## `on`: what stands before the names of the lists that say how this person has it
func _fit(raw: Raw, m: PersonMesh, on: String) -> PersonFit:
	var f: PersonFit = FitFile.new()
	for i: int in range(0, m.sections.size(), 3):
		var id := m.sections[i]
		var first := m.sections[i + 1]
		var points := raw.points("%s%d/at" % [on, id], 16384.0)
		var marks := _marks(raw, id, "%s%d/lift" % [on, id])
		f.at.append_array(points)
		f.mark.append_array(marks)
		for key: String in raw.meta.arrays:
			var head := "%s%d:" % [on, id]
			if not (key.begins_with(head) and key.ends_with("/at")):
				continue
			# only what lies otherwise is kept
			var way := key.trim_suffix("/at")
			var there := raw.points(key, 16384.0)
			var marked := _marks(raw, id, way + "/lift")
			var ids := PackedInt32Array()
			var moved := PackedVector3Array()
			var changed := PackedByteArray()
			for k: int in there.size():
				if points[k].distance_squared_to(there[k]) > 2.5e-9 or absi(marks[k * 4 + 2] - marked[k * 4 + 2]) > 1:
					ids.append(first + k)
					moved.append(there[k])
					changed.append_array(marked.slice(k * 4, k * 4 + 4))
			if ids.size() > 0:
				f.ways[StringName(way.trim_prefix(on))] = [ids, moved, changed]
	return f


func _person(who: String) -> void:
	var raw := Raw.new(_from.path_join("person_" + who))
	var thin := Raw.new(_from.path_join("person_" + who + ".thin"))
	var d: PersonData = DataFile.new()
	d.who = StringName(who)
	var rests: Array = raw.meta.joints
	for i: int in rests.size():
		d.joints.append(str(raw.meta.names[i]))
		d.parents.append(int(raw.meta.parent[i]))
		d.rests.append(Vector3(rests[i][0], rests[i][1], rests[i][2]))
	var hem: Array = raw.meta.hem
	for n: String in ["SkirtFront", "SkirtBack"]:
		d.joints.append(n)
		d.parents.append(int(raw.meta.hips))
		d.rests.append(Vector3(hem[0], hem[1], hem[2]))
	for i: int in HELD.size():
		var on := d.joints.find(HOLDER[i])
		d.joints.append(HELD[i])
		d.parents.append(on)
		d.rests.append(d.rests[on])
	d.height = float(raw.meta.height)
	var body_ids: Array = []
	for s: Array in raw.meta.sections:
		if not HAIR.has(int(s[0])):
			body_ids.append(int(s[0]))
	d.body = _mesh(raw, thin, body_ids)
	d.body_fit = _fit(raw, d.body, "")
	d.hair = _mesh(raw, thin, HAIR)
	d.hair_fit = _fit(raw, d.hair, "")
	var a: Array = []
	a.resize(Mesh.ARRAY_MAX)
	a[Mesh.ARRAY_VERTEX] = raw.points("circlet/at", 16384.0)
	a[Mesh.ARRAY_NORMAL] = raw.points("circlet/normal", 4096.0)
	var c := raw.floats("circlet/colour")
	var colours := PackedColorArray()
	for i: int in range(0, c.size(), 3):
		colours.append(Color(c[i], c[i + 1], c[i + 2]))
	a[Mesh.ARRAY_COLOR] = colours
	var f := raw.ints("circlet/face")
	for i: int in range(0, f.size(), 3):
		var b := f[i + 1]
		f[i + 1] = f[i + 2]
		f[i + 2] = b
	a[Mesh.ARRAY_INDEX] = f
	d.circlet = ArrayMesh.new()
	d.circlet.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, a)
	for code: String in raw.meta.slack:
		var s: Array = raw.meta.slack[code]
		d.slack[StringName(code)] = Vector2(s[0], s[1])
	d.strap = Vector3(raw.meta.strap[0], raw.meta.strap[1], raw.meta.strap[2])
	_save(d, who)


func _suit(id: String) -> void:
	var raw := Raw.new(_from.path_join(id))
	var m := _mesh(raw, Raw.new(_from.path_join(id + ".thin")), [])
	_save(m, id)
	for who: String in WHO:
		_save(_fit(raw, m, who + "/"), id + "_" + who)


func _moves(who: String) -> void:
	var out: PersonMoves = MovesFile.new()
	var names := PackedStringArray()
	for f: String in DirAccess.get_files_at(_from):
		if not (f.begins_with("moves_" + who + "_") and f.ends_with(".json")):
			continue
		var raw := Raw.new(_from.path_join(f.trim_suffix(".json")))
		if names.is_empty():
			var body := Raw.new(_from.path_join("person_" + who))
			for n: String in body.meta.names:
				names.append(n)
			names.append_array(PackedStringArray(["SkirtFront", "SkirtBack"]))
		var lib := AnimationLibrary.new()
		for c: Dictionary in raw.meta.clips:
			lib.add_animation(StringName(str(c.name)), _clip(raw, c, names))
		out.holds[StringName(str(raw.meta.hold) + ("_shield" if raw.meta.shield else ""))] = lib
	if not out.holds.is_empty():
		_save(out, who + "_moves")


func _clip(raw: Raw, c: Dictionary, names: PackedStringArray) -> Animation:
	var a := Animation.new()
	var d := raw.floats(str(c.name))
	var wide := int(raw.meta.wide)
	var frames := int(c.frames)
	var fps := float(c.fps)
	a.length = (frames - 1) / fps
	a.step = 1.0 / fps
	a.loop_mode = Animation.LOOP_LINEAR if c.loop else Animation.LOOP_NONE
	# how long the move itself takes (a little of the way back follows), when it strikes (0 to 1), and how fast it walks
	a.set_meta(&"seconds", float(c.seconds))
	for k: String in ["strike", "speed"]:
		if c.has(k):
			a.set_meta(StringName(k), float(c[k]))
	var bones := names.size()
	for b: int in bones:
		_turn(a, names[b], d, b * 4, wide, frames, fps)
	_place(a, names[0], d, bones * 4, wide, frames, fps)
	for h: int in HELD.size():
		_place(a, HELD[h], d, bones * 4 + 3 + h * 7, wide, frames, fps)
		_turn(a, HELD[h], d, bones * 4 + 3 + h * 7 + 3, wide, frames, fps)
	return a


func _turn(a: Animation, bone: String, d: PackedFloat32Array, at: int, wide: int, frames: int, fps: float) -> void:
	var t := a.add_track(Animation.TYPE_ROTATION_3D)
	a.track_set_path(t, NodePath("Skeleton:" + bone))
	a.track_set_interpolation_loop_wrap(t, false)
	var keys: Array[Quaternion] = []
	for f: int in frames:
		var i := f * wide + at
		keys.append(Quaternion(d[i], d[i + 1], d[i + 2], d[i + 3]).normalized())
	for f: int in _needed(frames, func(x: int, y: int, k: float, z: int) -> bool: return keys[x].slerp(keys[y], k).angle_to(keys[z]) < 0.0035):
		a.rotation_track_insert_key(t, f / fps, keys[f])


func _place(a: Animation, bone: String, d: PackedFloat32Array, at: int, wide: int, frames: int, fps: float) -> void:
	var t := a.add_track(Animation.TYPE_POSITION_3D)
	a.track_set_path(t, NodePath("Skeleton:" + bone))
	a.track_set_interpolation_loop_wrap(t, false)
	var keys := PackedVector3Array()
	for f: int in frames:
		var i := f * wide + at
		keys.append(Vector3(d[i], d[i + 1], d[i + 2]))
	for f: int in _needed(frames, func(x: int, y: int, k: float, z: int) -> bool: return keys[x].lerp(keys[y], k).distance_to(keys[z]) < 0.0004):
		a.position_track_insert_key(t, f / fps, keys[f])


## The frames that have to be kept so that everything between them is `near` enough to a straight line.
func _needed(frames: int, near: Callable) -> PackedInt32Array:
	var out := PackedInt32Array([0])
	var from := 0
	var to := 2
	while to < frames:
		var fine := true
		for f: int in range(from + 1, to):
			if not near.call(from, to, float(f - from) / float(to - from), f):
				fine = false
				break
		if not fine:
			from = to - 1
			out.append(from)
		to += 1
	# something that never moves needs no second frame
	if out.size() > 1 or not near.call(0, 0, 0.0, frames - 1):
		out.append(frames - 1)
	return out
