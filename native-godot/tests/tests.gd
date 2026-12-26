extends Node
## The headless suite: every `test_` method, run in order. Run it with tests/run.sh, or straight:
##   godot --headless --fixed-fps 60 --path native-godot res://tests/tests.tscn
## Exit code 0 only when every check held.

## The tests that load the whole game. run.sh runs these and the rest side by side: `-- game` or `-- rules`.
const GAME := ["test_walk_look_and_views", "test_mine_with_the_controller", "test_way_out_of_a_pit", "test_first_ore_is_answered", "test_a_poor_pick_says_so", "test_block_and_parry", "test_cookie_fight", "test_menus", "test_options_with_the_controller", "test_leave_and_come_back"]

var SAVES := "user://test_saves_%d" % OS.get_process_id()

var _checks := 0
var _failed: Array[String] = []
var _now := ""


func _ready() -> void:
	Main.saving = false
	Engine.max_fps = 0 # as fast as this machine goes
	SaveGame.folder = SAVES
	Game.folder = SAVES
	Settings.file = SAVES + "_settings.json" # never the player's own
	var part := OS.get_cmdline_user_args()
	await get_tree().process_frame
	for m: Dictionary in get_script().get_script_method_list():
		if m.name.begins_with("test_") and (part.is_empty() or part.has("game" if GAME.has(m.name) else "rules") or part.has(m.name)):
			_now = m.name
			var bad := _failed.size()
			var had := _checks
			_clear_saves()
			await call(m.name)
			Pad.release_all()
			if _checks == had:
				_failed.append(_now + ": checked nothing")
			print("%s %s (%d)" % ["ok  " if _failed.size() == bad else "FAIL", _now, _checks - had])
	_clear_saves()
	DirAccess.remove_absolute(SAVES)
	Settings.write()
	DirAccess.remove_absolute(Settings.file)
	if _checks == 0:
		_failed.append("no test ran")
	for f in _failed:
		print("  ", f)
	print("RESULT %s: %d checks, %d failed" % ["PASS" if _failed.is_empty() else "FAIL", _checks, _failed.size()])
	get_tree().quit(0 if _failed.is_empty() else 1)


func check(ok: bool, what: String) -> void:
	_checks += 1
	if not ok:
		_failed.append("%s: %s" % [_now, what])


func same(got: Variant, want: Variant, what: String) -> void:
	check(got == want, "%s: got %s, want %s" % [what, got, want])


func frames(n: int) -> void:
	for i in n:
		await get_tree().physics_frame


func press(button: JoyButton, down: bool) -> void:
	var e := InputEventJoypadButton.new()
	e.button_index = button
	e.pressed = down
	e.pressure = 1.0 if down else 0.0
	Input.parse_input_event(e)


func axis(a: JoyAxis, value: float) -> void:
	var e := InputEventJoypadMotion.new()
	e.axis = a
	e.axis_value = value
	Input.parse_input_event(e)


func start() -> Main:
	var m := (load("res://scenes/main.tscn") as PackedScene).instantiate() as Main
	add_child(m)
	await frames(20)
	return m


func stop(m: Main) -> void:
	get_tree().paused = false
	m.queue_free()
	await frames(2)


func _clear_saves() -> void:
	var d := DirAccess.open(SAVES)
	if d:
		for f in d.get_files():
			d.remove(f)


# ---------------------------------------------------------------- data

func test_shared_data() -> void:
	same(GameData.boss_order, ["cookie", "bram", "shift_below", "keeper_of_tolls", "boe"] as Array[String], "boss order")
	for id in GameData.boss_order:
		check(GameData.bosses[id].id == id and GameData.bosses[id].flag == id, id + " has its id and flag")
		for r: Array in GameData.bosses[id].get("rewards", []):
			check(GameData.items.has(r[0]), "%s gives a real item, %s" % [id, r[0]])
	for o: String in GameData.ores:
		check(GameData.items.has(GameData.ores[o].item), o + " gives a real item")
	for m: int in DigField.ORE:
		check(GameData.ores.has(DigField.ORE[m]), "the hill's %s is a real ore" % DigField.ORE[m])
	for s: Array in GameData.starter_items:
		check(GameData.items.has(s[0]), "starter item %s" % s[0])
	same(GameData.foes.cookie.attack.tell, 0.95, "Cookie's tell comes from the shipping fight")


func test_map_keeps_its_handedness() -> void:
	var n := GameData.from_web(0, 1)
	var e := GameData.from_web(1, 0)
	check(n.is_equal_approx(Vector3.FORWARD), "web north is Godot forward")
	# in both games up x north points the same way relative to east
	check(Vector3.UP.cross(n).dot(e) > 0.0 and Vector3.UP.cross(Vector3(0, 0, 1)).dot(Vector3(1, 0, 0)) > 0.0, "not mirrored")


