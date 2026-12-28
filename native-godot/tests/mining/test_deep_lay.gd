extends Hosted
## Stone laid back in the deep (GB-GODOT-40): solo it costs a stone and stays in the save; a friend's
## stone is judged by the host as their swing is, and far-off or surface stones are refused.


func test_a_stone_laid_in_the_deep_stays_laid() -> void:
	var m := await start()
	m.player.global_position = m.deep.landing()
	await frames(5)
	# open a pocket in the chamber wall, then set a stone back into it
	var at := m.deep.landing() + Vector3(5.0, 1.0, 0.0)
	for i in 6:
		m.deep.dig_at(at, Player.DIG_RADIUS, 9)
	m.player.bag.add("mat_stone", 2)
	var stones := m.player.bag.count_of("mat_stone")
	check(m.player.lay_stone_at(at), "a stone is laid in the deep")
	same(m.player.bag.count_of("mat_stone"), stones - 1, "and the bag paid one stone for it")
	var d := m.snapshot()
	check(d.has("deep"), "the save keeps the deep")
	var laid := JSON.stringify(d.deep)
	await stop(m)
	m = await start()
	m.restore(d)
	same(JSON.stringify(m.deep.field.to_data()), laid, "the laid stone is there after reloading")
	# an older save, with no deep in it, still loads
	var old := d.duplicate(true)
	old.erase("deep")
	old.player.pos = [m.player.home.x, m.player.home.y, m.player.home.z]
	m.restore(old)
	check(m.deep.field != null, "an older save loads, the deep whole")
	await stop(m)


## On the surface a stone is laid in the land itself, kept in the save, and refused in a protected place.
func test_a_stone_laid_on_the_surface_stays_laid() -> void:
	var m := await start()
	var site := m.world.site as DigLand
	var at := Vector3(-100, site.land.land.height(-100, -20) + 0.5, -20)
	for i in 6:
		site.dig_at(at, Player.DIG_RADIUS, 9)
	m.player.global_position = at + Vector3(3, 1, 0)
	m.player.bag.add("mat_stone", 2)
	var stones := m.player.bag.count_of("mat_stone")
	check(m.player.lay_stone_at(at), "a stone is laid on the surface")
	same(m.player.bag.count_of("mat_stone"), stones - 1, "and the bag paid one stone for it")
	var d := m.snapshot()
	var laid := JSON.stringify(d.dig)
	await stop(m)
	m = await start()
	m.restore(d)
	same(JSON.stringify(m.world.site.field.to_data()), laid, "the surface stone is there after reloading")
	var ring := m.world.ring + Vector3(0, 1, 0)
	m.player.global_position = ring + Vector3(3, 0, 0)
	m.player._swing = 0.0
	stones = m.player.bag.count_of("mat_stone")
	check(not m.player.lay_stone_at(ring), "no stone is laid in a protected place")
	same(m.player.bag.count_of("mat_stone"), stones, "and a refused stone costs nothing")
	await stop(m)


## A friend's surface stone is judged by the host as their swing is; far-off and deep stones are refused.
func test_a_friends_stone_on_the_surface_is_judged() -> void:
	var m := await together()
	var bea: Friend = m.coop.friends[BEA]
	var site := m.world.site as DigLand
	var at := Vector3(-100, site.land.land.height(-100, -20) + 0.5, -20)
	for i in 6:
		site.dig_at(at, Player.DIG_RADIUS, 9)
	tell(m, at + Vector3(3, 0, 0))
	var before := JSON.stringify(site.field.to_data())
	m.coop._lay_stone(bea, [at])
	check(JSON.stringify(site.field.to_data()) != before, "a friend's stone stands in the host's land")
	var after := JSON.stringify(site.field.to_data())
	tell(m, Vector3.ZERO)
	m.coop._lay_stone(bea, [at + Vector3(0, 2, 0)])
	same(JSON.stringify(site.field.to_data()), after, "a far-off stone on the surface is refused")
	tell(m, at + Vector3(3, 0, 0))
	m.coop._lay_stone(bea, [m.deep.landing() + Vector3(5, 1, 0)])
	same(JSON.stringify(site.field.to_data()), after, "a deep stone does not touch the surface")
	await alone_again(m)


