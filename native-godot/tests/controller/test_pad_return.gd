extends "res://tests/controller/pad_suite.gd"
## A button held while the controller goes, or while the console's own menu lies over the game: it must not stick, and when
## the controller is back it must do nothing until it has been let go and pressed again. The cases are the web game's own
## (web/src/input/pad.ts; its tests padDrop and padEdges, commits 36775073 and 4a8ef718).


func test_gone_with_a_button_down_it_is_let_go_once() -> void:
	await fresh()
	for kind: Array in KINDS:
		hold(0, kind, true)
		await frames(3)
		same(said(), [kind[3] + " down"], kind[0] + " pressed")
		went(0)
		await frames(3)
		same(said(), [kind[3] + " up"], kind[0] + " is let go once, with the controller")
		check(not Pad.held(kind[3]), kind[0] + " is not held any more")
		back(0)
		await frames(LATER)
		same(said(), [], kind[0] + ": the controller coming back does nothing")
	await done()


func test_still_held_when_it_is_back_it_waits() -> void:
	await fresh()
	for kind: Array in KINDS:
		hold(0, kind, true)
		await frames(3)
		went(0)
		await frames(20)
		said()
		back(0, hold.bind(0, kind, true))
		await frames(LATER)
		same(said(), [], kind[0] + " still held does nothing")
		check(not Pad.held(kind[3]), kind[0] + " is not held for the game")
		hold(0, kind, false)
		await frames(3)
		same(said(), [], kind[0] + " let go does nothing either")
		hold(0, kind, true)
		await frames(3)
		same(said(), [kind[3] + " down"], kind[0] + " pressed again counts")
		hold(0, kind, false)
		await frames(3)
		same(said(), [kind[3] + " up"], kind[0] + " and ends")
	await done()


func test_gone_and_back_between_two_frames() -> void:
	await fresh()
	hold(0, KINDS[3], true)
	await frames(3)
	said()
	went(0)
	back(0, hold.bind(0, KINDS[3], true))
	await frames(LATER)
	same(said(), ["attack up"], "let go, and not pulled again by itself")
	hold(0, KINDS[3], false)
	await frames(3)
	hold(0, KINDS[3], true)
	await frames(3)
	same(said(), ["attack down"], "until it is")
	await done()


func test_back_untouched_the_first_press_counts() -> void:
	await fresh()
	hold(0, KINDS[0], true)
	await frames(3)
	went(0)
	await frames(20)
	back(0)
	await frames(LATER)
	said()
	for kind: Array in KINDS:
		hold(0, kind, true)
		await frames(3)
		hold(0, kind, false)
		await frames(3)
		same(said(), [kind[3] + " down", kind[3] + " up"], kind[0])
	await done()


func test_another_button_works_while_one_waits() -> void:
	await fresh()
	hold(0, KINDS[3], true)
	await frames(3)
	went(0)
	await frames(20)
	back(0, hold.bind(0, KINDS[3], true))
	await frames(LATER)
	said()
	await tap(JOY_BUTTON_B)
	same(said(), ["dodge down", "dodge up"], "B works while RT waits")
	check(not Pad.held("attack"), "and RT still waits")
	await done()


func test_a_trigger_easing_off_after_the_return_is_no_press() -> void:
	await fresh()
	pull(0, RT, 1.0)
	await frames(3)
	went(0)
	await frames(20)
	back(0, pull.bind(0, RT, 1.0))
	await frames(LATER)
	said()
	for v: float in [0.4, 0.34, 0.36, 0.3, 0.4]:
		pull(0, RT, v)
		await frames(2)
		same(said(), [], "wavering at %.2f" % v)
	pull(0, RT, 0.1)
	await frames(2)
	pull(0, RT, 0.4)
	await frames(2)
	same(said(), ["attack down"], "let go and pulled again it counts")
	await done()


