extends Suite
## Is the HUD joined to the game? The real scenes run, buttons are pressed as controller events, the hero is put where needed,
## and what can be read on the screen is held against what is true of the hero, the bag, the road and the foe.
## The HUD is asked for nothing private. A new one keeps `screen` and `say()`, and passes as it is if it has
## - a bar node each for health, breath, the ember once it is carried and the boss while it fights: health and breath first, in
##   the game's own numbers, right within half a second;
## - its words in labels and buttons: the prompt on a line of its own with a PadGlyph; the step, its place and "have / wanted";
##   level, experience and crowns when they change, each number beside its word;
## - a box for each place in the hotbar, the item's name first in it, then its count; colour or plate tells what is in use.
## One that draws its own bars, or pictures of items, teaches the readers below to see them. The tests stay as they are.
## Nodes are read, not pixels: whether words stand out from what is behind them is for tests/shots.gd and an eye.
##   godot --headless --fixed-fps 60 --path native-godot res://tests/one_suite.tscn -- tests/ui/test_hud_joined.gd

const VILLAGE := "res://scenes/main.tscn"
const DEEP := "res://scenes/deep.tscn"
const DPAD_DOWN := 13
const POINT := 0.51 ## a bar may count in whole points
const OWN := 9 ## no controller that may be lying on the desk


## Waits for something to come true in play, so many seconds at most.
func until(what: Callable, seconds: float) -> bool:
	for i in int(seconds * 60.0):
		if what.call():
			await frames(2)
			return true
		await get_tree().physics_frame
	return false


## A bar may glide to its value and a box may fade: half a second to come true.
func soon(what: Callable) -> bool:
	return await until(what, 0.5)


## The controller and the window took what the player chose when the game began: they have to be told that it is gone.
func run(only: PackedStringArray) -> bool:
	Settings.file = SAVES + "_settings.json"
	for page: String in Settings.PAGES:
		Settings.reset(page)
	return await super(only)


func start(scene := VILLAGE) -> Main:
	var m := (load(scene) as PackedScene).instantiate() as Main
	add_child(m)
	await frames(20)
	return m


# ------------------------------------------------------------------ the controller

func _event(code: int, down: bool) -> void:
	if Pad.TRIGGERS.has(code):
		stick(Pad.TRIGGERS[code], 1.0 if down else 0.0)
		return
	var b := InputEventJoypadButton.new()
	b.button_index = Pad.BUTTONS[code]
	b.pressed = down
	b.pressure = 1.0 if down else 0.0
	b.device = OWN
	Input.parse_input_event(b)


func stick(which: JoyAxis, value: float) -> void:
	var e := InputEventJoypadMotion.new()
	e.axis = which
	e.axis_value = value
	e.device = OWN
	Input.parse_input_event(e)


## Holds or lets go of whatever button an action is on, LB first where it takes LB.
func hold(a: String, down: bool) -> void:
	var code := Pad.code_of(a)
	if down and code >= Pad.SHIFT:
		_event(Pad.LB, true)
		await frames(2)
	_event(code % Pad.SHIFT, down)
	await frames(3)
	if not down and code >= Pad.SHIFT:
		_event(Pad.LB, false)
		await frames(2)


func use(a: String) -> void:
	await hold(a, true)
	await hold(a, false)


## Goes down a screen's rows to the one that begins with these words, and presses A.
func choose(row: String) -> bool:
	for i in 24:
		var on := get_viewport().gui_get_focus_owner() as Button
		if on and on.text.begins_with(row):
			await _press(PadLayout.A)
			return true
		await _press(DPAD_DOWN)
	return false


func _press(code: int) -> void:
	_event(code, true)
	await frames(3)
	_event(code, false)
	await frames(3)


# ------------------------------------------------------------------ reading the screen

func _seen(c: Control) -> bool:
	var at := c.get_global_transform_with_canvas() * Rect2(Vector2.ZERO, c.size)
	if not c.is_visible_in_tree() or not at.has_area() or not get_viewport().get_visible_rect().intersects(at):
		return false
	var alpha := c.self_modulate.a * (c.get_theme_color("font_color").a if c is Label or c is Button else 1.0)
	var n: Node = c
	while n is CanvasItem:
		alpha *= (n as CanvasItem).modulate.a
		n = n.get_parent()
	for sheet: ColorRect in n.find_children("*", "ColorRect", true, false) if n else []:
		if sheet.is_visible_in_tree() and sheet.color.a * sheet.modulate.a > 0.95 and sheet.is_greater_than(c) and sheet.get_global_rect().encloses(c.get_global_rect()):
			return false # drawn over it, and nothing shows through
	return alpha > 0.05


