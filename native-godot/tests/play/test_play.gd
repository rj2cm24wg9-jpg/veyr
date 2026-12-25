extends Suite
## The hero in Hearthfen, played with a controller.


func test_walk_look_and_views() -> void:
	var m := await start()
	var p := m.hero
	check(p.is_on_floor(), "stands on the ground")
	var from := p.global_position
	axis(JOY_AXIS_LEFT_Y, -1.0)
	await frames(60)
	var walked := p.global_position - from
	check(walked.z > 3.0 and walked.z < 4.4, "left stick walks north about 4 m in a second (%.2f)" % walked.z)
	press(JOY_BUTTON_LEFT_STICK, true)
	await frames(60)
	check(p.velocity.length() > 6.0, "L3 sprints (%.2f)" % p.velocity.length())
	press(JOY_BUTTON_LEFT_STICK, false)
	axis(JOY_AXIS_LEFT_Y, 0.0)
	var yaw := p.heading
	axis(JOY_AXIS_RIGHT_X, 1.0)
	await frames(20)
	axis(JOY_AXIS_RIGHT_X, 0.0)
	check(p.heading < yaw - 0.5, "right stick turns right")
	press(JOY_BUTTON_RIGHT_STICK, true)
	await frames(3)
	press(JOY_BUTTON_RIGHT_STICK, false)
	await frames(3)
	check(p.first_person and not p.body.visible and p.camera.global_position.distance_to(p.yaw.global_position) < 0.3, "R3: first person")
	press(JOY_BUTTON_RIGHT_STICK, true)
	await frames(10)
	press(JOY_BUTTON_RIGHT_STICK, false)
	check(not p.first_person and p.camera.global_position.distance_to(p.yaw.global_position) > 2.0, "R3: third person")
	var breath := p.stamina
	press(JOY_BUTTON_B, true)
	await frames(3)
	check(p.dodging() and p.stamina < breath, "B dodges, and costs breath")
	press(JOY_BUTTON_B, false)
	await stop(m)


func test_block_and_parry() -> void:
	var m := await start()
	var p := m.hero
	p.face(Vector3.BACK)
	var front := p.global_position + Vector3.BACK
	axis(JOY_AXIS_TRIGGER_LEFT, 1.0)
	await frames(4)
	check(p.blocking, "LT blocks")
	same(p.take_hit(20, front), "parry", "a blow just as the guard goes up")
	same(p.hp, 100.0, "costs nothing")
	await frames(30)
	same(p.take_hit(20, front), "block", "a later one")
	same(p.hp, 93.0, "costs a third")
	same(p.take_hit(20, p.global_position + Vector3.FORWARD), "hit", "from behind")
	same(p.hp, 73.0, "costs all of it")
	axis(JOY_AXIS_TRIGGER_LEFT, 0.0)
	await frames(3)
	Pad.button(4, true)
	Pad.button(1, true)
	Pad.button(1, false)
	Pad.button(4, false)
	same(p.hp, 101.0 if Game.realm.progress.max_hp() > 100 else 100.0, "LB + B binds the wound")
	same(Game.realm.bag.count_of("cons_bandage"), 1, "with one bandage")
	p.take_hit(500, front)
	same(p.hp, 0.0, "down")
	await frames(60 * 3)
	check(p.hp > 0.0 and p.global_position.distance_to(p.home) < 1.0, "wakes in Hearthfen")
	await stop(m)


