extends Suite
## The common foes at their web numbers: who is where, how they fight together, what they leave.


func _mob(kind: String, at: Vector3) -> Mob:
	var m := Mob.of(kind)
	m.position = at
	add_child(m)
	m.stand_up(at)
	return m


func _alone(m: Main) -> void:
	m.systems.spawner.clear()
	Tick.drop(m.systems.spawner)


func _until(what: Callable, most := 600) -> bool:
	for i in most:
		if what.call():
			return true
		await get_tree().physics_frame
	return what.call()


func test_every_kind_has_a_body_and_numbers() -> void:
	var m := await start()
	_alone(m)
	for kind: String in GameData.table("mobs").kinds:
		check(FoeShapes.LOOK.has(kind), kind + " has a shape of its own")
		var f := _mob(kind, Vector3(0, 0.1, 30))
		same(f.max_hp, float(GameData.table("mobs").kinds[kind].hp), kind)
		f.free()
	await stop(m)


func test_pack_takes_turns() -> void:
	var m := await start()
	_alone(m)
	m.hero.global_position = Vector3(0, 0.1, 30)
	var all: Array[Mob] = []
	for i in 6:
		all.append(_mob("goblin", Vector3(-5 + i * 2, 0.1, 38)))
	var most := 0
	var blows := 0
	for i in 900:
		m.hero.hp = 100.0
		await get_tree().physics_frame
		var now := all.filter(func(f: Mob) -> bool: return f.state == Foe.TELL or f.state == Foe.STRIKE).size()
		most = maxi(most, now)
		blows += now
	check(blows > 0 and most <= 2, "six goblins come at you two at a time (most %d)" % most)
	for f in all:
		f.free()
	await stop(m)


func test_coward_runs_and_lurker_waits() -> void:
	var m := await start()
	_alone(m)
	m.hero.global_position = Vector3(0, 0.1, 30)
	var g := _mob("bandit", Vector3(0, 0.1, 34))
	g.take_hit(45, m.hero.global_position)
	check(await _until(func() -> bool: return g.state == Foe.FLEE, 120), "a bandit nearly dead breaks and runs")
	var far := g.global_position.distance_to(m.hero.global_position)
	await frames(40)
	check(g.global_position.distance_to(m.hero.global_position) > far + 1.0, "away from you")
	g.free()
	var s := _mob("spider", Vector3(0, 0.1, 39))
	await frames(60)
	same(s.state, Foe.IDLE, "a spider nine metres off lies still")
	s.global_position = Vector3(0, 0.1, 35)
	check(await _until(func() -> bool: return s.fighting(), 60), "and springs when you are close")
	s.free()
	await stop(m)


func test_shield_and_poise() -> void:
	var m := await start()
	_alone(m)
	var k := _mob("black_guard", Vector3(0, 0.1, 40))
	k.yaw = PI # facing south
	k.take_hit(20, Vector3(0, 0, 30))
	same(k.hp, k.max_hp - 10.0, "half of a blow gets past a shield")
	k.take_hit(20, Vector3(0, 0, 50))
	same(k.hp, k.max_hp - 30.0, "all of it from behind")
	check(k.state != Foe.STAGGER, "two blows do not break its poise")
	k.take_hit(20, Vector3(0, 0, 50))
	same(k.state, Foe.STAGGER, "the third does")
	k.free()
	await stop(m)


func test_archer_and_ooze() -> void:
	var m := await start()
	_alone(m)
	m.hero.global_position = Vector3(0, 0.1, 30)
	Pool.stock("mob_oozeling", Mob.of.bind("oozeling"), 2, false)
	var a := _mob("skel_archer", Vector3(0, 0.1, 42))
	check(await _until(func() -> bool: return m.hero.hp < 100.0, 900), "an arrow finds one who stands still")
	check(a.global_position.distance_to(m.hero.global_position) > 5.0, "from afar")
	a.free()
	var o := _mob("ooze", Vector3(0, 0.1, 40))
	o.take_hit(1000, m.hero.global_position)
	same(m.systems.spawner._extra.size(), 2, "an ooze bursts into two")
	check(m.systems.spawner._extra.all(func(x: Mob) -> bool: return x.alive() and x.kind == "oozeling" and x.fighting()), "that come on")
	o.free()
	m.systems.spawner.clear()
	await stop(m)


func test_zone_holds_who_the_table_says() -> void:
	var m := await start()
	var sp: Node3D = m.systems.spawner
	var edge: Rect2 = m.world.bounds()
	for d: Dictionary in GameData.table("mobs").spawns.over:
		if edge.grow(-2.0).has_point(Vector2(d.x, d.z)):
			check(sp.stand(d.key) != null and sp.stand(d.key).kind == d.kind, d.key + " has its place")
	check(sp.stand("w1") != null and sp.stand("w1").kind == "wolf", "by the keys the realm knows")
	m.hero.global_position = Vector3(0, 0.1, 40)
	await frames(40)
	check(sp.awake() > 5, "those near have bodies (%d)" % sp.awake())
	for s: Variant in sp.stands:
		if s.mob:
			check(s.home.distance_to(m.world.ring) > 29.0, s.key + " keeps clear of the ring")
	await stop(m)