# ---------------------------------------------------------------- controller

func test_settings_keep_and_refuse() -> void:
	var was := Settings.file
	Settings.file = "user://test_settings_%d.json" % OS.get_process_id()
	Settings.read()
	same(Settings.value("look_speed"), 100, "starts at its default")
	Settings.put("look_speed", 9999)
	same(Settings.value("look_speed"), 220, "held at its highest")
	Settings.put("preset", "ultra")
	same(Settings.value("preset"), "auto", "a name that does not exist changes nothing")
	Settings.step("preset", 1)
	same(Settings.value("preset"), "performance", "the next choice")
	same(get_tree().root.msaa_3d, Viewport.MSAA_DISABLED, "the preset reaches the renderer")
	Settings.step("preset", -2)
	same(Settings.value("preset"), "quality", "goes round")
	same(Engine.max_fps, 30, "the quality preset holds 30")
	Settings.step("invert_y", 1)
	same(Settings.value("invert_y"), true, "a switch")
	Settings.write()
	Settings.read()
	same([Settings.value("look_speed"), Settings.value("preset"), Settings.value("invert_y")], [220, "quality", true], "kept in the file")
	var f := FileAccess.open(Settings.file, FileAccess.WRITE)
	f.store_string("{\"version\":1,\"values\":{\"fov\":\"wide\",\"gone\":3,\"vibration\":40.0}")
	f.close()
	Settings.read()
	same(Settings.value("vibration"), 100, "a damaged file is the same as none")
	for page: String in Settings.PAGES:
		Settings.reset(page)
	same(Settings.value("preset"), "auto", "back to normal")
	DirAccess.remove_absolute(Settings.file)
	Settings.file = was
	Settings.read()
	Settings.apply_picture()
	Engine.max_fps = 0


func test_buttons_trade_places() -> void:
	var was := Settings.file
	Settings.file = "user://test_settings_%d.json" % OS.get_process_id()
	var attack := Pad.code_of("attack")
	var dodge := Pad.code_of("dodge")
	check(Pad.give("attack", dodge), "attack takes the dodge button")
	same([Pad.code_of("attack"), Pad.code_of("dodge")], [dodge, attack], "and dodge gets the old one")
	Pad.button(dodge, true)
	check(Pad.held("attack") and not Pad.held("dodge"), "the button does its new action")
	Pad.button(dodge, false)
	check(not Pad.give("attack", Pad.LB) and not Pad.give("attack", 9), "LB and Menu cannot be taken")
	var used: Dictionary = {}
	for a: String in GameData.pad:
		check(not used.has(Pad.code_of(a)), a + " has a button of its own")
		used[Pad.code_of(a)] = true
	Settings.set_buttons({})
	same(Pad.code_of("attack"), attack, "back to normal")
	Settings.write()
	DirAccess.remove_absolute(Settings.file)
	Settings.file = was


func test_options_with_the_controller() -> void:
	var m := await start()
	m.player.set_first_person(true) # whose field of view it is, as in the web game: seen from behind it is always 60
	m.show_screen("pause")
	m.hud.open("options")
	await frames(2)
	var page: SettingsPage
	for c in m.hud._list.get_children():
		if c is SettingsPage:
			page = c
	check(page != null, "the options are there")
	m._on_action("hotNext", true)
	await frames(2)
	same(Settings.PAGES[page.page], "Picture", "RB turns the page")
	check(get_viewport().gui_get_focus_owner() is Button, "a row has the focus")
	var fov: int = Settings.value("fov")
	press(JOY_BUTTON_DPAD_DOWN, true)
	await frames(2)
	press(JOY_BUTTON_DPAD_DOWN, false)
	press(JOY_BUTTON_DPAD_RIGHT, true)
	await frames(2)
	press(JOY_BUTTON_DPAD_RIGHT, false)
	same(Settings.value("fov"), fov + 1, "right makes the second row larger")
	same(int(m.player.camera.fov), fov + 1, "and the camera follows")
	Settings.put("fov", fov)
	m._on_action("hotPrevious", true)
	same(Settings.PAGES[page.page], "Controller", "and LB turns it back")
	m._on_action("dodge", true)
	same(m.hud.screen, "pause", "B goes back to the pause menu")
	m._on_action("dodge", true)
	same(m.hud.screen, "", "and then to the game")
	await stop(m)


