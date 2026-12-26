extends Hosted
## While friends are here the host's home is out of sight, and the ground it stands on is still its own.


func test_nobody_digs_under_a_home_out_of_sight() -> void:
	var m := await together()
	var h: Home = m.home
	h.plot.pieces = [h.snap("floor", 120, 68, 0)]
	h.changed.emit()
	await frames(4)
	var b: Node = m.systems["builder"]
	check(not b._shown, "the home is out of sight")
	var under := GameData.from_web(120, 68)
	var was: float = b.ground(under.x, under.z)
	under.y = was - 0.2
	m.player.global_position = under + Vector3(4, 1, 0)
	same(m.world.site.dig_at(under, 1.0, 5).why, LandHolds.PLOT, "the host does not dig under it")
	var bea: Friend = m.coop.friends[BEA]
	bea.held = "tool_stone_pick"
	tell(m, under + Vector3(1, 0.3, 0))
	var tier := int(GameData.item(bea.held).get("tier", 0))
	for i in 6:
		m.coop._dig(bea, [under + Vector3.DOWN * 0.5 * i, Player.DIG_RADIUS, tier])
	near(b.ground(under.x, under.z), was, 0.01, "nor does a friend")
	var free := GameData.from_web(120, 58)
	free.y = b.ground(free.x, free.z) - 0.2
	var before: float = b.ground(free.x, free.z)
	tell(m, free + Vector3(1, 0.3, 0))
	for i in 6:
		m.coop._dig(bea, [free + Vector3.DOWN * 0.5 * i, Player.DIG_RADIUS, tier])
	check(b.ground(free.x, free.z) < before - 0.3, "but beside it the rock gives: %.2f, was %.2f" % [b.ground(free.x, free.z), before])
	m.coop.visiting = true
	check(m.world.site.keep.call(under) == "", "and in a friend's world our home holds no ground")
	m.coop.visiting = false
	await alone_again(m)
