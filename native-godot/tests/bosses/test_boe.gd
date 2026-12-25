extends Fighter
## Boe, played.


func test_boe() -> void:
	await both_ways("boe", "wpn_iron_sword", 11, ["arm_iron_chest", "arm_iron_legs"])


func test_he_only_wants_to_play() -> void:
	var m := await start()
	var b := await meet(m, "boe")
	m.hero.hp = 50.0
	for i in 60 * 7:
		await get_tree().physics_frame
		if b.moment == "lick":
			break
	same(b.moment, "lick", "left alone, he comes up and licks a hand")
	check(m.hero.hp > 50.0, "which does some good")
	await stop(m)