func test_every_controller_button_is_mapped() -> void:
	for code in 16:
		check(InputMap.has_action(Pad.raw(code)) and not InputMap.action_get_events(Pad.raw(code)).is_empty(), Pad.NAMES[code] + " is read")
		check(Pad._by_code.has(code), Pad.NAMES[code] + " does something")
	for a: String in Pad.STICKS:
		check(InputMap.action_get_events(a).any(func(e: InputEvent) -> bool: return e is InputEventJoypadMotion), a + " is on a stick")
	var want := {"attack": "RT", "block": "LT", "dodge": "B", "interact": "X", "swap": "Y", "lock": "A", "hotNext": "RB", "hotPrevious": "LB", "sprint": "L3", "perspective": "R3", "bag": "D-pad up", "craft": "D-pad down", "journal": "D-pad left", "map": "D-pad right", "gear": "View", "pause": "Menu", "heal": "LB + B", "ember": "LB + X"}
	for a: String in want:
		same(Pad.label(a), want[a], a)


func test_lb_layer() -> void:
	var got: Array[String] = []
	var note := func(a: String, down: bool) -> void: got.append(a + ("+" if down else "-"))
	Pad.action.connect(note)
	Pad.button(4, true)
	Pad.button(4, false)
	same(got, ["hotPrevious+", "hotPrevious-"] as Array[String], "LB alone")
	got.clear()
	Pad.button(4, true)
	Pad.button(1, true)
	Pad.button(4, false)
	Pad.button(1, false)
	same(got, ["heal+", "heal-"] as Array[String], "LB + B heals, and neither dodges nor moves the hotbar")
	got.clear()
	Pad.button(7, true)
	check(Pad.held("attack"), "RT held")
	Pad.release_all()
	check(not Pad.held("attack"), "a lost controller lets go")
	Pad.action.disconnect(note)


# ---------------------------------------------------------------- bag, story, sums, save

func test_bag_limits() -> void:
	var b := Inventory.new()
	same(b.add("mat_copper", 30), 30, "copper goes in")
	same(b.add("mat_stone", 30), 10, "material load stops at 40")
	same(b.add("cons_bandage", 9), 4, "four healing items at most")
	same(b.add("wpn_cookie_blade", 1), 1, "a soulbound item once")
	same(b.add("wpn_cookie_blade", 1), 0, "and never twice")
	same(b.add("no_such_thing", 1), 0, "an unknown id is refused")
	check(not b.take("mat_copper", 31) and b.count_of("mat_copper") == 30, "taking too many takes none")
	check(b.take("mat_copper", 30) and b.count_of("mat_copper") == 0, "taking all")
	for i in 40:
		b.add("wpn_iron_sword", 1)
	same(b.stacks.size(), Inventory.SLOTS, "27 places: hotbar 7 and backpack 20")
	b.from_data([{"def": "from_a_newer_build", "count": 2, "equipped": false}])
	same(b.to_data()[0].def, "from_a_newer_build", "an unknown saved item is kept")


func test_boss_order() -> void:
	var p := Progress.new()
	same(p.defeat("boe"), [], "Boe cannot fall first")
	check(p.flags.is_empty() and p.xp == 0, "and nothing is given")
	for id in GameData.boss_order:
		check(p.boss_open(id), id + " is next")
		p.defeat(id)
	same(p.next_boss(), "", "all five down")
	same(p.defeat("cookie"), [], "no second reward")
	same(p.xp, 400 + 700 + 800 + 900, "experience from the four that have figures")


func test_second_bell_order() -> void:
	var p := Progress.new()
	check(not p.live("lunch") and not p.live("lid") and not p.live("home") and not p.live("hand"), "later beats wait")
	for b: String in ["bell", "bowl", "knocks", "lunch", "lid", "home"]:
		check(p.live(b), b)
	check(not p.live("hand"), "the hand waits for Cookie")
	check(p.boss_open("cookie"), "the story gates no boss")
	p.defeat("cookie")
	check(p.live("hand") and not p.live("hand"), "the hand, once")
	same(p.journal()[0].id, "hand", "newest first")


func test_levels_match_the_live_game() -> void:
	var p := Progress.new()
	for c: Array in [[0, 1], [99, 1], [100, 2], [259, 2], [260, 3], [1261330, 100], [9999999, 100]]:
		p.xp = c[0]
		same(p.level(), c[1], "%d xp" % c[0])