## Every bar in sight, as (what it reads, what it reads when full): health first, then breath.
func bars(m: Main) -> Array[Vector2]:
	var out: Array[Vector2] = []
	for kind: String in ["ProgressBar", "TextureProgressBar"]:
		for b: Range in m.hud.find_children("*", kind, true, false):
			if _seen(b):
				out.append(Vector2(b.value, b.max_value))
	return out


func reads(m: Main, value: float, full: float) -> bool:
	return bars(m).any(func(b: Vector2) -> bool: return absf(b.x - value) < POINT and absf(b.y - full) < POINT)


## Whether the first of them, or the second, reads this.
func bar(m: Main, place: int, value: float) -> bool:
	var all := bars(m)
	return place < all.size() and absf(all[place].x - value) < POINT


## Every word in sight, a line for each label and button.
func words(m: Main) -> String:
	var out: PackedStringArray = []
	for kind: String in ["Label", "RichTextLabel", "Button"]:
		for c: Control in m.hud.find_children("*", kind, true, false):
			if _seen(c):
				out.append((c as RichTextLabel).get_parsed_text() if c is RichTextLabel else str(c.get("text")))
	return "\n".join(out)


## A number beside its word: the 14 of "14 / 100 XP". Three spaces keep one fact from the next on a line.
func counts(m: Main, n: int, beside: String) -> bool:
	var number := RegEx.create_from_string("(^|[^0-9])%d([^0-9]|$)" % n)
	for line in words(m).replace("   ", "\n").split("\n"):
		if line.contains(beside) and number.search(line):
			return true
	return false


## Whether these very words have a line to themselves in sight, as the prompt gives them. The step card has its own step on
## such a line too, so ask for something that is not the step.
func offered(m: Main, what: String) -> bool:
	return words(m).split("\n").has(what)


## The lines in sight that were not there before: what has just been told. The tests ask what it is about, not for its very
## words, which are the web game's to give.
func news(m: Main, before: String) -> String:
	var old := before.split("\n")
	return "\n".join(Array(words(m).split("\n")).filter(func(line: String) -> bool: return not old.has(line)))


## The box on the screen that names an item, and at most its count after it, or null. "Bandaged. +28" is no bandage.
func slot(m: Main, name_: String) -> Control:
	for l: Label in m.hud.find_children("*", "Label", true, false):
		var after := l.text.trim_prefix(name_).replace("x", "").strip_edges() # 2 or x2
		if _seen(l) and l.text.begins_with(name_) and (after == "" or after.is_valid_int()):
			return l.get_parent() as Control
	return null


## What that box says, and how it looks: enough to tell a thing in use from one that is not.
func said_in(box: Control) -> String:
	var out: PackedStringArray = []
	for l: Label in box.find_children("*", "Label", true, false) if box else []:
		out.append(l.text)
	return " ".join(out)


func look_of(box: Control) -> Array:
	if box == null:
		return []
	var l := box.find_children("*", "Label", true, false)[0] as Label
	var plate := box.get_theme_stylebox("panel") as StyleBoxFlat
	return [l.get_theme_color("font_color"), box.modulate, plate.border_color if plate else Color.BLACK, plate.bg_color if plate else Color.BLACK]


## Something small in the middle of the screen to aim by.
func aims(m: Main) -> bool:
	var middle := get_viewport().get_visible_rect().get_center()
	for c: Control in m.hud.find_children("*", "Control", true, false):
		var at := c.get_global_transform_with_canvas() * Rect2(Vector2.ZERO, c.size)
		if _seen(c) and at.has_point(middle) and at.size.x < 80.0 and at.size.y < 80.0:
			return true
	return false


## Whether a button is drawn in sight for an action.
func button_for(m: Main, a: String) -> bool:
	return m.hud.find_children("*", "Control", true, false).any(func(c: Control) -> bool: return c is PadGlyph and c.action_name == a and _seen(c))


func goblin(m: Main) -> SliceFoe:
	for f: SliceFoe in get_tree().get_nodes_in_group("foes"):
		if f.boss_id == "" and m.is_ancestor_of(f):
			return f
	return null


func stand_before(m: Main, f: SliceFoe, far := 1.5) -> void:
	m.player.global_position = f.global_position + Vector3(0, 0.1, far)
	m.player.velocity = Vector3.ZERO
	m.player.face(f.global_position - m.player.global_position)


# ------------------------------------------------------------------ the hero

