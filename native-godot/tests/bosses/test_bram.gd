extends Suite
## Bram, the second boss: he waits in his grove once Cookie has fallen, shows every blow before it lands, changes at half and at
## a fifth of his health, begins again when he is left, and pays once. A friend's console is told enough to draw him.

func _to_bram() -> Main:
	var m := await start()
	Game.at_once("felled", {"boss": "cookie"})
	m._call_foes()
	Foes.clear() # the wolves by his grove would bite into what the checks count
	await frames(60) # a new level may make whole again, a moment later
	return m


## The hero in the grove, so many metres from him toward the village, and he at rest there with nothing in hand.
func _face_him(m: Main, far: float) -> Bram:
	var b := m.boss as Bram
	_stand(m, b, far)
	await frames(3)
	b._go(Bram.STALK, 1.0)
	b._cool = 99.0
	_whole(m)
	return b


## As well as at the beginning of a journey, and not mending while we look: a hundred is what the checks count from.
func _whole(m: Main) -> void:
	m.player.combat = 99.0
	m.player.hp = 100.0


func _stand(m: Main, b: Bram, far: float) -> void:
	var p: VillageHero = m.player
	m.set_down(b.global_position + GameData.from_web(1, 0) * far + Vector3(0, 0.1, 0), m.player.yaw)


func _until(b: Bram, moment: int, most := 600) -> bool:
	for i in most:
		if b.now == moment:
			return true
		await get_tree().physics_frame
	return false


func test_he_is_the_next_after_cookie() -> void:
	var m := await start()
	check(m.boss.boss_id == "cookie", "Cookie first")
	m.boss.fall()
	await frames(3)
	check(m.boss is Bram and m.boss.boss_id == "bram", "then Bram")
	same([m.boss.max_hp, m.boss.state], [600.0, SliceFoe.IDLE], "whole, and asleep")
	var web := GameData.table("bosses").bram as Dictionary
	check(m.world.glade.distance_to(GameData.from_web(web.x, web.z) + Vector3(0, m.world.glade.y, 0)) < 0.01, "in his own grove")
	m.player.progress.live("knocks")
	same(m._road().title, "Find the Warden of the Giant Forest", "the card says where to")
	for a in 8: # the web game's own ground there: gentle enough for him and his marks
		var at := m.world.glade + Vector3.FORWARD.rotated(Vector3.UP, a * PI / 4) * 9.0
		near(m.world.wilds.shape.height(at.x, at.z), m.world.glade.y, 0.5, "gentle")
	await stop(m)


func test_he_wakes_for_who_comes_in() -> void:
	var m := await _to_bram()
	var b := m.boss as Bram
	_stand(m, b, 14.0)
	await frames(20)
	same(b.now, Bram.DORMANT, "not yet")
	b.take_hit(50, m.player.global_position)
	same(b.hp, 600.0, "nobody hurts him while he sleeps")
	_stand(m, b, 7.0)
	await frames(3)
	same(b.now, Bram.INTRO, "he gets up")
	check(m.hud._line.text.contains("Now the old wood cuts back"), "and says so: " + m.hud._line.text)
	b.take_hit(50, m.player.global_position)
	same(b.hp, 600.0, "and is not struck before he has")
	check(await _until(b, Bram.STALK, 200), "then he fights")
	b.take_hit(50, m.player.global_position)
	same(b.hp, 550.0, "and can be struck")
	await stop(m)


func test_every_blow_is_shown_first() -> void:
	var m := await _to_bram()
	var p: VillageHero = m.player
	# what it is, how far off we stand, how long it is shown, what it costs unguarded (the web's numbers by 1.15)
	for row: Array in [[Bram.WIND, 2.0, 0.8, 18], [Bram.CHARGE_TELL, 6.0, 0.9, 25], [Bram.LEAP_TELL, 5.0, 0.8 + 0.45, 32]]:
		m.boss.global_position = m.world.glade + GameData.from_web(-3, 7)
		var b: Bram = await _face_him(m, row[1])
		# open ground behind the columns: a charge ends against whatever is solid
		m.set_down(b.global_position + GameData.from_web(1, 0) * float(row[1]) + Vector3(0, 0.1, 0), m.player.yaw)
		b._look = (p.global_position - b.global_position).normalized()
		b._aim_at = p.global_position
		b._go(row[0], b._long(row[0]))
		await frames(2)
		check(b._lane != null and b._lane.visible, "it lies on the ground")
		same(b.state, SliceFoe.TELL, "and is called a warning")
		var shown := 0
		while p.hp == 100.0 and shown < 200:
			shown += 1
			await get_tree().physics_frame
		check(shown / 60.0 > float(row[2]) - 0.1 and shown / 60.0 < float(row[2]) + 0.45, "move %d came after %.2f s" % [row[0], shown / 60.0])
		near(100.0 - p.hp, CombatRules.strike(row[3], false, 1.0, false, false, 0.0), 1.0, "move %d" % row[0])
		await frames(20)
		check((b._lane != null) == (b.now in [Bram.WIND, Bram.CHARGE_TELL, Bram.LEAP_TELL, Bram.LEAP]), "and the mark goes with it")
	# who walks out of the way is not struck
	var c: Bram = await _face_him(m, 5.0)
	c._aim_at = p.global_position
	c._go(Bram.LEAP_TELL, 0.8)
	while c._clock < 0.5:
		await get_tree().physics_frame
	c.set_physics_process(true)
	p.global_position += GameData.from_web(0, -1) * 5.0
	check(await _until(c, Bram.SLAM, 90), "he lands")
	await frames(3)
	same(p.hp, 100.0, "where nobody is any more")
	await stop(m)


