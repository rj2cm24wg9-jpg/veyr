extends Suite
## The cold open: a brand-new hero meets the deathless knight on the Kingsroad and wakes in Hearthfen
## marked, however it ends. Never on Continue, never twice, and nothing is counted against you.


func test_the_knight_stands_on_the_kingsroad() -> void:
	var m := await start()
	m.start_cold_open()
	await frames(3)
	check(m._cold != null, "the knight stands")
	same(m._cold.kind, "undead_knight", "a dead knight")
	check(m._cold.hp > 100000.0, "deathless: no new hero brings him down")
	check(m.player.global_position.distance_to(m._cold.global_position) > 5.0, "down the road from the hero")
	check(m.player.global_position.x > 90.0, "out at the gate, not in the village")
	same(m._next().title, "The Kingsroad, at night", "no Hearthfen errand on screen")
	m.end_cold_open()
	await frames(2)
	check(m._cold == null, "the knight is gone on waking")
	check(m.player.global_position.distance_to(Vector3(-7.4, 0.1, -11.3)) < 1.0, "wakes by the bed in Hearthfen")
	same(m.player.hp, float(m.player.progress.max_hp()), "whole again")
	check(m.player.progress.marks.has("cold_open"), "marked")
	check(m.player.progress.kills.is_empty(), "nothing counted against you")
	await stop(m)


func test_struck_down_wakes_marked_not_dead() -> void:
	var m := await start()
	m.start_cold_open()
	await frames(3)
	m.player.hp = 1.0
	m.player.safe = 0.0
	m.player.take_hit(999, m._cold.global_position, "the knight")
	await frames(3)
	check(m._cold == null, "the scene ends")
	check(m.player.hp > 0.0, "not left dead on the road")
	check(m.player.progress.marks.has("cold_open"), "marked")
	await stop(m)


func test_never_twice_and_never_for_a_veteran() -> void:
	var m := await start()
	check(not m._maybe_cold_open(), "headless: tests look at the village, no scene forced")
	m.player.progress.mark("cold_open")
	m.start_cold_open()
	m.end_cold_open()
	await frames(2)
	# the mark is kept in the save, so Continue never replays it
	var kept := m.snapshot()
	var n := await start()
	n.restore(kept)
	check(n.player.progress.marks.has("cold_open"), "the mark survives save and Continue")
	check(n._cold == null, "and no knight stands")
	near((n.world.get_node("PaintedDusk") as PaintedDusk).hour, 7.5, 0.05, "Continue keeps the world's hour, as the web realm keeps it")
	await stop(n)
	await stop(m)


func test_an_old_save_loads_unmarked() -> void:
	var m := await start()
	var d := {"player": m.player.to_data()}
	m.restore(d)
	check(not m.player.progress.marks.has("cold_open"), "an older journey is untouched")
	check(m._cold == null, "no scene forced on it")
	await stop(m)


func test_the_fade_shuts_and_opens_at_the_web_pace() -> void:
	var f := Fade.new()
	add_child(f)
	var done := [0]
	f.then(func() -> void: done[0] += 1)
	check(f.busy(), "the eyes are shutting")
	f._process(0.1)
	near(f._face.color.a, 0.32, 0.001, "a tenth of a second is 3.2 of the fade, as the web game has it")
	same(done[0], 0, "nothing happens before the black")
	f._process(1.0)
	same(done[0], 1, "what was asked for happens behind the black, once")
	check(f.busy(), "and the eyes are opening again")
	f._process(1.0)
	check(not f.busy(), "open, and nothing stands over the game")
	same(done[0], 1, "and it does not happen twice")
	f.queue_free()


func test_b_opens_the_eyes_at_once() -> void:
	var f := Fade.new()
	add_child(f)
	var done := [0]
	f.then(func() -> void: done[0] += 1)
	f._process(0.1)
	f.finish() # B
	same(done[0], 1, "what was behind the black still happens")
	check(not f.busy(), "and the eyes are open now, not in a third of a second")
	f.finish()
	same(done[0], 1, "a second B does nothing twice")
	f.queue_free()


func test_b_on_the_kingsroad_skips_to_waking() -> void:
	var m := await start()
	m.start_cold_open()
	await frames(3)
	m._on_action("dodge", true) # B
	await frames(2)
	check(m._cold == null, "the scene is skipped")
	check(m.player.progress.marks.has("cold_open"), "and the waking is the same waking, marked")
	check(m.player.hp > 0.0, "whole, nothing counted against you")
	near((m.world.get_node("PaintedDusk") as PaintedDusk).hour, 7.5, 0.05, "and it is morning, B or no B")
	await stop(m)