func test_blows() -> void:
	same(CombatRules.strike(10), 10, "plain")
	same(CombatRules.strike(10, true), 16, "heavy")
	same(CombatRules.strike(20, false, 1.0, true, true), 7, "blocked on a shield")
	same(CombatRules.strike(20, false, 1.0, false, false, 40.0), 10, "forty defence halves it")
	same(CombatRules.strike(0), 1, "never nothing")
	same(CombatRules.boss_hp(GameData.bosses.cookie, 1), 380, "Cookie alone")
	same(CombatRules.boss_hp(GameData.bosses.cookie, 9), 1064, "Cookie for four, and no more")
	check(CombatRules.in_arc(Vector3.ZERO, Vector3.FORWARD, Vector3(0, 0, -2), 3, 0.5), "ahead")
	check(not CombatRules.in_arc(Vector3.ZERO, Vector3.FORWARD, Vector3(0, 0, 2), 3, 0.5), "behind")
	check(not CombatRules.in_arc(Vector3.ZERO, Vector3.FORWARD, Vector3(0, 0, -4), 3, 0.5), "too far")
	check(not CombatRules.in_arc(Vector3.ZERO, Vector3.FORWARD, Vector3(0, 6, -2), 3, 0.5), "on the grass over a tunnel")


func test_saves_survive_damage() -> void:
	same(SaveGame.read(1), {}, "nothing yet")
	same(SaveGame.write(1, {"a": 1}), OK, "first")
	same(SaveGame.write(1, {"a": 2}), OK, "second")
	same(int(SaveGame.read(1).a), 2, "reads the newest")
	same(SaveGame.told, "", "and has nothing to say about it")
	_scribble(SaveGame.path(1), '{"a": 3, "ver')
	same(int(SaveGame.read(1).a), 1, "a damaged save falls back to the kept copy")
	check(SaveGame.told.begins_with("This journey was mended from its last good copy."), "and the player is told")
	same(SaveGame.write(1, {"a": 4}), OK, "saving over the damaged one")
	same(_aside(1).map(func(f: String) -> String: return FileAccess.get_file_as_string(f)), ['{"a": 3, "ver'], "which is kept beside it, for whoever can mend it")
	_scribble(SaveGame.path(1), "")
	same(int(SaveGame.read(1).a), 1, "the damaged one never became the kept copy")
	_scribble(SaveGame.path(1), '{"version": 99, "a": 5}')
	same(SaveGame.read(1), {}, "a newer version is not half-read")
	check(SaveGame.write(1, {"a": 6}) != OK, "nor written over")
	check(FileAccess.get_file_as_string(SaveGame.path(1)).contains("99"), "it is still there")
	check(SaveGame.told.contains("newer version"), "and the player knows that nothing is being saved")
	# both of them broken: never a new game without a word, and nothing is lost
	for f in _aside(1):
		DirAccess.remove_absolute(f)
	_scribble(SaveGame.path(1), "one")
	_scribble(SaveGame.path(1) + ".bak", "two")
	same(SaveGame.read(1), {}, "nothing to be read")
	check(SaveGame.told.begins_with("This journey cannot be read."), "is said")
	same(_aside(1).map(func(f: String) -> String: return FileAccess.get_file_as_string(f)), ["one", "two"], "and both files are kept")
	same(SaveGame.write(1, {"a": 7}), OK, "a new journey can be saved")
	same([int(SaveGame.read(1).a), SaveGame.told], [7, ""], "and is as good as any")
	# a newer game's last good copy, when its save is damaged
	_scribble(SaveGame.path(1), "three")
	_scribble(SaveGame.path(1) + ".bak", '{"a": 99, "version": 2}')
	same(SaveGame.read(1), {}, "not loaded")
	same([SaveGame.write(1, {"a": 8}), SaveGame.write(1, {"a": 9})], [ERR_FILE_UNRECOGNIZED, ERR_FILE_UNRECOGNIZED], "nor written over, not even the second time")
	check(FileAccess.get_file_as_string(SaveGame.path(1) + ".bak").contains("99"), "it is still there")


## The files of a slot that were put out of the way, oldest first.
func _aside(slot: int) -> Array:
	var all := Array(DirAccess.get_files_at(SaveGame.folder)).filter(func(f: String) -> bool: return f.begins_with("slot_%d_set_aside" % slot))
	all.sort()
	return all.map(func(f: String) -> String: return SaveGame.folder.path_join(f))


func _scribble(path: String, text: String) -> void:
	var f := FileAccess.open(path, FileAccess.WRITE)
	f.store_string(text)
	f.close()


# ---------------------------------------------------------------- digging

