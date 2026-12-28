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
