extends Suite
## Cookie's fight as the browser game has it: every move is shown before it lands and lands where it was shown, the
## phases come in order, the toys and the music box do their part, and a fight left is a fight started over.


## The boss, awake, with the hero somewhere near and nobody else about.
func face_him(m: Main, at: Vector3) -> BossFoe:
	var b := m.boss as BossFoe
	for f: SliceFoe in get_tree().get_nodes_in_group("foes"):
		if f != b:
			f.set_physics_process(false)
	m.set_down(b.global_position + at, m.player.yaw)
	m.player.face(-at)
	await frames(3)
	if m.player.progress.level() < 3: # one below that is let off lightly
		while m.player.progress.level() < 3:
			JourneyAid.learn(100)
		await frames(60) # a new level may make whole again, a moment later
	b._cool = 99.0 # it does nothing of its own accord
	b._call_in = 99.0
	return b


func do(b: BossFoe, move: String) -> void:
	b.rotation.y = atan2(-b._look.x, -b._look.z)
	b._show_move(move)


## Steps until the boss is in that state, and how many it took.
func until(b: BossFoe, state: int, most := 400) -> int:
	for i in most:
		if b.state == state:
			return i
		await frames(1)
	check(false, "never came to state %d (%s)" % [state, b.move])
	return most


func test_it_is_his_own_fight() -> void:
	var m := await start()
	var b := m.boss as BossFoe
	check(b != null and b.kind == "cookie", "Cookie has a fight of his own")
	same([b.moves.peck.tell, b.moves.peck.r, b.moves.beam.r], [0.95, 3.6, 22.0], "with the browser game's numbers")
	same(b.max_hp, 380.0, "and health")
	await stop(m)


func test_every_blow_is_shown_and_can_be_left() -> void:
	var m := await start()
	var p: VillageHero = m.player
	# move, where the hero stands, where they step to in time, the damage where they stood
	for row: Array in [["peck", Vector3(0, 0, 3), Vector3(0, 0, 6), 17], ["slide", Vector3(0, 0, 7), Vector3(4, 0, 7), 19],
			["spin", Vector3(0, 0, 3), Vector3(0, 0, 6), 12], ["beam", Vector3(0, 0, 9), Vector3(4, 0, 9), 22], ["slam", Vector3(0, 0, 7), Vector3(6, 0, 9), 26]]:
		for leaves: bool in [false, true]:
			var b := await face_him(m, row[1])
			b.global_position = b._post
			b._look = Vector3(0, 0, 1)
			b.state = SliceFoe.CHASE
			m.set_down(b._post + row[1] + Vector3(0, 0.05, 0), m.player.yaw)
			p.hp = 100.0
			do(b, row[0])
			await frames(2)
			check(b._sign != null and b._sign.visible, "%s is drawn on the ground" % row[0])
			same(p.hp, 100.0, "and hurts nobody yet")
			var m_: Dictionary = b.moves[row[0]]
			await frames(int(float(m_.tell) * 60.0 * minf(float(m_.lock), 0.8)))
			if leaves:
				m.set_down(b._post + row[2] + Vector3(0, 0.05, 0), m.player.yaw)
			await until(b, SliceFoe.STRIKE)
			await frames(1)
			var first := 100.0
			for i in 130:
				if first == 100.0:
					first = p.hp
				if b.state != SliceFoe.STRIKE:
					break
				await frames(1)
			if leaves:
				same(p.hp, 100.0, "%s: whoever left is not touched" % row[0])
			else:
				same(roundi(100.0 - first), row[3], "%s: whoever stayed is struck" % row[0])
			if row[0] in ["spin", "slam"]:
				check(b.dizzy, "%s leaves him dizzy" % row[0])
				var had := b.hp
				b.take_hit(10, p.global_position)
				same(had - b.hp, 13.0, "and a blow is worth more")
			b.dizzy = false
			b.hp = b.max_hp
	await stop(m)


func test_a_beginner_alone_is_let_off_lightly() -> void:
	var m := await start()
	var b := m.boss as BossFoe
	same([m.player.progress.level() < 3, b._might()], [true, 0.7], "alone and new")
	b.company = [m.player, m.player]
	same(b._might(), 1.0, "not with a friend beside them")
	b.company = []
	await face_him(m, Vector3(0, 0, 3))
	same(b._might(), 1.0, "nor from the third level on")
	await stop(m)


func test_a_parry_opens_him_only_to_the_beak() -> void:
	var m := await start()
	var b := await face_him(m, Vector3(0, 0, 3))
	do(b, "peck")
	await until(b, SliceFoe.STRIKE)
	b.parried()
	check(b.dizzy and b._rest > 1.8, "the beak can be turned back on him")
	b.dizzy = false
	do(b, "slide")
	await until(b, SliceFoe.STRIKE)
	b.parried()
	check(not b.dizzy, "a slide cannot")
	await stop(m)


func test_a_heavy_blow_from_behind_stops_him() -> void:
	var m := await start()
	var b := await face_him(m, Vector3(0, 0, 5))
	do(b, "spin")
	var him := OldFoe.on(b)
	var back := b.global_position + b.global_basis.z * 2.0
	var had := b.hp
	same(him.take(Blow.of(20, back, "me")), 20, "a light one does not")
	same(b.move, "spin", "he goes on")
	same(him.take(Blow.of(20, back, "me", true)), 26, "a heavy one is worth more")
	same([b.move, b.state, had - b.hp], ["", SliceFoe.RECOVER, 46.0], "and breaks off what he was at")
	check(await until(b, SliceFoe.CHASE) in range(55, 75), "for a second")
	same(him.take(Blow.of(20, b.global_position - b.global_basis.z * 2.0, "me", false, true)), 30, "and he is weak to fire")
	him.free()
	await stop(m)