func test_a_blow_and_a_bandage() -> void:
	var m := await start()
	var p := m.player
	check(reads(m, 100.0, 100.0), "health begins whole: %s" % [bars(m)])
	check(said_in(slot(m, "Bandage")).contains("2"), "two bandages in the hotbar: " + words(m))
	stand_before(m, goblin(m))
	check(await until(func() -> bool: return p.hp < 100.0, 12.0), "a goblin lands a blow")
	check(await soon(func() -> bool: return p.hp < 100.0 and bar(m, 0, p.hp)), "the first bar falls with the hero, to %s: %s" % [p.hp, bars(m)])
	p.global_position = p.home
	await frames(3)
	var hurt := p.hp
	await use("heal")
	check(p.hp > hurt and await soon(func() -> bool: return bar(m, 0, p.hp)), "LB + B mends, and the bar says so: %s %s" % [p.hp, bars(m)])
	var left := said_in(slot(m, "Bandage"))
	check(left != "" and not left.contains("2"), "and one bandage is left: " + left)
	p.bag.take("cons_bandage")
	p.hp = 40.0
	await use("heal")
	check(words(m).contains("Nothing to heal with."), "with none left the game says so")
	await stop(m)


func test_breath_is_spent_and_comes_back() -> void:
	var m := await start()
	var p := m.player
	stick(JOY_AXIS_LEFT_Y, -1.0)
	await hold("sprint", true)
	await frames(60)
	check(p.stamina < 97.0 and await soon(func() -> bool: return p.stamina < 98.0 and bar(m, 1, p.stamina)), "running is seen on the second bar: %s %s" % [p.stamina, bars(m)])
	await hold("sprint", false)
	stick(JOY_AXIS_LEFT_Y, 0.0)
	check(await until(func() -> bool: return p.stamina >= 100.0, 6.0) and await soon(func() -> bool: return bar(m, 1, 100.0)), "and it comes back: %s" % [bars(m)])
	await stop(m)


func test_the_ember_has_a_bar_of_its_own() -> void:
	var m := await start()
	var p := m.player
	var before := bars(m).size()
	await use("ember")
	check(m.find_children("*", "EmberBolt", true, false).is_empty() and bars(m).size() == before, "no ember yet: nothing is thrown, and it has no bar")
	p.progress.finish_first_loop()
	p.mana = p.progress.max_mana()
	check(await soon(func() -> bool: return bars(m).size() == before + 1 and reads(m, p.mana, p.progress.max_mana())), "Tanic's ember brings its bar: %s" % [bars(m)])
	await use("ember")
	check(p.mana < p.progress.max_mana() - 1.0 and await soon(func() -> bool: return reads(m, p.mana, p.progress.max_mana())), "a throw is taken off it: %s %s" % [p.mana, bars(m)])
	await until(func() -> bool: return false, 0.8) # the hand is free again
	p.mana = 0.0
	var was := words(m)
	await use("ember")
	check(news(m, was).contains("No breath for Ember"), "with too little left the game says so: " + news(m, was))
	await stop(m)


func test_what_is_earned_is_counted() -> void:
	var m := await start()
	var p := m.player
	var f := goblin(m)
	stand_before(m, f, 1.3)
	await hold("attack", true)
	check(await until(func() -> bool:
		if is_instance_valid(f) and f.alive():
			p.face(f.global_position - p.global_position)
			return false
		return true, 30.0), "a goblin falls to the trigger")
	await hold("attack", false)
	check(p.progress.xp == int(GameData.foes.goblin.xp) and counts(m, p.progress.xp, "XP"), "its experience is on the screen: %d, %s" % [p.progress.xp, words(m)])
	p.progress.gain(int(GameData.level_xp[1]))
	p.progress.crowns += 7
	p.progress.changed.emit()
	await frames(2)
	check(p.progress.level() == 2 and counts(m, 2, "Level") and counts(m, p.progress.xp, "XP") and counts(m, 7, "crowns"), "so are a level and crowns: " + words(m))
	check(p.progress.max_hp() > 100.0 and await soon(func() -> bool: return reads(m, p.hp, p.progress.max_hp())), "and the health bar is longer: %s" % [bars(m)])
	var breath: float = p.progress.max_stamina()
	check(breath > 100.0 and bars(m).any(func(b: Vector2) -> bool: return absf(b.y - breath) < POINT), "and so is breath's: %s" % [bars(m)])
	m._first_loop_done()
	await frames(3)
	check(words(m).contains("First notice done") and words(m).contains(FirstLoop.data().PAY), "a notice answered is told with its pay: " + words(m))
	check(p.progress.crowns > 7 and counts(m, p.progress.xp, "XP") and counts(m, p.progress.crowns, "crowns"), "which is counted: " + words(m))
	check(await until(func() -> bool: return not words(m).contains("First notice done"), 12.0), "and makes way again")
	await stop(m)


