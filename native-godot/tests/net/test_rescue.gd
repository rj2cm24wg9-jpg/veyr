extends Hosted
## Being down and helping, as it goes in the middle of a fight: with the controller, and with the world going on.


## Bea lies a step away, and we stand by her.
func fallen() -> Main:
	var m := await together()
	m.set_down(HERE, PI)
	bea_lies(m)
	await frames(4)
	same(m.hud._prompt.text, "Revive Bea (hold)", "somebody to help")
	return m


## Or she stands there, well.
func beside() -> Main:
	var m := await together()
	m.set_down(HERE, PI)
	tell(m, HERE + Vector3(0, 0, -1.5))
	await frames(4)
	return m


## Time goes by, and Bea is still there. Whoever says nothing for 6 s of the real clock is out (Friend.LIVE), and a slow machine
## takes longer than that.
func beside_her(m: Main, n: int) -> void:
	for i in n:
		if i % 15 == 0:
			tell(m, HERE + Vector3(0, 0, -1.5))
		await get_tree().physics_frame


func bea_lies(m: Main) -> void:
	tell(m, HERE + Vector3(0, 0, -1.5), 0.0)
	m.coop.rescue.rule = Downed.new()
	m.coop.rescue.asked(BEA, "down", 0, 0.0)


## Pressed in the middle of something else and held: it counts as soon as the hands are free.
func test_a_button_pressed_too_soon_counts() -> void:
	var m := await fallen()
	var p := m.player
	var r := m.coop.rescue
	JourneyAid.give("wpn_stone_knife")
	JourneyAid.wear("wpn_stone_knife")
	press(JOY_BUTTON_X, false)
	axis(JOY_AXIS_TRIGGER_RIGHT, 1.0)
	await frames(6)
	axis(JOY_AXIS_TRIGGER_RIGHT, 0.0) # held longer it would be the heavy blow
	await frames(2)
	check(p.swing_left() > 0.1, "in the middle of a swing")
	press(JOY_BUTTON_X, true)
	await frames(4)
	same(r.helping, 0, "nobody kneels while the hands are at that")
	await frames(40)
	same(r.helping, BEA, "but then they do, the button still held")
	await frames(200)
	check(m.hud._line.text == "You pull Bea to their feet." and r.helping == 0, "and see it through: " + m.hud._line.text)
	await frames(60)
	bea_lies(m)
	await frames(60)
	same(r.helping, 0, "a button that has done its work does no more, however long it is held")
	press(JOY_BUTTON_X, false)
	# on the way there
	m.set_down(HERE + Vector3(0, 0, 5), PI)
	await frames(4)
	same(m.hud._prompt.text, "", "too far off")
	press(JOY_BUTTON_X, true)
	await frames(10)
	same(r.helping, 0, "nobody to help yet")
	axis(JOY_AXIS_LEFT_Y, -1.0)
	for i in 120:
		await frames(1)
		if m.hud._prompt.text:
			break
	axis(JOY_AXIS_LEFT_Y, 0.0)
	await frames(30)
	check(r.helping == BEA and m.hud._line.text != "You let go.", "whoever ran there with the button held kneels: %d, %s" % [r.helping, m.hud._line.text])
	# a blow takes the hands off, and that is that until the button goes down again
	p.take_hit(20, HERE)
	await frames(60)
	same([r.helping, m.hud._line.text], [0, "Your hands are knocked from them."], "after a blow")
	press(JOY_BUTTON_X, false)
	await frames(4)
	# a roll
	m.set_down(HERE, PI)
	p.stamina = 100.0
	await frames(30)
	p.dodge()
	await frames(8)
	press(JOY_BUTTON_X, true)
	await frames(50)
	check(m.hud._line.text != "You let go.", "nobody lets go by rolling to a stop")
	press(JOY_BUTTON_X, false)
	await alone_again(m)


## The bar is full when it is done, and not before.
func test_a_full_bar_is_the_end_of_it() -> void:
	var m := await fallen()
	var r := m.coop.rescue
	press(JOY_BUTTON_X, true)
	var most := 0.0
	for i in 260:
		await frames(1)
		if r.helping:
			most = maxf(most, r.done())
	check(most > 0.95 and most < 1.0, "as long as it is not done, a little is missing: %.3f" % most)
	same(m.hud._line.text, "You pull Bea to their feet.", "then it is")
	press(JOY_BUTTON_X, false)
	# a guest hears from the host a moment later: letting go meanwhile takes nothing back
	bea_lies(m)
	await frames(4)
	r.helping = BEA
	r._knelt = 3.0
	r._need = 3.0
	r._asked = true
	await frames(5)
	check(r.helping == BEA and m.hud._line.text != "You let go.", "it is with the host now")
	r._rise()
	await alone_again(m)


## The world goes on behind an open screen, and so does the fall.
func test_struck_down_behind_a_screen_is_said() -> void:
	var m := await beside()
	var r := m.coop.rescue
	for which: String in ["bag", "craft", "journal", "options", "together"]:
		m.player.hp = 100.0
		m.show_screen(which)
		await beside_her(m, 10)
		m.player.take_hit(DEADLY, HERE)
		await beside_her(m, 300)
		check(r.down and not r._view.visible, which + ": down, and the card is behind it")
		var seen := m.hud.find_children("*", "Label", true, false).filter(func(l: Label) -> bool: return l.is_visible_in_tree() and l.text.begins_with("You fell."))
		check(seen.size() == 1, which + ": and that is said, five seconds later still")
		m.show_screen("")
		await beside_her(m, 4)
		check(r._view._card.is_visible_in_tree(), which + ": closed, there is the card")
		r.wake()
		await beside_her(m, 200)
	await alone_again(m)


