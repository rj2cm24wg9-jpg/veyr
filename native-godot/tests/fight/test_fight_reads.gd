extends Suite
## The fight in Hearthfen by controller: the star closes, the shield is raised, the foe stands open, the answer hits harder, the pay is told.


func _meet(m: Main, kind := "goblin") -> SliceFoe:
	for f: SliceFoe in get_tree().get_nodes_in_group("foes"):
		f.remove_from_group("foes")
		f.queue_free()
	var him: Node3D = m.player
	var ahead: Vector3 = him.forward()
	return m._spawn(kind, him.global_position + ahead * 1.3)


## What the hero says when a blow is met: `Player` and the web game's hero have different names for it.
func _met(m: Main) -> Signal:
	var him: Node3D = m.player
	return Signal(him, &"hurt_shown" if him.has_signal(&"hurt_shown") else &"hurt")


func _reads(m: Main) -> FightReads:
	return m.systems.fight_reads


## Raises LT when the star is whole. True if it was a parry.
func _parry(m: Main, f: SliceFoe) -> bool:
	var met: Array[String] = []
	var hear := func(_n: int, how: String) -> void: met.append(how)
	_met(m).connect(hear)
	for i in 400:
		await get_tree().physics_frame
		m.player.face(f.global_position - m.player.global_position)
		var s := _reads(m).stars()
		if s and s[0].closed >= 1.0:
			break
	axis(JOY_AXIS_TRIGGER_LEFT, 1.0)
	for i in 40:
		if met:
			break
		await get_tree().physics_frame
	axis(JOY_AXIS_TRIGGER_LEFT, 0.0)
	_met(m).disconnect(hear)
	return met == (["parry"] as Array[String])


func test_the_star_is_whole_when_a_raised_shield_parries() -> void:
	var tell: float = float(GameData.table("guard").parry_cue.LEAD)
	near(FightReads.closing(0.22), 1.0, 0.0, "whole at the parry window")
	near(FightReads.closing(0.22 + tell / 2.0), 0.5, 0.001, "half way in")
	near(FightReads.closing(0.22 + tell), 0.0, 0.001, "and not there before it sets out")
	near(CombatRules.riposte("sword"), 2.0, 0.0, "a sword answers twice as hard")
	near(CombatRules.riposte("dagger"), 1.6, 0.0, "anything else 1.6 times")


func test_parry_answer_and_pay() -> void:
	var m := await start()
	var f := _meet(m)
	check(await _parry(m, f), "raised as the star is whole, the shield parries")
	await frames(2)
	same(_reads(m).line().get("title"), "Strike now", "the plaque says so")
	var where := _reads(m).signs.plaque()
	check(where.has_area() and get_viewport().get_visible_rect().encloses(where), "and is on the screen: %s" % where)
	check(not where.intersects(m.hud._slots.get_global_rect()), "clear of the hotbar")
	f.max_hp = 200.0 # to outlast the blows that are counted
	f.hp = 200.0
	var had := f.hp
	var him: Node3D = m.player
	var known := him is Player # the web game's hero rolls dice for a blow, and tests/fight/fight.gd is about those
	var plain := CombatRules.strike(him._weapon().damage, false, him.progress.power()) if known else 0
	axis(JOY_AXIS_TRIGGER_RIGHT, 1.0)
	await frames(8)
	axis(JOY_AXIS_TRIGGER_RIGHT, 0.0)
	await frames(12)
	check(f.hp < had, "the answer lands")
	if known:
		near(had - f.hp, plain * 1.6, 1.0, "1.6 times as hard")
	same(_reads(m).line().get("title"), "Riposte ×1.6", "and is named")
	if known:
		had = f.hp
		await frames(30)
		him.strike()
		same(had - f.hp, float(plain), "the blow after it is a plain one")
	f.take_hit(999, m.player.global_position)
	var said: Array[String] = []
	for i in 400:
		await get_tree().physics_frame
		var t: String = str(_reads(m).line().get("title", "")) + str(_reads(m).line().get("note", ""))
		if t and not t in said:
			said.append(t)
	check(said.has("Spoils+%d XP" % int(GameData.foes.goblin.xp)), "the pay is told: %s" % [said])
	same(_reads(m).line(), {}, "and gone again")
	await stop(m)


func test_a_failed_guard_says_why() -> void:
	var m := await start()
	var f := _meet(m)
	for i in 400:
		await get_tree().physics_frame
		m.player.face(f.global_position - m.player.global_position)
		if m.player.hp < m.player.progress.max_hp():
			break
	same(_reads(m).line().get("title"), "Struck", "a blow with no shield up")
	for i in 400:
		await get_tree().physics_frame
		m.player.face(f.global_position - m.player.global_position)
		if f.state == SliceFoe.TELL:
			break
	axis(JOY_AXIS_TRIGGER_LEFT, 1.0)
	for i in 60:
		await get_tree().physics_frame
		if f.state == SliceFoe.RECOVER:
			break
	axis(JOY_AXIS_TRIGGER_LEFT, 0.0)
	same(_reads(m).line().get("title"), "Too early", "a shield raised before the star")
	m.show_screen("bag")
	await get_tree().process_frame
	await get_tree().process_frame
	check(not _reads(m).signs.visible, "a menu covers nothing of it: it is put away")
	m.show_screen("")
	await stop(m)


func test_a_star_only_for_a_blow_that_reaches_us() -> void:
	var m := await start()
	var f := _meet(m)
	for i in 400:
		await get_tree().physics_frame
		if f.state == SliceFoe.TELL and f._clock > 0.3:
			break
	same(_reads(m).stars().size(), 1, "one for the blow that comes")
	m.player.global_position += Vector3(9, 0, 9)
	same(_reads(m).stars().size(), 0, "none once we have stepped away")
	await stop(m)


func test_no_blow_shakes_the_view_away() -> void:
	var m := await start()
	m.player.hurt.emit(99999, "hit")
	await frames(2)
	check(absf(m.player.camera.h_offset) < 0.1 and absf(m.player.camera.v_offset) < 0.1, "the view stays on the hero: %s" % m.player.camera.h_offset)
	await frames(60)
	near(m.player.camera.h_offset, 0.0, 0.001, "and is still again within a second")
	await stop(m)


func test_a_foe_freed_while_it_rocks_stops_no_other() -> void:
	var m := await start()
	var gone := _meet(m)
	var here := m._spawn("goblin", m.player.global_position + m.player.forward() * 3.0)
	var reads := _reads(m)
	reads._on_struck(gone, 1, 1.0)
	gone.free()
	await get_tree().physics_frame
	reads._on_struck(here, 1, 1.0)
	await get_tree().physics_frame
	check(here._body.position.z != 0.0, "the other still rocks back")
	await frames(60)
	near(here._body.position.z, 0.0, 0.001, "and stands straight again")
	check(reads._rocked.is_empty(), "nothing is left over")
