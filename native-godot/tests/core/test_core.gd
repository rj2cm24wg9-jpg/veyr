extends Suite
## The shared tables, the controller, the bag, the story's order, the sums and the save file.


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
	check(n == Vector3(0, 0, 1) and e == Vector3(1, 0, 0), "a place has the web game's own numbers")
	check(Vector3.UP.cross(n).dot(e) > 0.0, "not mirrored")


func test_every_controller_button_is_mapped() -> void:
	for code in 16:
		check(Pad.BUTTONS.has(code) or Pad.TRIGGERS.has(code), Pad.NAMES[code] + " is read")
		check(Pad.MENU.has(code) or code in [10, 11], Pad.NAMES[code] + " does something in a menu")
		check(Pad._by_code.has(code), Pad.NAMES[code] + " does something")
	for a: String in Pad.STICKS:
		check(InputMap.action_get_events(a).any(func(e: InputEvent) -> bool: return e is InputEventJoypadMotion), a + " is on a stick")
	var want := {"attack": "RT", "block": "LT", "dodge": "B", "interact": "X", "swap": "Y", "lock": "A", "hotNext": "RB", "hotPrevious": "LB", "sprint": "L3", "perspective": "R3", "bag": "D-pad up", "craft": "D-pad down", "journal": "D-pad left", "map": "D-pad right", "gear": "View", "pause": "Menu", "heal": "LB + B", "ember": "LB + X"}
	Pad.method = "pad"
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


func test_saves_survive_damage() -> void:
	same(SaveGame.read(1), {}, "nothing yet")
	same(SaveGame.write(1, {"a": 1}), OK, "first")
	same(SaveGame.write(1, {"a": 2}), OK, "second")
	same(int(SaveGame.read(1).a), 2, "reads the newest")
	_scribble(SaveGame.path(1), '{"a": 3, "ver')
	same(int(SaveGame.read(1).a), 1, "a damaged save falls back to the kept copy")
	same(SaveGame.write(1, {"a": 4}), OK, "saving over the damaged one")
	_scribble(SaveGame.path(1), "")
	same(int(SaveGame.read(1).a), 1, "the damaged one never became the kept copy")
	_scribble(SaveGame.path(1), '{"version": 99, "a": 5}')
	same(SaveGame.read(1), {}, "a newer version is not half-read")
	check(SaveGame.write(1, {"a": 6}) != OK, "nor written over")
	check(FileAccess.get_file_as_string(SaveGame.path(1)).contains("99"), "it is still there")


func _scribble(path: String, text: String) -> void:
	var f := FileAccess.open(path, FileAccess.WRITE)
	f.store_string(text)
	f.close()


func test_settings() -> void:
	var was := Settings.path
	Settings.path = SAVES + "_settings.json"
	Settings.put("look", 9999)
	same(Settings.num("look"), 220.0, "a setting stays in its range")
	Settings.step("graphics", 1)
	same(Settings.text("graphics"), "balanced", "right moves to the next choice")
	Settings.step("graphics", -5)
	same(Settings.text("graphics"), "performance", "and stops at the end")
	Settings.put("invert_y", true)
	await frames(2)
	Settings.reload()
	check(Settings.on("invert_y") and Settings.num("look") == 220.0, "kept on disk")
	_scribble(Settings.path, '{"look": "fast", "invert_y": 7, "pad": []}')
	Settings.reload()
	check(Settings.num("look") == 100.0 and not Settings.on("invert_y"), "a damaged file gives the defaults")
	DirAccess.remove_absolute(Settings.path)
	Settings.path = was


func test_remapping() -> void:
	Pad.method = "pad"
	same(Pad.rebind("dodge", 0), "", "dodge goes to A")
	same([Pad.label("dodge"), Pad.label("lock")], ["A", "B"], "and target lock takes B")
	check(Pad.rebind("attack", 101) != "", "a held action cannot share LB")
	same(Pad.rebind("dodge", 1), "", "back again")
	same(Settings.map("pad"), {}, "leaves nothing behind")


func test_one_press_goes_to_one_place() -> void:
	var got: Array[String] = []
	var note := func(a: String, down: bool) -> void: got.append(a + ("+" if down else "-"))
	Pad.action.connect(note)
	Pad.menu.connect(note)
	Pad.button(1, true)
	Pad.mode = "menu"
	Pad.button(1, false)
	same(got, ["dodge+", "dodge-"] as Array[String], "opening a menu lets go, and the release is not a second press")
	got.clear()
	Pad.button(1, true)
	Pad.mode = "play"
	Pad.button(1, false)
	same(got, ["back+", "back-"] as Array[String], "B in a menu goes back and does not dodge")
	Pad.action.disconnect(note)
	Pad.menu.disconnect(note)


func test_sticks() -> void:
	axis(JOY_AXIS_LEFT_X, 0.1)
	axis(JOY_AXIS_LEFT_Y, -0.1)
	await frames(2)
	same(Pad.move(), Vector2.ZERO, "a worn stick at rest does not creep")
	axis(JOY_AXIS_LEFT_X, 0.0)
	axis(JOY_AXIS_LEFT_Y, -1.0)
	await frames(2)
	check(Pad.move().is_equal_approx(Vector2(0, 1)), "forward is up the stick, and whole at the rim")
	axis(JOY_AXIS_LEFT_Y, 0.0)
	axis(JOY_AXIS_RIGHT_Y, -1.0)
	await frames(2)
	check(Pad.look().y > 0.9, "up looks up")
	Settings.put("invert_y", true)
	check(Pad.look().y < -0.9, "or down, if the player likes it so")
	axis(JOY_AXIS_RIGHT_Y, 0.0)
	await frames(2)


class Counter:
	var n := 0
	var time := 0.0
	func think(dt: float) -> void:
		n += 1
		time += dt


func test_shared_clock() -> void:
	var all: Array[Counter] = []
	for i in 40:
		all.append(Counter.new())
		Tick.add(all[i], 10.0)
	await frames(120)
	var few := all.map(func(c: Counter) -> int: return c.n).min() as int
	var many := all.map(func(c: Counter) -> int: return c.n).max() as int
	check(few >= 17 and many <= 21, "each thinks about ten times a second (%d to %d in two)" % [few, many])
	near(all[0].time, 1.95, 0.12, "and is told how long it has been")
	for c in all:
		Tick.drop(c)


func test_pool() -> void:
	Spare.stock("t", Node3D.new, 2)
	var a := Spare.take("t") as Node3D
	var b := Spare.take("t")
	check(a.visible and a != b, "two are lent")
	check(Spare.take("t") == a, "a third takes back the oldest")
	Spare.give(a)
	Spare.give(b)
	check(not a.visible and Spare.counts("t") == Vector2i(2, 0), "and all come home, asleep")
