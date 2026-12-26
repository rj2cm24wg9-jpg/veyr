extends "res://tests/controller/pad_suite.gd"
## Choosing the hero of a journey, with nothing but a controller.


func press_once(button: int) -> void:
	press(button, true)
	await frames(3)
	press(button, false)
	await frames(3)


func row() -> String:
	var b := lit()
	return b.text if b else ""


func page(m: Main) -> HeroScreen:
	return m.hud._list.find_children("*", "HeroScreen", true, false)[0]


func test_a_journey_asks_once_who_it_is() -> void:
	var m := await start()
	m._ask_who()
	same(m.hud.screen, "", "nobody plays: nobody is asked")
	m.asks_who = true
	m._ask_who()
	await frames(3)
	same([m.hud.screen, m.player.controls, row()], ["hero", false, "Hero"], "a journey with nobody yet asks")
	same(m.hud._title.text, HeroScreen.TITLE, "in the web game's words")
	for b: int in [JOY_BUTTON_B, JOY_BUTTON_START]:
		page(m)._light("who")
		await press_once(b)
		same([m.hud.screen, row()], ["hero", HeroScreen.CONFIRM], "no way out but waking up, which is shown")
	page(m)._light("who")
	for who: StringName in [&"edric", &"aldric", &"corin", &"isolde", &"hallam", &"edric"]:
		await press_once(JOY_BUTTON_DPAD_RIGHT)
		check(page(m)._figure.person.who == who and page(m).look == PersonLook.CAST[who], "right shows %s" % who)
	await press_once(JOY_BUTTON_DPAD_LEFT)
	await press_once(JOY_BUTTON_DPAD_LEFT)
	same(PersonLook.of(page(m).look), &"isolde", "left goes back, and round")
	var facing := page(m)._facing
	await press_once(JOY_BUTTON_RIGHT_SHOULDER)
	check(page(m)._facing > facing, "RB turns her about")
	for name_: String in ["Skin", "Hair", "Coat"]:
		await press_once(JOY_BUTTON_DPAD_DOWN)
		same(row(), name_, "down goes on")
		var was := page(m).look.duplicate()
		await press_once(JOY_BUTTON_DPAD_RIGHT)
		check(page(m).look != was and PersonLook.of(page(m).look) == &"isolde", "%s changes, she does not" % name_)
	check(m.player.figure.look.is_empty(), "nothing is settled yet")
	await press_once(JOY_BUTTON_DPAD_DOWN)
	same(row(), "Name", "then the name")
	await press_once(JOY_BUTTON_A)
	check(page(m)._board != null, "A opens the letters")
	await press_once(JOY_BUTTON_B)
	same([m.hud.screen, row()], ["hero", "Name"], "B leaves them")
	var look := page(m).look.duplicate()
	await press_once(JOY_BUTTON_DPAD_DOWN)
	await press_once(JOY_BUTTON_A)
	await frames(3)
	same([m.hud.screen, m.player.controls], ["", true], "she wakes")
	same([m.player.figure.look, m.player.to_data().look], [look, look], "as she was chosen, for good")
	m._ask_who()
	same(m.hud.screen, "", "and nobody asks again")
	m._begin_again()
	await frames(3)
	same([m.hud.screen, m.player.figure.look], ["hero", {}], "until a new journey begins")
	await stop(m)


func test_a_held_stick_takes_one_step() -> void:
	var m := await start()
	m.show_screen("hero")
	await frames(3)
	for v: float in [0.6, 0.8, 1.0]:
		pull(0, JOY_AXIS_LEFT_X, v)
		await frames(2)
	await frames(60)
	same(PersonLook.of(page(m).look), &"edric", "one push, one step")
	pull(0, JOY_AXIS_LEFT_X, 0.0)
	await frames(3)
	await stop(m)