func test_death_and_waking() -> void:
	var m := await start()
	var p := m.player
	p.global_position = m.world.ring + Vector3(0, 0.1, 9)
	await frames(2)
	var was := words(m)
	p.take_hit(9999, p.global_position + p.forward())
	await frames(3)
	check(await soon(func() -> bool: return p.hp == 0.0 and bar(m, 0, 0.0)), "the bar is empty: %s" % [bars(m)])
	check(news(m, was).contains("You fell"), "the game says that the hero fell: " + news(m, was))
	check(await until(func() -> bool: return p.hp == 100.0, 4.0) and await soon(func() -> bool: return bar(m, 0, 100.0)), "and it is full again on waking: %s" % [bars(m)])
	check(news(m, was).contains("Hearthfen"), "and where they wake: " + news(m, was))
	await stop(m)


# ------------------------------------------------------------------ the bag

func test_the_hotbar_is_the_bag() -> void:
	var m := await start()
	var p := m.player
	for s in p.bag.stacks:
		check(slot(m, GameData.item(s.def).name) != null, "%s is shown" % s.def)
	check(slot(m, "Coal") == null, "no coal yet")
	p.bag.add("mat_coal", 5)
	await frames(2)
	check(said_in(slot(m, "Coal")).contains("5"), "five coal, picked up: " + said_in(slot(m, "Coal")))
	p.bag.take("mat_coal", 5)
	await frames(2)
	check(slot(m, "Coal") == null, "and gone when it is spent")
	var idle := look_of(slot(m, "Stone Pick"))
	check(not aims(m) and look_of(slot(m, "Bandage")) == idle, "nothing in hand to aim or to light")
	await use("swap")
	check(p.holding_pick() and look_of(slot(m, "Stone Pick")) != idle, "Y takes the pick in hand, and its place is lit")
	check(aims(m) and look_of(slot(m, "Bandage")) == idle, "no other is, and there is a dot to aim by")
	p.bag.add("wpn_stone_knife", 1)
	await use("hotNext")
	check(not p.holding_pick() and look_of(slot(m, "Stone Pick")) == idle and look_of(slot(m, "Stone Knife")) != idle, "RB takes the next, and the light goes with it")
	check(not aims(m), "the dot goes with the pick")
	await use("hotPrevious")
	check(p.holding_pick() and look_of(slot(m, "Stone Pick")) != idle and look_of(slot(m, "Stone Knife")) == idle, "and LB goes back")
	await use("hotNext")
	p.bag.take("wpn_stone_knife")
	for id: String in ["mat_coal", "mat_copper", "mat_flint", "mat_wood", "mat_tin", "mat_iron"]:
		p.bag.add(id, 1)
	await frames(2)
	var shown := 0
	for i in p.bag.stacks.size():
		shown += 1 if slot(m, GameData.item(p.bag.stacks[i].def).name) != null else 0
	check(p.bag.stacks.size() > Inventory.HOTBAR and shown == Inventory.HOTBAR, "seven places, whatever else is carried: %d of %d" % [shown, p.bag.stacks.size()])
	m.hud.say("", 0.0) # "new recipes", said of what was just picked up, would stand where level and crowns do
	await use("bag")
	for s in p.bag.stacks:
		check(words(m).contains(GameData.item(s.def).name), "the backpack lists %s" % s.def)
	check(counts(m, 2, "Bandage"), "with how many: " + words(m))
	check(words(m).contains("%d / %d" % [p.bag.load_used(), GameData.load_limit]) and counts(m, 1, "Level") and counts(m, 0, "crowns"), "how full it is, and what the hero has earned: " + words(m))
	check(bars(m).is_empty(), "with the rest of the HUD put away")
	var was := words(m)
	check(not p.holding_pick() and await choose("Stone Pick") and p.holding_pick() and news(m, was).contains("Stone Pick"), "A on a row uses it, and the row says so: " + news(m, was))
	await use("pause")
	await stop(m)


# ------------------------------------------------------------------ the foe

