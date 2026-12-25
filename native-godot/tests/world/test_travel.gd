extends Suite
## Resting, shrines, roads, chests and the map, through the controller.


func _stand(m: Main, x: float, z: float) -> void:
	m.hero.global_position = Vector3(x, 0.1, z)
	m.hero.velocity = Vector3.ZERO
	await frames(14)


func test_rest_and_travel() -> void:
	var m := await start()
	var t: Travel = m.systems.travel
	(m.systems.daylight as Daylight).set_clock(21.0, 1)
	m.hero.hp = 20.0
	await _stand(m, -7.4, -10.6)
	same(Game.prompt, "Rest (your bedroll)", "the bedroll is where it was")
	await tap(JOY_BUTTON_X)
	await frames(70)
	near(Game.hour, 6.6, 0.1, "sleep lasts till morning")
	same(Game.day, 2, "of the next day")
	near(m.hero.hp, m.hero.max_hp(), 0.1, "and mends")
	check(not t._panel.open, "with no other shrine known there is nothing to choose")
	await _stand(m, 40.0, 76.5)
	check(Travel.knows("forest"), "walking up to the shrine finds it")
	same(Game.prompt, "Rest at the ruined shrine", "and it can be rested at")
	await tap(JOY_BUTTON_X)
	await frames(20)
	check(t._panel.asking(), "it asks where to go")
	await tap(JOY_BUTTON_A)
	await frames(80)
	check(m.hero.global_position.distance_to(Vector3(-7.4, 0, -9.8)) < 1.5, "the first choice is Hearthfen: %s" % m.hero.global_position)
	same(Pad.mode, "play", "and the hero can move again")
	check((await Game.ask("travel", {"shrine": "lodge"})).has("error"), "a shrine not found cannot be travelled to")
	await stop(m)


func test_wake_at_the_last_shrine() -> void:
	var m := await start()
	await _stand(m, 40.0, 76.5)
	await _stand(m, 20.0, 40.0)
	m.hero.take_hit(9999, m.hero.global_position + Vector3.BACK)
	await frames(170)
	check(m.hero.global_position.distance_to(Vector3(40, 0, 78)) < 3.0, "the hero wakes at the shrine: %s" % m.hero.global_position)
	await stop(m)


func test_roads_not_open_yet() -> void:
	var m := await start()
	var heard: Array[String] = []
	var hear := func(text: String, _s: float, _k: String) -> void: heard.append(text)
	Events.said.connect(hear)
	await _stand(m, 0.0, 76.5)
	check(Travel.NOT_YET in heard or Travel.scene_of("castle") != "", "the castle road says plainly that it is not open")
	heard.clear()
	m.systems.travel._said = 0.0
	await _stand(m, 77.0, 3.0)
	check(heard.any(func(w: String) -> bool: return w.contains("barricade")), "the Kingsroad is barred by Voss: %s" % [heard])
	Events.said.disconnect(hear)
	await stop(m)


func test_chest_and_cache() -> void:
	var m := await start()
	await _stand(m, -7.9, -14.4)
	same(Game.prompt, "Open your chest", "the chest by the bedroll")
	var had := count("cons_bandage")
	await tap(JOY_BUTTON_X)
	await frames(10)
	same(count("cons_bandage") - had, 2, "two bandages in it")
	check(Game.prompt != "Open your chest", "and it opens once")
	await Game.ask("consume", {"item": "cons_bandage", "n": 4}) # only so many can be carried
	var heard: Array[String] = []
	var hear := func(text: String, _s: float, _k: String) -> void: heard.append(text)
	Events.said.connect(hear)
	await _stand(m, -58.0, 35.0)
	same(Game.prompt, "Open the cache", "the trapper's box")
	var crowns: int = Game.view.crowns
	await tap(JOY_BUTTON_X)
	await frames(10)
	check(not heard.any(func(w: String) -> bool: return w.contains("full")), "it fits: %s" % [heard])
	same(int(Game.view.crowns) - crowns, 15, "fifteen crowns")
	check((await Game.ask("find", {"id": "c_over_mill"})).has("error"), "given once")
	Events.said.disconnect(hear)
	await stop(m)


func test_map_is_kept() -> void:
	var m := await start()
	var t: Travel = m.systems.travel
	await _stand(m, 0.0, 0.0)
	await frames(40)
	check(t.seen(0, 0) and t.seen(20, 0), "what is near is on the map")
	check(not t.seen(80, 80), "what is far is not")
	var d := t.to_data()
	same(str(d.survey.over).length(), 256, "kept as the web game keeps it")
	t.walked.clear()
	t.from_data(JSON.parse_string(JSON.stringify(d)))
	check(t.seen(20, 0), "and comes back with the save")
	await stop(m)
