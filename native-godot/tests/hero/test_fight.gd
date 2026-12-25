extends Suite
## The hands: every press is answered at once, a tap and a hold are different blows, and each weapon has its own.


func _hold(def: String) -> void:
	if count(def) == 0:
		await give(def)
	Game.hero.equip_def(def)
	await frames(2)


## One item of a family, by name.
func _one(family: String) -> String:
	for id: String in GameData.items:
		if GameData.items[id].get("family", "") == family:
			return id
	return ""


func _clear() -> void:
	for f in Game.foes.duplicate():
		Game.foes.erase(f)
	Game.hero.face(Vector3.BACK)


func test_a_press_is_answered_on_the_next_physics_frame() -> void:
	var m := await start()
	var p := m.hero
	_clear()
	await _hold("wpn_rusty_sword" if GameData.items.has("wpn_rusty_sword") else _one("sword"))
	same(p.arms.action, "", "at rest")
	axis(JOY_AXIS_TRIGGER_RIGHT, 1.0)
	Input.flush_buffered_events()
	await frames(2) # the frame signal comes before that frame's work: this is the end of the first one
	same(p.arms.action, "light1", "RT is a swing on the next physics frame")
	check(p.arms.at > 0.0 and p.arms.at < 0.05, "which has only just begun (%.3f)" % p.arms.at)
	axis(JOY_AXIS_TRIGGER_RIGHT, 0.0)
	await frames(60)
	press(JOY_BUTTON_B, true)
	Input.flush_buffered_events()
	await frames(2)
	check(p.dodging(), "B is a roll on the next physics frame")
	press(JOY_BUTTON_B, false)
	await frames(60)
	axis(JOY_AXIS_TRIGGER_LEFT, 1.0)
	Input.flush_buffered_events()
	await frames(2)
	check(p.blocking, "LT is a guard on the next physics frame")
	axis(JOY_AXIS_TRIGGER_LEFT, 0.0)
	await stop(m)


func test_tap_is_light_and_hold_is_heavy() -> void:
	var m := await start()
	var p := m.hero
	_clear()
	await _hold(_one("sword"))
	var post := Post.at(p.global_position + Vector3(0, 0, 1.6))
	axis(JOY_AXIS_TRIGGER_RIGHT, 1.0)
	await frames(3)
	axis(JOY_AXIS_TRIGGER_RIGHT, 0.0)
	await frames(30)
	same(post.blows.size(), 1, "a tap lands one blow")
	await frames(60)
	axis(JOY_AXIS_TRIGGER_RIGHT, 1.0)
	await frames(24)
	same(p.arms.action, "charge", "held, the blade stays drawn back")
	same(post.blows.size(), 1, "and lands nothing yet")
	axis(JOY_AXIS_TRIGGER_RIGHT, 0.0)
	await frames(3)
	same(p.arms.action, "heavy", "let go, it falls")
	await frames(40)
	same(post.blows.size(), 2, "once")
	check(post.blows[1] > post.blows[0], "and harder (%d after %d)" % [post.blows[1], post.blows[0]])
	post.gone()
	await stop(m)


func test_swings_queue_into_a_chain() -> void:
	var m := await start()
	var p := m.hero
	_clear()
	await _hold(_one("sword"))
	var seen: Array[String] = []
	for i in 90:
		if i in [0, 14, 34]:
			axis(JOY_AXIS_TRIGGER_RIGHT, 1.0)
		elif i in [3, 17, 37]:
			axis(JOY_AXIS_TRIGGER_RIGHT, 0.0)
		await frames(1)
		if p.arms.action != "" and (seen.is_empty() or seen[-1] != p.arms.action):
			seen.append(p.arms.action)
	same(seen, ["light1", "light2", "light3"] as Array[String], "three presses are the whole chain")
	await stop(m)


func test_each_family_has_its_own_swing() -> void:
	var m := await start()
	var p := m.hero
	_clear()
	var took := {}
	for family: String in ["dagger", "sword", "greatsword", "axe", "mace", "spear"]:
		var id := _one(family)
		check(id != "", "there is a " + family)
		await _hold(id)
		p.stamina = 100.0
		await frames(40)
		var post := Post.at(p.global_position + p.ahead() * 1.3)
		p.arms.press_attack()
		p.arms.release_attack()
		var n := 0
		while post.blows.is_empty() and n < 90:
			await frames(1)
			n += 1
		check(not post.blows.is_empty(), family + " lands")
		took[family] = n
		post.gone()
		await frames(70)
	check(took.dagger < took.sword and took.sword < took.greatsword, "a dagger is quicker than a sword, a sword than a greatsword (%s)" % took)
	await stop(m)


func test_the_moment_holds_when_a_blow_lands() -> void:
	var m := await start()
	var p := m.hero
	_clear()
	await _hold(_one("greatsword"))
	var post := Post.at(p.global_position + Vector3(0, 0, 1.6))
	var told: Array[float] = []
	var ear := func(weight: float, _at: Vector3) -> void: told.append(weight)
	Events.impact.connect(ear)
	p.arms.press_attack()
	p.arms.release_attack()
	while post.blows.is_empty():
		await frames(1)
	check(Engine.time_scale < 0.2, "time all but stops")
	check(p.feel.shake > 0.0, "the camera is kicked")
	check(told.size() == 1 and told[0] > 0.0, "one impact is told")
	await frames(10)
	same(Engine.time_scale, 1.0, "and runs on")
	Settings.put("camera_shake", 0)
	p.feel.shake = 0.0
	p.feel.kick(0.3)
	same(p.feel.shake, 0.0, "no kick for a player who turned it off")
	Events.impact.disconnect(ear)
	post.gone()
	await stop(m)


func test_parry_opens_a_riposte_and_a_broken_guard_costs() -> void:
	var m := await start()
	var p := m.hero
	_clear()
	await _hold(_one("sword"))
	var post := Post.at(p.global_position + Vector3(0, 0, 1.6))
	var told: Array[String] = []
	var ear := func(_n: int, how: String, _from: Vector3) -> void: told.append(how)
	Events.hero_struck.connect(ear)
	axis(JOY_AXIS_TRIGGER_LEFT, 1.0)
	await frames(4)
	same(p.take_hit(20, post.global_position), "parry", "guard up in time")
	axis(JOY_AXIS_TRIGGER_LEFT, 0.0)
	await frames(12)
	p.arms.press_attack()
	p.arms.release_attack()
	while post.blows.is_empty():
		await frames(1)
	await frames(70)
	post.blows.append(0)
	p.arms.press_attack()
	p.arms.release_attack()
	while post.blows.size() < 3:
		await frames(1)
	check(post.blows[0] > post.blows[2], "the blow after a parry is the harder one (%d, then %d)" % [post.blows[0], post.blows[2]])
	await frames(40)
	axis(JOY_AXIS_TRIGGER_LEFT, 1.0)
	await frames(30)
	p.stamina = 3.0
	same(p.take_hit(20, post.global_position), "break", "no breath left to hold the guard")
	same(told, ["parry", "break"] as Array[String], "both were told")
	axis(JOY_AXIS_TRIGGER_LEFT, 0.0)
	Events.hero_struck.disconnect(ear)
	post.gone()
	await stop(m)