## The console's own menu, read both ways: with the buttons under it no longer seen, or seen all the while.
func test_the_consoles_menu_over_a_held_button() -> void:
	await fresh()
	for unseen: bool in [true, false]:
		for kind: Array in KINDS:
			var what: String = kind[0] + (", unseen meanwhile" if unseen else ", seen meanwhile")
			hold(0, kind, true)
			await frames(3)
			said()
			guide(true)
			await frames(2)
			if unseen:
				hold(0, kind, false)
				await frames(2)
			same(said(), [kind[3] + " up"], what + ": let go once")
			guide(false)
			if unseen:
				hold(0, kind, true)
			await frames(LATER)
			same(said(), [], what + ": still held, it does nothing")
			hold(0, kind, false)
			await frames(3)
			hold(0, kind, true)
			await frames(3)
			hold(0, kind, false)
			await frames(3)
			same(said(), [kind[3] + " down", kind[3] + " up"], what + ": pressed again it counts")
	await done()


func test_the_press_that_closes_the_consoles_menu_is_not_ours() -> void:
	await fresh()
	guide(true)
	await frames(20)
	guide(false)
	await frames(2)
	on(0, JOY_BUTTON_B, true) # it went down before the console gave the game back, and is seen only now
	await frames(LATER)
	on(0, JOY_BUTTON_B, false)
	await frames(3)
	same(said(), [], "the B that closed it dodges nothing")
	await tap(JOY_BUTTON_B)
	same(said(), ["dodge down", "dodge up"], "the next one does")
	await done()


## Put aside altogether (the Home button) and fetched back with A held.
func test_put_aside_and_fetched_back() -> void:
	await fresh()
	hold(0, KINDS[3], true)
	await frames(3)
	said()
	guide(true)
	get_tree().notification(MainLoop.NOTIFICATION_APPLICATION_PAUSED)
	get_tree().notification(MainLoop.NOTIFICATION_APPLICATION_RESUMED)
	hold(0, KINDS[3], false)
	on(0, JOY_BUTTON_A, true)
	guide(false)
	await frames(LATER)
	same(said(), ["attack up"], "RT is let go, and the A that fetched the game does nothing")
	on(0, JOY_BUTTON_A, false)
	await frames(3)
	await tap(JOY_BUTTON_A)
	same(said(), ["lock down", "lock up"], "the next A does")
	await done()


## Somebody else on the sofa fetches the game back, with a controller it has never met.
func test_a_new_controller_fetches_the_game_back() -> void:
	const NEW := 5
	await fresh()
	await tap(JOY_BUTTON_B)
	said()
	guide(true)
	await frames(10)
	guide(false)
	back(NEW, on.bind(NEW, JOY_BUTTON_A, true))
	await frames(LATER)
	same([said(), Pad.held("lock")], [[] as Array[String], false], "the A that did it does nothing")
	on(NEW, JOY_BUTTON_A, false)
	await frames(3)
	on(NEW, JOY_BUTTON_A, true)
	await frames(3)
	on(NEW, JOY_BUTTON_A, false)
	await frames(3)
	same(said(), ["lock down", "lock up"], "the next one does")
	went(NEW)
	await done()


## The console may need a few frames to tell what is held. A press made after that is a press.
func test_how_long_the_moment_after_is() -> void:
	await fresh()
	for after: Array in [[6, []], [24, ["dodge down", "dodge up"]]]:
		guide(true)
		await frames(10)
		guide(false)
		await frames(after[0])
		await tap(JOY_BUTTON_B)
		same(said(), after[1], "B, %d frames after the console's menu closed" % after[0])
		await frames(LATER)
	await done()


## The console falls asleep and wakes without a word about who is in front, and the first frame after it is a long one.
func test_asleep_and_awake() -> void:
	await fresh()
	hold(0, KINDS[3], true)
	await frames(3)
	said()
	get_tree().notification(MainLoop.NOTIFICATION_APPLICATION_PAUSED)
	await frames(2)
	same(said(), ["attack up"], "asleep: RT is let go")
	get_tree().notification(MainLoop.NOTIFICATION_APPLICATION_RESUMED)
	hold(0, KINDS[3], false)
	Pad._process(10.0)
	on(0, JOY_BUTTON_B, true)
	await frames(LATER)
	same(said(), [], "awake: the B that woke it does nothing")
	on(0, JOY_BUTTON_B, false)
	await frames(3)
	await tap(JOY_BUTTON_B)
	same(said(), ["dodge down", "dodge up"], "the next one does")
	get_tree().notification(MainLoop.NOTIFICATION_APPLICATION_PAUSED)
	await frames(2)
	get_tree().notification(MainLoop.NOTIFICATION_APPLICATION_RESUMED)
	await frames(LATER)
	await tap(JOY_BUTTON_B)
	same(said(), ["dodge down", "dodge up"], "woken with nothing held, the first press counts")
	await done()