func test_a_friends_stone_in_the_deep_is_judged() -> void:
	var m := await together()
	var bea: Friend = m.coop.friends[BEA]
	var at := m.deep.landing() + Vector3(5, 1, 0)
	for i in 6:
		m.deep.dig_at(at, Player.DIG_RADIUS, 9)
	tell(m, m.deep.landing() + Vector3(3, 0, 0))
	var before := JSON.stringify(m.deep.field.to_data())
	m.coop._deeplay(bea, [at])
	check(JSON.stringify(m.deep.field.to_data()) != before, "a friend's stone stands in the host's deep")
	var after := JSON.stringify(m.deep.field.to_data())
	tell(m, Vector3.ZERO)
	m.coop._deeplay(bea, [at + Vector3(0, 2, 0)])
	same(JSON.stringify(m.deep.field.to_data()), after, "a far-off stone in the deep is refused")
	tell(m, m.deep.landing())
	m.coop._deeplay(bea, [Vector3(0, 1, 0)])
	same(JSON.stringify(m.deep.field.to_data()), after, "a surface stone does not touch the deep")
	await alone_again(m)


func test_a_refused_stone_comes_back_once() -> void:
	var m := await together()
	var bea: Friend = m.coop.friends[BEA]
	var at := m.deep.landing() + Vector3(5, 1, 0)
	for i in 6:
		m.deep.dig_at(at, Player.DIG_RADIUS, 9)
	tell(m, m.deep.landing() + Vector3(3, 0, 0))
	m.coop._purse[BEA] = {"left": 0.0, "at": Time.get_ticks_msec() / 1000.0}
	var after := JSON.stringify(m.deep.field.to_data())
	m.coop._deeplay(bea, [at]) # no purse left: refused, and the deep does not change
	same(JSON.stringify(m.deep.field.to_data()), after, "a refused stone does not stand")
	# and on the guest's console the verdict settles the bag: refused once, refunded once
	m.coop.visiting = true
	m.coop.arrived = true
	m.coop._stones_awaiting.assign([DeepRock.RUBBLE, DeepRock.RUBBLE])
	var stones := m.player.bag.count_of("mat_stone")
	m.coop._from_host(&"deepstone", false)
	same(m.player.bag.count_of("mat_stone"), stones + 1, "a refused stone is back in the bag")
	m.coop._from_host(&"deepstone", true)
	same(m.player.bag.count_of("mat_stone"), stones + 1, "a kept stone is not refunded")
	m.coop._from_host(&"deepstone", false)
	same(m.player.bag.count_of("mat_stone"), stones + 1, "a verdict with no stone awaiting mints nothing")
	await alone_again(m)


## Soil dug up is banked in hand, and backfill puts it back where somebody dug — never into natural air,
## never in a protected place, and it stays in the save. An older save loads with no soil.
func test_soil_is_banked_and_backfilled() -> void:
	var m := await start()
	var site := m.world.site as DigLand
	var at := Vector3(-100, site.land.land.height(-100, -20) + 0.5, -20)
	m.player.global_position = at + Vector3(3, 1, 0)
	# digging the soil itself banks it
	var before := m.player.progress.soil * DigField.PER_ITEM + m.player.progress.soil_spare
	m.player.mine(at, Vector3.UP)
	check(m.player.progress.soil * DigField.PER_ITEM + m.player.progress.soil_spare > before, "digging soil banks soil in hand")
	for i in 6:
		site.dig_at(at, Player.DIG_RADIUS, 9)
	m.player.progress.soil = 2
	m.player._swing = 0.0
	check(m.player.lay_earth_at(at, "soil"), "soil is backfilled where it was dug")
	same(m.player.progress.soil, 1, "and one soil was spent")
	# natural air takes no soil: backfill only
	m.player._swing = 0.0
	check(not m.player.lay_earth_at(at + Vector3(0, 6, 0), "soil"), "soil does not stand in undug air")
	same(m.player.progress.soil, 1, "and a refused backfill costs nothing")
	# protected ground refuses soil as it refuses stone
	var ring := m.world.ring + Vector3(0, 1, 0)
	m.player.global_position = ring + Vector3(3, 0, 0)
	m.player._swing = 0.0
	check(not m.player.lay_earth_at(ring, "soil"), "no soil is laid in a protected place")
	same(m.player.progress.soil, 1, "and that refusal costs nothing either")
	var d := m.snapshot()
	await stop(m)
	m = await start()
	m.restore(d)
	same(m.player.progress.soil, 1, "soil in hand stays in the save")
	var old := d.duplicate(true)
	old.player.progress.erase("soil")
	old.player.progress.erase("soil_spare")
	m.restore(old)
	same(m.player.progress.soil, 0, "an older save loads with no soil")
	# the panel: counts shown, a row lit, B backs out
	m.player.progress.soil = 3
	m.show_screen("earth")
	same(m.hud.screen, "earth", "earth opens the earthworks panel")
	check(MenuFocus.buttons(m.hud._list).size() == 3, "backfill, stone and back rows stand")
	check(get_viewport().gui_get_focus_owner() in MenuFocus.buttons(m.hud._list), "a row is lit for the controller")
	m._on_action("dodge", true)
	same(m.hud.screen, "", "B backs out of earthworks")
	await stop(m)


