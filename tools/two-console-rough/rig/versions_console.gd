extends RoughConsole
## A console that can also walk through Hearthfen's story by itself, by the same calls the X button makes. The test tells
## it which parts to do, in which order, and looks on.

var busy := false
var log_: Array[String] = []
var strong := true ## never falls in a fight: the story is looked at here, not the sword


## reviewer "world": how often a boss came up here, and fell
var rises := 0
var falls := 0


func begin(args: Dictionary) -> void:
	super(args)
	main.child_entered_tree.connect(func(n: Node) -> void:
		if n is SliceFoe and (n as SliceFoe).boss_id:
			rises += 1
			(n as SliceFoe).fell.connect(func(_f: SliceFoe) -> void: falls += 1))
	var p := main.player
	if args.has("fresh") and p.progress.marks.is_empty(): # somebody who begins at the very beginning: no knife
		while p.bag.count_of("wpn_stone_knife") > 0:
			p.bag.take("wpn_stone_knife", 1)


## Where the story stands, all of it.
func book() -> Dictionary:
	var p := main.player.progress
	var d := p.to_data()
	d.level = p.level()
	d.hp = main.player.hp
	d.near = main._near().get("label", "")
	d.card = main._next()
	d.boss = is_instance_valid(main.boss) and main.boss.alive()
	d.bag = {}
	for s in main.player.bag.stacks:
		d.bag[s.def] = int(d.bag.get(s.def, 0)) + int(s.count)
	d.camp = main.story.camp.size()
	d.mark = main.hud._mark.at
	d.speech = "" if main.hud.quiet() else main.hud._line.text
	d.pos = main.player.global_position
	d.state = Net.state
	d.arrived = main.coop.arrived
	d.visiting = main.coop.visiting
	d.busy = busy
	d.log = log_
	d.ring = main.world.ring
	d.foes = main.coop.foes.size()
	return d


## What is on the disk.
func kept() -> Dictionary:
	main.save()
	var d := SaveGame.read(1)
	return {"progress": d.player.progress, "bag": d.player.bag, "hp": d.player.hp}


func people() -> Dictionary:
	var out := {}
	for id: String in main.story.people:
		out[id] = main.story.people[id].global_position
	return out


func mortal(yes: bool) -> void:
	strong = not yes


## Sets a journey further on, or back.
func be(d: Dictionary) -> void:
	main.player.progress.from_data(d)
	main.story.begin()
	main._call_foes()
	main._objective()


## As somebody who has not met Cookie yet, wherever they are.
func unmeet() -> void:
	main.player.progress.flags.erase("cookie")
	main.player.progress.changed.emit()


func give(item: String, n: int) -> int:
	return main.player.bag.add(item, n)


## The host's foe has only this much life left.
func weaken(boss_only: bool, left: float) -> void:
	for f: SliceFoe in main.coop.foes.values():
		if f.boss_id or not boss_only:
			f.hp = minf(f.hp, left)


func go(parts: Array) -> void:
	busy = true
	log_.clear()
	main.player.controls = true
	for part: Variant in parts:
		var row: Array = part if part is Array else [part]
		var t := Time.get_ticks_msec()
		var wrong: String = await callv("_do_" + str(row[0]), row.slice(1))
		log_.append("%s %s, %.1f s" % [" ".join(row.map(func(x: Variant) -> String: return str(x))), wrong if wrong else "ok", (Time.get_ticks_msec() - t) / 1000.0])
	main.player.controls = false
	busy = false


func _ticks(n: int) -> void:
	for i in n:
		await get_tree().physics_frame


func _seconds(s: float) -> void:
	await get_tree().create_timer(s).timeout


func _press() -> void:
	main._on_action("interact", true)


func _at(where: Vector3) -> void:
	main.player.velocity = Vector3.ZERO
	main.player.global_position = where


func _hear_out() -> void:
	for i in 30:
		if main._lines.is_empty():
			return
		await _ticks(6)
		_press()
	await _ticks(2)


