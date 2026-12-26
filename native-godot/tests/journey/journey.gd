extends Node
## A journey from its beginning to the next evening: made, played, saved, broken, opened again.

var _checks := 0
var _failed := 0


func ok(what: String, good: bool) -> void:
	_checks += 1
	if not good:
		_failed += 1
		print("  FAIL ", what)


func _ready() -> void:
	Game.folder = "user://journey_test"
	for n in Game.SLOTS:
		for tail: String in ["", ".bak", ".tmp"]:
			DirAccess.remove_absolute(Game.path(n) + tail)
	ok("four empty places", Game.journeys().all(func(c: Dictionary) -> bool: return c.is_empty()))
	ok("a name is needed", Game.begin(0, "", {}) != "" and not Game.playing())
	ok("begins", Game.begin(0, "Wren", {}) == "" and Game.playing())
	ok("knows the hero", Game.sheet.get("name", "") == "Wren" and Game.hp > 0.0)
	ok("has things in the bag", not Game.bag.is_empty())
	ok("a full place is not written over", Game.begin(0, "Other", {}) != "")

	var heard: Array[StringName] = []
	Game.changed.connect(func(part: StringName) -> void: heard.append(part))
	Game.zone = "over"
	Game.place = Zones.here(Vector2(-3, -9))
	await Game.beat()
	ok("a beat tells the time", Game.hour >= 0.0 and Game.hour < 24.0 and heard.has(&"clock"))
	var no := await Game.ask("gather", {"node": "no_such_tree"})
	ok("a refusal comes back in words", no.has("error"))
	# the realm hears of every place in the tables' directions, whichever way the running world stands
	var bed := Vector2(-7.4, -11.3)
	Game.realm.set_now(Game.realm.now() + 60000000)
	Game.place = Zones.here(bed)
	Game.yaw = Zones.turn() # north
	await Game.beat()
	var told: Dictionary = Game.realm._my_member()
	ok("the bedroll is the bedroll", Vector2(told.get("x", 0), told.get("z", 0)).distance_to(bed) < 0.01 and is_zero_approx(wrapf(told.get("yaw", 9), -PI, PI)))
	Game.realm.set_now(-1)
	ok("an unknown rule is refused", (await Game.ask("no_such_rule")).has("error"))

	Game.save(true)
	ok("written", FileAccess.file_exists(Game.path(0)))
	var card: Dictionary = Game.journeys()[0]
	ok("shown on the title", card.get("name", "") == "Wren" and int(card.level) == 1)
	var items := Game.bag.size()
	var stood := Zones.here(Vector2(-5, -11))
	Game.place = stood
	await Game.beat()
	Game.save(true)
	ok("the one before is kept", FileAccess.file_exists(Game.path(0) + ".bak"))
	Game.leave()
	ok("put away", not Game.playing() and Game.realm == null)

	ok("opens again", Game.open(0) == "" and Game.sheet.get("name", "") == "Wren")
	ok("same things", Game.bag.size() == items)
	ok("same place", Game.place.distance_to(stood) < 0.1)

	# beside the realm's own tables: whoever has something of their own to keep, and a save that outlives them
	Game.keepers["hill"] = func() -> Dictionary: return {"dug": [1, 2, 3]}
	Game.stir()
	Game.save(true)
	Game.leave()
	Game.keepers.clear()
	Game.open(0)
	ok("what a keeper gave is there again", Game.kept("hill") is Dictionary and Array(Game.kept("hill").dug).size() == 3)
	Game.save(true)
	Game.leave()
	Game.open(0)
	ok("and stays when nobody asks for it any more", Game.kept("hill") is Dictionary)
	ok("the last write went well", Game.written == OK)
	Game.leave()

	# the file is cut off half way, as a pulled plug would leave it
	var f := FileAccess.open(Game.path(0), FileAccess.WRITE)
	f.store_string('{"version": 1, "world": {"na')
	f.close()
	ok("a broken file falls back to the one before", Game.open(0) == "" and Game.sheet.get("name", "") == "Wren")
	Game.save(true)
	ok("and the good backup is not replaced by the broken file", not Game._parse(Game.path(0) + ".bak").is_empty())
	Game.leave()

	Game.set_aside(0)
	ok("put aside, not destroyed", not FileAccess.file_exists(Game.path(0)) and Array(DirAccess.get_files_at(Game.folder)).any(func(n: String) -> bool: return n.begins_with("set_aside_0")))
	for name_ in DirAccess.get_files_at(Game.folder):
		DirAccess.remove_absolute(Game.folder + "/" + name_)
	print("journey: %d checks, %d failed" % [_checks, _failed])
	print("RESULT PASS" if _failed == 0 else "RESULT FAIL")
	get_tree().quit(0 if _failed == 0 else 1)