func test_the_road_is_night_and_waking_is_morning() -> void:
	Settings.put("preset", "performance") # the plain keys are Low's, as the web game draws them
	var m := await start()
	var light := m.world.get_node("PaintedDusk") as PaintedDusk
	near(light.hour, 6.6, 0.05, "a new game begins at 6.6, as the web game's does")
	var dusk_sky := light._sky_paint.sky_top_color
	m.start_cold_open()
	await frames(3)
	near(light.hour, 23.5, 0.05, "the road stands at half past eleven, as the web game cuts its clock")
	near(light._sun.light_energy, 0.069 * 1.25, 0.01, "the first night's full moon on the day keys' faint night light, eased between 20.6 and 24")
	check(light._sky_paint.sky_top_color != dusk_sky and light._sky_paint.sky_top_color.get_luminance() < 0.1, "and the sky has gone dark with it")
	check(m.player.camera.environment == null, "the night road keeps the world's sky, not the deep's gloom")
	near(light._env.tonemap_exposure, 0.578 * Settings.part("brightness"), 0.01, "the night keys' own exposure")
	Settings.put("brightness", 150)
	near(light._env.tonemap_exposure, 0.578 * 1.5, 0.01, "brightness scales the night exposure, not the dusk's")
	near(light.hour, 23.5, 0.05, "and brightness does not move the hour")
	Settings.put("brightness", 100)
	m.end_cold_open()
	await frames(2)
	near(light.hour, 7.5, 0.05, "waking cuts the light to half past seven, as the web game does")
	check(light._sun.visible, "the sun is up when the eyes open")
	near(light._sun.light_energy, 2.336, 0.01, "the web day keys' strength at 7.5, eased between 6.2 and 7.6")
	check(light._sky_paint.sky_top_color != dusk_sky, "and the sky has gone pale with it")
	check(light._sun.rotation_degrees.x < -10.0 and light._sun.rotation_degrees.x > -20.0, "a morning sun, up but not high")
	await stop(m)
	Settings.reset("Picture")


func test_after_dark_the_key_light_is_the_moon() -> void:
	# the web rule whole (look/daylight.ts keyShare, engine/sky-phase.ts moonPhase/moonlight)
	same(PaintedDusk.key_share(20.0), {"moon": false, "k": 1.0}, "by day the key light is the sun's")
	same(PaintedDusk.key_share(-20.0), {"moon": true, "k": 1.0}, "after dark it is the moon's")
	var was := PaintedDusk.key_share(-4.0)
	for i in 81:
		var now := PaintedDusk.key_share(-4.0 + i * 0.1)
		if now.moon != was.moon:
			check(now.k < 0.01 and was.k < 0.01, "the change of hands happens while neither shines")
		was = now
	near(PaintedDusk.moon_phase(1, 20.0).lit, 1.0, 0.001, "a new world's first night is full")
	same(PaintedDusk.moon_phase(1, 23.9), PaintedDusk.moon_phase(2, 0.1), "and the shape holds through midnight")
	var month: Array = []
	for i in PaintedDusk.MOON_MONTH:
		month.append(PaintedDusk.moon_phase(1 + i, 20.0).lit)
	check(month[1] < month[0] and month[-1] > month[-2], "it wanes after full and waxes back")
	same(PaintedDusk.moon_phase(1 + PaintedDusk.MOON_MONTH, 20.0), PaintedDusk.moon_phase(1, 20.0), "and the month comes round")
	same(PaintedDusk.moonlight(0.0, 0.0), {"key": 1.0, "fill": 1.0}, "by day the moon leaves the light alone")
	var dark := PaintedDusk.moonlight(0.0, 1.0)
	var full := PaintedDusk.moonlight(1.0, 1.0)
	check(dark.key < 1.0 and full.key > 1.0 and dark.fill < full.fill, "a new moon dims the night, a full one lifts it")
	# and in the running game: midnight on the first night, the light stands over the trees
	Settings.put("preset", "performance") # the plain keys are Low's, as the web game draws them
	var m := await start()
	var light := m.world.get_node("PaintedDusk") as PaintedDusk
	light.day = 2 # midnight after the first evening: still the first night, still full
	light.set_hour(0.0)
	near(light._sun.light_energy, 0.06 * 1.25, 0.005, "full moon at midnight on the plain night key")
	near(light._env.ambient_light_energy, 0.16 * 1.05, 0.005, "and the sky fill lifted with it")
	check(light._sun.global_transform.basis.z.y > 0.4, "the moonlight comes from above, not under the ground")
	light.day = 6 # the new moon's midnight
	light.set_hour(0.0)
	near(light._sun.light_energy, 0.06 * 0.45, 0.005, "a new moon leaves the lamps to do the work")
	light.day = 0 # an older journey, no day kept: the web solo game reads its missing day as 0
	light.set_hour(0.0)
	near(light._sun.light_energy, 0.06 * 0.85, 0.005, "and no day is guessed at for it")
	light.set_hour(12.5)
	near(light._sun.light_energy, 2.6, 0.01, "by day the sun keeps its plain key, moon or none")
	m._deep_light(true)
	light.set_hour(0.0)
	check(not light._sun.visible, "in the deep the moon is put out with the sun")
	m._deep_light(false)
	await stop(m)
	Settings.reset("Picture")


