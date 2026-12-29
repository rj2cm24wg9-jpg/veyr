extends Suite
## The first-hour shelter card: after Tanic has seen the knife it leads a new hero to lay a bedroll on the
## homestead plot, clears when one stands, and never comes back. Old saves and guests keep their own state.


func test_the_shelter_card_comes_and_goes() -> void:
	var p := Progress.new()
	var bag := Inventory.new()
	var home := Home.new()
	same(FirstLoop.shelter_card(p, bag, home), {}, "not before Tanic has seen the knife")
	p.marks.append("ember")
	var card := FirstLoop.shelter_card(p, bag, home)
	same(card.title, "Your shelter", "then it leads home")
	same(card.needs.size(), 2, "and names what a bedroll takes")
	home.plot.pieces.append(home.snap("bed", 16, -43, 0))
	same(FirstLoop.shelter_card(p, bag, home), {}, "a bedroll standing clears it")
	home.plot.pieces.clear()
	p.marks.append("shelter")
	same(FirstLoop.shelter_card(p, bag, home), {}, "and the kept mark never lets it repeat")
	p.marks.erase("shelter")
	p.xp = 99999
	same(FirstLoop.shelter_card(p, bag, home), {}, "a veteran is not led by the hand")


func test_the_game_shows_it_and_keeps_it() -> void:
	var m := await start()
	m.player.progress.marks.append("ember")
	m._objective()
	same(m._next().title, "Your shelter", "the card stands once the first loop is done")
	m._point()
	check(m.hud._mark.at != null, "with the mark over the homestead plot")
	m.coop.visiting = true
	check(m._next().title != "Your shelter", "a guest is not led to a homestead in a friend's world")
	m.coop.visiting = false
	m.home.plot.pieces.append(m.home.snap("bed", 16, -43, 0))
	m.home.changed.emit()
	check(m.player.progress.marks.has("shelter"), "laying the bedroll is kept")
	check(m._next().title != "Your shelter", "and the card clears")
	var kept: Array = m.player.progress.to_data().marks
	var q := Progress.new()
	q.from_data({"marks": kept})
	check(q.marks.has("shelter"), "through a save and Continue")
	q.from_data({"xp": 10})
	same(q.marks, [] as Array[String], "an old save without it loads")
	await stop(m)


## The ford tells it (web ford-lead.ts): the followed quest's card says what the work pays, and stops when it is done.
func test_the_card_says_what_the_work_pays() -> void:
	var p := Progress.new()
	var bag := Inventory.new()
	same(QuestBook.card(p, bag, "q_penn"), {}, "no card before the work is taken")
	check(QuestBook.take_up(p, "q_penn"), "Old Penn's work taken")
	var card := QuestBook.card(p, bag, p.follow)
	same(card.title, "Bring Old Penn four fibre", "the card stands")
	check(card.where.ends_with("Pays 60 XP \u00b7 15 crowns"), "and says what it pays: " + card.where)
	bag.add("mat_fibre", 4)
	same(QuestBook.card(p, bag, p.follow).where.get_slice("\n", 0), "Take it to Old Penn", "and where to take it")
	same(QuestBook.pass_step(p, bag, "q_penn", Vector2.ZERO, "penn"), "done", "handed over")
	same(QuestBook.card(p, bag, "q_penn"), {}, "paid work's card never repeats")
	var q := Progress.new()
	q.from_data(p.to_data())
	same(QuestBook.card(q, bag, "q_penn"), {}, "through a save and Continue")


