extends SceneTree
## Asks a packaged Godot game what it does, without a screen. accept-native.mjs starts it:
##   VEYR_PROBE=<mode> godot --headless --main-pack Veyrmarch.pck -s native_probe.gd
## make: writes a rich journey, settings and name (that is how native-saves/0.2.18.0 was made, by that package).
## keep: opens what lies in user://, saves it again at once and after some play, and says what the game knows.
## host, join: two of these share a world over the machine's own network, or are of two versions and must not.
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
	_node("Pad").give("dodge", 2) # X, and what was there goes to B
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
	_said.tall = await _tall(m.player)
	_node("Settings").write()
	_said.settings = _json("user://settings.json")
	_said.buttons = {}
	for a: String in _node("GameData").pad:
		_said.buttons[a] = _node("Pad").code_of(a)
	if _node("Net"):
		_said.name = _node("Net").my_name
		_said.proto = _node("Net").get_script().get_script_constant_map().get("PROTO")
	var data := _node("GameData")
	_said.items = data.items.keys()
	_said.bosses = data.boss_order
	var book := _script("res://scripts/story/quest_book.gd")
	_said.quests = book.get_script_constant_map().get("HERE", []).filter(func(id: String) -> bool: return not data.quest(id).is_empty()) if book else []
	_said.people = m.story.people.keys().filter(func(id: String) -> bool: return is_instance_valid(m.story.people[id])) if m.get("story") else []
	if ResourceLoader.exists("res://art/heroes/hallam.res"): # the five wear works that want their makers named
		var page := _script("res://scripts/ui/credits.gd")
		_said.credits = " / ".join(page.rows().map(func(row: Array) -> String: return str(row[1]))) if page else ""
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
	var m := await _together(func(net: Node) -> String:
		var no: String = net.open()
		if not no:
			_put(OS.get_environment("VEYR_DOOR"), "open")
		return no)
	if m == null:
		return
	_said.hill = m.world.site.field.to_data()
	_said.tall = await _tall(m.coop.friends.values()[0])
	_put(OS.get_environment("VEYR_DOOR") + ".seen", "seen")
	# the world stays open until the guest has gone home
	var net := _node("Net")
	var until := Time.get_ticks_msec() + 45000
	while Time.get_ticks_msec() < until and net.roster.size() > 1:
		await process_frame


## The guest has dug at home and visits somebody who has dug elsewhere: home must be as it was, also in a save made there.
func _join() -> void:
	var m := await _together(func(net: Node) -> String:
		# whoever asks for a world that is not open yet gives up after 9 seconds, and a busy computer may take longer to open it
		var until := Time.get_ticks_msec() + 60000
		while Time.get_ticks_msec() < until and not FileAccess.file_exists(OS.get_environment("VEYR_DOOR")):
			await process_frame
		return net.join("127.0.0.1"), [90000, 90001])
	if m == null:
		return
	var until := Time.get_ticks_msec() + 10000
	while Time.get_ticks_msec() < until and not m.coop.arrived:
		await process_frame
	_said.visiting = m.coop.visiting
	_said.tall = await _tall(m.coop.friends.values()[0])
	_said.hill = m.world.site.field.to_data()
	m.player.bag.add("mat_fibre", 1)
	_said.saved = m.save()
	_said.during = _json((load("res://scripts/core/save_game.gd") as GDScript).path(m.slot))
	# a host on a slow computer has not looked at the guest yet
	until = Time.get_ticks_msec() + 45000
	while Time.get_ticks_msec() < until and not FileAccess.file_exists(OS.get_environment("VEYR_DOOR") + ".seen"):
		await process_frame
	_node("Net").leave()
	for i in 30:
		await process_frame
	_said.after = m.snapshot()


## The game, once two are in it and see each other; null when that never came about.
func _together(start: Callable, dug: Array = []) -> Node:
	var net := _node("Net")
	if net == null:
		_said.error = "there is no Net"
		return null
	net.my_name = OS.get_environment("VEYR_NAME")
	net.port = int(OS.get_environment("VEYR_PORT"))
	net.find_port = net.port + 1
	net.closed.connect(func(why: String) -> void: _said.closed = why)
	var m := _main()
	for i: int in dug:
		m.world.site.field.density[i] = 40
		m.world.site.field.edits[i] = 40
	_said.home = m.snapshot()
	_said.error = await start.call(net)
	var patience := OS.get_environment("VEYR_PATIENCE")
	var until := Time.get_ticks_msec() + 1000 * (int(patience) if patience else 40)
	while Time.get_ticks_msec() < until and not _said.has("closed") and (net.roster.size() < 2 or m.coop.friends.is_empty()):
		_answer(net)
		await process_frame
	_said.roster = net.roster.values().map(func(r: Dictionary) -> String: return r.name)
	_said.friends = m.coop.friends.size()
	if _said.friends == 0:
		return null
	# until the other one has seen it too
	for i in 60:
		await process_frame
	return m


## How much there is to see of the hero or a friend, from their lowest to their highest point, in metres. They are dressed on
## another thread, so they are given time; a model that is not in the package leaves nothing, and the game goes on without it.
func _tall(who: Node3D) -> float:
	var until := Time.get_ticks_msec() + 15000
	while true:
		var low := INF
		var high := -INF
		for n: MeshInstance3D in who.find_children("*", "MeshInstance3D", true, false):
			if n.is_visible_in_tree() and n.mesh and n.mesh.get_surface_count() > 0:
				var box: AABB = n.global_transform * n.mesh.get_aabb()
				low = minf(low, box.position.y)
				high = maxf(high, box.end.y)
		if high - low > 1.2 or Time.get_ticks_msec() > until:
			return snappedf(maxf(high - low, 0.0), 0.01)
		await process_frame
	return 0.0


## From 0.2.21.0 on the host is asked before anybody comes in: say yes, and tell who was in before that.
func _answer(net: Node) -> void:
	var asking: Variant = net.get("asking")
	if asking is Dictionary and not asking.is_empty():
		_said.asked = asking.values().map(func(a: Dictionary) -> String: return a.name)
		_said.unasked = net.roster.size() - 1
		net.answer(asking.keys()[0], true)


func _script(path: String) -> GDScript:
	return load(path) if ResourceLoader.exists(path) else null


func _json(path: String) -> Variant:
	return JSON.parse_string(FileAccess.get_file_as_string(path)) if FileAccess.file_exists(path) else null


func _put(path: String, text: String) -> void:
	DirAccess.make_dir_recursive_absolute(path.get_base_dir())
	var f := FileAccess.open(path, FileAccess.WRITE)
	f.store_string(text)