func test_balanced_and_above_the_sun_keeps_its_lead() -> void:
	# the web rule whole (look/daylight.ts daylight + SKY_FILL, Game.ts updateLighting above Low)
	var noon := PaintedDusk.daylight(12.5)
	near(noon.sun, 1.2, 0.001, "at noon the sun's share is 1.2 of the plain key")
	near(noon.hemi, 0.4, 0.001, "and the shade is turned down to 0.4")
	near(noon.ev, 0.75, 0.001, "and the lens opens three quarters of a stop")
	near(PaintedDusk.daylight(0.0).sun, 30.0, 0.001, "at midnight the moon's key is thirty of the faint night key")
	near(PaintedDusk.daylight(9.0).ev, 0.75, 0.001, "and the shares ease between the keys, never pop")
	var m := await start()
	var light := m.world.get_node("PaintedDusk") as PaintedDusk
	Settings.put("preset", "performance") # Low: the plain keys whole
	light.set_hour(12.5)
	near(light._sun.light_energy, 2.6, 0.01, "on Performance the noon sun is the plain key")
	near(light._env.tonemap_exposure, 0.97 * Settings.part("brightness"), 0.01, "and the lens stays shut")
	var plain_fill := light._env.ambient_light_color
	Settings.put("preset", "balanced")
	near(light._sun.light_energy, 2.6 * 1.2, 0.01, "on Balanced the sun is given its lead back")
	near(light._env.ambient_light_energy, 0.85 * 0.4, 0.01, "and the shade is turned down under it")
	near(light._env.tonemap_exposure, 0.97 * pow(2.0, 0.75) * Settings.part("brightness"), 0.01, "and the lens opens to suit")
	check(light._env.ambient_light_color.b > plain_fill.b and light._env.ambient_light_color.r < plain_fill.r, "and the fill is taken from the blue of the sky")
	light.day = 2
	light.set_hour(0.0)
	near(light._sun.light_energy, 0.06 * 30.0 * 1.25, 0.01, "after dark the full moon carries the key at its share")
	near(light._env.ambient_light_energy, 0.16 * 2.4 * 1.05, 0.01, "and the night fill with it")
	m._deep_light(true)
	light.set_hour(12.5)
	near(light._env.tonemap_exposure, 0.97 * Settings.part("brightness"), 0.01, "in the deep the lens stays shut: its own gloom, as a roofed place")
	m._deep_light(false)
	await stop(m)
	Settings.reset("Picture")


func test_the_clock_runs_at_the_web_pace() -> void:
	var m := await start()
	var light := m.world.get_node("PaintedDusk") as PaintedDusk
	light.set_hour(7.5)
	m._run_clock(90.0)
	near(light.hour, 8.5, 0.001, "an hour of the day lasts 90 seconds of play")
	m._run_clock(90.0 * 16.0)
	near(light.hour, 0.5, 0.001, "and the day wraps round midnight")
	check(light._sky_paint.sky_top_color.get_luminance() < 0.1, "the light follows the hour into the night")
	Settings.put("brightness", 150)
	near(light._env.tonemap_exposure, 0.56 * 1.5, 0.02, "brightness scales the exposure at every hour")
	Settings.put("brightness", 100)
	await stop(m)


func test_the_clock_waits_at_the_title() -> void:
	var m := await start()
	var light := m.world.get_node("PaintedDusk") as PaintedDusk
	light.set_hour(12.0)
	m.show_screen("title")
	m._run_clock(900.0)
	same(light.hour, 12.0, "the world's hour waits behind the title")
	near(light._lit, PaintedDusk.TITLE_HOUR, 0.001, "and the title stands in its own morning light")
	m.show_screen("")
	near(light._lit, 12.0, 0.001, "back in the world, its own hour's light returns")
	m.show_screen("pause")
	m._run_clock(90.0)
	near(light.hour, 13.0, 0.001, "with friends in the world the clock runs behind menus; alone the tree itself waits")
	await stop(m)


