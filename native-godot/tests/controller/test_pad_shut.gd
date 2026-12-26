extends "res://tests/controller/pad_suite.gd"
## Nobody is to play yet (Pad.shut). On a console the game runs already behind the picture it starts with, for up to eight
## seconds. The web game takes no press until its loading page is gone.


func test_while_shut_no_press_counts_however_often() -> void:
	await fresh()
	Pad.shut = true
	for i in 3:
		for kind: Array in KINDS:
			hold(0, kind, true)
			await frames(3)
			hold(0, kind, false)
			await frames(3)
	same(said(), [], "nothing is told")
	guide(true) # the console's menu, opened and closed meanwhile, changes nothing about it
	guide(false)
	await frames(LATER)
	await tap(JOY_BUTTON_B)
	same(said(), [], "nor after the console's own menu")
	Pad.shut = false
	await tap(JOY_BUTTON_B)
	same(said(), ["dodge down", "dodge up"], "the first press afterwards counts")
	await done()


func test_what_is_held_as_it_opens_has_to_be_let_go() -> void:
	await fresh()
	for kind: Array in KINDS:
		Pad.shut = true
		hold(0, kind, true)
		await frames(3)
		Pad.shut = false
		await frames(LATER)
		same([said(), Pad.held(kind[3])], [[] as Array[String], false], kind[0] + " held since before does nothing")
		hold(0, kind, false)
		await frames(3)
		hold(0, kind, true)
		await frames(3)
		hold(0, kind, false)
		await frames(3)
		same(said(), [kind[3] + " down", kind[3] + " up"], kind[0] + " pressed anew counts")
	await done()


## With a page open, for whoever may want that one day: the row under a held A is not chosen, and a held D-pad runs no further.
func test_a_page_that_is_open_as_it_shuts() -> void:
	await begin()
	_m.show_screen("options")
	await frames(5)
	on(0, JOY_BUTTON_DPAD_DOWN, true)
	check(await moves(60) > 2, "held, it runs down the page")
	Pad.shut = true
	await frames(2)
	same(await moves(60), 0, "shut, no row moves")
	Pad.shut = false
	same(await moves(60), 0, "nor afterwards, while the thumb stays")
	on(0, JOY_BUTTON_DPAD_DOWN, false)
	_m.show_screen("pause")
	await frames(5)
	on(0, JOY_BUTTON_A, true)
	await frames(3)
	var was := _m.hud.screen
	Pad.shut = true
	on(0, JOY_BUTTON_A, false)
	await frames(3)
	Pad.shut = false
	await frames(3)
	same(_m.hud.screen, was, "and no row is chosen by letting go of A")
	await end()


func test_no_key_does_anything_either() -> void:
	await fresh()
	for closed: bool in [true, false]:
		Pad.shut = closed
		for down: bool in [true, false]:
			var e := InputEventKey.new()
			e.physical_keycode = KEY_J
			e.pressed = down
			Input.parse_input_event(e)
			await frames(3)
		same(said(), [] if closed else ["attack down", "attack up"], "J, shut: %s" % closed)
	await done()


func test_nothing_happens_behind_the_picture_at_the_start() -> void:
	await begin()
	var stands: Array[bool] = [false]
	var picture := Curtain.before("Hearthfen", _m.player.camera, func() -> bool: return stands[0])
	_m.add_child(picture)
	Pad.shut = true
	await frames(10)
	var from := _m.player.global_position
	var yaw := _m.player.yaw.rotation.y
	pull(0, JOY_AXIS_LEFT_Y, -1.0)
	pull(0, JOY_AXIS_RIGHT_X, 1.0)
	for b: JoyButton in [JOY_BUTTON_START, JOY_BUTTON_DPAD_UP, JOY_BUTTON_DPAD_DOWN, JOY_BUTTON_X, JOY_BUTTON_B, JOY_BUTTON_A, JOY_BUTTON_Y]:
		await tap(b)
	await frames(20)
	check(not picture._lifting, "the picture is still up")
	same([_m.hud.screen, get_tree().paused, said()], ["", false, [] as Array[String]], "no page has opened, and the land is not held up")
	check(_m.player.global_position.distance_to(from) < 0.05 and is_equal_approx(_m.player.yaw.rotation.y, yaw), "the hero stands where he was, looking the same way")
	stands[0] = true
	Pad.shut = false
	pull(0, JOY_AXIS_RIGHT_X, 0.0)
	await frames(30)
	check(_m.player.global_position.distance_to(from) > 0.5, "and walks on with the stick that is still held")
	pull(0, JOY_AXIS_LEFT_Y, 0.0)
	await tap(JOY_BUTTON_START)
	same(_m.hud.screen, "pause", "Menu opens its page")
	await end()