func test_nobody_is_safe_behind_the_altar() -> void:
	var m := await _to_bram()
	var b := m.boss as Bram
	for roll in 4:
		b.dice.seed = roll
		_whole(m)
		m.set_down(m.world.glade + Vector3(0, 0.3, 5), m.player.yaw)
		var waited := 0
		while m.player.hp == 100.0 and waited < 60 * 14:
			waited += 1
			await get_tree().physics_frame
		check(m.player.hp < 100.0, "he comes round it (%.1f s)" % (waited / 60.0))
		b._reset()
	await stop(m)


func test_runs_grow_with_his_anger() -> void:
	var m := await _to_bram()
	for row: Array in [[1, 2], [2, 3], [3, 4]]:
		var b: Bram = await _face_him(m, 2.0)
		m.player.hp = 100.0
		b.phase = row[0]
		b.hp = b.max_hp * [1.0, 0.45, 0.15][row[0] - 1]
		b._pressed = -99.0
		b._cool = 0.0
		b.dice.seed = 1
		var swings := 0
		var last := b.now
		for i in 60 * 8:
			m.player.hp = 100.0
			_stand(m, b, 2.0) if b.now == Bram.WIND else null
			await get_tree().physics_frame
			if b.now != last and b.now == Bram.SWING:
				swings += 1
			if last == Bram.SWING and b.now in [Bram.REST, Bram.CHARGE_TELL]:
				break
			last = b.now
		same(swings, row[1], "blows in a run in phase %d" % row[0])
	await stop(m)


func test_half_and_a_fifth() -> void:
	var m := await _to_bram()
	var p: VillageHero = m.player
	var b: Bram = await _face_him(m, 3.0)
	b.take_hit(310, p.global_position)
	await frames(2)
	same([b.now, b.phase], [Bram.ENRAGE, 2], "at half the forest rages")
	var goblins := b._called.duplicate()
	same(goblins.size(), 1, "one goblin comes for one hero")
	var xp: int = p.progress.xp
	var kills := p.progress.kills.duplicate() if "kills" in p.progress else {}
	goblins[0].take_hit(999, p.global_position)
	same(p.progress.xp, xp, "nobody is paid for it")
	if "kills" in p.progress:
		same(p.progress.kills, kills, "nor does it count for a quest")
	# the roots answer under whoever stands there
	b._go(Bram.STALK, 1.0)
	b._cool = 99.0
	b._pressed = 9.99
	p.hp = 100.0
	await frames(3)
	same(b._roots.size(), 1, "the roots answer")
	check(m.hud._line.text == "The roots answer.", "in words too: " + m.hud._line.text)
	b._cool = 99.0
	await frames(60)
	same(p.hp, 100.0, "not at once")
	b._cool = 99.0
	await frames(40)
	near(100.0 - p.hp, CombatRules.strike(16, false, 1.0, false, false, 0.0), 1.0, "after a second and a half")
	b._go(Bram.STALK, 1.0)
	b.take_hit(200, p.global_position)
	await frames(2)
	same([b.now, b.phase], [Bram.ENRAGE, 3], "at a fifth the heartwood splits")
	await stop(m)


func test_left_alone_he_begins_again() -> void:
	var m := await _to_bram()
	var b: Bram = await _face_him(m, 3.0)
	b.take_hit(310, m.player.global_position)
	await frames(3)
	check(b.phase == 2 and b._called.size() == 1, "hurt")
	m.set_down(m.player.home, m.player.yaw)
	await frames(3)
	same([b.now, b.hp, b.phase, b._called.size()], [Bram.DORMANT, 600.0, 1, 0], "whole again, asleep, alone")
	near(b.global_position.distance_to(b.centre), 2.5, 0.05, "in his place")
	await stop(m)