func _do_read() -> String:
	_at(main.world.board + Vector3(0.4, 0.1, 1.4))
	await _ticks(10)
	if main._near().get("label", "") != "Read the noticeboard":
		return "NO board, but " + str(main._near().get("label", ""))
	_press()
	await _ticks(10)
	main.show_screen("")
	await _ticks(5)
	return "" if main.player.progress.marks.has("read") else "NOT read"


func _do_tanic(what := "Speak to Tanic") -> String:
	for i in 40:
		_at(main.world.tanic + Vector3(0.3, 0.1, 1.5))
		await _ticks(6)
		if main._near().get("label", "") == what:
			break
	if main._near().get("label", "") != what:
		return "NO '%s', but '%s'" % [what, main._near().get("label", "")]
	_press()
	await _hear_out()
	await _ticks(3)
	return ""


func _do_gather(item: String, n: int) -> String:
	var bag := main.player.bag
	var end := Time.get_ticks_msec() + 90000
	while bag.count_of(item) < n and Time.get_ticks_msec() < end:
		var at: Variant = main.nearest(item)
		if at == null:
			await _seconds(0.5)
			continue
		_at(at + Vector3(0, 0.1, 0.9))
		await _ticks(6)
		if str(main._near().get("label", "")).begins_with("Gather"):
			_press()
		await _ticks(32)
	return "" if bag.count_of(item) >= n else "ONLY %d of %d %s" % [bag.count_of(item), n, item]


func _do_knife() -> String:
	main.hud.crafted.emit(FirstLoop.recipe())
	await _ticks(6)
	return "" if FirstLoop.has_edge(main.player.bag) else "NO knife"


func _do_speak(id: String, label := "") -> String:
	var v: Villager = main.story.people[id]
	var name_: String = GameData.npc(id).name
	var said := ""
	for turn: float in [0.0, 1.2, 2.4, 3.6, 4.8, 0.0, 1.2]:
		_at(v.global_position + Vector3(0, 0.1, 1.7).rotated(Vector3.UP, turn))
		await _ticks(16)
		said = str(main._near().get("label", ""))
		if said.contains(name_) and (label == "" or said == label):
			_press()
			await _hear_out()
			await _ticks(4)
			return ""
	return "NOBODY: '%s' and not %s" % [said, label if label else name_]


## Stands there until the story has noticed.
func _do_reach(x: float, z: float) -> String:
	_at(main.story.places.ground(Vector2(x, z)) + Vector3(0, 0.4, 0))
	await _seconds(0.6)
	return ""


func _do_copper(n: int) -> String:
	var p := main.player
	while not p.holding_pick():
		p.swap()
	var site := main.world.site
	var f := site.field
	var end := Time.get_ticks_msec() + 60000
	var swings := 0
	var hill := GameData.from_web(Hearthfen.DIG_AT.x, Hearthfen.DIG_AT.y)
	while p.bag.count_of("mat_copper") < n and Time.get_ticks_msec() < end:
		# the copper nearest to the foot of the hill, on our own side of it
		var foot := hill + Vector3(12.5, 0.3, -5.0 if Net.is_host() else 5.0)
		var best := INF
		var at := Vector3.ZERO
		for y in range(16, 36):
			for z in f.size.z:
				for x in f.size.x:
					var i := f.index(Vector3i(x, y, z))
					if f.material[i] == DigField.COPPER and f.density[i] >= DigField.SURFACE:
						var w := site.to_global(Vector3(x, y, z) * DigField.CELL)
						var far := w.distance_to(foot)
						if far < best:
							best = far
							at = w
		if best > 60.0:
			return "NO copper left"
		_at((at + (foot - at).limit_length(6.0)) + Vector3(0, 0, 0))
		p.mine(at + Vector3(0.3, 0, 0), Vector3.RIGHT)
		swings += 1
		await _ticks(26)
	_at(hill + Vector3(17, 0.3, 0))
	while p.holding_pick():
		p.swap()
	return "" if p.bag.count_of("mat_copper") >= n else "ONLY %d copper after %d swings" % [p.bag.count_of("mat_copper"), swings]