## The board's tally (web boardTally): Tanic's notice and the notices shown, answered counted once.
func test_the_board_keeps_the_tally() -> void:
	var m := await start()
	var p := m.player.progress
	same(m.story.tally()[0], 0, "nothing answered yet")
	p.marks.append("ember")
	var t := m.story.tally()
	same(t[0], 1, "Tanic's notice answered")
	check(t[1] > 1, "and the rest of the board now stands: %s" % [t])
	check(QuestBook.take_up(p, "q_penn"), "Old Penn's work taken")
	m.player.bag.add("mat_fibre", 4)
	same(QuestBook.pass_step(p, m.player.bag, "q_penn", Vector2.ZERO, "penn"), "done", "handed over")
	same(m.story.tally(), [2, t[1]] as Array[int], "answered once, of the same board")
	m.coop.visiting = true
	same(m.story.tally(), [2, t[1]] as Array[int], "a guest's tally is their own progress")
	m.coop.visiting = false
	var kept := p.to_data()
	p.from_data(kept)
	same(m.story.tally(), [2, t[1]] as Array[int], "through a save and Continue, never double-counted")
	p.from_data({})
	same(m.story.tally()[0], 0, "an old save loads with nothing answered")
	await stop(m)


## The board's stamps and steps (web Noticeboard STAMP, first-ten steps): each notice says Done, Under way,
## Start here, Open or Later, and the live ones list their steps done, now and next, from this player's own work.
func test_the_board_stamps_and_steps() -> void:
	var m := await start()
	var p := m.player.progress
	var stamps := func() -> Array: return m.story.notices().map(func(n: Dictionary) -> String: return n.stamp)
	same(stamps.call(), ["Later", "Open", "Later"], "Tanic leads first, so nothing here says Start here yet")
	p.marks.append("ember")
	same(stamps.call()[1], "Start here", "then the first work that can be taken leads")
	var penn: Dictionary = m.story.notices()[1]
	same(penn.steps.map(func(s: Dictionary) -> String: return s.state), ["now", "next"], "speak first, then the work")
	check(QuestBook.take_up(p, "q_penn"), "Old Penn's work taken")
	penn = m.story.notices()[1]
	same(penn.stamp, "Under way", "taken work is under way")
	same(penn.steps.map(func(s: Dictionary) -> String: return s.state), ["done", "now"], "the speaking is behind, the fibre in hand")
	same(penn.steps[1].progress, "0 / 4", "and how far it is")
	m.player.bag.add("mat_fibre", 4)
	same(m.story.notices()[1].steps[1].progress, "4 / 4", "counted from the bag")
	m.show_screen("board")
	var says := "\n".join(m.hud._list.get_children().filter(func(c: Node) -> bool: return c is Label).map(func(l: Label) -> String: return l.text))
	check(says.contains("Smoke and Bees   (Under way)") and says.contains("> Bring Old Penn four fibre   4 / 4"), "the board itself stamps and steps it: " + says)
	same(QuestBook.pass_step(p, m.player.bag, "q_penn", Vector2.ZERO, "penn"), "done", "handed over")
	penn = m.story.notices()[1]
	same(penn.stamp, "Done", "answered work is done")
	same(penn.steps.map(func(s: Dictionary) -> String: return s.state), ["done", "done"], "every step behind")
	p.xp = 99999
	check(QuestBook.take_up(p, "q_bridge_timber"), "the bridge work taken")
	var bridge: Dictionary = m.story.notices()[2]
	same(bridge.steps.map(func(s: Dictionary) -> String: return s.state), ["done", "now", "next"], "a longer notice steps in order")
	same(QuestBook.pass_step(p, m.player.bag, "q_bridge_timber", Vector2(82, 0)), "step", "the timber inspected")
	same(m.story.notices()[2].steps.map(func(s: Dictionary) -> String: return s.state), ["done", "done", "now"], "and the next step stands")
	m.coop.visiting = true
	same(stamps.call(), ["Start here", "Done", "Under way"], "a guest's stamps are their own progress")
	m.coop.visiting = false
	var kept := p.to_data()
	p.from_data(kept)
	same(stamps.call(), ["Start here", "Done", "Under way"], "through a save and Continue, never counted twice")
	p.from_data({})
	same(stamps.call(), ["Later", "Open", "Later"], "an old save loads with the board as it was")
	await stop(m)