func test_a_parry_opens_him() -> void:
	var m := await _to_bram()
	var b: Bram = await _face_him(m, 2.0)
	m.player.face(b.global_position - m.player.global_position)
	b._look = (m.player.global_position - b.global_position).normalized()
	b._go(Bram.WIND, 0.8)
	await frames(44)
	axis(JOY_AXIS_TRIGGER_LEFT, 1.0)
	check(await _until(b, Bram.STAGGER, 30), "he reels")
	axis(JOY_AXIS_TRIGGER_LEFT, 0.0)
	same(m.player.hp, 100.0, "and nobody is hurt")
	await stop(m)


## A blow as the hero's own, heavy or of fire, from his face or from behind: what the hero is told it took.
func _strikes(b: Bram, heavy: bool, fire := false, behind := false) -> int:
	var him := OldFoe.on(b)
	var took := him.take(Blow.of(20, b.global_position + -b.global_basis.z * (-2.0 if behind else 2.0), "me", heavy, fire))
	him.free()
	return took


func test_a_heavy_blow_from_behind_staggers_him() -> void:
	var m := await _to_bram()
	var b: Bram = await _face_him(m, 5.0)
	same([_strikes(b, false), _strikes(b, false, false, true), _strikes(b, true), _strikes(b, true, true)], [20, 20, 20, 30], "steel, and an ember for half as much again")
	same([b.hp, b.now], [510.0, Bram.STALK], "none of which moves him")
	same([_strikes(b, true, false, true), b.hp, b.now], [26, 484.0, Bram.HURT], "a heavy blow into his back does")
	b._go(Bram.CHARGE, 1.0)
	_strikes(b, true, false, true)
	same(b.now, Bram.CHARGE, "not out of a charge")
	b._go(Bram.LEAP_TELL, 1.0)
	same([_strikes(b, true, false, true), b.now], [20, Bram.LEAP_TELL], "nor on his way into the air")
	b._go(Bram.STALK, 1.0)
	_strikes(b, true, false, true)
	check(await _until(b, Bram.STALK, 60), "and he is himself again soon")
	await stop(m)


func test_heavy_blows_wear_his_footing_down() -> void:
	var m := await _to_bram()
	var b: Bram = await _face_him(m, 5.0)
	var web: Dictionary = GameData.table("boss_moves").poise.bram
	var blows := 0
	while b.now != Bram.STAGGER and blows < 20:
		_strikes(b, true)
		blows += 1
	same(blows, ceili(float(web.max) / float(web.heavy)), "as many as in the web game")
	same(_strikes(b, false), 26, "then he stands open")
	b._go(Bram.STALK, 1.0)
	b._cool = 99.0
	for i in 12:
		b.hp = 600.0
		_strikes(b, true)
	same(b.now, Bram.STALK, "and it does not give again at once")
	b._braced = 0.0
	b._footing = 50.0
	b._unstruck = 0.0
	await frames(170)
	near(b._footing, 50.0, 0.01, "a moment's rest gives nothing back")
	await frames(70)
	check(b._footing > 55.0, "a longer one does: %.1f" % b._footing)
	await stop(m)


func test_he_pays_once_and_it_is_kept() -> void:
	Main.saving = true
	var m := await _to_bram()
	Game.keeps = true
	var p: VillageHero = m.player
	var b: Bram = await _face_him(m, 3.0)
	var xp: int = p.progress.xp
	b.take_hit(9999, p.global_position)
	await frames(3)
	same([p.bag.count_of("wpn_bram_maul"), p.bag.count_of("mat_bram_heartwood")], [1, 1], "his maul and his heartwood")
	same(p.progress.xp - xp, 700, "700 experience")
	check(p.progress.flags.has("bram"), "it is known")
	same(p.progress.next_boss(), "shift_below", "and what comes after him")
	check(not b.is_in_group("foes") and is_instance_valid(b), "he kneels there")
	b.fall()
	same(p.bag.count_of("wpn_bram_maul"), 1, "once")
	same(m.save(), OK, "kept")
	await stop(m)
	var n := await start()
	Main.saving = false
	n.boss = null
	n._call_foes()
	await frames(2)
	check(n.player.progress.flags.has("bram") and n.player.bag.count_of("wpn_bram_maul") == 1, "after a save as well")
	check(get_tree().get_nodes_in_group("foes").all(func(f: SliceFoe) -> bool: return not f is Bram), "and he does not come back")
	await stop(n)