## If the console should ever forget to say that the game is in front again, one press is lost and no more.
func test_a_forgotten_word_does_not_kill_the_controller() -> void:
	await fresh()
	guide(true)
	await frames(20)
	await tap(JOY_BUTTON_B)
	same(said(), [], "the first press while the game is not in front does nothing")
	await tap(JOY_BUTTON_B)
	same(said(), ["dodge down", "dodge up"], "a second one does: somebody is playing")
	guide(false)
	await done()


func test_LB_cut_short_does_not_step_the_hotbar() -> void:
	await fresh()
	for how: String in ["gone", "covered"]:
		on(0, JOY_BUTTON_LEFT_SHOULDER, true)
		await frames(3)
		if how == "gone":
			went(0)
			await frames(3)
			back(0)
		else:
			guide(true)
			on(0, JOY_BUTTON_LEFT_SHOULDER, false)
			await frames(3)
			guide(false)
		await frames(LATER)
		same(said(), [], "LB cut short, the controller " + how)
		await tap(JOY_BUTTON_LEFT_SHOULDER)
		same(said(), ["hotPrevious down", "hotPrevious up"], "a real tap still steps")
		# held through it, LB is no shift until it is pressed anew
		on(0, JOY_BUTTON_LEFT_SHOULDER, true)
		await frames(3)
		if how == "gone":
			went(0)
			await frames(3)
			back(0, on.bind(0, JOY_BUTTON_LEFT_SHOULDER, true))
		else:
			guide(true)
			await frames(3)
			guide(false)
		await frames(LATER)
		await tap(JOY_BUTTON_B)
		same(said(), ["dodge down", "dodge up"], "LB waits: B is B, the controller " + how)
		on(0, JOY_BUTTON_LEFT_SHOULDER, false)
		await frames(3)
		same(said(), [], "and LB let go steps nothing")
	await done()


## A console names A, B, X and Y before LB when all of them came down since its last look. LB counts for them all the same,
## as in the web game, which looks at LB before anything else (PadLayers.events).
func test_LB_and_a_button_in_one_moment() -> void:
	await fresh()
	for pair: Array in [[JOY_BUTTON_A, "steed"], [JOY_BUTTON_B, "heal"], [JOY_BUTTON_X, "ember"], [JOY_BUTTON_Y, "build"], [JOY_BUTTON_DPAD_UP, "talk"]]:
		on(0, pair[0], true)
		on(0, JOY_BUTTON_LEFT_SHOULDER, true)
		await frames(3)
		on(0, pair[0], false)
		on(0, JOY_BUTTON_LEFT_SHOULDER, false)
		await frames(3)
		same(said(), [pair[1] + " down", pair[1] + " up"], "both down in one moment, and both up")
	on(0, JOY_BUTTON_LEFT_SHOULDER, true)
	await frames(40) # longer than a tap
	on(0, JOY_BUTTON_LEFT_SHOULDER, false)
	on(0, JOY_BUTTON_LEFT_SHOULDER, true)
	on(0, JOY_BUTTON_B, true)
	await frames(3)
	same(said(), ["heal down"], "LB let go and pressed again at once is held")
	on(0, JOY_BUTTON_B, false)
	on(0, JOY_BUTTON_LEFT_SHOULDER, false)
	await frames(3)
	same(said(), ["heal up"], "and has been used")
	var told: Array[int] = []
	Pad.listen(func(code: int) -> void: told.append(code))
	on(0, JOY_BUTTON_X, true)
	on(0, JOY_BUTTON_LEFT_SHOULDER, true)
	await frames(3)
	on(0, JOY_BUTTON_X, false)
	on(0, JOY_BUTTON_LEFT_SHOULDER, false)
	await frames(3)
	same(told, [PadLayout.SHIFT + 2] as Array[int], "a page that asks for a button hears LB + X too")
	await done()