## A friend's soil is judged by the host as their stone is, and a refused soil comes back as soil.
func test_a_friends_soil_is_judged_and_refunded() -> void:
	var m := await together()
	var bea: Friend = m.coop.friends[BEA]
	var site := m.world.site as DigLand
	var at := Vector3(-100, site.land.land.height(-100, -20) + 0.5, -20)
	for i in 6:
		site.dig_at(at, Player.DIG_RADIUS, 9)
	tell(m, at + Vector3(3, 0, 0))
	var before := JSON.stringify(site.field.to_data())
	m.coop._lay_stone(bea, [at, DeepRock.SOIL])
	check(JSON.stringify(site.field.to_data()) != before, "a friend's soil stands in the host's land")
	var after := JSON.stringify(site.field.to_data())
	tell(m, Vector3.ZERO)
	m.coop._lay_stone(bea, [at + Vector3(0, 2, 0), DeepRock.SOIL])
	same(JSON.stringify(site.field.to_data()), after, "far-off soil is refused")
	m.coop.visiting = true
	m.coop.arrived = true
	m.coop._stones_awaiting.assign([DeepRock.SOIL])
	var soil := m.player.progress.soil
	var stones := m.player.bag.count_of("mat_stone")
	m.coop._from_host(&"stone", false)
	same(m.player.progress.soil, soil + 1, "a refused soil comes back as soil")
	same(m.player.bag.count_of("mat_stone"), stones, "and not as stone")
	await alone_again(m)


## The panel previews before anything is spent: what one unit would set and its price, or why
## none — counted from the same points lay() takes, and the preview itself lays and pays nothing.
func test_the_panel_previews_before_spending() -> void:
	var m := await start()
	var site := m.world.site as DigLand
	var at := Vector3(-100, site.land.land.height(-100, -20) + 0.5, -20)
	for i in 6:
		site.dig_at(at, Player.DIG_RADIUS, 9)
	m.player.global_position = at + Vector3(3, 1, 0)
	m.player.progress.soil = 2
	var before := JSON.stringify(site.field.to_data())
	var word: String = m.player.earth_preview_at(at, "soil")
	check(word.begins_with("Backfill would set"), "the preview promises the backfill: " + word)
	check(word.ends_with("for 1 soil."), "and names its price")
	same(JSON.stringify(site.field.to_data()), before, "the preview lays nothing")
	same(m.player.progress.soil, 2, "and spends nothing")
	check(m.player.earth_preview_at(at + Vector3(0, 6, 0), "soil") == "Aim at an excavated cell.", "undug air previews its refusal")
	var ring := m.world.ring + Vector3(0, 1, 0)
	m.player.global_position = ring + Vector3(3, 0, 0)
	check(m.player.earth_preview_at(ring, "stone") != "No room for a stone there.", "protected ground previews why, not room")
	# and the panel itself carries the preview words
	m.player.global_position = at + Vector3(3, 1, 0)
	m.show_screen("earth")
	var said := ""
	for n in m.hud._list.get_children():
		if n is Label:
			said += (n as Label).text + "\n"
	check(said.contains("would set") or said.contains("Nothing ahead"), "the earthworks panel shows the preview")
	await stop(m)
