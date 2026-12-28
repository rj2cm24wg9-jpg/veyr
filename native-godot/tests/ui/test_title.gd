extends Suite
## The title stands over Hearthfen: continue the kept journey, or choose one of the five and begin another.
## B backs out of choosing and destroys nothing; a new journey sets the old one aside only on the explicit choice.


func _rows(m: Main) -> Array[String]:
	var out: Array[String] = []
	for b: Button in MenuFocus.buttons(m.hud._list):
		out.append(b.text)
	return out


func _choose(m: Main, row: String) -> bool:
	for i in 24:
		var on := get_viewport().gui_get_focus_owner() as Button
		if on and on.text.begins_with(row):
			await tap(JOY_BUTTON_A)
			return true
		await tap(JOY_BUTTON_DPAD_DOWN)
	return false


func test_choose_a_hero_and_continue_as_them() -> void:
	var m := await start()
	m._show_title()
	await frames(3)
	check(_rows(m).has("Begin"), "no journey kept yet: the title offers to begin")
	check(get_viewport().gui_get_focus_owner() != null, "a row is lit for the controller")
	check(await _choose(m, "New journey"), "new journey row reached")
	same(m.hud.screen, "heroes", "choosing stands")
	check(_rows(m).size() == 6, "the five, and a way back")
	await tap(JOY_BUTTON_B)
	same(m.hud.screen, "title", "B backs out of choosing")
	check(await _choose(m, "New journey"), "choosing again")
	check(await _choose(m, "Isolde"), "Isolde chosen")
	same(m.hud.screen, "", "into Hearthfen")
	same(PersonLook.of(m.player.chosen_look), &"isolde", "she is who walks")
	# quit and return: the kept journey is hers, whole
	Main.saving = true
	same(m.save(), OK, "saved")
	Main.saving = false
	var kept := SaveGame.read(Main.slot)
	await stop(m)
	var n := await start()
	n.restore(kept)
	n._kept_journey = true
	n._show_title()
	await frames(3)
	check(_rows(n).has("Continue"), "the title offers to continue")
	check(n.hud.journey.begins_with("Isolde"), "and says whose journey it is")
	check(await _choose(n, "Continue"), "continue chosen")
	same(n.hud.screen, "", "back in Hearthfen")
	same(PersonLook.of(n.player.chosen_look), &"isolde", "the same hero comes back")
	same(PersonLook.choice(n.player.chosen_look), Vector3i(0, 4, 3), "with her colours")
	await stop(n)


func test_a_new_journey_sets_the_old_aside_only_on_the_choice() -> void:
	var m := await start()
	m.player.be({"who": "edric", "body": 2, "hair": 2, "beard": 1, "skin": 0, "hairColor": 2, "coat": 1})
	m.player.bag.add("mat_wood", 7, true)
	Main.saving = true
	same(m.save(), OK, "the old journey kept")
	m._kept_journey = true
	m._show_title()
	await frames(3)
	check(await _choose(m, "New journey"), "choosing stands")
	await tap(JOY_BUTTON_B)
	same(m.hud.screen, "title", "B backs out")
	same(PersonLook.of(m.player.chosen_look), &"edric", "nothing changed by looking")
	same(m.player.bag.count_of("mat_wood"), 7, "and nothing was set aside")
	check(await _choose(m, "New journey"), "choosing again")
	check(await _choose(m, "Corin"), "Corin chosen, the explicit word")
	same(PersonLook.of(m.player.chosen_look), &"corin", "the new hero walks")
	same(m.player.bag.count_of("mat_wood"), 0, "from nothing")
	var aside := false
	for f in DirAccess.get_files_at(SaveGame.folder):
		aside = aside or f.contains("aside") or f.ends_with(".bak")
	check(aside, "the old journey is set aside, not destroyed")
	Main.saving = false
	await stop(m)


func test_an_old_save_without_a_choice_loads() -> void:
	var m := await start()
	var d := {"player": m.player.to_data()}
	d.player.erase("look")
	m.restore(d)
	same(PersonLook.of(m.player.chosen_look), &"hallam", "a journey saved before the choice is Hallam")
	await stop(m)


func test_play_together_stands_on_the_title() -> void:
	var m := await start()
	m._show_title()
	await frames(3)
	check(_rows(m).has("Play together"), "the title offers to play together, as the first playtest begins")
	check(await _choose(m, "Play together"), "the row is reached by controller")
	same(m.hud.screen, "together", "open my world, or find a friend's, stands")
	await tap(JOY_BUTTON_B)
	same(m.hud.screen, "title", "B comes back to the title, not into the game")
	check(_rows(m).has("Begin") or _rows(m).has("Continue"), "and the journey still waits there")
	await stop(m)