func test_a_kill_pays_and_the_dead_come_back() -> void:
	var m := await start()
	var sp: Node3D = m.systems.spawner
	m.hero.global_position = Vector3(0, 0.1, 20)
	await frames(40)
	var s: Variant = sp.stand("g1")
	var xp := int(Game.view.xp)
	s.mob.take_hit(500, m.hero.global_position)
	await frames(5)
	same(int(Game.view.xp), xp + 14, "a goblin is worth 14")
	same(int(Game.view.kill_counts.goblin), 1, "and is counted")
	var again: Dictionary = await Game.ask("loot", {"mob": "g1"})
	check(again.dup and int(Game.view.xp) == xp + 14, "once")
	check((await Game.ask("loot", {"mob": "nobody"})).has("error"), "a foe nobody knows pays nothing")
	await frames(360)
	check(s.mob == null, "the body is gone")
	m.hero.global_position = Vector3(0, 0.1, -20)
	await frames(60 * 140)
	check(s.mob == null, "and stays gone")
	await frames(60 * 12)
	check(s.mob != null and s.mob.alive() and s.mob.hp == s.mob.max_hp, "for two and a half minutes")
	await stop(m)


func test_deer_starts_runs_and_is_dressed() -> void:
	var m := await start()
	var sp: Node3D = m.systems.spawner
	sp.clear()
	m.hero.global_position = Vector3(60, 0.1, 58)
	Pool.stock("mob_deer", Mob.of.bind("deer"), 1, false)
	sp._wake(sp._stand("d4", "deer", Vector3(60, 0, 72), true, {}))
	var d: Mob = sp.stand("d4").mob
	await frames(30)
	check(d.state == Foe.IDLE, "a deer grazes")
	m.hero.face(Vector3.BACK)
	axis(JOY_AXIS_LEFT_Y, -1.0)
	await frames(5)
	press(JOY_BUTTON_LEFT_STICK, true)
	check(await _until(func() -> bool: return d.state == Foe.FLEE, 240), "and runs from one who runs at it")
	axis(JOY_AXIS_LEFT_Y, 0.0)
	press(JOY_BUTTON_LEFT_STICK, false)
	var at := d.global_position
	await frames(60)
	check(d.global_position.distance_to(at) > 3.0, "fast")
	d.take_hit(100, m.hero.global_position)
	same(count("mat_meat"), 0, "nothing until it is dressed")
	m.hero.global_position = d.global_position + Vector3(1.0, 0.1, 0)
	await frames(10)
	same(Game.prompt, "Dress the deer", "the button says what it does")
	await tap(JOY_BUTTON_X)
	await frames(100)
	check(count("mat_meat") > 0 and int(Game.view.kill_counts.deer) == 1, "meat, and it counts")
	check(d.stripped and Game.prompt != "Dress the deer", "once")
	await stop(m)


func test_the_night_wakes_its_own() -> void:
	var m := await start()
	var sp: Node3D = m.systems.spawner
	var rule: Dictionary = GameData.table("mobs").director
	var slots: Array = GameData.table("mobs").night.over
	var here := Vector2(28, 30)
	check(not NightWatch.plan(slots, here, 1, 12.0, {}, {}).wake.any(func(s: Dictionary) -> bool: return s.when == "night"), "none by day")
	var p := NightWatch.plan(slots, here, 1, 22.0, {}, {})
	check(p.wake.any(func(s: Dictionary) -> bool: return s.key == "nt_ov_warg_1"), "the warg by night")
	check(p.wake.size() <= int(rule.most), "no more than eight")
	same(NightWatch.plan(slots, here, 1, 12.0, {"nt_ov_warg_1": false, "nt_ov_bats_1": true}, {}).rest, ["nt_ov_warg_1"], "dawn sends the idle away, not the fighting")
	Game.hour = 22.0
	m.hero.global_position = Vector3(28, 0.1, 30)
	await frames(90)
	Game.hour = 22.0
	check(sp.stand("nt_ov_warg_1") != null and sp.stand("nt_ov_warg_1").mob != null, "it stands in the wood")
	Game.hour = 17.6
	await stop(m)


func test_forty_awake_are_cheap_and_make_nothing() -> void:
	var m := await start()
	_alone(m)
	m.hero.global_position = Vector3(0, 0.1, 30)
	var kinds := ["goblin", "wolf", "bandit", "skeleton", "spiderling", "deer", "skel_archer", "bat"]
	var all: Array[Mob] = []
	for i in 40:
		var a := TAU * i / 40.0
		all.append(_mob(kinds[i % 8], Vector3(sin(a) * 14, 0.1, 30 + cos(a) * 14)))
	await frames(60)
	var nodes := Performance.get_monitor(Performance.OBJECT_NODE_COUNT)
	var act := 0
	var think := 0
	for i in 300:
		m.hero.hp = 100.0
		await get_tree().physics_frame
		think += Tick.spent_us
	check(Performance.get_monitor(Performance.OBJECT_NODE_COUNT) <= nodes, "a fight makes no nodes")
	for f in all:
		f.set_physics_process(false)
	for i in 100:
		m.hero.hp = 100.0
		await get_tree().physics_frame
		var t := Time.get_ticks_usec()
		for f in all:
			f.act(1.0 / 60.0)
		act += Time.get_ticks_usec() - t
	var ms := (think / 300.0 + act / 100.0) / 1000.0
	print("  40 awake: %.2f ms a frame (%.2f thinking, %.2f moving)" % [ms, think / 300000.0, act / 100000.0])
	check(ms < 2.0, "forty awake cost under 2 ms of script a frame (%.2f)" % ms)
	for f in all:
		f.free()
	await stop(m)


