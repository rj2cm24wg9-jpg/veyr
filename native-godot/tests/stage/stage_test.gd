extends Node
## The stage: beginning, roads between lands, the bed, a shrine, falling and waking, sky and weather.

var _checks := 0
var _failed := 0


func ok(what: String, good: bool, seen: Variant = "") -> void:
	_checks += 1
	if not good:
		_failed += 1
		print("  FAIL ", what, "  ", seen)


func pass_time(seconds: float) -> void:
	Game.realm._set_time = Game.realm.now() + int(seconds * 1e6)


func _ready() -> void:
	Game.folder = "user://stage_test"
	ok("a journey begins", Game.begin(0, "Wren", {}) == "")
	var s := Stage.new()
	get_tree().root.add_child.call_deferred(s)
	await get_tree().process_frame
	var told: Array[String] = []
	s.banner.connect(func(t: String, _w: String) -> void: told.append(t))
	await s.begin()
	ok("stands in Hearthfen", Land.zone == "over" and s.hero != null and told == ["Hearthfen & the Giant Forest"], [Land.zone, told])
	ok("by the bed", s.hero.flat().distance_to(Vector2(-7.4, -11.3)) < 3.0, s.hero.global_position)
	ok("may be steered", s.hero.controls)
	await Game.beat()
	ok("the realm knows where", Game.realm.members[Game.hero]["x"] != null)

	# a shut road, then an open one
	var road: Dictionary = GameData.rows("portals").filter(func(p: Dictionary) -> bool: return p["id"] == "over_kingdom")[0]
	pass_time(60)
	s.hero.place_at(Vector3(224, 0, 3), 0.0)
	await get_tree().create_timer(0.3).timeout
	ok("a shut road pushes back", Land.zone == "over" and s.hero.flat().distance_to(Vector2(228, 3)) > 7.0, s.hero.global_position)
	Game.world["flags"]["gate"] = true
	Game.realm.world["flags"]["gate"] = true
	ok("the gate is open", s.way_open(road))
	await Game.beat()
	pass_time(60)
	s.hero.place_at(Vector3(224, 0, 3), 0.0)
	for i in 400:
		if Land.zone == "kingdom" and s.hero.controls:
			break
		await get_tree().process_frame
	ok("walks into Harrenvale", Land.zone == "kingdom", Land.zone)
	ok("the realm agrees", Game.realm.members[Game.hero]["zone"] == "kingdom", Game.realm.members[Game.hero])
	ok("its foes are there", Foes.all.size() > 0)

	# a shrine
	var cross: Dictionary = GameData.rows("shrines").filter(func(p: Dictionary) -> bool: return p["id"] == "harrenvale")[0]
	await Game.beat()
	pass_time(60)
	s.hero.place_at(Vector3(6, 0, -4), 0.0)
	Game.hp = 10.0
	ok("the shrine is new", not s.knows_shrine("harrenvale"))
	await s.rest_at(cross)
	ok("now it is known", s.knows_shrine("harrenvale"), Game.member_flags)
	ok("and mends", Game.hp == s.hero.max_hp, Game.hp)

	# falling
	Foes.clear()
	s.hero.hurt(9999, s.hero.global_position + Vector3.FORWARD, {"src": "wolf"})
	ok("falls", s.hero.dead)
	await s.wake()
	ok("wakes at the shrine", not s.hero.dead and Land.zone == "kingdom" and s.hero.flat().distance_to(Vector2(6, -6)) < 3.0, [Land.zone, s.hero.global_position])
	ok("whole", Game.hp == s.hero.max_hp and s.hero.controls)
	ok("the fall is counted", int(Game.realm.characters[Game.hero]["deaths"]) == 1)
	await s.travel("hearthfen")
	ok("travels home by shrine", Land.zone == "over" or not s.knows_shrine("harrenvale"), Land.zone)
	await s.sleep()
	ok("sleeps", s.hero.controls)

	# the sky: the web game's own hourly weather for its test world
	var sample: Dictionary = GameData.table("weather")["samples"]
	ok("a world's weather number", Weather.seed_of(sample["seed_text"]) == int(sample["seed"]), Weather.seed_of(sample["seed_text"]))
	var off := 0.0
	var i := 0
	for want: Dictionary in sample["over_hourly"]:
		var got := Weather.at(int(sample["seed"]), i, GameData.table("climate")["over"])
		for part in Weather.PARTS:
			off = maxf(off, absf(float(got[part]) - float(want[part])))
		i += 1
	ok("the same weather as the browser game, hour by hour", off < 1e-6 and i > 20, [off, i])
	for h: float in [0.0, 5.0, 8.0, 12.0, 19.0, 21.0, 23.9]:
		s.heavens.held_hour = h
		for w: String in ["clear", "storm", "snow", "fog"]:
			s.heavens.held_weather = w
			s.heavens.snap()
			await get_tree().process_frame
	ok("lamps burn at night", s.heavens.lamps > 0.9, s.heavens.lamps)
	Game.leave()
	s.queue_free()
	await get_tree().process_frame
	for name_ in DirAccess.get_files_at(Game.folder):
		DirAccess.remove_absolute(Game.folder + "/" + name_)
	print("stage: %d checks, %d failed" % [_checks, _failed])
	print("RESULT PASS" if _failed == 0 else "RESULT FAIL")
	get_tree().quit(0 if _failed == 0 else 1)