## Two controllers on one console: what the one in use holds is its own.
func test_another_controller_going_takes_nothing_away() -> void:
	await fresh()
	on(1, JOY_BUTTON_X, true)
	await frames(3)
	on(1, JOY_BUTTON_X, false)
	pull(0, RT, 1.0)
	await frames(3)
	said()
	went(1)
	await frames(3)
	same(said(), [], "the one in use goes on")
	check(Pad.held("attack") and not Pad.missing, "RT is still held and nobody is told of a loss")
	back(1, on.bind(1, JOY_BUTTON_B, true))
	await frames(LATER)
	same(said(), [], "the other back with B held does nothing")
	pull(0, RT, 0.0)
	await frames(3)
	same(said(), ["attack up"], "RT ends when it is let go")
	await done()


## What the one that goes was holding ends with it, and nothing else does.
func test_what_another_controller_held_goes_with_it() -> void:
	await fresh()
	for what: Array in [["LT", LT, ["block up"]], ["RT, which both hold,", RT, []]]:
		pull(1, what[1], 1.0)
		await frames(3)
		pull(0, RT, 1.0)
		await frames(3)
		said()
		went(1)
		await frames(3)
		same(said(), what[2], what[0] + " of the other one, as it goes")
		check(Pad.held("attack") and not Pad.held("block") and not Pad.missing, "RT of the one in use goes on")
		pull(0, RT, 0.0)
		back(1)
		await frames(LATER)
	on(1, JOY_BUTTON_LEFT_SHOULDER, true)
	await frames(3)
	pull(0, RT, 1.0)
	await frames(3)
	said()
	went(1)
	await frames(3)
	same(said(), [], "LB going with it is no tap")
	back(1)
	await frames(LATER)
	await done()


## One that comes on with something lying on it plays no part yet. When it goes again, the one in the hand has not been lost.
func test_a_press_that_waits_does_not_take_over() -> void:
	await fresh()
	back(1)
	await frames(3)
	went(1)
	pull(0, RT, 1.0)
	await frames(3)
	said()
	for held: Callable in [on.bind(1, JOY_BUTTON_A, true), pull.bind(1, JOY_AXIS_LEFT_Y, -0.9)]:
		back(1, held)
		await frames(LATER)
		went(1)
		await frames(3)
		same([said(), Pad.missing, Pad.held("attack")], [[] as Array[String], false, true], "the other comes and goes, and RT is held on")
	pull(0, RT, 0.0)
	await frames(3)
	went(0)
	await frames(3)
	check(Pad.missing, "the one in the hand going is a loss")
	back(0)
	back(1)
	await frames(LATER)
	await done()


func test_the_one_in_use_goes_while_another_stays() -> void:
	await fresh()
	pull(0, RT, 1.0)
	await frames(3)
	said()
	went(0)
	await frames(3)
	same([said(), Pad.missing], [["attack up"], true], "let go, and told")
	back(0, pull.bind(0, RT, 1.0))
	await frames(LATER)
	same(said(), [], "back with RT held it waits")
	on(1, JOY_BUTTON_B, true)
	await frames(3)
	on(1, JOY_BUTTON_B, false)
	await frames(3)
	same(said(), ["dodge down", "dodge up"], "the other works at once")
	await done()


## The same button on both is one press, from the first one down to the last one up.
func test_one_button_held_on_both() -> void:
	await fresh()
	pull(0, RT, 1.0)
	await frames(3)
	pull(1, RT, 1.0)
	await frames(3)
	pull(0, RT, 0.0)
	await frames(3)
	same(said(), ["attack down"], "one press")
	pull(1, RT, 0.0)
	await frames(3)
	same(said(), ["attack up"], "that ends with the second")
	await done()


## A resting finger, a slow pull and a worn trigger. The point is 0.35 and it lets go at 0.27.
func test_a_trigger_is_one_press() -> void:
	await fresh()
	for a: Array in [[LT, "block"], [RT, "attack"]]:
		for v: float in [0.13, 0.2, 0.34, 0.2, 0.34, 0.0]:
			pull(0, a[0], v)
			await frames(1)
		same(said(), [], a[1] + ": a resting finger pulls nothing")
		for v: float in [0.36, 0.34, 0.36, 0.3, 0.4, 0.28, 0.36]:
			pull(0, a[0], v)
			await frames(2)
		same(said(), [a[1] + " down"], a[1] + ": wavering at the point is one press")
		pull(0, a[0], 0.26)
		await frames(2)
		same(said(), [a[1] + " up"], a[1] + ": and one end")
		for v: float in [1.0, 1.0, 0.24, 0.0, 0.36, 0.0]:
			pull(0, a[0], v)
			await frames(2)
		same(said(), [a[1] + " down", a[1] + " up", a[1] + " down", a[1] + " up"], a[1] + ": pulled twice is twice")
	await done()


