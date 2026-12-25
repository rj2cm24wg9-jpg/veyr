extends Suite
## A long fight throws up a great deal and leaves nothing behind.


func test_a_long_fight_builds_nothing() -> void:
	var m := await start()
	var fx: Node3D = m.systems.effects
	await frames(5)
	var nodes := Performance.get_monitor(Performance.OBJECT_NODE_COUNT)
	for i in 300:
		Events.foe_struck.emit(m.hero, 12, ["cut", "heavy", "riposte"][i % 3], m.hero.global_position + Vector3(1, 1, 0))
		Events.hero_struck.emit(3, ["parry", "block", "hit"][i % 3], m.hero.global_position + Vector3(1, 1, 0))
		Events.impact.emit(1.0, m.hero.global_position)
		if i % 10 == 0:
			await frames(1)
	same(Performance.get_monitor(Performance.OBJECT_NODE_COUNT), nodes, "900 bursts later there are as many nodes as before")
	check(fx._numbers.any(func(l: Label3D) -> bool: return l.visible), "numbers show")
	await frames(120)
	check(fx._numbers.all(func(l: Label3D) -> bool: return not l.visible), "and go")
	for k: String in fx.KINDS:
		same(Spare.counts("fx_" + k).y, 0, k + " all came home")
	Settings.put("damage_numbers", false)
	Events.foe_struck.emit(m.hero, 12, "cut", m.hero.global_position)
	check(fx._numbers.all(func(l: Label3D) -> bool: return not l.visible), "none if the player does not want them")
	await stop(m)