func test_the_boss_has_a_bar() -> void:
	var m := await start()
	var p := m.player
	var name_: String = GameData.bosses.cookie.name
	var before := bars(m).size()
	check(not words(m).contains(name_), "nobody to fight yet")
	await use("journal")
	var journal := words(m)
	await use("pause")
	stand_before(m, m.boss, 6.0)
	check(await until(func() -> bool: return m.boss.state != SliceFoe.IDLE, 5.0), "it wakes")
	check(await soon(func() -> bool: return words(m).contains(name_) and bars(m).size() == before + 1 and reads(m, m.boss.hp, m.boss.max_hp)), "its name and its bar: %s" % [bars(m)])
	stand_before(m, m.boss, 1.8)
	await hold("attack", true)
	check(await until(func() -> bool: return m.boss.hp < m.boss.max_hp, 6.0), "a blow lands on it")
	await hold("attack", false)
	check(await soon(func() -> bool: return m.boss.hp < m.boss.max_hp and reads(m, m.boss.hp, m.boss.max_hp)), "and the bar falls: %s %s" % [m.boss.hp, bars(m)])
	p.global_position = p.home
	check(await until(func() -> bool: return m.boss.state == SliceFoe.IDLE, 8.0), "it lets the hero go")
	check(await soon(func() -> bool: return not words(m).contains(name_) and bars(m).size() == before), "and the bar goes too: %s" % [bars(m)])
	stand_before(m, m.boss, 6.0)
	await until(func() -> bool: return m.boss.state != SliceFoe.IDLE, 5.0)
	check(m.boss.hp == m.boss.max_hp and await soon(func() -> bool: return reads(m, m.boss.max_hp, m.boss.max_hp)), "the next fight begins with a whole bar: %s" % [bars(m)])
	p.global_position = p.home # out of its reach, so that only its end is looked at
	var was := words(m)
	m.boss.take_hit(99999, p.global_position)
	await frames(3)
	var about := Array(news(m, was).split("\n")).filter(func(line: String) -> bool: return line.contains("Cookie") and not line.contains("Cookie's")) # not what it carried
	check(not about.is_empty(), "its end is told: " + news(m, was))
	check(await soon(func() -> bool: return bars(m).size() == before), "with no bar left: %s" % [bars(m)])
	check(counts(m, int(GameData.bosses.cookie.xp), "XP") and counts(m, int(GameData.bosses.cookie.crowns), "crowns"), "what it paid is counted: " + words(m))
	check(slot(m, GameData.item("wpn_cookie_blade").name) != null, "and what it carried is in the hotbar")
	m.hud.say("Dusk.") # or the news, which an open page shows too, would be taken for the journal
	await use("journal")
	check(news(m, journal).contains("Cookie"), "the journal knows of it: " + news(m, journal))
	await use("pause")
	await stop(m)


# ------------------------------------------------------------------ the road

func test_the_journal_is_what_was_lived() -> void:
	var m := await start()
	var first: Dictionary = GameData.story.entries[0]
	await use("journal")
	check(m.hud.screen == "journal" and not words(m).contains(first.name), "nothing in it at first: " + words(m))
	await use("journal")
	same(m.hud.screen, "", "the same button closes it")
	check(await until(func() -> bool: return m.player.progress.beats.has("bell"), float(GameData.story.firstToll) + 5.0), "the bell is heard")
	check(words(m).contains(GameData.story.words.toll), "and told")
	await use("journal")
	check(words(m).contains(first.name) and words(m).contains(first.text), "and written down: " + words(m))
	await use("pause")
	m.player.mined.emit({"removed": 1, "drops": {"mat_copper": 1}, "broke": {DigField.COPPER: 1}}, m.player.global_position)
	await frames(2)
	check(m.player.progress.beats.has("knocks"), "the first ore is answered from below")
	check(await until(func() -> bool: return words(m).contains(GameData.story.words.knocks), 8.0), "and told, with the first knock: " + words(m))
	await stop(m)


func test_what_x_would_do() -> void:
	var m := await start()
	var p := m.player
	check(words(m).contains("Read the noticeboard"), "the first step is on the screen: " + words(m))
	# the game knows what X would do at each place, whoever has come to stand there since; the screen has to say the same
	var was := ""
	for at: Vector3 in [m.world.nodes[0].global_position, m.world.bell, m.world.tanic]:
		p.global_position = at + Vector3(0, 0.1, 1.5)
		await frames(3)
		var now: String = m._near().get("label", "")
		check(now != "" and now != was and offered(m, now), "what X would do is on the screen: %s in %s" % [now, words(m)])
		check(button_for(m, "interact"), "with the button that does it")
		was = now
		p.global_position = p.home
		await frames(3)
		check(m._near().is_empty() and not offered(m, now) and not button_for(m, "interact"), "and goes when the hero does: " + words(m))
	p.global_position = m.world.tanic + Vector3(0, 0.1, 1.5)
	await frames(3)
	await use("interact")
	check(not m._lines.is_empty() and words(m).contains(m._lines[0]), "X does it, and what is said can be read: " + words(m))
	p.global_position = m.world.board + Vector3(0, 0.1, 1.5)
	await frames(3)
	check(not offered(m, was), "nothing is left of it at the noticeboard")
	await use("interact")
	check(m.hud.screen == "board" and words(m).contains("Hearthfen noticeboard"), "X reads the noticeboard")
	await use("pause")
	await frames(3)
	check(words(m).contains("Speak to Tanic"), "and the step moves on: " + words(m))
	await stop(m)