func test_dig_field() -> void:
	var f := DigField.new()
	var kinds := {}
	for i in f.density.size():
		if f.density[i] >= DigField.SURFACE:
			kinds[f.material[i]] = int(kinds.get(f.material[i], 0)) + 1
	for m: int in [DigField.SOIL, DigField.STONE, DigField.COPPER, DigField.COAL, DigField.IRON]:
		check(int(kinds.get(m, 0)) > 100, "the hill holds material %d (%s points)" % [m, kinds.get(m, 0)])
	same(DigField.bite(DigField.COPPER, 1), 0.0, "a knife does not break copper")
	check(DigField.bite(DigField.COPPER, 2) > 0.0, "a stone pick does")
	same(DigField.bite(DigField.IRON, 2), 0.0, "a stone pick does not break iron")
	var deep := Vector3(31, 0, 31) * DigField.CELL
	check(not f.dig(deep, 1.0, 9).changed, "the footing never breaks")
	var at := Vector3(31, 20, 31) * DigField.CELL
	var got := {}
	for i in 12:
		var r := f.dig(at, 1.2, 7)
		for id: String in r.drops:
			got[id] = int(got.get(id, 0)) + r.drops[id]
	same(f.at(Vector3i(31, 20, 31)), 0, "the middle is dug out")
	check(not got.is_empty(), "and gave something")
	var saved: Dictionary = JSON.parse_string(JSON.stringify(f.to_data()))
	var g := DigField.new()
	check(g.from_data(saved), "loads")
	check(g.density == f.density and g.spare == f.spare, "every point as it was left")
	saved.seed = 9
	check(not g.from_data(saved) and g.edits.is_empty(), "another hill's digging is not laid over this one")


func test_dig_mesh_is_whole() -> void:
	var f := DigField.new(Vector3i(24, 24, 24), 8, 5)
	f.dig(Vector3(6, 5, 6), 1.5, 9)
	var edges := {}
	var faces := 0
	var wrong := 0
	for cy in 2:
		for cz in 2:
			for cx in 2:
				var m := DigMesher.build(f, Vector3i(cx, cy, cz) * 16, 16)
				var v: PackedVector3Array = m.vertices
				var ix: PackedInt32Array = m.indices
				for i in range(0, ix.size(), 3):
					faces += 1
					var a := v[ix[i]]
					var b := v[ix[i + 1]]
					var c := v[ix[i + 2]]
					# Godot's front faces run clockwise, so the outward side is (c-a)x(b-a)
					var out := (c - a).cross(b - a)
					var n: Vector3 = m.normals[ix[i]] + m.normals[ix[i + 1]] + m.normals[ix[i + 2]]
					if out.length() > 0.0001 and out.normalized().dot(n.normalized()) < -0.2:
						wrong += 1
					for e: Array in [[a, b], [b, c], [c, a]]:
						var k := [(e[0] as Vector3).snappedf(0.001), (e[1] as Vector3).snappedf(0.001)]
						edges[k] = int(edges.get(k, 0)) + 1
	check(faces > 500, "%d faces" % faces)
	check(wrong * 100 < faces, "faces look outward (%d of %d do not)" % [wrong, faces])
	var open_edges := 0
	for k: Array in edges:
		# the outer sides at 0 are open by design; nothing further in may be
		var edge := (k[0] as Vector3).max(k[1])
		if minf(edge.x, minf(edge.y, edge.z)) > 0.0 and edges[k] != int(edges.get([k[1], k[0]], 0)):
			open_edges += 1
	same(open_edges, 0, "no holes, chunk joins included")


# ---------------------------------------------------------------- in the game

func test_walk_look_and_views() -> void:
	var m := await start()
	var p: VillageHero = m.player
	# the road, which is free as far as the bell
	m.set_down(m.world.spawn, PI)
	await frames(20)
	check(p.is_on_floor(), "stands on the ground")
	var from := p.global_position
	axis(JOY_AXIS_LEFT_Y, -1.0)
	await frames(60)
	var walked := from - p.global_position
	check(walked.z > 3.0 and walked.z < 4.4, "left stick walks north about 4 m in a second (%.2f)" % walked.z)
	press(JOY_BUTTON_LEFT_STICK, true)
	await frames(60)
	check(p.velocity.length() > 6.0, "L3 sprints (%.2f)" % p.velocity.length())
	press(JOY_BUTTON_LEFT_STICK, false)
	axis(JOY_AXIS_LEFT_Y, 0.0)
	var yaw := p.cam_yaw
	axis(JOY_AXIS_RIGHT_X, 1.0)
	await frames(20)
	axis(JOY_AXIS_RIGHT_X, 0.0)
	check(angle_difference(yaw, p.cam_yaw) < -0.5, "right stick turns right")
	press(JOY_BUTTON_RIGHT_STICK, true)
	await frames(3)
	press(JOY_BUTTON_RIGHT_STICK, false)
	await frames(3)
	check(p.first_person and not p.body.visible and p.camera.global_position.distance_to(p.eye()) < 0.3, "R3: first person")
	press(JOY_BUTTON_RIGHT_STICK, true)
	await frames(10)
	press(JOY_BUTTON_RIGHT_STICK, false)
	check(not p.first_person and p.camera.global_position.distance_to(p.eye()) > 2.0, "R3: third person")
	var breath := p.stamina
	press(JOY_BUTTON_B, true)
	await frames(3)
	check(p.dodging() and p.stamina < breath, "B dodges, and costs breath")
	press(JOY_BUTTON_B, false)
	await stop(m)