func test_a_friend_sees_him() -> void:
	var m := await _to_bram()
	var b: Bram = await _face_him(m, 5.0)
	var paper := m.coop._paper(b)
	check(Coop._is_paper(paper), "what is said of him can be sent")
	var there := SliceFoe.make("bram", m.world.glade, m.player, "bram") as Bram
	there.puppet = true
	add_child(there)
	b.phase = 2
	b._aim_at = b._inside(m.player.global_position, 1.6)
	for moment: int in [Bram.WIND, Bram.CHARGE_TELL, Bram.LEAP_TELL, Bram.LEAP, Bram.STAGGER]:
		b._go(moment, b._long(moment))
		there.hear(b.report())
		same([there.now, there.phase, there.state], [moment, 2, b.state], "the moment")
		check(there._aim_at.distance_to(b._aim_at * Vector3(1, 0, 1) + Vector3(0, there.centre.y, 0)) < 0.25, "where he will land")
	b._go(Bram.LEAP_TELL, 0.8)
	there.hear(b.report())
	await frames(2)
	check(there._lane != null and there._lane.visible, "and the mark lies there too")
	there.roots(m.player.global_position)
	m.player.hp = m.player.progress.max_hp()
	b._cool = 99.0
	b._go(Bram.STALK, 1.0)
	b._cool = 99.0
	b._pressed = -99.0
	await frames(100)
	same(m.player.hp, m.player.progress.max_hp(), "but only the host's roots hurt")
	there.queue_free()
	await stop(m)


## Played through the controller to the end: guard when he winds up, step off the marks, strike when he is open.
func test_he_can_be_beaten() -> void:
	var m := await _to_bram()
	var p: VillageHero = m.player
	JourneyAid.give("wpn_cookie_blade")
	check(JourneyAid.wear("wpn_cookie_blade"), "Cookie's blade in hand")
	var b := m.boss as Bram
	_stand(m, b, 7.0)
	p.face(b.global_position - p.global_position)
	p.toggle_lock()
	var took := 0.0
	var had := p.hp
	var seen := {}
	for i in 60 * 240:
		if not b.alive():
			break
		took += maxf(0.0, had - p.hp)
		p.hp = maxf(p.hp, 60.0) # this measures the fight, not the bandages
		had = p.hp
		seen[b.now] = true
		var far := p.global_position.distance_to(b.global_position)
		if p.lock_on == null and i % 30 == 0:
			p.face(b.global_position - p.global_position)
			p.toggle_lock()
		var winding := b.state in [SliceFoe.TELL, SliceFoe.STRIKE]
		axis(JOY_AXIS_TRIGGER_LEFT, 1.0 if winding else 0.0)
		# pressed anew all the time, as a person does: a press while one is reeling counts for nothing, here as in the web game
		axis(JOY_AXIS_TRIGGER_RIGHT, 1.0 if far < 2.4 and not winding and i % 45 < 36 else 0.0)
		axis(JOY_AXIS_LEFT_Y, 0.0 if far < 2.2 else -1.0)
		await get_tree().physics_frame
	for a: JoyAxis in [JOY_AXIS_TRIGGER_LEFT, JOY_AXIS_TRIGGER_RIGHT, JOY_AXIS_LEFT_Y]:
		axis(a, 0.0)
	check(p.progress.flags.has("bram"), "he falls (%d taken, %d left)" % [took, b.hp if is_instance_valid(b) else 0])
	for moment: int in [Bram.INTRO, Bram.STALK, Bram.WIND, Bram.SWING, Bram.REST, Bram.ENRAGE]:
		check(seen.has(moment), "moment %d was seen" % moment)
	print("  Bram took %d from a hero with Cookie's blade" % took)
	await stop(m)


func test_the_maul_is_in_his_hand() -> void:
	var m := await _to_bram()
	var b := m.boss.find_children("*", "BramBody", true, false)[0] as BramBody
	var maul := b._maul.get_child(0) as MeshInstance3D
	for hold: Array in [BramBody.CARRY, BramBody.BRACE, BramBody.REEL, BramBody.KNEEL] + BramBody.LIFT + BramBody.LAND:
		for i in 60:
			b.live(1.0 / 60.0, 0.0, hold, 20.0)
		var hand := b._bones.global_transform * b._bones.get_bone_global_pose(b._id["handslot.r"]).origin
		var on := maul.global_transform.affine_inverse() * hand # the handle is the model's lowest third
		check(on.y > 0.02 and on.y < 0.3 and Vector2(on.x, on.z).length() < 0.06, "his fist is round the handle: %s" % on)
	await stop(m)
