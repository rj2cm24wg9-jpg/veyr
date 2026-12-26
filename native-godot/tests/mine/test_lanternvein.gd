extends Suite
## The Lanternvein, played with a controller: down the adit, a seam broken, its spoil in the tub, a ride to the scales.


func test_the_floor_is_the_web_games() -> void:
	var f := MineShape.Floor.new()
	var wrong := 0
	for j in range(4, 345, 3):
		for i in range(2, 119, 3):
			var x := -15.0 + i * 0.25
			var z := j * 0.25
			if f.open(x, z) != MineShape.inside(x, z):
				wrong += 1
	same(wrong, 0, "places where the two disagree")
	for s: Array in GameData.table("mine_layout").samples:
		if absf(MineShape.floor_at(s[0], s[1]) - float(s[2])) > 0.01:
			wrong += 1
	same(wrong, 0, "heights that are not the web game's")


func test_a_haul_is_weighed() -> void:
	var h := Haul.weigh({"copper": 2, "stone": 1})
	check(h.crowns == Haul.worth("copper") * 6 + Haul.worth("stone") * 3, "two seams of copper and one of stone, three pieces each: %s" % h)


func test_the_tub_brakes_where_it_is_wanted() -> void:
	var z := 10.4
	var v := 0.0
	var n := 0
	while z != 40.0 and n < 2000:
		var on := SpoilTub.roll(z, v, 40.0, 1.0 / 60.0)
		check(on[0] <= 40.0, "never past it") if on[0] > 40.0 else null
		z = on[0]
		v = on[1]
		n += 1
	near(z, 40.0, 0.001, "it stops at the seam")
	check(n / 60.0 > 5.0 and n / 60.0 < 12.0, "in a likely time: %.1f s" % (n / 60.0))


func test_the_loop_is_played() -> void:
	var m := await start()
	var mine: Node3D = m.systems.lanternvein
	var hero := m.player
	hero.global_position = mine.door() + Vector3(0, 0.3, 0) - Vector3(sin(mine.DOOR_TURN + PI), 0, cos(mine.DOOR_TURN + PI)) * 2.0
	await frames(30)
	same(m._near().get("label", ""), "Descend into Lanternvein Mine", "what X does at the adit")
	await tap(JOY_BUTTON_X)
	await frames(20)
	check(mine.inside, "the hero is down there")
	check(not m.world.visible, "and the village is not drawn")
	var at := mine.to_local(hero.global_position)
	near(at.y, MineShape.floor_at(at.x, at.z), 0.3, "on the floor")
	check(hero.is_on_floor(), "standing")
	same(mine.seams.size(), MineShape.seams().size(), "every seam of the mine stands")

	# a seam of stone, which the first pick breaks
	for i in hero.bag.stacks.size():
		if GameData.item(hero.bag.stacks[i].def).get("family", "") == "pick":
			hero.bag.equip(i)
	check(hero.holding_pick(), "a pick is in the hand")
	var seam: OreSeam = mine.seams.filter(func(s: OreSeam) -> bool: return s.ore == "stone")[0]
	var rail := Vector3(MineShape.rail_x(seam.position.z), 0, seam.position.z)
	var away := (rail - seam.position) * Vector3(1, 0, 1)
	var stand := seam.position + away.normalized() * 1.9
	hero.global_position = mine.to_global(Vector3(stand.x, MineShape.floor_at(stand.x, stand.z) + 0.1, stand.z))
	hero.face(seam.global_position - hero.global_position)
	await frames(20)
	var had := hero.bag.count_of(GameData.ores.stone.item)
	var blows := 0
	while seam.left > 0 and blows < 60:
		await tap(JOY_BUTTON_X)
		await frames(20)
		blows += 1
	same(seam.left, 0, "the seam is broken after %d presses" % blows)
	check(hero.bag.count_of(GameData.ores.stone.item) > had, "its stone is in the bag")
	same(mine.owed.get("stone", 0), 1, "and stands on the note for the scales")
	for i in 900:
		await frames(1)
		if mine.tub.idle():
			break
	same(mine.tub.loads, ["stone"] as Array[String], "its spoil is in the tub")
	near(mine.tub.z, seam.position.z, 1.8, "which stands beside it")

	# it is kept, and an old save without it loads too
	var kept: Dictionary = JSON.parse_string(JSON.stringify(m.snapshot()))
	mine.from_data({})
	same(mine.owed.size(), 0, "a journey from before the mine owes nothing")
	m.restore(kept)
	same(mine.owed, {"stone": 1}, "the note is kept")
	same(mine.tub.loads, ["stone"] as Array[String], "and the load")

	# the ride: put by the tub further down, and it hauls to the scales
	mine.tub.z = 30.0
	mine.tub.goal = 30.0
	mine.tub._next = 30.0
	mine.tub._place()
	hero.global_position = mine.to_global(Vector3(MineShape.rail_x(30.0) + 1.0, MineShape.floor_at(MineShape.rail_x(30.0) + 1.0, 30.0) + 0.1, 30.0))
	hero.yaw.rotation.y = 0.0
	await frames(30)
	var look := mine.global_basis.inverse() * hero.aim()
	if look.z > 0.0:
		hero.yaw.rotation.y = PI
		await frames(30)
	same(m._near().get("label", ""), "Haul to Lantern Room", "what X does at the tub")
	await tap(JOY_BUTTON_X)
	await frames(40)
	check(mine.ride.phase == TubRide.ON, "the hero is on the board")
	check((mine.global_basis.inverse() * -hero.body.global_basis.z).z < -0.9, "and looks over the load, the way it goes")
	check(str(m._near().get("label", "")).begins_with("Step off"), "and may step off: %s" % m._near().get("label", ""))
	near(mine.to_local(hero.global_position).y - MineShape.floor_at(mine.to_local(hero.global_position).x, mine.to_local(hero.global_position).z), TubRide.BOARD, 0.1, "a board's height up")
	for i in 1200:
		await frames(1)
		if not mine.ride.up():
			break
	near(mine.tub.z, SpoilTub.START, 0.6, "it runs up to the Lantern Room")
	await frames(30)
	same(m._near().get("label", ""), "Weigh the haul", "what X does there")
	await tap(JOY_BUTTON_X)
	await frames(80)
	same(mine.owed.size(), 0, "it is weighed")
	same(mine.boards.written()[0][0], "Haul weighed", "and the board says so")

	# and out again
	hero.global_position = mine.to_global(Vector3(0, 0.1, 1.8))
	await frames(30)
	same(m._near().get("label", ""), "Climb out to the quarry", "what X does at the way out")
	await tap(JOY_BUTTON_X)
	await frames(30)
	check(not mine.inside and m.world.visible, "back in the open")
	check(hero.global_position.distance_to(mine.door()) < 6.0, "by the adit")
	await stop(m)


func test_five_seams_fill_it_and_it_tips() -> void:
	var m := await start()
	var mine: Node3D = m.systems.lanternvein
	m.player.global_position = mine.to_global(Vector3(0, 0.1, 4))
	await frames(20)
	mine.tub.come(20.0)
	for i in 5:
		mine.tub.load("copper", Vector3(2, -1.0, 21.0))
	var tipped := false
	for i in 3000:
		await frames(1)
		tipped = tipped or mine.tub._tipping > 1.5
		if tipped and mine.tub.idle():
			break
	check(tipped, "it is turned over")
	same(mine.tub.heaps[0], ["copper"], "and its heap lies by the rails")
	same(mine.tub.loads.size(), 0, "and it comes back empty")
	near(mine.tub.height(0), 1.0, 0.01, "one tub high")
	await stop(m)
