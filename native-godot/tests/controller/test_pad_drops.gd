extends "res://tests/controller/pad_suite.gd"
## Playing with nothing in the hand but a controller, and a controller that drops out in the middle of digging, fighting,
## crafting, the bag and saving. Every step is a button, a trigger or a stick. Other tests go further into each page; this
## one is about what a dropped controller does to it.


func test_digging() -> void:
	await begin()
	var p := _m.player
	JourneyAid.give("wpn_stone_knife")
	p.global_position = GameData.from_web(Hearthfen.DIG_AT.x, Hearthfen.DIG_AT.y) + Vector3(13.5, 0.3, 0)
	p.face(Vector3.LEFT)
	await frames(30)
	await tap(JOY_BUTTON_Y)
	check(p.holding_pick(), "Y takes the pick")
	await tap(JOY_BUTTON_RIGHT_STICK)
	check(p.first_person, "R3 looks through the hero's eyes")
	var bites: Array[int] = [0]
	p.mined.connect(func(_r: Dictionary, _w: Vector3) -> void: bites[0] += 1)
	pull(0, JOY_AXIS_LEFT_Y, -0.7)
	pull(0, RT, 1.0)
	await frames(240)
	for i in 8: # through the turf first
		if p.bag.count_of("mat_stone") == 0:
			await frames(60)
	check(bites[0] >= 3 and p.bag.count_of("mat_stone") > 0, "RT and the stick held dig on into the hill: %d bites, %s" % [bites[0], Game.bag.map(func(i: Dictionary) -> String: return i.def)])
	went(0)
	await frames(5)
	same([_m.hud.screen, _m.hud._notice.text.contains("controller"), get_tree().paused], ["pause", true, true], "the controller drops out: the game waits and says why")
	var had := bites[0]
	back(0, pull.bind(0, RT, 1.0))
	await frames(LATER)
	await tap(JOY_BUTTON_B)
	await frames(90)
	same([_m.hud.screen, p.controls], ["", true], "B goes on")
	check(bites[0] <= had + 1, "RT still held from before digs no further (the bite it was in the middle of may land)")
	had = bites[0]
	pull(0, JOY_AXIS_LEFT_Y, -0.7)
	await frames(60)
	same(bites[0], had, "however long it is held")
	pull(0, RT, 0.0)
	await frames(3)
	pull(0, RT, 1.0)
	await frames(120)
	check(bites[0] > had, "pulled anew it digs")
	pull(0, RT, 0.0)
	pull(0, JOY_AXIS_LEFT_Y, 0.0)
	await frames(40)
	await tap(JOY_BUTTON_RIGHT_STICK)
	await tap(JOY_BUTTON_Y)
	check(not p.holding_pick() and not p.first_person, "R3 steps back and Y takes the knife")
	await end()


func test_fighting() -> void:
	await begin()
	var p := _m.player
	JourneyAid.give("wpn_stone_knife")
	await tap(JOY_BUTTON_Y)
	if p.holding_pick():
		await tap(JOY_BUTTON_Y)
	var foe := Foes.by_key("w2")
	p.place_at(Vector3(foe.global_position.x, 0, foe.global_position.z + 1.6)) # on the ground, which slopes here
	p.face(Vector3.FORWARD)
	Foes.held = true # it stands for it: this is about the hand, not the foe
	await tap(JOY_BUTTON_A)
	check(p.lock_on != null, "A holds the foe in sight")
	var hp := foe.hp
	pull(0, RT, 1.0)
	await frames(30)
	pull(0, RT, 0.0)
	await frames(30)
	check(foe.hp < hp, "RT strikes it")
	pull(0, LT, 1.0)
	await frames(30)
	check(p.blocking, "LT raises the shield")
	same(p.take_hit(1, foe.global_position), "block", "and it holds")
	Foes.held = false
	went(0)
	await frames(3)
	await drops([[LT, 1.0]])
	await tap(JOY_BUTTON_B)
	await frames(10)
	same([_m.hud.screen, p.blocking, Pad.held("dodge")], ["", false, false], "dropped out and back with LT held: no shield nobody asked for, and no dodge from the B that went on")
	await lets_go([[LT, 1.0]])
	pull(0, LT, 1.0)
	await frames(4)
	same([p.blocking, p.take_hit(1, foe.global_position)], [true, "parry"], "LT anew is a parry in its first moment")
	pull(0, LT, 0.0)
	await frames(3)
	var from := p.global_position
	pull(0, JOY_AXIS_LEFT_Y, 1.0)
	await tap(JOY_BUTTON_B)
	await frames(20)
	pull(0, JOY_AXIS_LEFT_Y, 0.0)
	check(p.global_position.distance_to(from) > 1.0, "B leaps away")
	await frames(20) # a parry holds the fight still for a moment, so the leap ends that much later
	# dropped out while running: nobody runs on
	pull(0, JOY_AXIS_LEFT_Y, -1.0)
	on(0, JOY_BUTTON_LEFT_STICK, true)
	await frames(3)
	check(Pad.held("sprint"), "L3 runs")
	went(0)
	await frames(10)
	check(not Pad.held("sprint") and Input.get_axis("move_forward", "move_back") == 0.0, "and stands when the controller goes")
	back(0)
	await frames(LATER)
	await tap(JOY_BUTTON_B)
	from = p.global_position
	await frames(30)
	check(p.global_position.distance_to(from) < 0.5, "back in play nobody walks by himself")
	await end()