## Fights whatever stands round a place until nothing does, or for so long.
func _do_fight(x: float, z: float, seconds := 40.0) -> String:
	var p := main.player
	var place := main.story.places.ground(Vector2(x, z))
	while p.holding_pick():
		p.swap()
	_at(place + Vector3(0, 0.4, 6.0))
	var end := Time.get_ticks_msec() + int(seconds * 1000.0)
	var seen := 0
	var quiet := 0
	while Time.get_ticks_msec() < end and quiet < 90:
		var f: SliceFoe = null
		for g: SliceFoe in main.coop.foes.values():
			if g.alive() and g.global_position.distance_to(place) < 26.0 and (f == null or g.global_position.distance_to(p.global_position) < f.global_position.distance_to(p.global_position)):
				f = g
		if f == null:
			quiet += 1
			await _ticks(1)
			continue
		seen += 1
		quiet = 0
		if strong:
			p.hp = p.progress.max_hp()
		if p.hp <= 0.0:
			await _ticks(10)
			continue
		var to := p.global_position - f.global_position
		to.y = 0.0
		to = to.normalized() if to.length() > 0.1 else Vector3.BACK
		_at(f.global_position + to * (f.radius + 0.9) + Vector3(0, 0.1, 0))
		p.face(-to)
		await _ticks(4)
		if p.hp > 0.0:
			p.strike()
		await _ticks(24)
	return "" if quiet >= 90 else "STILL something there after %.0f s" % seconds


## The camp on stilts until Edda's step is passed: who finds it empty walks back to the village, as the camp wants it.
func _do_camp() -> String:
	var empty := 0
	for i in 12:
		await _do_reach(-42, 96)
		await _do_fight(-42, 96)
		if QuestBook.step(main.player.progress, "q_stilt_camp").get("k", "") != "kill":
			if empty:
				log_.append("found the camp empty %d times" % empty)
			return ""
		empty += 1
		await _do_reach(0, 0)
		await _seconds(2.0)
	return "EMPTY camp %d times" % empty


func _do_wait(seconds: float) -> String:
	await _seconds(seconds)
	return ""


## A beat of The Second Bell: where, what X must say there, and which beat it is.
func _do_beat(where: String, label: String, id: String) -> String:
	var p := main.player.progress
	var at: Vector3 = main.world.get(where)
	for i in 10:
		_at(at + Vector3(0.9, 0.2, 0.9))
		await _ticks(10)
		if main._near().get("label", "") == label:
			_press()
			await _ticks(6)
			break
	return "" if p.beats.has(id) else "NO beat %s: '%s'" % [id, main._near().get("label", "")]


func _do_shut() -> String:
	Net.leave()
	await _ticks(10)
	return ""


# ------------------------------------------------------------------ reviewer "world"

func bosses() -> Array:
	return [rises, falls]


func called(to: String) -> void:
	Net.my_name = to


func age_camp(s: float) -> void:
	if main.story.get("_fallen_for") != null:
		main.story.set("_fallen_for", main.story.get("_fallen_for") + s)


func camp_now() -> Dictionary:
	var out := {"n": 0, "since": main.story.get("_fallen_for"), "hp": main.player.hp, "foes": [], "screen": main.hud.screen, "paused": get_tree().paused}
	for f: Variant in main.story.camp:
		if is_instance_valid(f) and (f as SliceFoe).alive():
			out.n += 1
			out.foes.append([f.number, f.hp, snappedf(f.global_position.distance_to(main.player.global_position), 0.1)])
	return out


## Stands so many metres from the middle of the camp, on the ground there.
func beside_camp(far: float) -> float:
	var at := main.story.places.ground(QuestPlaces.CAMP + Vector2(far, 0.0))
	main.player.velocity = Vector3.ZERO
	main.player.global_position = at + Vector3(0, 0.4, 0)
	return main.player.global_position.distance_to(main.story.places.ground(QuestPlaces.CAMP))