func test_mine_with_the_controller() -> void:
	var m := await start()
	var p: VillageHero = m.player
	press(JOY_BUTTON_Y, true)
	await frames(3)
	press(JOY_BUTTON_Y, false)
	check(p.holding_pick(), "Y takes up the pick")
	# walk onto the hill, then dig in toward its middle
	var hill := GameData.from_web(Hearthfen.DIG_AT.x, Hearthfen.DIG_AT.y)
	m.set_down(hill + Vector3(11.5, 3.0, 0), -PI / 2)
	p.look(0, -0.15)
	await frames(40)
	var first := p.global_position
	axis(JOY_AXIS_TRIGGER_RIGHT, 1.0)
	axis(JOY_AXIS_LEFT_Y, -0.6)
	var slowest := 0.0
	for i in 60 * 40:
		# sweep the aim from side to side, as anyone widening a tunnel does
		p.cam_yaw = -PI / 2 + 0.5 * sin(i * 0.012)
		await get_tree().physics_frame
		slowest = maxf(slowest, m.world.site.last_remesh_ms)
	axis(JOY_AXIS_TRIGGER_RIGHT, 0.0)
	axis(JOY_AXIS_LEFT_Y, 0.0)
	await frames(5)
	check(m.world.site.field.edits.size() > 100, "RT digs (%d points changed)" % m.world.site.field.edits.size())
	check(p.bag.load_used() > 0, "and fills the pack: %s" % str(p.bag.to_data()))
	check(first.x - p.global_position.x > 3.0, "the tunnel can be walked into (%.1f m)" % (first.x - p.global_position.x))
	check(p.global_position.y > -10.0, "nobody fell through")
	print("     slowest chunk redraw: %.1f ms; dug up: %s" % [slowest, p.bag.to_data().slice(4).map(func(s: Dictionary) -> String: return "%s x%d" % [s.def, s.count])])
	await stop(m)


func test_way_out_of_a_pit() -> void:
	var m := await start()
	var p: VillageHero = m.player
	var hill := GameData.from_web(Hearthfen.DIG_AT.x, Hearthfen.DIG_AT.y)
	m.set_down(hill + Vector3(0, 9.5, 0), PI)
	await frames(60)
	var top := p.global_position.y
	for i in 5:
		m.world.site.dig_at(p.global_position + Vector3(0, -0.1, 0), 1.0, 9)
	await frames(60)
	check(p.global_position.y < top - 0.6, "sank into the hole (%.2f)" % (top - p.global_position.y))
	axis(JOY_AXIS_LEFT_Y, -1.0)
	await frames(150)
	axis(JOY_AXIS_LEFT_Y, 0.0)
	var flat := Vector2(p.global_position.x - hill.x, p.global_position.z - hill.z).length()
	check(flat > 3.0, "walked out of it (%.1f m)" % flat)
	await stop(m)


func test_first_ore_is_answered() -> void:
	var m := await start()
	var f := m.world.site.field
	var at := Vector3i(-1, 0, 0)
	for i in f.density.size():
		if f.material[i] == DigField.COPPER and f.density[i] == 255:
			at = Vector3i(i % f.size.x, i / (f.size.x * f.size.z), (i / f.size.x) % f.size.z)
			break
	check(at.x >= 0, "there is copper")
	m.player.swap()
	for i in 8:
		m.player.mine_at(m.world.site.to_global(Vector3(at) * DigField.CELL), Vector3.UP)
	check(m.player.progress.beats.has("knocks"), "three knocks")
	check(not m.second_bell.slipped(), "and the bank still holds")
	await frames(345)
	check(m.second_bell.slipped(), "until it slips")
	await stop(m)


func test_a_poor_pick_says_so() -> void:
	var m := await start()
	var f := m.world.site.field
	var at := f.material.find(DigField.COAL)
	var p := Vector3i(at % f.size.x, at / (f.size.x * f.size.z), (at / f.size.x) % f.size.z)
	m.player.swap()
	m.player.mine_at(m.world.site.to_global(Vector3(p) * DigField.CELL), Vector3.ZERO)
	same(f.density[at], 255, "a stone pick leaves coal alone")
	check(m.hud._line.text.contains("coal"), "and the game says why: " + m.hud._line.text)
	await stop(m)