func test_what_somebody_says_has_an_end() -> void:
	var m := await start()
	var p := m.player
	p.global_position = m.world.tanic + Vector3(0, 0.1, 1.5)
	await frames(3)
	await use("interact")
	var line: String = m._lines[0]
	check(words(m).contains("Tanic") and words(m).contains(line), "who speaks, and what he says: " + words(m))
	p.global_position = m.world.board
	await frames(3)
	check(not words(m).contains(line), "walked off, he is silent: " + words(m))
	p.global_position = m.world.tanic + Vector3(0, 0.1, 1.5)
	await frames(3)
	await use("interact")
	for i in 20:
		if m._lines.is_empty():
			break
		line = m._lines[0]
		check(words(m).contains(line), "line %d can be read: %s" % [i + 1, words(m)])
		await use("interact")
	check(p.progress.marks.has("talked") and not words(m).contains(line), "heard out, he is silent too: " + words(m))
	await stop(m)


func test_the_card_is_the_step() -> void:
	var m := await start()
	var p := m.player
	told(m, "at the start")
	p.global_position = m.world.board + Vector3(0, 0.1, 1.5)
	await frames(3)
	await use("interact")
	var unanswered := words(m)
	await use("pause")
	p.global_position = p.home
	p.progress.mark("talked")
	for id: String in ["", "mat_flint", "mat_flint", "mat_wood", "wpn_stone_knife"]:
		if id:
			p.bag.add(id, 1)
		await frames(2)
		told(m, "with " + id)
	p.progress.finish_first_loop()
	p.progress.changed.emit()
	await frames(2)
	told(m, "on the road")
	check(not button_for(m, "interact"), "and no button where there is nothing to do")
	p.global_position = m.world.board + Vector3(0, 0.1, 1.5)
	await frames(3)
	await use("interact")
	check(news(m, unanswered).contains(FirstLoop.data().BELL.name), "the noticeboard says it is answered: " + news(m, unanswered))
	await use("pause")
	await stop(m)


## The step on the screen is the one the game is at: its name, where it is, and how many of each thing are still wanted.
func told(m: Main, when: String) -> void:
	var card := m._next()
	check(words(m).contains(card.title) and words(m).contains(card.get("where", "")), "%s, %s: %s" % [when, card.title, words(m)])
	for n: Dictionary in card.get("needs", []):
		check(words(m).contains("%s %d / %d" % [n.name, n.have, n.n]), "%s, %d of %d %s: %s" % [when, n.have, n.n, n.name, words(m)])


func test_no_button_is_dead() -> void:
	var m := await start()
	for a: String in ["bag", "craft", "journal", "pause", "gear", "map", "steed", "build", "earth"]:
		m.hud.say("", 0.0)
		var was := words(m)
		await use(a)
		if a == "earth" and not Main.NOT_YET.has(a): # the earthworks panel: backfill soil or lay stone, B backs out
			check(m.hud.screen == "earth" and words(m).contains("Backfill"), "earth opens earthworks: " + words(m))
			await use("dodge")
			check(m.hud.screen == "", "and B backs out of it")
		elif a == "build" and not Main.NOT_YET.has(a): # no page: one builds in the world itself
			check(m.player.building and news(m, was).contains("Homestead"), "build begins building, and says so: " + news(m, was))
			await use(a)
			check(not m.player.building and m.player.controls, "and the same button ends it")
		elif m.hud.screen == "":
			var why: Dictionary = Main.NOT_YET.get(a, {})
			check(why.has("says") and news(m, was).contains(why.says), "%s opens nothing, so it has to say why: %s" % [a, news(m, was)])
		else:
			check(not Main.NOT_YET.has(a) and m.hud.screen == a, "%s opens its own screen, and is not said to be missing: %s" % [a, m.hud.screen])
			await use("pause")
	stand_before(m, goblin(m), 4.0)
	await use("lock")
	check(m.player.lock_on != null, "A keeps the eyes on a foe")
	await stop(m)