func test_cookie_fight() -> void:
	var m := await start()
	var p := m.hero
	check(m.systems.boss_keeper.boss != null and m.systems.boss_keeper.boss.boss_id == "cookie", "Cookie is the first boss")
	# stand and take it: the blow is shown before it lands
	p.global_position = m.world.ring + Vector3(0, 0.1, -6)
	p.face(Vector3.BACK)
	var told := false
	for i in 400:
		await get_tree().physics_frame
		told = told or m.systems.boss_keeper.boss.state == Foe.TELL
		if p.hp < 100.0:
			break
	check(told and p.hp < 100.0, "it warns, then lands (%s)" % p.hp)
	# now fight it with the trigger, guarding whenever it winds up
	p.hp = 100.0
	p.toggle_lock()
	check(p.lock_on == m.systems.boss_keeper.boss, "locks on")
	var cookie: Foe = m.systems.boss_keeper.boss
	for i in 60 * 120:
		if not is_instance_valid(cookie) or not cookie.alive() or p.hp <= 0.0:
			break
		var winding := cookie.state == Foe.TELL
		var near := p.global_position.distance_to(cookie.global_position) < 2.4
		axis(JOY_AXIS_TRIGGER_LEFT, 1.0 if winding else 0.0)
		axis(JOY_AXIS_TRIGGER_RIGHT, 1.0 if near and not winding else 0.0)
		axis(JOY_AXIS_LEFT_Y, 0.0 if near else -1.0)
		await get_tree().physics_frame
	axis(JOY_AXIS_TRIGGER_LEFT, 0.0)
	axis(JOY_AXIS_TRIGGER_RIGHT, 0.0)
	axis(JOY_AXIS_LEFT_Y, 0.0)
	check(Game.realm.progress.flags.has("cookie"), "Cookie falls (hero left with %d)" % p.hp)
	for id: String in ["wpn_cookie_blade", "wpn_cookie_pick", "key_cookie_core"]:
		same(Game.realm.bag.count_of(id), 1, id)
	same(Game.realm.progress.next_boss(), "bram", "Bram is next")
	await stop(m)


func test_menus() -> void:
	var m := await start()
	press(JOY_BUTTON_START, true)
	await frames(3)
	press(JOY_BUTTON_START, false)
	await frames(3)
	check(get_tree().paused and m.systems.hud.screen == "pause" and Pad.mode == "menu", "Menu pauses")
	check(get_viewport().gui_get_focus_owner() is Button, "a button is ready for the controller")
	press(JOY_BUTTON_B, true)
	await frames(3)
	press(JOY_BUTTON_B, false)
	await frames(3)
	check(not get_tree().paused and m.systems.hud.screen == "" and Pad.mode == "play", "B goes back")
	check(not m.hero.dodging(), "and is not a dodge as well")
	for s: Array in [[JOY_BUTTON_DPAD_UP, "bag"], [JOY_BUTTON_DPAD_LEFT, "journal"]]:
		press(s[0], true)
		await frames(3)
		press(s[0], false)
		await frames(3)
		same(m.systems.hud.screen, s[1], "opens")
		await tap(JOY_BUTTON_B)
		same(m.systems.hud.screen, "", "and closes")
	await stop(m)


func test_leave_and_come_back() -> void:
	var m := await start()
	var p := m.hero
	var hill := GameData.from_web(Hearthfen.DIG_AT.x, Hearthfen.DIG_AT.y)
	for i in 6:
		m.world.site.dig_at(hill + Vector3(2, 5.5 - i * 0.6, 1), 1.0, 9)
	await give("mat_copper", 7)
	Game.realm.progress.live("bell")
	Game.realm.progress.defeat("cookie")
	p.global_position = Vector3(3, 0.1, 9)
	p.hp = 64
	p.set_first_person(true)
	same(m.save(), OK, "saves")
	var dug := m.world.site.field.density.duplicate()
	var bag: Array = Game.realm.bag.to_data()
	await stop(m)
	Main.saving = true
	m = await start()
	Main.saving = false
	p = m.hero
	check(m.world.site.field.density == dug, "the hill is as it was dug")
	same(Game.realm.bag.to_data(), bag, "the pack")
	same([p.hp, Game.realm.progress.crowns, p.first_person], [64.0, 80, true], "health, crowns and view")
	check(Game.realm.progress.flags.has("cookie") and Game.realm.progress.beats.has("bell") and m.systems.boss_keeper.boss == null, "Cookie stays down")
	check(p.global_position.distance_to(Vector3(3, 0, 9)) < 1.0, "where the hero stood")
	Main.saving = true
	same(m.save(), OK, "saves again")
	same(SaveGame.set_aside(Main.slot), OK, "the journey is set aside")
	await stop(m)
	m = await start()
	Main.saving = false
	check(Game.realm.progress.flags.is_empty() and m.world.site.field.edits.is_empty() and m.systems.boss_keeper.boss != null, "a new journey starts clean")
	var kept := Array(DirAccess.get_files_at(SAVES)).filter(func(f: String) -> bool: return f.contains("set_aside"))
	same(kept.size(), 1, "and the old one is set aside, not deleted")
	await stop(m)