func test_block_and_parry() -> void:
	var m := await start()
	var p: VillageHero = m.player
	p.face(Vector3.FORWARD)
	var front := p.global_position + Vector3.FORWARD
	axis(JOY_AXIS_TRIGGER_LEFT, 1.0)
	await frames(4)
	check(p.blocking, "LT blocks")
	same(p.take_hit(20, front), "parry", "a blow just as the guard goes up")
	same(p.hp, 100.0, "costs nothing")
	await frames(30)
	same(p.take_hit(20, front), "block", "a later one")
	same(p.hp, 94.0, "costs what the shield lets through, 0.3 of it (Game.ts hurtPlayer)")
	same(p.take_hit(20, p.global_position + Vector3.BACK), "hit", "from behind")
	same(p.hp, 74.0, "costs all of it")
	axis(JOY_AXIS_TRIGGER_LEFT, 0.0)
	await frames(3)
	var hurt := p.hp
	Pad.button(4, true)
	Pad.button(1, true)
	Pad.button(1, false)
	Pad.button(4, false)
	same(p.hp, minf(p.progress.max_hp(), hurt + float(GameData.item("cons_bandage").heal)), "LB + B binds the wound")
	same(p.bag.count_of("cons_bandage"), 1, "with one bandage")
	p.take_hit(500, front)
	same(p.hp, 0.0, "down")
	await frames(60 * 3)
	check(p.hp > 0.0 and p.global_position.distance_to(p.home) < 1.0, "wakes in Hearthfen")
	await stop(m)


func test_cookie_fight() -> void:
	var m := await start()
	var p: VillageHero = m.player
	check(m.boss != null and m.boss.boss_id == "cookie", "Cookie is the first boss")
	(m.boss as BossFoe).dice.seed = 1 # the same fight every time; the thumb below reads the ground, it does not guess
	# nobody comes to this fight without the knife that Tanic asks for
	JourneyAid.give("wpn_stone_knife")
	check(JourneyAid.wear("wpn_stone_knife"), "knife in hand")
	# stand and take it: the blow is shown before it lands
	m.set_down(m.world.ring + Vector3(0, 0.1, 6), PI)
	var told := false
	for i in 400:
		await get_tree().physics_frame
		told = told or m.boss.state == SliceFoe.TELL
		if p.hp < 100.0:
			break
	check(told and p.hp < 100.0, "it warns, then lands (%s)" % p.hp)
	# now fight it with quick presses of the trigger, guarding whenever it winds up and keeping the breath for it
	p.hp = 100.0
	p.toggle_lock()
	check(p.lock_on is OldFoe and (p.lock_on as OldFoe).foe == m.boss, "locks on")
	var cookie := m.boss
	for i in 60 * 240:
		if not is_instance_valid(cookie) or not cookie.alive() or p.hp <= 0.0:
			break
		# read the ground as a player does: out of a circle or from under a toy, behind the guard for the rest
		var b := cookie as BossFoe
		var far := p.global_position.distance_to(b.global_position)
		var winding := b.state in [SliceFoe.TELL, SliceFoe.STRIKE] and b.move != "call"
		var back := winding and (b.move == "spin" and far < 4.6 or b.move == "slam" and p.global_position.distance_to(b._spot) < 4.8)
		var aside := b._drops.any(func(d: Dictionary) -> bool: return d.left > 0.0 and p.global_position.distance_to(d.at) < 2.2)
		var near := far < (2.4 if b.global_position.y < 1.0 else 3.2)
		axis(JOY_AXIS_TRIGGER_LEFT, 1.0 if winding and not back else 0.0)
		axis(JOY_AXIS_TRIGGER_RIGHT, 1.0 if near and not winding and not aside and p.stamina > 40.0 and i % 16 < 6 else 0.0)
		axis(JOY_AXIS_LEFT_Y, 1.0 if back else 0.0 if near else -1.0)
		axis(JOY_AXIS_LEFT_X, 1.0 if aside else 0.0)
		if p.hp < 50.0 and p.bag.count_of("cons_bandage") > 0:
			p.heal()
		await get_tree().physics_frame
	axis(JOY_AXIS_LEFT_X, 0.0)
	print("     Cookie took the hero to %d; he had %d left, in phase %d" % [p.hp, cookie.hp if is_instance_valid(cookie) else 0.0, (cookie as BossFoe).phase if is_instance_valid(cookie) else 0])
	check(p.progress.flags.has("cookie"), "Cookie falls (hero left with %d)" % p.hp)
	for id: String in ["wpn_cookie_blade", "wpn_cookie_pick", "key_cookie_core"]:
		same(p.bag.count_of(id), 1, id)
	same(p.progress.next_boss(), "bram", "Bram is next")
	await stop(m)


