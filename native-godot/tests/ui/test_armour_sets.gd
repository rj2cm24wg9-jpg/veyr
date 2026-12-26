extends "res://tests/controller/pad_suite.gd"
## The two armour sets give what the web game gives for five pieces (SET_BONUS and its uses in web/src/game/Game.ts),
## and the bag and the equipment page say so.

const PARTS := ["head", "chest", "hands", "legs", "feet"]


func wear(m: Node, of_set: String, pieces := 5) -> void:
	var things: Array = [{"def": "wpn_iron_sword", "count": 1, "equipped": true}]
	for i in PARTS.size():
		things.append({"def": "arm_%s_%s" % [of_set, PARTS[i]], "count": 1, "equipped": i < pieces})
	m.player.bag.from_data(things)


func said_on(of: Node) -> String:
	return "\n".join(of.find_children("*", "Label", true, false).map(func(l: Label) -> String: return l.text))


func test_the_hound_set_brings_stamina_back_faster() -> void:
	var m := await start()
	var back := func(pieces: int, guard: bool) -> float:
		wear(m, "hound", pieces)
		m.player.stamina = 10.0
		m.player._tired = 0.0
		press(JOY_BUTTON_A, false)
		axis(JOY_AXIS_TRIGGER_LEFT, 1.0 if guard else 0.0)
		await frames(6)
		var from: float = m.player.stamina
		await frames(30)
		axis(JOY_AXIS_TRIGGER_LEFT, 0.0)
		return m.player.stamina - from
	var four: float = await back.call(4, false)
	near(four, 16.0, 0.6, "four pieces give nothing: 32 a second")
	near(await back.call(5, false), four * 1.25, 0.6, "all five: a quarter faster")
	near(await back.call(5, true), 10.0 * 0.5 * 1.25, 0.4, "behind the shield too")
	await stop(m)


func test_the_black_knights_set_hits_harder_and_blocks_cheaper() -> void:
	var m := await start()
	var f: SliceFoe = get_tree().get_nodes_in_group("foes")[0]
	f.max_hp = 9000.0
	f.set_physics_process(false)
	f.global_position = m.player.global_position + m.player.forward() * 1.4
	var blow := func(pieces: int) -> float:
		wear(m, "bk", pieces)
		f.hp = 9000.0
		m.player.strike()
		return 9000.0 - f.hp
	var damage: float = GameData.item("wpn_iron_sword").damage
	near(blow.call(4), damage, 0.5, "four pieces: the plain blow")
	near(blow.call(5), damage * 1.15, 0.5, "all five: 15 % more")
	var guard := func(pieces: int) -> float:
		wear(m, "bk", pieces)
		m.player.stamina = 90.0
		m.player.hp = m.player.progress.max_hp()
		m.player.safe = 0.0
		m.player.blocking = true
		m.player.block_time = 1.0
		same(m.player.take_hit(20, m.player.global_position + m.player.forward()), "block", "it is blocked")
		m.player.blocking = false
		return 90.0 - m.player.stamina
	near(guard.call(4), 18.0, 0.01, "four pieces: the whole cost")
	near(guard.call(5), 9.0, 0.01, "all five: half")
	await stop(m)


func test_the_sets_are_told() -> void:
	var m := await start()
	wear(m, "bk")
	same(m.player.bag.whole_sets(), ["bk"], "worn whole")
	m.show_screen("bag")
	await frames(4)
	m.hud._light(1)
	await frames(2)
	same(m.hud._item._set.text, "Set: Black Knight's Oath, 5 pieces. Hits deal 15% more, and blocking costs half the stamina.", "the card tells of a piece's set")
	m.hud._light(0)
	await frames(2)
	check(not m.hud._item._set.visible, "a sword is of no set")
	m.show_screen("")
	m.show_screen("gear")
	await frames(4)
	check(said_on(m.hud).contains("Black Knight's Oath: Hits deal 15% more, and blocking costs half the stamina."), "the equipment page tells of a set worn whole")
	m.show_screen("")
	wear(m, "bk", 4)
	m.show_screen("gear")
	await frames(4)
	check(not said_on(m.hud).contains("Black Knight's Oath"), "and not of four pieces")
	await stop(m)
