extends Suite
## The shaft mine is part of the journey: entered from Hearthfen, dug, kept in the save, and an older save
## with no deep in it still loads with the rock whole.

const PATIENCE := 30.0


func _until(holds: Callable) -> void:
	var end := Time.get_ticks_msec() + int(PATIENCE * 1000.0)
	while not holds.call() and Time.get_ticks_msec() < end:
		OS.delay_msec(3)
		await frames(1)


func test_the_mine_joins_the_journey() -> void:
	var m := await start()
	check(m.deep != null, "the deep stands in the journey")
	check(m.player.deep == m.deep, "and the hero's pick knows it")
	var mouth := m.mine_mouth()
	near(mouth.x, -111.0, 0.01, "the mouth is where the design puts it, x")
	near(mouth.z, -60.0, 0.01, "the mouth is where the design puts it, z")
	m.player.global_position = mouth + Vector3.UP
	await frames(5)
	var near := m._near()
	same(near.get("label", ""), "Enter the mine", "X at the mouth enters the mine")
	near.act.call()
	check(m.player.global_position.y > 100.0, "down the shaft")
	await _until(func() -> bool: return m.deep.ready_at(m.player.global_position) and m.player.is_on_floor())
	check(m.player.is_on_floor(), "standing in the first chamber")
	# dig into the chamber wall with a strong pick, through the hero's own mine()
	var at := m.deep.landing() + Vector3(5.0, 1.0, 0.0)
	var before := m.deep.field.to_data()
	var r := m.player.mine(at, Vector3.LEFT)
	check(int(r.get("removed", 0)) > 0 or r.get("changed", false), "the pick bites the deep's rock")
	var d := m.snapshot()
	check(d.has("deep"), "the save keeps the deep")
	check(JSON.stringify(d.deep) != JSON.stringify(before), "and what was dug is in it")
	# the way back up is where he landed
	m.player.global_position = m.deep.landing()
	await frames(5)
	var back := m._near()
	same(back.get("label", ""), "Climb back up", "X at the landing climbs back up")
	back.act.call()
	check(m.player.global_position.y < 100.0, "back under the sky")
	near(m.player.global_position.x, mouth.x, 3.5, "and back at the mouth")
	# a fresh journey lays the dug deep again
	var dug := JSON.stringify(d.deep)
	await stop(m)
	m = await start()
	m.restore(d)
	same(JSON.stringify(m.deep.field.to_data()), dug, "the dug deep is laid again from the save")
	# an older save, with no deep in it, loads and the rock is whole
	var old := d.duplicate(true)
	old.erase("deep")
	old.player.pos = [m.player.home.x, m.player.home.y, m.player.home.z]
	m.restore(old)
	check(m.deep.field != null, "an older save loads, the deep whole")
	await stop(m)
