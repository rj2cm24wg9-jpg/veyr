extends Fighter
## The Shift Below, played.


func test_shift_below() -> void:
	await both_ways("shift_below", "wpn_iron_sword", 9, ["arm_iron_chest", "arm_leather_legs"])


func test_a_crank_pins_the_cage_and_stops_the_drum() -> void:
	var m := await start()
	var b: ShiftBelow = await meet(m, "shift_below")
	b.wake()
	b.foe_now = m.hero
	b.phase = 2
	b.recover(9.0)
	m.hero.global_position = b._cranks[0].global_position + Vector3(0.8, 0.1, 0)
	await frames(75)
	check(b._pinned > 10.0, "standing at a crank pins the second cage")
	b.phase = 3
	b.recover(9.0)
	m.hero.global_position = b._cranks[1].global_position + Vector3(0.8, 0.1, 0)
	await frames(75)
	same(b.moment, "open", "and stops the drum in the last part")
	await stop(m)