func test_held_long_is_still_one_press() -> void:
	await fresh()
	for b: Array in [[JOY_BUTTON_BACK, "gear"], [JOY_BUTTON_START, "pause"], [JOY_BUTTON_A, "lock"]]:
		on(0, b[0], true)
		await frames(60)
		same(said(), [b[1] + " down"], "held for a second, " + b[1])
		on(0, b[0], false)
		await frames(3)
		same(said(), [b[1] + " up"], "and let go")
	await done()


## Quicker than a frame, on a machine that hitches: nothing is lost and nothing sticks.
func test_presses_inside_one_frame() -> void:
	await fresh()
	on(0, JOY_BUTTON_B, true)
	on(0, JOY_BUTTON_B, false)
	await frames(3)
	same(said(), ["dodge down", "dodge up"], "a tap inside one frame")
	on(0, JOY_BUTTON_B, true)
	await frames(3)
	on(0, JOY_BUTTON_B, false)
	on(0, JOY_BUTTON_B, true)
	await frames(3)
	same(said(), ["dodge down", "dodge up", "dodge down"], "let go and pressed again inside one frame")
	check(Pad.held("dodge"), "and held, as the thumb holds it")
	on(0, JOY_BUTTON_B, false)
	await frames(3)
	check(not Pad.held("dodge"), "until it lets go")
	await done()


## Somebody else may have dealt with an event before it gets here. What is down is what the controller says is down.
func test_a_swallowed_event_sticks_nothing() -> void:
	await fresh()
	hold(0, KINDS[3], true)
	on(0, JOY_BUTTON_B, true)
	await frames(3)
	said()
	var thief := Thief.new()
	add_child(thief)
	hold(0, KINDS[3], false)
	on(0, JOY_BUTTON_B, false)
	await frames(3)
	thief.queue_free()
	await frames(2)
	var now := said()
	now.sort()
	same(now, ["attack up", "dodge up"], "let go all the same")
	await done()


class Thief:
	extends Node

	func _input(e: InputEvent) -> void:
		if e is InputEventJoypadButton or e is InputEventJoypadMotion:
			get_viewport().set_input_as_handled()


## The other controller lies on the sofa: it does not shake for what the one in hand does.
func test_only_the_one_in_hand_shakes() -> void:
	await fresh()
	Settings.put("vibration", 100)
	Input.start_joy_vibration(0, 0.0, 0.0, 0.0)
	Input.start_joy_vibration(1, 0.0, 0.0, 0.0)
	await_input(1)
	await frames(3)
	Pad.rumble(0.5, 0.25, 0.1)
	same([Input.get_joy_vibration_strength(0), Input.get_joy_vibration_strength(1)], [Vector2.ZERO, Vector2(0.25, 0.5)], "the one last touched")
	await done()


func await_input(id: int) -> void:
	on(id, JOY_BUTTON_X, true)
	on(id, JOY_BUTTON_X, false)


## The rules alone, with a controller nobody has met yet.
func test_the_first_controller_was_never_away() -> void:
	var h := PadHold.new()
	check(h.hear(0, 0, true), "its very first press counts")
	same(h.news, [Vector2i(0, 1)] as Array[Vector2i], "and is told")
	h = PadHold.new()
	h.came(0)
	h.came(1)
	check(h.hear(1, 7, true), "so does that of a second one")
	same(h.gone(1), [7] as Array[int], "which takes along what it held")
	same([h.here(), h.news.size()], [[0] as Array[int], 0], "and nothing of it is told any more")
	h.gone(0)
	check(not h.hear(2, 1, true), "with none left, a new number is the old one back: what it holds waits")
	h.hear(2, 1, false)
	h.pass_time(PadHold.SETTLE)
	check(h.hear(2, 1, true), "until it is pressed anew")
	h.cover()
	h.uncover()
	check(not h.hear(3, 0, true), "one that is met as the game comes back waits like the others")