## The board's needs and follow (web Noticeboard need chips, Show on objective line): the step in hand says
## what it wants and how much is still wanted, Tanic's knife likewise, and taken work can be put on the
## objective line from the board itself. Gated or answered work offers no such button.
func test_the_board_needs_and_follow() -> void:
	var m := await start()
	var p := m.player.progress
	m.show_screen("board")
	var says := func() -> String: return "\n".join(m.hud._list.get_children().filter(func(c: Node) -> bool: return c is Label).map(func(l: Label) -> String: return l.text))
	check(says.call().contains("still need"), "Tanic's knife says what is still wanted: " + says.call())
	p.marks.append("ember")
	p.xp = 100 # level 2, so Mara will ask
	check(QuestBook.take_up(p, "q_mara"), "Mara's work taken")
	check(QuestBook.take_up(p, "q_penn"), "then Old Penn's, so Penn is followed")
	var penn: Dictionary = m.story.notices()[1]
	same(penn.needs, [{"name": "Fibre", "have": 0, "n": 4}], "the step in hand names its need")
	check(penn.following, "and Penn stands on the objective line")
	m.player.bag.add("mat_fibre", 3)
	same(m.story.notices()[1].needs[0].have, 3, "counted from the bag")
	m.show_screen("board")
	check(says.call().contains("Fibre 3/4, still need 1 more"), "the board chips it in words: " + says.call())
	check(says.call().contains("On your objective line"), "and says Penn is on it")
	var rows := MenuFocus.buttons(m.hud._list)
	var show: Array = rows.filter(func(b: Button) -> bool: return b.text.begins_with("Show on objective line"))
	same(show.size(), 2, "the taken work not followed, and the untaken bridge errand, offer the button")
	same(show[0].text, "Show on objective line: " + m.story.notices()[0].name, "for Mara first, not gated or answered work")
	show[0].pressed.emit()
	same(p.follow, "q_mara", "choosing it follows Mara")
	same(m.hud.screen, "board", "and the board stands again")
	check(MenuFocus.buttons(m.hud._list).any(func(b: Button) -> bool: return b.has_focus()), "with a row lit for the controller")
	m.coop.visiting = true
	same(m.story.notices()[1].needs[0].have, 3, "a guest's needs are their own progress")
	m.coop.visiting = false
	var kept := p.to_data()
	p.from_data(kept)
	same(p.follow, "q_mara", "through a save and Continue")
	p.from_data({})
	same(m.story.notices()[1].needs, [], "an old save loads with no needs standing")
	await stop(m)


## Picking an errand off the board (web penn/bramble loops): after Tanic, an untaken errand can be put on
## the objective line before its giver is spoken to — it leads to the giver, never takes the work itself,
## one at a time, and can be put back. Gated or answered work offers no pick.
func test_an_errand_is_picked_off_the_board() -> void:
	var m := await start()
	var p := m.player.progress
	same(m.story.picked(), "", "nothing picked at first")
	check(not m.story.notices()[1].pickable, "and Penn cannot be picked before Tanic")
	m.story.pick("q_penn", true)
	same(m.story.picked(), "", "picking then does nothing")
	p.marks.append("ember")
	check(m.story.notices()[1].pickable, "after Tanic, Penn's errand can be picked")
	check(not m.story.notices()[2].pickable, "the bridge work is still gated by level")
	m.show_screen("board")
	var rows := MenuFocus.buttons(m.hud._list)
	var show: Array = rows.filter(func(b: Button) -> bool: return b.text.begins_with("Show on objective line"))
	same(show.size(), 1, "one pick is offered")
	same(show[0].text, "Show on objective line: Smoke and Bees", "for Penn's errand")
	show[0].pressed.emit()
	same(m.story.picked(), "q_penn", "choosing it picks the errand")
	same(m.hud.screen, "board", "and the board stands again")
	check(MenuFocus.buttons(m.hud._list).any(func(b: Button) -> bool: return b.has_focus()), "with a row lit for the controller")
	var penn: Dictionary = m.story.notices()[1]
	same(penn.stamp, "Picked", "the notice is stamped Picked")
	same(penn.steps.map(func(s: Dictionary) -> String: return s.state), ["now", "next"], "speak first, then the work")
	check(not p.quests.has("q_penn"), "the work itself is not taken")
	same(m._next().title, "Speak to Old Penn", "the objective line leads to the giver")
	m._point()
	check(m.hud._mark.at != null, "with the mark over him")
	p.xp = 100 # level 2, so the bridge work opens too
	m.story.pick("q_bridge_timber", true)
	same(m.story.picked(), "q_bridge_timber", "picking another errand puts the first back")
	same(m._next().title, "Speak to Captain Bramble", "and the line leads there instead")
	m.story.pick("q_bridge_timber", false)
	same(m.story.picked(), "", "putting it back clears the pick")
	m.story.pick("q_penn", true)
	var kept := p.to_data()
	p.from_data(kept)
	same(m.story.picked(), "q_penn", "through a save and Continue")
	m.coop.visiting = true
	same(m.story.picked(), "q_penn", "a guest's pick is their own progress")
	m.coop.visiting = false
	check(QuestBook.take_up(p, "q_penn"), "the giver is spoken to and the work taken")
	same(m.story.picked(), "", "the pick is spent once the work is under way")
	same(m.story.notices()[1].stamp, "Under way", "and the stamp says so")
	p.from_data({})
	same(m.story.picked(), "", "an old save loads with nothing picked")
	await stop(m)