## Both scenes join the menus to the game themselves, so both are asked.
func test_the_menus_do_what_they_say() -> void:
	for scene: String in [VILLAGE, DEEP]:
		var m := await start(scene)
		var p := m.player
		await use("pause")
		check(m.hud.screen == "pause" and get_tree().paused and not p.controls, "the game waits behind a menu")
		check(await choose("Return") and m.hud.screen == "" and not get_tree().paused and p.controls, "Return goes on with it")
		p.hp = 55.0
		check(await soon(func() -> bool: return bar(m, 0, p.hp)), "and so do the bars: %s %s" % [p.hp, bars(m)])
		await use("pause")
		var was := words(m)
		check(await choose("Save") and news(m, was).containsn("save") and DirAccess.get_files_at(SAVES).size() > 0, "Save saves, and says so: " + news(m, was))
		_clear_saves()
		var made: Dictionary = GameData.rows("recipes").filter(func(r: Dictionary) -> bool: return r.station == "hand")[0]
		p.bag.from_data([])
		var why := p.bag.craft(made)
		await use("craft")
		check(why != "" and await choose(made.name) and words(m).contains(why), "Crafting says why not: %s: %s" % [why, words(m)])
		await use("pause")
		for i: Dictionary in made.inputs:
			p.bag.add(i.id, int(i.n))
		await use("craft")
		was = words(m)
		check(await choose(made.name) and p.bag.count_of(made.out) > 0 and news(m, was).contains(made.name + " "), "Crafting makes it, and says so: " + news(m, was))
		check(slot(m, GameData.item(made.out).name) != null, "and it is in the hotbar")
		same(m.hud.screen, "craft", "the page stays for the next thing")
		Pad.missing = true
		Pad.lost.emit()
		await frames(3)
		check(get_tree().paused and words(m).contains(Hud.LOST), "a controller that goes away there leaves the game waiting, and is told")
		Pad.missing = false
		await use("pause")
		check(m.hud.screen == "" and not get_tree().paused, "Menu closes it")
		Pad.lost.emit()
		await frames(3)
		same(m.hud.screen, "pause", "a controller that goes away pauses the game")
		p.progress.gain(40)
		check(await choose("Start again") and p.progress.xp == 40, "Start again asks first: " + words(m))
		await _press(DPAD_DOWN) # the safe answer is lit, the other is under it
		await _press(PadLayout.A)
		check(m.hud.screen == "" and p.progress.xp == 0 and slot(m, "Stone Pick") != null and counts(m, 0, "XP"), "and begins again: " + words(m))
		await stop(m)


# ------------------------------------------------------------------ keeping it

func test_a_kept_journey_comes_back_on_the_screen() -> void:
	Main.saving = true
	var m := await start()
	var p := m.player
	p.progress.gain(130)
	p.progress.crowns = 23
	p.progress.mark("read")
	p.bag.add("mat_copper", 4)
	p.hp = 61.0
	same(m.save(), OK, "kept")
	await stop(m)
	m = await start()
	var now := m.player.progress
	check(now.xp == 130 and await soon(func() -> bool: return reads(m, 61.0, now.max_hp())), "health: %s" % [bars(m)])
	check(counts(m, now.level(), "Level") and counts(m, 130, "XP") and counts(m, 23, "crowns"), "level, experience and crowns: " + words(m))
	check(said_in(slot(m, "Copper")).contains("4"), "the bag: " + words(m))
	check(words(m).contains("Speak to Tanic"), "the step: " + words(m))
	Main.saving = false
	await stop(m)


# ------------------------------------------------------------------ the deep

func test_the_deep_has_the_same_hud() -> void:
	var m := await start(DEEP) as Delve
	var p := m.player
	for i in 20000: # the rock is built on threads, which need real time; this clock runs faster
		if p.is_physics_processing():
			break
		await get_tree().physics_frame
		OS.delay_msec(1)
	check(p.is_physics_processing(), "the rock is ready")
	check(reads(m, 100.0, 100.0) and slot(m, "Stone Pick") != null, "bars and hotbar: %s" % [bars(m)])
	same(bars(m).size(), 2, "health and breath, and no bar for a boss nobody has met")
	var layer: String = DeepRock.LAYERS[m.site.layer_at(p.global_position)].name
	var down := roundi((m as Delve).site.depth_of(p.global_position))
	check(words(m).contains(layer) and counts(m, down, " m"), "where the hero is, %d m down: %s" % [down, words(m)])
	p.global_position.y -= 9.0
	await frames(2)
	down = roundi((m as Delve).site.depth_of(p.global_position))
	check(counts(m, down, " m"), "and it follows, %d m down: %s" % [down, words(m)])
	p.global_position = p.home
	await frames(2)
	p.take_hit(30, p.global_position + p.forward())
	await frames(3)
	check(await soon(func() -> bool: return p.hp < 100.0 and bar(m, 0, p.hp)), "a blow shows here too: %s %s" % [p.hp, bars(m)])
	p.bag.take("cons_bandage", p.bag.count_of("cons_bandage"))
	var was := words(m)
	await use("heal")
	check(news(m, was).contains("Nothing to heal with."), "so does what the hero has to say: " + news(m, was))
	await use("bag")
	check(m.hud.screen == "bag" and words(m).contains("Backpack"), "the backpack opens")
	await use("pause")
	was = words(m)
	p.take_hit(9999, p.global_position + p.forward())
	await frames(3)
	check(await soon(func() -> bool: return bar(m, 0, 0.0) and news(m, was) != ""), "a death is told: " + news(m, was))
	check(await until(func() -> bool: return p.hp == 100.0, 4.0) and await soon(func() -> bool: return bar(m, 0, 100.0)), "and the hero wakes: %s" % [bars(m)])
	await stop(m)