# In the running game


## Whatever is held when the controller is back, the pause it caused stays until the player ends it.
func test_the_pause_of_a_lost_controller_stays() -> void:
	var m := await start()
	await fresh()
	for b: Array in [["B", JOY_BUTTON_B], ["A", JOY_BUTTON_A], ["Menu", JOY_BUTTON_START]]:
		on(0, JOY_BUTTON_X, true) # in use, and nothing near to use it on
		await frames(3)
		on(0, JOY_BUTTON_X, false)
		await frames(3)
		went(0)
		await frames(20)
		same([m.hud.screen, m.hud._notice.text.contains("controller")], ["pause", true], "gone: the game waits and says so")
		back(0, on.bind(0, b[1], true))
		await frames(LATER)
		same([m.hud.screen, m.hud._notice.text], ["pause", ""], b[0] + " held on return leaves the pause as it is")
		on(0, b[1], false)
		await frames(5)
		same([m.hud.screen, get_tree().paused], ["pause", true], b[0] + " let go does not end it either")
		await tap(b[1])
		await frames(3)
		same([m.hud.screen, m.player.controls], ["", true], b[0] + " pressed anew does")
	await done()
	await stop(m)


## Lost inside a page, the light stands on something that can be bought, made or closed. The press that says that somebody
## is there again does nothing else (web: PadReturn). Until then the page says that the controller was lost.
func test_lost_inside_a_page_the_first_press_only_answers() -> void:
	var m := await start()
	await fresh()
	for what: Array in [[JOY_BUTTON_A, 0], [JOY_BUTTON_B, 0], [JOY_BUTTON_DPAD_DOWN, 0], [JOY_BUTTON_A, 1]]:
		await tap(JOY_BUTTON_START)
		await frames(3)
		var at := lit()
		went(0)
		await frames(5)
		# held on return, or not: that is no answer yet
		back(0, on.bind(0, JOY_BUTTON_A, true) if what[1] else Callable())
		await frames(LATER)
		on(0, JOY_BUTTON_A, false)
		await frames(3)
		check(Pad.missing and m.hud._notice.text.contains("controller"), "back, and the page still says so")
		await tap(what[0])
		await frames(3)
		same([m.hud.screen, lit(), Pad.missing, m.hud._notice.text], ["pause", at, false, ""], "%s answers, and that is all" % Pad.NAMES[Pad._from[what[0]]])
		await tap(JOY_BUTTON_B)
		await frames(3)
		same(m.hud.screen, "", "the next press is the player's")
	await done()
	await stop(m)


## Whoever answers in another way has answered: no press is lost after it.
func test_lost_inside_a_page_and_answered_by_a_key_or_the_stick() -> void:
	var m := await start()
	await fresh()
	for how in ["a key", "the stick", "a light pull"]:
		await tap(JOY_BUTTON_START)
		await frames(3)
		went(0)
		await frames(5)
		back(0)
		await frames(LATER)
		match how:
			"a key":
				for down: bool in [true, false]:
					var e := InputEventKey.new()
					e.physical_keycode = KEY_F9
					e.pressed = down
					Input.parse_input_event(e)
			"the stick":
				var at := lit()
				pull(0, JOY_AXIS_LEFT_Y, 1.0)
				await frames(3)
				pull(0, JOY_AXIS_LEFT_Y, 0.0)
				check(lit() != at, "the stick moves the light at once")
			"a light pull":
				pull(0, RT, 0.4)
				await frames(3)
				pull(0, RT, 0.0)
		await frames(3)
		check(not Pad.missing, how + " answers")
		await tap(JOY_BUTTON_B)
		await frames(3)
		same(m.hud.screen, "", "after %s B is B" % how)
	await done()
	await stop(m)