func test_the_hour_is_kept_and_old_saves_begin_at_dawn() -> void:
	var m := await start()
	m.hour = 19.25
	var kept := m.snapshot()
	same(kept.hour, 19.25, "the world's hour is kept in the save")
	var n := await start()
	n.restore(kept)
	same(n.hour, 19.25, "and Continue stands at that hour")
	n.restore({"player": n.player.to_data()})
	same(n.hour, 6.6, "an older save has no hour and begins at 6.6")
	n.restore({"player": n.player.to_data(), "hour": "teatime"})
	same(n.hour, 6.6, "and a broken hour is not believed")
	await stop(n)
	await stop(m)


func test_the_clock_runs_in_the_deep_without_lighting_it() -> void:
	var m := await start()
	var light := m.world.get_node("PaintedDusk") as PaintedDusk
	m.hour = 12.0
	m._deep_light(true)
	m._run_clock(90.0)
	near(light.hour, 13.0, 0.001, "the clock runs underground, as the web game's does")
	check(not light._sun.visible, "but the sun stays put out in the deep")
	m._deep_light(false)
	m._run_clock(0.0)
	check(light._sun.visible, "and stands again under the sky")
	await stop(m)


func test_a_guest_keeps_the_hosts_hour() -> void:
	var m := await start()
	m.hour = 10.0
	m.coop.hear_hour(10.05)
	same(m.hour, 10.0, "a small drift is left alone, as the web heartbeat leaves it")
	m.coop.hear_hour(22.0)
	same(m.hour, 22.0, "a real drift is put right by the host's hour")
	m.coop.hear_hour(0.05)
	same(m.hour, 0.05, "round midnight too")
	m.coop.hear_hour("teatime")
	same(m.hour, 0.05, "and nonsense is not believed")
	m.coop.hear_hour([22.0, 4])
	same(m.hour, 22.0, "the host tells the day with the hour")
	same(m.day, 4, "and the guest keeps the host's day outright")
	m.coop.hear_hour([22.02, 4])
	same(m.day, 4, "a midnight counted at home is never counted twice by the telling")
	await stop(m)


func test_the_day_is_counted_at_midnight_and_kept() -> void:
	var m := await start()
	same(m.day, 1, "a new game begins on its first day, as a new web world does")
	m.hour = 23.9
	m._run_clock(18.0) # a fifth of an hour: past midnight
	near(m.hour, 0.1, 0.001, "the hour wraps")
	same(m.day, 2, "and the day is counted, as vm_tick counts it")
	m._rest_at_bedroll()
	near(m.hour, 6.6, 0.001, "the small hours sleep to morning")
	same(m.day, 2, "of the same day already: rest does not count it twice")
	var kept := m.snapshot()
	same(kept.day, 2, "the day is kept in the save")
	var n := await start()
	n.restore(kept)
	same(n.day, 2, "and Continue stands on that day")
	n.restore({"player": n.player.to_data(), "hour": 23.9})
	same(n.day, 0, "an older save kept no day, and none is guessed for it")
	n._run_clock(18.0)
	same(n.day, 0, "nor does a midnight invent one")
	n.restore({"player": n.player.to_data(), "hour": 12.0, "day": "teatime"})
	same(n.day, 0, "and a broken day is not believed")
	await stop(n)
	await stop(m)


func test_rest_at_the_bedroll_sleeps_the_night_through() -> void:
	var m := await start()
	m.player.global_position = m.bedroll_at() + Vector3(0, 0.1, 1.2)
	await frames(3)
	same(m._near().get("label", ""), "Rest (your bedroll)", "X is offered at your bedroll in Hearthfen")
	m.hour = 23.0
	m.player.hp = 3.0
	m.player.stamina = 0.0
	m.player.mana = 0.0
	m._near().act.call()
	near(m.hour, 6.6, 0.001, "past six in the evening, rest sleeps through to 6.6")
	same(m.player.hp, float(m.player.progress.max_hp()), "mended whole")
	same(m.player.stamina, float(m.player.progress.max_stamina()), "wind back")
	same(m.player.mana, float(m.player.progress.max_mana()), "mana back")
	same(m.hud._line.text, "You rest. Mended.", "and it is said")
	var light := m.world.get_node("PaintedDusk") as PaintedDusk
	check(light._sun.visible and light._sky_paint.sky_top_color.get_luminance() > 0.1, "morning light when the eyes open")
	await frames(3)
	same(m.hud._clock.text, "06:36", "and the HUD clock tells the new hour")
	var kept := m.snapshot()
	var n := await start()
	n.restore(kept)
	near(n.hour, 6.6, 0.001, "the slept hour is kept in the save")
	await stop(n)
	await stop(m)