func test_the_bag_and_crafting() -> void:
	await begin()
	var bag: Inventory = _m.player.bag
	JourneyAid.give("mat_flint", 2)
	JourneyAid.give("mat_wood", 1)
	await tap(JOY_BUTTON_DPAD_DOWN)
	same([_m.hud.screen, lit().text.begins_with("Stone Knife")], ["craft", true], "D-pad down opens crafting on the knife")
	await drops([JOY_BUTTON_A])
	same([_m.hud.screen, bag.count_of("wpn_stone_knife")], ["craft", 0], "dropped out in there and back with A held: the page is still open and nothing was made")
	await lets_go([JOY_BUTTON_A])
	same(bag.count_of("wpn_stone_knife"), 0, "nor by letting go of it")
	await tap(JOY_BUTTON_A)
	same([bag.count_of("wpn_stone_knife"), bag.count_of("mat_flint")], [1, 0], "A makes it, once")
	await tap(JOY_BUTTON_B)
	same(_m.hud.screen, "", "B leaves the page, which stays for the next thing")
	await tap(JOY_BUTTON_DPAD_UP)
	same(_m.hud.screen, "bag", "D-pad up opens the bag")
	var pick := ""
	for s in bag.stacks:
		if GameData.item(s.def).get("slot", "") == "main" and not s.equipped:
			pick = GameData.item(s.def).name
			break
	await reach(pick)
	await drops([JOY_BUTTON_A, JOY_BUTTON_DPAD_DOWN])
	check(_m.hud.screen == "bag" and lit().text.begins_with(pick) and not lit().text.contains("in use"), "back with A and the D-pad held, the same thing is lit and not taken")
	await lets_go([JOY_BUTTON_A, JOY_BUTTON_DPAD_DOWN])
	await tap(JOY_BUTTON_A)
	check(lit().text.contains("in use"), "A takes it in hand: " + lit().text)
	await tap(JOY_BUTTON_B)
	same(_m.hud.screen, "", "B closes the bag")
	await tap(JOY_BUTTON_DPAD_LEFT)
	same(_m.hud.screen, "journal", "D-pad left opens the journal")
	await drops([JOY_BUTTON_B])
	same(_m.hud.screen, "journal", "back with B held it stays open")
	await lets_go([JOY_BUTTON_B])
	await tap(JOY_BUTTON_B)
	same([_m.hud.screen, _m.player.controls], ["", true], "B closes it")
	await end()


## Saved from the pause menu, switched off, and carried on another evening.
func test_saving_and_coming_back() -> void:
	Main.saving = true
	await begin()
	JourneyAid.give("mat_flint", 5)
	_m.player.global_position += Vector3(1.5, 0.0, 0.0)
	await frames(20)
	await tap(JOY_BUTTON_START)
	same([_m.hud.screen, lit().text.begins_with("Return")], ["pause", true], "Menu stops the game")
	await reach("Save")
	var kept := Game.realm.revision
	Game._saved_revision = -1 # only a save from here on makes the two the same
	await drops([JOY_BUTTON_A])
	check(_m.hud.screen == "pause" and Game._saved_revision != Game.realm.revision, "dropped out on Save and back with A held: nothing yet")
	await lets_go([JOY_BUTTON_A])
	check(_m.hud.screen == "pause" and Game._saved_revision != Game.realm.revision, "nor when it is let go")
	await tap(JOY_BUTTON_A)
	same([_m.hud.screen, _m.hud._line.text], ["", "Saved."], "A saves")
	check(Game._saved_revision >= kept and FileAccess.file_exists(Game.path(0)), "into the journey's file")
	var was := _m.player.global_position
	# put aside with the Home button in the middle of a swing, and never fetched back
	pull(0, RT, 1.0)
	await frames(3)
	guide(true)
	get_tree().notification(MainLoop.NOTIFICATION_APPLICATION_PAUSED)
	await end()
	guide(false)
	await begin()
	same([_m.player.bag.count_of("mat_flint"), _m.player.global_position.distance_to(was) < 1.0], [5, true], "the next evening everything is where it was")
	Main.saving = false
	await end()