func test_the_d_pad_held_on_return_moves_nothing() -> void:
	var m := await start()
	await fresh()
	m.show_screen("options")
	await frames(5)
	await tap(JOY_BUTTON_DPAD_DOWN)
	var at := get_viewport().gui_get_focus_owner()
	var speed: int = Settings.value("look_speed")
	went(0)
	await frames(20)
	same(m.hud.screen, "options", "gone inside a page: the page stays")
	for way: JoyButton in [JOY_BUTTON_DPAD_DOWN, JOY_BUTTON_DPAD_UP, JOY_BUTTON_DPAD_RIGHT, JOY_BUTTON_DPAD_LEFT]:
		back(0, on.bind(0, way, true))
		await frames(90)
		same(get_viewport().gui_get_focus_owner(), at, "held on return, no row is left")
		same(Settings.value("look_speed"), speed, "and nothing is changed")
		on(0, way, false)
		await frames(3)
		went(0)
		await frames(5)
	back(0)
	await frames(LATER)
	await tap(JOY_BUTTON_DPAD_DOWN)
	same(get_viewport().gui_get_focus_owner(), at, "pressed anew it answers")
	await tap(JOY_BUTTON_DPAD_DOWN)
	check(get_viewport().gui_get_focus_owner() != at, "and then it moves on")
	await done()
	await stop(m)


## Running as the controller went, and running on as it came back: the menu must not run round by itself. In play the stick
## walks at once, because it only says where the thumb is.
func test_a_stick_held_on_return_moves_no_row() -> void:
	var m := await start()
	await fresh()
	pull(0, JOY_AXIS_LEFT_Y, -1.0)
	await frames(20)
	check(Input.get_axis("move_forward", "move_back") < -0.9, "walking")
	went(0)
	await frames(20)
	same([m.hud.screen, Input.get_axis("move_forward", "move_back")], ["pause", 0.0], "gone: the game waits and nobody walks")
	var first := get_viewport().gui_get_focus_owner()
	back(0, pull.bind(0, JOY_AXIS_LEFT_Y, -1.0))
	for v: float in [-1.0, -0.96, -0.99, -0.7, -1.0]:
		await frames(20)
		pull(0, JOY_AXIS_LEFT_Y, v)
	await frames(20)
	same(get_viewport().gui_get_focus_owner(), first, "the first row is still lit")
	await tap(JOY_BUTTON_B)
	await frames(3)
	check(m.hud.screen == "" and Input.get_axis("move_forward", "move_back") < -0.9, "back in play the held stick walks")
	m.show_screen("pause")
	pull(0, JOY_AXIS_LEFT_Y, 0.0)
	await frames(5)
	first = get_viewport().gui_get_focus_owner()
	pull(0, JOY_AXIS_LEFT_Y, 1.0)
	await frames(5)
	check(get_viewport().gui_get_focus_owner() != first, "let go and pushed again it moves the menu")
	await done()
	await stop(m)


## A thumb that is running down a page as the console's menu opens, on a console that still shows the game what it holds.
func test_a_page_does_not_run_on_under_the_consoles_menu() -> void:
	var m := await start()
	await fresh()
	m.show_screen("options")
	await frames(5)
	for how: Array in [[on.bind(0, JOY_BUTTON_DPAD_DOWN, true), on.bind(0, JOY_BUTTON_DPAD_DOWN, false)], [pull.bind(0, JOY_AXIS_LEFT_Y, 1.0), pull.bind(0, JOY_AXIS_LEFT_Y, 0.0)]]:
		(how[0] as Callable).call()
		check(await moves(60) > 2, "held, it runs down the page")
		guide(true)
		await frames(2)
		same(await moves(60), 0, "under the console's menu no row moves")
		guide(false)
		same(await moves(60), 0, "nor after it, while the thumb stays")
		(how[1] as Callable).call()
		await frames(5)
		(how[0] as Callable).call()
		same(await moves(5), 1, "pushed anew it moves on")
		(how[1] as Callable).call()
		await frames(5)
	await done()
	await stop(m)


## Menu and B in one moment: the page that Menu opens stays, and the B is used up.
func test_a_page_opened_by_the_first_of_two_presses() -> void:
	var m := await start()
	await fresh()
	on(0, JOY_BUTTON_START, true)
	on(0, JOY_BUTTON_B, true)
	await frames(4)
	same(m.hud.screen, "pause", "the page is there")
	on(0, JOY_BUTTON_START, false)
	on(0, JOY_BUTTON_B, false)
	await frames(4)
	same(m.hud.screen, "pause", "and stays")
	await done()
	await stop(m)


