extends Suite
## The land's foes in the running village: the web's own rows, in bodies, hunting, falling, paying and standing again.


func _open() -> Main:
	Main.saving = false
	return await start()


func test_the_webs_own_stand_in_their_places() -> void:
	var m := await _open()
	var want := {}
	for s: Dictionary in GameData.rows("mob_spawns"):
		var at := Zones.here(Vector2(s.x, s.z))
		if s.zone == "over" and WildsShape.BOUNDS.has_point(Vector2(at.x, at.z)):
			want[s.key] = [s.kind, at]
	same(want.size(), 25, "the web has 25 in this land by day")
	for key: String in want:
		var f := Foes.by_key(key)
		if want[key][0] in ["deer", "rabbit"] or key == Main.BY_THE_RING:
			check(f == null, "%s %s does not come yet" % [want[key][0], key])
			continue
		check(f != null and f.kind == want[key][0] and f.home.distance_to(Vector2(want[key][1].x, want[key][1].z)) < 0.01, "%s in its place" % key)
		if f:
			check(f.body is FoeFigure, "%s has a body" % key)
			near(f.global_position.y, m.world.height_at(f.global_position.x, f.global_position.z), 0.7, "%s has its feet on the ground" % key)
	await stop(m)


func test_a_wolf_hunts_bites_falls_and_pays() -> void:
	var m := await _open()
	var p: VillageHero = m.player
	var wolf := Foes.by_key("w2")
	var told := []
	p.hurt_shown.connect(func(n: int, how: String) -> void: told.append([n, how]))
	m.set_down(wolf.global_position + Vector3(0, 0.1, -6), 0.0) # away from Fernhollow's mouth, which is on the other side
	var seen := {}
	for i in 900:
		await frames(1)
		seen[wolf.state] = true
		if p.hp < p.max_hp - 5.0:
			break
	check(seen.has(Foe.CHASE) and seen.has(Foe.TELL) and seen.has(Foe.ACTIVE), "it comes, shows its blow and strikes: %s" % [seen.keys()])
	check(told.any(func(t: Array) -> bool: return t[0] > 0 and t[1] == "hit"), "and the screen is told: %s" % [told])
	p.hp = p.max_hp
	var xp: int = p.progress.xp
	Foes.engage(wolf)
	wolf.take(Blow.of(999, p.global_position, p.id))
	check(not wolf.alive, "it falls")
	same([p.progress.xp, int(p.progress.kills.get("wolf", 0))], [xp + 12, 1], "for twelve experience, and is counted")
	check(p.bag.count_of("mat_bone") == 1, "with its bone")
	wolf._again = 0.0
	await frames(30)
	check(not wolf.alive, "it does not stand up before our eyes")
	m.set_down(m.world.spawn, 0.0)
	await frames(60)
	check(wolf.alive and wolf.hp == wolf.max_hp, "but behind our back it does")
	await stop(m)


func test_the_wolf_by_the_ring_waits_for_cookie() -> void:
	var m := await _open()
	check(Foes.by_key("w1") == null, "no wolf beside the ring")
	m.boss.take_hit(100000, Vector3.ZERO)
	await frames(3)
	check(Foes.by_key("w1") != null, "it is there once he has fallen")
	await stop(m)


## Every blow of every foe that stands here must be seen coming, in its own body.
func test_every_body_moves() -> void:
	var m := await _open()
	Foes.held = true
	var done := {}
	for f: Foe in Foes.all:
		if done.has(f.kind):
			continue
		done[f.kind] = true
		var body := f.body as FoeFigure
		for a: Dictionary in f.attacks:
			f.atk = a
			for state: int in [Foe.TELL, Foe.ACTIVE]:
				f.state = state
				f.t = float(a["tell" if state == Foe.TELL else "active"]) * 0.5
				body.follow(f, 0.1)
				check(body._now != "" or body._lean != 0.0, "%s shows its %s" % [f.kind, a.name])
		f.state = Foe.IDLE
		for speed: float in [0.0, float(f.def.speed), float(f.def.run)]:
			f.speed = speed
			body.follow(f, 0.1)
			check(body._now != "", "%s goes at %.1f" % [f.kind, speed])
	Foes.held = false
	same(done.size(), 7, "five kinds by day, and the caves' spiders and bats")
	await stop(m)


## What the host tells of a foe is what a guest draws.
func test_a_foe_told_to_another_console() -> void:
	var m := await _open()
	var one := Foes.by_key("w2")
	var other := Foes.add("copy", "wolf", one.flat() + Vector2(3, 0))
	other.puppet = true
	one.atk = one.attacks[1]
	one.state = Foe.TELL
	one.t = 0.3
	one.hp = 20
	one.aim = Vector2(4, 5)
	other.hear(one.report())
	same([other.state, other.atk.name, other.hp, other.aim], [Foe.TELL, "bite", 20.0, Vector2(4, 5)], "state, blow, health and aim")
	var asked := []
	other.asked.connect(func(_f: Foe, b: Blow) -> void: asked.append(b.damage))
	same([other.take(Blow.of(7, Vector3.ZERO)), other.hp, asked], [7, 20.0, [7]], "a blow on it is asked of the host, and takes nothing here")
	await stop(m)