## Mara's copper taken with no pick (web lost-path.ts copperLine, copper-loop.ts): the card leads to a
## stone pick first, and only to the copper once a pick is carried or the copper is already in hand.
func test_maras_copper_leads_to_a_pick_first() -> void:
	var m := await start()
	var p := m.player.progress
	var bag := m.player.bag
	p.marks.append("ember")
	p.xp = 100 # level 2, so Mara will ask
	check(QuestBook.take_up(p, "q_mara"), "Mara's work taken")
	same(m.story.card().title, "Bring Mara four copper", "with the starter pick carried, the copper itself leads")
	bag.take("wpn_stone_pick", 1)
	var card := m.story.card()
	same(card.title, "Gather flint", "pickless, the card leads to the pick's making")
	same(card.where.get_slice("\n", 0), "On the creek banks, north of the palisade", "where the flint lies")
	same(card.needs.map(func(n: Dictionary) -> Array: return [n.have, n.n]), [[0, 3], [0, 2], [0, 1]], "and what a stone pick takes")
	check(card.where.ends_with("Pays 110 XP · 30 crowns · 2 × Bandage"), "still saying what the work pays")
	m._point()
	check(m.hud._mark.at != null, "with the mark over the nearest flint")
	bag.add("mat_flint", 3)
	same(m.story.card().title, "Gather wood", "then the next thing short")
	bag.add("mat_wood", 2)
	bag.add("mat_fibre", 1)
	card = m.story.card()
	same(card.title, "Make a Stone Pick", "with it all in hand, to the bench")
	same(card.where.get_slice("\n", 0), "At the workbench, north of Mara's forge", "where the bench stands")
	m._point()
	check(m.hud._mark.at != null, "with the mark over the bench")
	bag.add("wpn_stone_pick", 1)
	same(m.story.card().title, "Bring Mara four copper", "a pick carried, the copper leads again")
	bag.take("wpn_stone_pick", 1)
	bag.add("mat_copper", 4)
	same(m.story.card().title, "Bring Mara four copper", "copper already in hand needs no pick")
	same(m.story.card().where.get_slice("\n", 0), "Take it to Mara", "and is taken to her")
	m.coop.visiting = true
	same(m.story.card().title, "Bring Mara four copper", "a guest's card is their own progress")
	m.coop.visiting = false
	var kept := p.to_data()
	p.from_data(kept)
	same(m.story.card().title, "Bring Mara four copper", "through a save and Continue, nothing stuck")
	p.from_data({})
	same(QuestBook.card(p, bag, "q_mara"), {}, "an old save loads with no card standing")
	await stop(m)
