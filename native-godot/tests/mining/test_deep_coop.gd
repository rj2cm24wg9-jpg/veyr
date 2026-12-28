extends Hosted
## Friends dig the same deep rock: the host judges a swing down the shaft as it judges one in the hill.


func test_a_friends_swing_in_the_deep_is_judged() -> void:
	var m := await together()
	var bea: Friend = m.coop.friends[BEA]
	bea.held = "tool_stone_pick"
	var tier := int(GameData.item(bea.held).get("tier", 0))
	var wall := m.deep.landing() + Vector3(5, 1, 0)
	tell(m, m.deep.landing() + Vector3(3, 0, 0))
	var before := JSON.stringify(m.deep.field.to_data())
	m.coop._deepdig(bea, [wall, Player.DIG_RADIUS, tier])
	check(JSON.stringify(m.deep.field.to_data()) != before, "the host's deep rock gives to a friend's swing")
	# A swing claimed from far away is refused and changes nothing.
	var after := JSON.stringify(m.deep.field.to_data())
	tell(m, Vector3.ZERO)
	m.coop._deepdig(bea, [wall + Vector3(0, 2, 0), Player.DIG_RADIUS, tier])
	same(JSON.stringify(m.deep.field.to_data()), after, "a far-off swing in the deep is refused")
	# A swing above the surface is not the deep's business.
	tell(m, m.deep.landing())
	m.coop._deepdig(bea, [Vector3(0, 1, 0), Player.DIG_RADIUS, tier])
	same(JSON.stringify(m.deep.field.to_data()), after, "a surface swing does not touch the deep")
	await alone_again(m)