func test_menus() -> void:
	var m := await start()
	press(JOY_BUTTON_START, true)
	await frames(3)
	press(JOY_BUTTON_START, false)
	await frames(3)
	check(get_tree().paused and m.hud.screen == "pause" and not m.player.controls, "Menu pauses")
	check(get_viewport().gui_get_focus_owner() is Button, "a button is ready for the controller")
	press(JOY_BUTTON_B, true)
	await frames(3)
	press(JOY_BUTTON_B, false)
	await frames(3)
	check(not get_tree().paused and m.hud.screen == "" and m.player.controls, "B goes back")
	check(not m.player.dodging(), "and is not a dodge as well")
	for s: Array in [[JOY_BUTTON_DPAD_UP, "bag"], [JOY_BUTTON_DPAD_LEFT, "journal"]]:
		press(s[0], true)
		await frames(3)
		press(s[0], false)
		await frames(3)
		same(m.hud.screen, s[1], "opens")
		press(s[0], true)
		await frames(3)
		press(s[0], false)
		await frames(3)
		same(m.hud.screen, "", "and closes")
	await stop(m)


func test_leave_and_come_back() -> void:
	Main.saving = true
	var m := await start()
	var p: VillageHero = m.player
	var hill := GameData.from_web(Hearthfen.DIG_AT.x, Hearthfen.DIG_AT.y)
	for i in 6:
		m.world.site.dig_at(hill + Vector3(2, 5.5 - i * 0.6, 1), 1.0, 9)
	JourneyAid.give("mat_copper", 7)
	p.progress.live("bell")
	Game.at_once("felled", {"boss": "cookie"})
	m.set_down(Vector3(3, 0.1, 9), PI + 0.7)
	p.hp = 64
	p.set_first_person(true)
	same(m.save(), OK, "saves")
	var dug := m.world.site.field.density.duplicate()
	var bag := p.bag.to_data()
	var hour := Game.hour
	await stop(m)
	m = await start()
	Main.saving = false
	Engine.max_fps = 0 # as fast as this machine goes
	p = m.player
	check(m.world.site.field.density == dug, "the hill is as it was dug")
	same(p.bag.to_data(), bag, "the pack")
	same([p.progress.crowns, p.first_person], [80, true], "crowns and view")
	var most := 64.01 + 2.0 * float(GameData.table("hunger").hunger.EFFECTS.well_fed.hpRegen) * p._clock # nobody mends faster by themselves
	check(Game.sheet.hp >= 64.0 and p.hp >= Game.sheet.hp and p.hp <= most, "health, and what has mended since (%.2f, at most %.2f)" % [p.hp, most])
	check(p.progress.flags.has("cookie") and p.progress.beats.has("bell") and m.boss.boss_id == "bram", "Cookie stays down, and Bram is next")
	check(p.global_position.distance_to(Vector3(3, 0, 9)) < 1.0, "where the hero stood")
	check(absf(angle_difference(p.yaw, PI + 0.7)) < 0.01, "looking the way they looked")
	check(Game.hour >= hour and Game.hour < hour + 0.1, "and in the same hour (%.2f, was %.2f)" % [Game.hour, hour])
	m._save_soon = false
	p.progress.live("knocks")
	check(m._save_soon, "a beat of the story is worth writing at once")
	Main.saving = true
	Game.keeps = true
	check(m.save() == OK, "written")
	var older := FileAccess.get_file_as_string(Game.path(0))
	p.progress.live("lunch")
	check(m.save() == OK and FileAccess.get_file_as_string(Game.path(0) + ".bak") == older, "the copy beside it is the one before")
	p.hunger = 45.0
	m._begin_again()
	check(p.hunger > 79.0, "nobody begins hungry: %.1f" % p.hunger)
	Main.saving = false
	Engine.max_fps = 0 # as fast as this machine goes
	check(p.progress.flags.is_empty() and m.world.site.field.edits.is_empty() and m.boss != null, "a new journey starts clean")
	var kept := Array(DirAccess.get_files_at(SAVES)).filter(func(f: String) -> bool: return f.contains("set_aside") and f.ends_with(".json"))
	same(kept.size(), 1, "and the old one is set aside, not deleted")
	kept = Array(DirAccess.get_files_at(SAVES)).filter(func(f: String) -> bool: return f.contains("set_aside"))
	same(kept.size(), 2, "with its last good copy")
	await stop(m)
	# a file in our place that another version wrote while we played
	Main.saving = true
	m = await start()
	_scribble(Game.path(0), '{"format": "veyrmarch-realm", "version": 99}')
	var code := Net.code
	m._begin_again()
	Main.saving = false
	Engine.max_fps = 0 # as fast as this machine goes
	check(code != "" and Net.code == code, "where the journey cannot be set aside, its world keeps its code")
	same(FileAccess.get_file_as_string(Game.path(0)), '{"format": "veyrmarch-realm", "version": 99}', "and nothing is written over")
	await stop(m)
