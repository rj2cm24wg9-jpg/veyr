extends Fighter
## The Keeper of Tolls, played.


func test_keeper_of_tolls() -> void:
	await both_ways("keeper_of_tolls", "wpn_iron_sword", 10, ["arm_iron_chest", "arm_leather_legs"])


func test_he_mirrors_the_weapon_last_shown() -> void:
	var m := await start()
	var b: KeeperOfTolls = await meet(m, "keeper_of_tolls", "wpn_iron_sword")
	same(b.mirrored(), "sweep", "a sword is answered with a sweep")
	await give("wpn_iron_mace")
	m.hero.equip_def("wpn_iron_mace")
	await frames(3)
	same(b.mirrored(), "fall", "a mace with a fall")
	await give("wpn_iron_spear")
	m.hero.equip_def("wpn_iron_spear")
	await frames(3)
	same(b.mirrored(), "thrust", "a spear with a thrust")
	await stop(m)


func test_the_final_charge_is_paid_or_tipped() -> void:
	var m := await start()
	var b: KeeperOfTolls = await meet(m, "keeper_of_tolls")
	b.wake()
	b.foe_now = m.hero
	b._final_charge()
	m.hero.global_position = b._square_at + Vector3(0, 0.1, 0)
	await frames(70)
	same(b.moment, "open", "standing on the empty square tips the platform")
	var before := m.hero.hp
	b._final_charge()
	m.hero.global_position = b.centre + Vector3(0, 0.1, -3)
	await frames(60 * 6)
	check(m.hero.hp < before, "or it is paid")
	await stop(m)
