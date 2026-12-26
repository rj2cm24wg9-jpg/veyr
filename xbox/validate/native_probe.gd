extends SceneTree
## Asks a packaged Godot game what it does, without a screen. accept-native.mjs starts it:
##   VEYR_PROBE=<mode> godot --headless --main-pack Veyrmarch.pck -s native_probe.gd
## make: writes a rich journey, settings and name (that is how native-saves/0.2.18.0 was made, by that package).
## keep: opens what lies in user://, saves it again at once and after some play, and says what the game knows.
## host, join: two of these share a world over the machine's own network.
## Everything is asked for by name at run time: a part that is not there is an answer, not a script error.

var _said := {}


func _initialize() -> void:
	_go.call_deferred()


func _go() -> void:
	var mode := OS.get_environment("VEYR_PROBE")
	await call("_" + mode)
	print("PROBE ", JSON.stringify(_said))
	quit()


func _node(name_: String) -> Node:
	return root.get_node_or_null(name_)


func _main() -> Node:
	var m: Node = (load("res://scenes/main.tscn") as PackedScene).instantiate()
	root.add_child(m)
	return m


func _make() -> void:
	var m := _main()
	var p: Node3D = m.player
	p.bag.from_data([
		{"def": "wpn_stone_knife", "count": 1, "equipped": true}, {"def": "wpn_stone_pick", "count": 1, "equipped": false},
		{"def": "arm_stump_shield", "count": 1, "equipped": true}, {"def": "cons_bandage", "count": 3, "equipped": false},
		{"def": "mat_copper", "count": 7, "equipped": false}, {"def": "mat_fibre", "count": 5, "equipped": false},
		{"def": "from_a_newer_build", "count": 2, "equipped": false}])
	p.progress.from_data({"xp": 640, "crowns": 57, "flags": ["cookie"], "sb": ["toll", "knocks"], "marks": ["read", "talked", "ember"],
		"quests": {"q_penn": {"s": 1, "b": 0, "done": true}, "q_mara": {"s": 0, "b": 2, "done": false}}, "follow": "q_mara",
		"kills": {"goblin": 6, "cookie": 1}, "owed": {"cons_bandage": 2}})
	p.global_position = Vector3(4, 0.5, 18)
	p.yaw.rotation.y = 0.75
	p.hp = 83.0
	var f: Object = m.world.site.field
	for i: int in [81000, 81001, 81002, 81065]:
		f.density[i] = 40
		f.edits[i] = 40
	_said.saved = m.save()
	for id: String in ["hud_scale", "vol_music", "invert_y", "voice_chat"]:
		_node("Settings")._values[id] = {"hud_scale": 120, "vol_music": 35, "invert_y": true, "voice_chat": false}[id]
	_node("Settings").write()
	_node("Net").rename("Ash")


func _keep() -> void:
	var save: GDScript = load("res://scripts/core/save_game.gd")
	var m := _main()
	var consts: Dictionary = save.get_script_constant_map()
	_said.version = consts.get("VERSION")
	_said.path = save.path(m.slot)
	_said.saving = m.saving
	_said.saved = m.save()
	_said.first = _json(save.path(m.slot))
	_said.backup = _json(save.path(m.slot) + ".bak")
	for i in 120:
		await process_frame
	_said.later = m.snapshot()
	_node("Settings").write()
	_said.settings = _json("user://settings.json")
	if _node("Net"):
		_said.name = _node("Net").my_name
		_said.proto = _node("Net").get_script().get_script_constant_map().get("PROTO")
	var data := _node("GameData")
	_said.items = data.items.keys()
	_said.bosses = data.boss_order
	var book := _script("res://scripts/story/quest_book.gd")
	_said.quests = book.get_script_constant_map().get("HERE", []).filter(func(id: String) -> bool: return not data.quest(id).is_empty()) if book else []
	_said.people = m.story.people.keys().filter(func(id: String) -> bool: return is_instance_valid(m.story.people[id])) if m.get("story") else []
	_newer(save)
	_damaged(save)


## A save of a newer build must be neither opened nor written over.
func _newer(save: GDScript) -> void:
	var text := JSON.stringify({"version": 99, "player": {"progress": {"xp": 5}}})
	_put(save.path(2), text)
	_said.newer = {"read": save.read(2), "refused": save.write(2, {"player": {}}) != OK, "same": FileAccess.get_file_as_string(save.path(2)) == text}


## A damaged save must give way to the copy beside it, and must not take that copy's place at the next save.
func _damaged(save: GDScript) -> void:
	_put(save.path(3), "{\"version\": 1, \"pla")
	_put(save.path(3) + ".bak", JSON.stringify({"version": 1, "kept": true}))
	_said.damaged = {"read": save.read(3), "written": save.write(3, {"again": true}) == OK, "copy": _json(save.path(3) + ".bak")}


func _host() -> void:
	await _together(func(net: Node) -> String: return net.open())


func _join() -> void:
	await _together(func(net: Node) -> String: return net.join("127.0.0.1"))


func _together(start: Callable) -> void:
	var net := _node("Net")
	if net == null:
		_said.error = "there is no Net"
		return
	net.my_name = OS.get_environment("VEYR_NAME")
	net.port = int(OS.get_environment("VEYR_PORT"))
	net.find_port = net.port + 1
	var m := _main()
	_said.error = start.call(net)
	var until := Time.get_ticks_msec() + 25000
	while Time.get_ticks_msec() < until and (net.roster.size() < 2 or m.coop.friends.is_empty()):
		await process_frame
	_said.roster = net.roster.values().map(func(r: Dictionary) -> String: return r.name)
	_said.friends = m.coop.friends.size()
	# stay until the other one has seen it too
	for i in 90:
		await process_frame


func _script(path: String) -> GDScript:
	return load(path) if ResourceLoader.exists(path) else null


func _json(path: String) -> Variant:
	return JSON.parse_string(FileAccess.get_file_as_string(path)) if FileAccess.file_exists(path) else null


func _put(path: String, text: String) -> void:
	DirAccess.make_dir_recursive_absolute(path.get_base_dir())
	var f := FileAccess.open(path, FileAccess.WRITE)
	f.store_string(text)