func test_wolves_rouse_each_other_and_heed_the_bell() -> void:
	var m := await start()
	_alone(m)
	m.hero.global_position = Vector3(0, 0.1, 30)
	var pack: Array[Mob] = []
	for i in 3:
		pack.append(_mob("wolf", Vector3(-3 + i * 3, 0.1, 37)))
	pack[0].notice()
	check(pack.all(func(w: Mob) -> bool: return w.fighting()), "one wolf sees you and the pack is up")
	Mob.belled = true
	check(await _until(func() -> bool: return not pack.any(func(w: Mob) -> bool: return w.fighting()), 300), "they leave the bearer of the bell alone")
	pack[1].take_hit(5, m.hero.global_position)
	check(await _until(func() -> bool: return pack[1].state == Foe.CHASE, 120), "until struck")
	Mob.belled = false
	for w in pack:
		w.free()
	await stop(m)


func test_it_gives_up_and_goes_home() -> void:
	var m := await start()
	_alone(m)
	m.hero.global_position = Vector3(0, 0.1, 30)
	var g := _mob("goblin", Vector3(0, 0.1, 36))
	g.notice()
	g.take_hit(10, m.hero.global_position)
	g.home = Vector3(0, 0, 36 - float(g.def.leash) - 4)
	check(await _until(func() -> bool: return g.state == Foe.RETURN, 200), "drawn too far it turns for home")
	check(await _until(func() -> bool: return g.hp == g.max_hp, 400), "and mends on the way")
	g.free()
	await stop(m)


func test_followers_lose_heart() -> void:
	var m := await start()
	_alone(m)
	m.hero.global_position = Vector3(0, 0.1, 30)
	var led := ""
	var leader := ""
	for kind: String in GameData.table("mobs").kinds:
		var ai: Dictionary = GameData.table("mobs").kinds[kind].ai
		if ai.morale != "falter" and not ai.follows.is_empty() and led == "":
			led = kind
			leader = ai.follows[0]
	var boss := _mob(leader, Vector3(0, 0.1, 42))
	var man := _mob(led, Vector3(3, 0.1, 42))
	man.join()
	boss.take_hit(100000, m.hero.global_position)
	same(man.state, Foe.FLEE, "a %s runs when its %s falls" % [led, leader])
	boss.free()
	man.free()
	await stop(m)


func test_a_brood_is_never_more_than_four() -> void:
	var m := await start()
	_alone(m)
	m.hero.global_position = Vector3(0, 0.1, 30)
	Pool.stock("mob_spiderling", Mob.of.bind("spiderling"), 6, false)
	var b := _mob("broodmother", Vector3(0, 0.1, 40))
	var lay: Dictionary = b.attacks.filter(func(a: Dictionary) -> bool: return a.name == "spawn")[0]
	for i in 4:
		b.attack = lay
		b.on_strike()
	same(m.systems.spawner._extra.size(), 4, "four young at a time")
	b.free()
	m.systems.spawner.clear()
	await stop(m)


func test_a_wolf_takes_a_deer() -> void:
	var m := await start()
	_alone(m)
	m.hero.global_position = Vector3(0, 0.1, -20)
	var w := _mob("wolf", Vector3(60, 0.1, 60))
	var d := _mob("deer", Vector3(60, 0.1, 61))
	w.mind._hunger = 0.0
	Tick.drop(d)
	Tick.drop(w)
	for i in 60:
		w.think(0.1)
		if d.state == Foe.DEAD:
			break
		await frames(2)
	check(d.state == Foe.DEAD and d.was_taken, "hungry, a wolf brings down what it can reach (%d)" % w.mind.state)
	w.free()
	d.free()
	await stop(m)


func test_the_fallen_stay_fallen_through_a_save() -> void:
	var m := await start()
	var sp: Node3D = m.systems.spawner
	m.hero.global_position = Vector3(0, 0.1, 20)
	await frames(40)
	sp.stand("g1").mob.take_hit(500, m.hero.global_position)
	await frames(5)
	var kept: Dictionary = JSON.parse_string(JSON.stringify(sp.to_data()))
	check(float(kept.due.g1) > 140.0, "the wait is kept")
	sp.settle()
	sp._due.clear()
	sp.from_data(kept)
	await frames(60)
	check(sp.stand("g1").mob == null, "and it is not back early")
	var realm := LocalRealm.from_data(JSON.parse_string(JSON.stringify(Game.realm.to_data())))
	check(FoeRules.loot(realm, "g1").dup, "nor pays twice")
	await stop(m)