func test_the_three_phases() -> void:
	var m := await start()
	var p: VillageHero = m.player
	var b := await face_him(m, Vector3(0, 0, 5))
	b.take_hit(int(b.max_hp * 0.4), p.global_position)
	await frames(2)
	same([b.phase, b.state], [2, SliceFoe.RECOVER], "the coat opens")
	var had := b.hp
	b.take_hit(50, p.global_position)
	same(b.hp, had, "and nothing hurts him while it does")
	await frames(110)
	b._cool = 99.0
	b.take_hit(int(b.max_hp * 0.3), p.global_position)
	await frames(2)
	same(b.phase, 3, "the music box")
	b._cool = 0.0
	for i in 400:
		if b._on_box:
			break
		await frames(1)
	near(b.global_position.y - b._post.y, b.BOX_TOP, 0.1, "he stands on it")
	had = b.hp
	b.take_hit(10, p.global_position)
	same(had - b.hp, 5.0, "where a blade hardly reaches")
	# a toy falls where the hero stands
	b._cool = 99.0
	p.hp = 100.0
	for i in 400:
		if not b._drops.is_empty():
			break
		await frames(1)
	check(not b._drops.is_empty() and p.global_position.distance_to(b._drops[0].at) < 1.0, "a toy will fall where the hero stands")
	same(p.hp, 100.0, "which is shown first")
	await frames(75)
	same(p.hp, 85.0, "and hurts whoever stays")
	b._drop_in = 99.0
	# down he comes, and up again
	do(b, "slam")
	await until(b, SliceFoe.STRIKE)
	for i in 200:
		if b.dizzy:
			break
		await frames(1)
	check(b.dizzy and not b._on_box and b.global_position.y - b._post.y < 0.3, "he comes down and is dizzy")
	b._cool = 0.0
	for i in 600:
		if b._on_box:
			break
		b._cool = minf(b._cool, 0.0)
		await frames(1)
	check(b._on_box, "and climbs up again")
	await stop(m)


func test_the_toys() -> void:
	var m := await start()
	var b := await face_him(m, Vector3(0, 0, 8))
	var before := get_tree().get_nodes_in_group("foes").size()
	do(b, "call")
	for i in 200:
		if not b.friends_here.is_empty():
			break
		await frames(1)
	same(b.friends_here.size(), 1, "one toy for one hero")
	var had: int = m.player.progress.xp
	b.friends_here[0].take_hit(99, m.player.global_position)
	same(m.player.progress.xp, had, "who pays nothing")
	b._called()
	check(b.friends_here[0].kind in ["soldier", "mouse"], "a tin soldier or a mouse")
	same(get_tree().get_nodes_in_group("foes").size(), before + 1, "who can be fought")
	check(m.coop.foes.values().has(b.friends_here[0]), "and whom a friend's console is told of")
	b.take_hit(999999, m.player.global_position)
	await frames(2)
	# Bram stands up in his grove at once
	var left := get_tree().get_nodes_in_group("foes").filter(func(f: SliceFoe) -> bool: return f.boss_id != "bram")
	same(left.size(), before - 1, "they fall with him")
	check(m.player.progress.flags.has("cookie"), "and he is down")
	await stop(m)


func test_a_fight_left_is_started_over() -> void:
	var m := await start()
	var p: VillageHero = m.player
	var b := await face_him(m, Vector3(0, 0, 6))
	do(b, "call")
	await until(b, SliceFoe.STRIKE)
	await frames(3)
	b.take_hit(int(b.max_hp * 0.5), p.global_position)
	await frames(120)
	same(b.phase, 2, "half way through")
	m.set_down(m.world.spawn, m.player.yaw)
	for i in 900:
		if b.hp == b.max_hp:
			break
		b._cool = 99.0
		await frames(1)
	same([b.hp, b.phase, b.state, b.friends_here.size()], [b.max_hp, 1, SliceFoe.IDLE, 0], "all of it from the start")
	check(b.global_position.distance_to(b._post) < 1.2, "where he lives")
	await stop(m)


## What the host reports is what a guest's console shows: the move, the phase, where a leap ends.
func test_a_guest_sees_the_same_fight() -> void:
	var m := await start()
	var b := await face_him(m, Vector3(0, 0, 7))
	var twin := SliceFoe.make("cookie", b.global_position, m.player, "cookie") as BossFoe
	twin.puppet = true
	m.add_child(twin)
	for move: String in b.moves:
		b.state = SliceFoe.CHASE
		b.dizzy = false
		do(b, move)
		await frames(10)
		twin.hear(b.report())
		same([twin.state, twin.move, twin.phase], [SliceFoe.TELL, move, 1], "sees %s coming" % move)
		if move == "slam":
			near(twin._spot.distance_to(b._spot), 0.0, 0.6, "and where he will land")
	b.phase = 2
	b.open_up(2.0)
	twin.hear(b.report())
	same([twin.state, twin.phase, twin.dizzy], [SliceFoe.RECOVER, 2, true], "and that he is dizzy")
	var hp: float = m.player.hp
	twin.warn(m.player.global_position, 1.7, 0.3)
	await frames(40)
	same(m.player.hp, hp, "a toy that falls there is the host's to count")
	await stop(m)