func test_a_day_rest_is_a_nap_and_early_hours_sleep_to_morning() -> void:
	var m := await start()
	m.hour = 10.0
	m._rest_at_bedroll()
	near(m.hour, 12.0, 0.001, "by day, rest is two hours on")
	same(m.day, 1, "and the day does not move")
	m.hour = 18.0
	m._rest_at_bedroll()
	near(m.hour, 20.0, 0.001, "six in the evening itself is still a nap, as the web rule has it")
	same(m.day, 1, "still the same day")
	m.hour = 19.0
	m._rest_at_bedroll()
	near(m.hour, 6.6, 0.001, "past six, rest sleeps through to morning")
	same(m.day, 2, "and it is a new day, as vm_rest counts it")
	m.hour = 5.0
	m._rest_at_bedroll()
	near(m.hour, 6.6, 0.001, "before six in the morning, rest sleeps to 6.6")
	same(m.day, 2, "of the day already begun")
	await stop(m)


func test_rest_with_others_about_mends_but_the_clock_holds() -> void:
	var m := await start()
	m.hour = 23.0
	m.player.hp = 3.0
	Net.roster = {1: {}, 2: {}} # a friend is in the world with us
	m._rest_at_bedroll()
	same(m.player.hp, float(m.player.progress.max_hp()), "still mended whole")
	near(m.hour, 23.0, 0.001, "but the shared clock is not moved under a friend")
	same(m.hud._line.text, "Others are about. The world's clock keeps its own time.", "and it is said why")
	Net.roster = {}
	await stop(m)


func test_a_second_tap_while_the_eyes_shut_does_not_sleep_twice() -> void:
	var m := await start()
	m.hour = 23.0
	m._fade.then(func() -> void: pass) # the eyes are already shutting
	m._rest_at_bedroll()
	near(m.hour, 23.0, 0.001, "no second sleep behind the same fade")
	m._fade.finish()
	await stop(m)


func test_your_first_chest_opens_once() -> void:
	var m := await start()
	m.player.global_position = m.chest_at() + Vector3(0, 0.1, 1.2)
	await frames(3)
	same(m._near().get("label", ""), "Open your chest", "X is offered at your chest by the bedroll")
	var bandages := m.player.bag.count_of("cons_bandage")
	var fibre := m.player.bag.count_of("mat_fibre")
	var wood := m.player.bag.count_of("mat_wood")
	m._near().act.call()
	same(m.player.bag.count_of("cons_bandage"), bandages + 2, "two bandages, as the web chest keeps")
	same(m.player.bag.count_of("mat_fibre"), fibre + 2, "two fibre")
	same(m.player.bag.count_of("mat_wood"), wood + 1, "one wood")
	check(m.player.progress.marks.has("chest"), "and it is spent for this hero")
	m._open_first_chest()
	same(m.player.bag.count_of("cons_bandage"), bandages + 2, "never a second chest")
	check(m._near().get("label", "") != "Open your chest", "and it is not offered again")
	var kept := m.snapshot()
	var n := await start()
	n.restore(kept)
	check(n.player.progress.marks.has("chest"), "the opened chest is kept in the save")
	await stop(n)
	await stop(m)


func test_the_chest_stays_shut_until_the_bandages_fit() -> void:
	var m := await start()
	m.player.bag.add("cons_bandage", 4) # up to the healing cap, whatever the starter kit held
	same(m.player.bag.room_for("cons_bandage"), 0, "no room for another bandage")
	m._open_first_chest()
	check(not m.player.progress.marks.has("chest"), "the chest is not spent while it stays shut")
	same(m.hud._line.text, "You can carry only 4 healing items.", "and it says why, as the web game does")
	await stop(m)


func test_a_guest_opens_their_own_chest() -> void:
	var m := await start()
	m.coop.visiting = true # in a friend's world: the flag is this hero's own, as the web member flag is
	m._open_first_chest()
	check(m.player.progress.marks.has("chest"), "a guest's chest is their own to open, once")
	m.coop.visiting = false
	await stop(m)