func test_whoever_lies_there_can_look_round() -> void:
	var m := await beside()
	m.player.take_hit(DEADLY, HERE)
	await frames(30)
	var was := [m.player.cam_yaw, m.player.global_position]
	axis(JOY_AXIS_RIGHT_X, 1.0)
	axis(JOY_AXIS_LEFT_Y, -1.0)
	await frames(30)
	axis(JOY_AXIS_RIGHT_X, 0.0)
	axis(JOY_AXIS_LEFT_Y, 0.0)
	check(absf(angle_difference(m.player.cam_yaw, was[0])) > 0.5, "the view turns: %.2f" % angle_difference(m.player.cam_yaw, was[0]))
	check(m.player.global_position.distance_to(was[1]) < 0.3, "and the hero lies where they fell")
	await alone_again(m)


func test_a_talk_ends_with_the_fall() -> void:
	var m := await beside()
	tell(m, m.world.tanic + Vector3(6, 0, 0))
	m.set_down(m.world.tanic + Vector3(1.5, 0.1, 0), PI)
	await frames(10)
	await tap(JOY_BUTTON_X)
	check(not m._lines.is_empty() and m.hud._line_plate.is_visible_in_tree(), "Tanic speaks")
	m.player.take_hit(DEADLY, HERE)
	await frames(4)
	check(m.coop.rescue.down and not m.hud._line_plate.is_visible_in_tree(), "and stops: " + m.hud._line.text)
	await alone_again(m)


## A boss led off its ground turns home with the wounds it has. Those who fight it have not begun a new fight by that.
func test_a_boss_led_away_is_the_same_fight() -> void:
	var m := await beside()
	var r := m.coop.rescue
	var boss := m.boss
	boss.set_physics_process(false)
	boss.state = SliceFoe.CHASE
	await frames(2)
	r.rule._used = 2
	boss.take_hit(50, HERE)
	boss.state = SliceFoe.IDLE
	await frames(4)
	same(r.rule._used, 2, "it walks home, hurt: nobody has a rescue back")
	boss.hp = boss.max_hp
	await frames(4)
	same(r.rule._used, 0, "it has settled: what comes next is a new fight")
	await alone_again(m)


func test_whoever_throws_embers_is_seen_to_fight() -> void:
	var m := await together()
	var f: Friend = m.coop.friends[BEA]
	tell(m, HERE)
	await frames(4)
	same(f.tag(), "", "at nothing")
	m.coop._ember(f, [HERE + Vector3(0, 1.2, 0), Vector3.FORWARD])
	same(f.tag(), "Fighting", "with an ember in the air")
	await alone_again(m)


## A host who lies there keeps the world of the others going.
func test_the_camp_wakes_while_the_host_lies_there() -> void:
	var m := await beside()
	m.player.take_hit(DEADLY, HERE)
	var camp := m.story.places.ground(QuestPlaces.CAMP)
	tell(m, camp + Vector3(0, 0.1, 0))
	await frames(200)
	check(m.coop.rescue.down, "the host is down")
	check(not m.story.camp.is_empty() and m.story.camp.any(func(f: Foe) -> bool: return f.state != Foe.IDLE and f.victim is FriendFighter), "and the goblins see who comes")
	await alone_again(m)


## The console goes off while we lie there: whoever opens that journey has woken in the village.
func test_a_journey_kept_while_we_lay_there() -> void:
	Main.saving = true
	var m := await beside()
	m.player.take_hit(DEADLY, HERE)
	await frames(30)
	check(m.coop.rescue.down, "down")
	same(m.save(), OK, "what is kept meanwhile")
	await alone_again(m)
	m = await start()
	near(m.player.hp, m.player.max_hp, 0.1, "is somebody whole")
	check(m.player.global_position.distance_to(m.player.home) < 0.5 and not m.player.dead, "and awake at the bedroll: %s" % m.player.global_position)
	check(Game.sheet.hp >= m.player.max_hp - 0.1, "and the realm knows it: %.1f" % Game.sheet.hp)
	same(m.save(), OK, "kept again")
	await stop(m)
	m = await start()
	check(m.player.hp >= m.player.max_hp - 0.1, "still whole the next time: %.1f" % m.player.hp)
	await stop(m)
	Main.saving = false


## Pulled up: a third of our health and nothing else, and so our own journey has it too.
func test_pulled_up_is_not_rested() -> void:
	Main.saving = true
	var m := await beside()
	var p: VillageHero = m.player
	JourneyAid.past_tanic()
	await frames(4)
	p.take_hit(DEADLY, HERE)
	await frames(4)
	p.stamina = 10.0
	p.mana = 2.0
	p.stand_up(0.3, 2.0)
	near(p.hp, roundf(p.max_hp * 0.3), 0.01, "a third of their health")
	check(p.stamina <= 10.0 and p.mana <= 2.0, "and no more breath or ember than they had: %.1f, %.1f" % [p.stamina, p.mana])
	same([p.take_hit(30, HERE), p.dead, p.downed], ["dodge", false, false], "nothing hurts yet")
	same(m.save(), OK, "kept straight away")
	await alone_again(m)
	m = await start()
	near(m.player.hp, roundf(m.player.max_hp * 0.3), 3.0, "and opened again with that")
	await stop(m)
	Main.saving = false