func test_the_clock_tells_the_worlds_hour() -> void:
	# the web clockLabel, word for word: time alone, wrapping, never NaN
	same(Hud.clock_label(0.0), "00:00", "midnight")
	same(Hud.clock_label(17.7), "17:42", "evening")
	same(Hud.clock_label(24.25), "00:15", "round midnight")
	same(Hud.clock_label(-1.0), "23:00", "before midnight")
	same(Hud.clock_label(NAN), "00:00", "a broken hour never reads NaN")
	same(Hud.clock_label(17.7, 3), "Day 3 – 17:42", "the shared world's day stands with the time")
	same(Hud.clock_label(6.5, 0), "06:30", "no count kept, no day shown")
	same(Hud.clock_label(8.0, 2.5), "Day 2 – 08:00", "the day is a whole number")
	var m := await start()
	m.hour = 17.7
	await frames(3)
	check(words(m).contains("17:42"), "the clock stands in play: " + words(m))
	check(not words(m).contains("Day"), "alone, the time stands alone, as solo web has it")
	m.day = 3
	Net.roster = {1: {}, 2: {}} # a friend is in the world with us
	await frames(3)
	check(words(m).contains("Day 3 – 17:42"), "shared, the world's day stands with the time: " + words(m))
	Net.roster = {}
	await frames(3)
	check(not words(m).contains("Day"), "and alone again, it is put away")
	m.hour = 23.99
	await frames(3)
	check(words(m).contains("23:59"), "it follows the running hour")
	m.show_screen("pause")
	await frames(3)
	check(not words(m).contains("23:59"), "put away behind a screen, as the rest of the page is")
	m.show_screen("")
	await frames(3)
	check(words(m).contains("23:59"), "and back in play")
	await stop(m)

func test_the_minimap_and_the_place_stand_over_the_clock() -> void:
	# the web regionAt and REGION_TITLE, on the exported layout: no place named that the web game does not name
	same(Main.region_title(0.0, 0.0), "Hearthfen", "the village is Hearthfen")
	same(Main.region_title(0.0, 80.0), "The Giant Forest", "north past the clearing is the Giant Forest")
	same(Main.region_title(0.0, 160.0), "Cookie's Hill", "the hill is Cookie's")
	same(Main.region_title(82.0, 0.0), "Broken Kingsbridge", "the river crossing is the Kingsbridge")
	same(Main.region_title(100.0, 0.0), "The Green Gate", "before the gate is the Green Gate")
	same(Main.region_title(120.0, 0.0), "The Medieval Kingdom", "past the gate is the kingdom")
	var m := await start()
	await frames(20) # the minimap is asked four times a second
	check(words(m).contains("Hearthfen"), "the place stands under the minimap in play: " + words(m))
	var now: Dictionary = m.radar()
	check(now.pts.any(func(p: Array) -> bool: return p[2] == "n"), "folk within 46 m are blips: %s" % [now.pts])
	check(now.pts.any(func(p: Array) -> bool: return p[2] == "s"), "the Hearthfen shrine is a blip")
	check(now.pts.all(func(p: Array) -> bool: return Vector2(p[0], p[1]).length() <= Minimap.RANGE + 0.1),
		"nothing stands past the radar's 46 m rim")
	m.player.global_position = Vector3(0, m.player.global_position.y, -80) # web (0, 80), mirrored as the chart's are
	await frames(20)
	check(words(m).contains("The Giant Forest"), "the place follows the hero: " + words(m))
	check(not words(m).contains("Hearthfen"), "and the old place is put away")
	m.show_screen("pause")
	await frames(3)
	check(not words(m).contains("The Giant Forest"), "put away behind a screen, with the clock")
	m.show_screen("")
	await frames(20)
	check(words(m).contains("The Giant Forest"), "and back in play")
	await stop(m)