## The web game asks whether LB is down, not when it went down.
func test_LB_held_while_a_page_opens_and_closes() -> void:
	var m := await start()
	await fresh()
	on(0, JOY_BUTTON_LEFT_SHOULDER, true)
	await frames(3)
	m.show_screen("pause")
	await frames(5)
	await tap(JOY_BUTTON_B)
	await frames(3)
	same(m.hud.screen, "", "B closes the page")
	said()
	await tap(JOY_BUTTON_B)
	same(said(), ["heal down", "heal up"], "LB is still LB")
	on(0, JOY_BUTTON_LEFT_SHOULDER, false)
	await frames(3)
	same(said(), [], "and letting go of it steps nothing")
	on(0, JOY_BUTTON_LEFT_SHOULDER, true)
	await frames(3)
	m.show_screen("pause")
	on(0, JOY_BUTTON_LEFT_SHOULDER, false)
	await frames(5)
	await tap(JOY_BUTTON_B)
	await frames(3)
	said()
	await tap(JOY_BUTTON_B)
	same(said(), ["dodge down", "dodge up"], "let go inside the page it is not")
	on(0, JOY_BUTTON_LEFT_SHOULDER, true)
	await frames(3)
	m.show_screen("pause")
	m.show_screen("")
	on(0, JOY_BUTTON_LEFT_SHOULDER, false)
	await frames(3)
	same(said(), [], "a page has used it up: it is no tap any more")
	await done()
	await stop(m)


## A finger on A as the console's menu opens: the row under it is not chosen when the console takes the button away.
func test_A_taken_away_by_the_consoles_menu_chooses_nothing() -> void:
	var m := await start()
	await fresh()
	for before in [0, 3]: # both in one breath, and A first
		m.show_screen("pause")
		await frames(5)
		if before:
			on(0, JOY_BUTTON_A, true)
			await frames(before)
		var was := m.hud.screen # whether a row acts when A goes down or when it is let go is for the menus to say
		guide(true)
		if not before:
			on(0, JOY_BUTTON_A, true)
		await frames(3)
		on(0, JOY_BUTTON_A, false)
		await frames(3)
		guide(false)
		await frames(LATER)
		same(m.hud.screen, was, "nothing was chosen by A going away")
	await tap(JOY_BUTTON_A)
	await frames(3)
	same(m.hud.screen, "", "until A is pressed in the game")
	await done()
	await stop(m)


func test_a_held_trigger_swings_no_second_time() -> void:
	var m := await start()
	await fresh()
	pull(0, RT, 1.0)
	await frames(3)
	pull(0, RT, 0.0)
	await frames(3)
	check(m.player.swing_left() > 0.0, "RT swings")
	await frames(80)
	var swings := [0]
	m.player.swung.connect(func(_a: Variant = null, _b: Variant = null) -> void: swings[0] += 1)
	pull(0, RT, 1.0)
	await frames(40)
	same(m.player.action, "charge", "held, it winds up a heavy blow")
	went(0)
	await frames(3)
	same(m.hud.screen, "pause", "gone in the middle of it")
	back(0, pull.bind(0, RT, 1.0))
	await frames(LATER)
	await tap(JOY_BUTTON_B)
	await frames(80) # the swing it was in comes to its end
	check(m.hud.screen == "" and m.player.controls and m.player.swing_left() <= 0.0, "back in play with RT still held: the arm rests")
	pull(0, RT, 0.0)
	await frames(6)
	same([swings[0], m.player.action], [0, ""], "nor did the blow it was winding up fall by itself")
	pull(0, RT, 1.0)
	await frames(3)
	pull(0, RT, 0.0)
	await frames(3)
	check(m.player.swing_left() > 0.0, "pulled again it swings")
	await done()
	await stop(m)


## "Press a button" in Settings takes a press, not a thumb that lay there as the controller came back.
func test_a_page_that_waits_for_a_button_takes_no_held_one() -> void:
	await fresh()
	var got: Array[int] = []
	Pad.listen(func(code: int) -> void: got.append(code))
	went(0)
	await frames(5)
	back(0, on.bind(0, JOY_BUTTON_Y, true))
	await frames(LATER)
	same(got, [] as Array[int], "Y held on return is no answer")
	on(0, JOY_BUTTON_Y, false)
	await frames(3)
	await tap(JOY_BUTTON_Y)
	same(got, [3] as Array[int], "Y pressed is")
	Pad.stop_listening()
	await done()
