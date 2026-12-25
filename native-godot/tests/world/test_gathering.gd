extends Suite
## Felling, breaking and picking, through the controller, and what the realm makes of it.


func _go(m: Main, id: String) -> Dictionary:
	for s: Dictionary in m.systems.gathering.spots:
		if s.id == id:
			m.hero.global_position = s.at + Vector3(0, 0.1, -(1.6 if s.kind != "wood" else 1.4) * s.size)
			m.hero.velocity = Vector3.ZERO
			m.hero.face(Vector3.BACK)
			await frames(12)
			return s
	return {}


func test_fell_a_tree() -> void:
	var m := await start()
	var got: Array = []
	var hear := func(id: String, drops: Dictionary) -> void: got.append([id, drops])
	Events.gathered.connect(hear)
	var s := await _go(m, "wood_1")
	check(Play.prompt.begins_with("Chop tree"), "the prompt says what the button does: %s" % Play.prompt)
	var had := count("mat_wood")
	press(JOY_BUTTON_X, true)
	await frames(20)
	check(m.hero._swing > 0.0, "the hero swings")
	await frames(230) # three blows of 1.2 seconds, the button kept down
	press(JOY_BUTTON_X, false)
	same(count("mat_wood") - had, 3, "three blows, three wood")
	same(got.size(), 3, "each blow is told")
	same(s.left, 0, "and the tree is down")
	same(m.systems.gathering._falling.size(), 1, "it can be seen falling")
	await frames(330)
	same(m.systems.gathering._falling.size(), 0, "and is gone after")
	check(Play.prompt == "", "a stump has nothing to give")
	check(s.block.disabled, "nor does it stand in the way")
	WorldRules.ahead += 80.0
	await frames(30)
	same(s.left, 3, "seventy-five seconds on it stands again")
	WorldRules.ahead = 0.0
	Events.gathered.disconnect(hear)
	await stop(m)


func test_the_right_tool() -> void:
	var m := await start()
	var s := await _go(m, "oak_0")
	check(Play.prompt.contains("needs a tier 2 axe"), "an oak asks for an axe: %s" % Play.prompt)
	await tap(JOY_BUTTON_X)
	await frames(90)
	same(s.left, 3, "and gives nothing without one")
	check((await Play.ask("gather", {"node": "oak_0"})).has("error"), "the realm refuses it as well")
	await give("wpn_stone_hatchet")
	await tap(JOY_BUTTON_X)
	await frames(90)
	same(count("mat_oak"), 1, "a hatchet in the bag is enough")
	check((await Play.ask("gather", {"node": "iron_0"})).has("error"), "sealed iron stays shut")
	await stop(m)


func test_nodes_are_kept() -> void:
	var m := await start()
	for i in 3:
		WorldRules.ahead += 1.0
		await Play.ask("gather", {"node": "flint_0"})
	check((await Play.ask("gather", {"node": "flint_0"})).has("error"), "a spent node gives nothing")
	var again := LocalRealm.from_data(JSON.parse_string(JSON.stringify(Play.realm.to_data())))
	same(int(again.land.nodes.flint_0.left), 0, "and is still spent when the save is read")
	WorldRules.ahead = 0.0
	await stop(m)
