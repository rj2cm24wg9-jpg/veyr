extends RoughBase
## A whole evening on two consoles. Bots play as people do, and what only grows, drifts apart or turns over is looked for.
##   (nothing)                          what was found here and cured, in half a minute
##   test=play net=busy minutes=8       bots play; both consoles are compared once a minute
##     pace=4 visits=1                  four times as much happens in a minute, and the guest goes home and comes back
##   test=turn net=good                 more messages each way than a 16-bit count holds
##   test=grow                          each action many times over: what stays behind
##   test=save                          what a save and a mended hill cost as the hill is dug away

const NETS := {
	"calm": {},
	"good": {"delay": 2.0, "jitter": 3.0},
	"busy": {"delay": 6.0, "jitter": 15.0, "loss": 0.01, "hold": 120.0, "holds": 0.5},
	"poor": {"delay": 20.0, "jitter": 40.0, "loss": 0.04, "hold": 400.0, "holds": 0.3},
}


func _ready() -> void:
	rough_scene = "res://tests/rough/soak_rough.tscn"
	for a in OS.get_cmdline_user_args():
		if a == "console":
			var args := {}
			for b in OS.get_cmdline_user_args():
				args[b.get_slice("=", 0)] = b.get_slice("=", 1)
			var c := Bot.new()
			add_child(c)
			c.begin(args)
			return
	super()


func _rough(args: Dictionary) -> void:
	var kind: String = args.get("test", "")
	var on: String = args.get("net", "good")
	match kind:
		"play": _evening(on, float(args.get("minutes", "8")), int(args.get("seed", "1")), float(args.get("pace", "1")), args.has("visits"))
		"turn": _turn(on)
		"grow": _grow(args.get("only", ""))
		"save": _save()


func weather(on: String) -> void:
	net.calm()
	for k: String in NETS[on]:
		net.set(k, NETS[on][k])


# ------------------------------------------------------------------ what turns over

func _turn(on: String) -> void:
	var c := start(["Ash", "Bea"])
	together(c[0], c[1])
	weather(on)
	_rates(c, "before")
	for quick: bool in [true, false]:
		for who in [0, 1]:
			var n := 70000
			c[1 - who].ask(["tally"])
			c[who].ask(["flood", n, 200 if quick else 60, quick])
			var t := Time.get_ticks_msec()
			while c[who].ask(["flooding"]) > 0 and Time.get_ticks_msec() - t < 60000:
				OS.delay_msec(100)
			OS.delay_msec(1500)
			var got: Dictionary = c[1 - who].ask(["tally"])
			var came := int(got.n.get(&"nothing", 0))
			print("%s: %s sent %d %s messages in %.1f s, %d came" % [on, c[who].name, n, "quick" if quick else "sure", (Time.get_ticks_msec() - t) / 1000.0, came])
			if not quick:
				same(came, n, "every sure one arrives")
			_rates(c, "after")
	var a := c[0].see()
	var b := c[1].see()
	same([a.state, b.state], [Net.HOST, Net.GUEST], "both are still together")


func _rates(c: Array[Console], when: String) -> void:
	for it in c:
		it.ask(["tally"])
	var t := Time.get_ticks_msec()
	OS.delay_msec(4000)
	var h: Dictionary = c[0].ask(["tally"])
	var g: Dictionary = c[1].ask(["tally"])
	var s := (Time.get_ticks_msec() - t) / 1000.0
	var r := [int(h.n.get(&"hero", 0)) / s, int(g.n.get(&"heroes", 0)) / s, int(g.n.get(&"foes", 0)) / s]
	print("%s: host hears hero %.1f/s, guest hears heroes %.1f/s and foes %.1f/s; longest waits %d, %d, %d ms; %s" % [when, r[0], r[1], r[2], int(h.gap.get(&"hero", 0)), int(g.gap.get(&"heroes", 0)), int(g.gap.get(&"foes", 0)), g.links])
	ok(r[0] > 11.0 and r[1] > 11.0 and r[2] > 7.0, "word still comes as often as it did, %s" % when, r)


# ------------------------------------------------------------------ an evening

func _evening(on: String, minutes: float, dice: int, pace: float, visits: bool) -> void:
	var c := start(["Ash", "Bea"])
	together(c[0], c[1])
	weather(on)
	_row("start", [c[0].ask(["count"]), c[1].ask(["count"])])
	for i in 2:
		c[i].ask(["play", i, dice * 100 + i, pace])
	_apart = 0
	var t := Time.get_ticks_msec()
	var round_ := 0
	var long_ := 60.0 / pace
	while (Time.get_ticks_msec() - t) / 60000.0 < minutes:
		OS.delay_msec(250)
		if int((Time.get_ticks_msec() - t) / 1000.0 / long_) <= round_:
			continue
		round_ = int((Time.get_ticks_msec() - t) / 1000.0 / long_)
		for it in c:
			it.ask(["rest"])
		OS.delay_msec(1200)
		_compare(c, round_)
		if round_ % ceili(pace) == 0:
			_row("round %d" % round_, [c[0].ask(["count"]), c[1].ask(["count"])])
		if visits and round_ % 3 == 0:
			c[0].ask(["on"])
			c[1].ask(["leave"])
			until(c[0], "the guest is gone", func(d: Dictionary) -> bool: return d.friends.is_empty())
			OS.delay_msec(1500)
			together(c[0], c[1])
			c[0].ask(["rest"])
			OS.delay_msec(1200)
			_apart = _goblins(c[0].ask(["state"])) - _goblins(c[1].ask(["state"]))
		for it in c:
			it.ask(["on"])
	for it in c:
		it.ask(["rest"])
	OS.delay_msec(1500)
	_compare(c, round_ + 1)
	_row("end", [c[0].ask(["count"]), c[1].ask(["count"])])
	for it in c:
		print(it.name, " ", it.ask(["diary"]))


var _apart := 0 ## goblins that fell for the host while the guest was at home


func _goblins(d: Dictionary) -> int:
	return int(d.kills.get("goblin", 0))


func _row(when: String, two: Array) -> void:
	for i in 2:
		var d: Dictionary = two[i]
		print("ROW %s %s | static %.2f MB, rss %.1f MB, objects %d, nodes %d, orphans %d, resources %d | lists %s | net %s | frames %s" % [when, ["Ash", "Bea"][i], d.static / 1048576.0, d.rss / 1048576.0, d.objects, d.nodes, d.orphans, d.resources, d.lists, d.net, d.frames])


## Everything both should agree on. A difference that heals by itself within two seconds is only told.
func _compare(c: Array[Console], minute: int) -> void:
	var wrong: Array = []
	for go in 3:
		var a: Dictionary = c[0].ask(["state"])
		var b: Dictionary = c[1].ask(["state"])
		wrong = []
		if a.rock != b.rock:
			wrong.append("rock")
		if a.foes.keys() != b.foes.keys():
			wrong.append("foes %s / %s" % [a.foes.keys(), b.foes.keys()])
		for n: int in a.foes:
			if b.foes.has(n) and (absf(a.foes[n][0] - b.foes[n][0]) > 0.5 or a.foes[n][1].distance_to(b.foes[n][1]) > 1.5):
				wrong.append("foe %d: %s / %s" % [n, a.foes[n], b.foes[n]])
		if a.roster != b.roster or a.friends != ["Bea"] or b.friends != ["Ash"]:
			wrong.append("who is here: %s / %s, %s / %s" % [a.roster, b.roster, a.friends, b.friends])
		if _goblins(a) - _goblins(b) != _apart:
			wrong.append("kills %s / %s, %d apart before" % [a.kills, b.kills, _apart])
		for d: Dictionary in [a, b]:
			if d.ore:
				wrong.append("%s's bag: %s" % [d.name, d.ore])
		if wrong.is_empty():
			break
		print("minute %d, look %d: %s" % [minute, go, wrong])
		OS.delay_msec(1500)
	same(wrong, [], "minute %d: both see the same" % minute)


# ------------------------------------------------------------------ what stays behind

func _grow(only: String) -> void:
	var c := start(["Ash", "Bea"])
	together(c[0], c[1])
	weather("good")
	OS.delay_msec(3000)
	var ways := [["nothing", 0, 4.0], ["swaps", 300, 6.0], ["embers", 100, 9.0], ["foes", 200, 8.0], ["camps", 60, 8.0], ["chat", 200, 5.0],
		["bag", 60, 5.0], ["journal", 60, 5.0], ["pause", 60, 5.0], ["talk", 60, 5.0], ["craft", 60, 5.0], ["together", 60, 5.0],
		["digs", 200, 8.0], ["falls", 40, 8.0], ["saves", 30, 6.0], ["walks", 30, 14.0]]
	for w: Array in ways:
		if only and not w[0] in only.split(","):
			continue
		# once to warm up what is made the first time and kept, then what each time adds
		var rows: Array = []
		for go in 3:
			for it in c:
				it.ask(["again", w[0], w[1]])
			var t := Time.get_ticks_msec()
			while (c[0].ask(["left"]) > 0 or c[1].ask(["left"]) > 0) and Time.get_ticks_msec() - t < 60000:
				OS.delay_msec(50)
			OS.delay_msec(3200) # what has fallen lies a while
			rows.append([c[0].ask(["count"]), c[1].ask(["count"])])
		for i in 2:
			var d := func(k: String) -> float: return float(rows[2][i][k] - rows[1][i][k])
			var n := maxf(1.0, w[1])
			print("GROW %-9s x%d %s | static %+.0f B each, objects %+.2f, nodes %+.2f, orphans %+.2f, resources %+.2f each | rss %+.1f MB | lists %s -> %s" % [
				w[0], w[1], c[i].name, d.call("static") / n, d.call("objects") / n, d.call("nodes") / n, d.call("orphans") / n, d.call("resources") / n, d.call("rss") / 1048576.0, rows[1][i].lists, rows[2][i].lists])
	if not only or "visits" in only:
		var rows: Array = []
		for go in 11:
			c[1].ask(["leave"])
			until(c[0], "gone", func(d: Dictionary) -> bool: return d.friends.is_empty())
			together(c[0], c[1])
			OS.delay_msec(1500)
			rows.append([c[0].ask(["count"]), c[1].ask(["count"])])
		for i in 2:
			var d := func(k: String) -> float: return float(rows[10][i][k] - rows[1][i][k]) / 9.0
			print("GROW visits    x9 %s | static %+.0f B each, objects %+.2f, nodes %+.2f, orphans %+.2f, resources %+.2f each | lists %s -> %s" % [
				c[i].name, d.call("static"), d.call("objects"), d.call("nodes"), d.call("orphans"), d.call("resources"), rows[1][i].lists, rows[10][i].lists])


# ------------------------------------------------------------------ what a save costs

func _save() -> void:
	var c := start(["Ash", "Bea"])
	together(c[0], c[1])
	for places: int in [0, 1000, 5000, 20000, 50000, 200000]:
		var n: int = c[0].ask(["hollow", places])
		OS.delay_msec(500)
		c[1].ask(["hollow", places])
		OS.delay_msec(4000)
		var a: Dictionary = c[0].ask(["price"])
		var b: Dictionary = c[1].ask(["price"])
		print("SAVE %d places dug | host: save %s ms, file %d KB, sum %.2f ms, laying a hill %d ms | guest: save %s ms, laying %d ms" % [n, a.save, a.kb, a.sum, a.lay, b.save, b.lay])


## One console with somebody at the controller.
class Bot extends RoughConsole:
	const HILL := Vector3(-46, 0, 0)
	var on_ := false
	var role := 0
	var pace := 1.0
	var dice := RandomNumberGenerator.new()
	var job := "dig"
	var begun := 0.0
	var did := {}
	var out := {} ## ore that came out of the rock in our hands
	var spent := {}
	var had := {}
	var _until := 0.0
	var _next_menu := 0.0
	var _next_line := 0.0
	var _next_ember := 0.0
	var _place := Vector3.ZERO
	var _stood := Vector3.ZERO
	var _stuck := 0.0
	var _bit := 0.0 ## when the pick last took something away
	var _flood := 0
	var _a_frame := 0
	var _flood_quick := false
	var _again := ""
	var _left := 0
	var _tick := 0
	# frames, by the clock on the wall
	var _then := 0
	var _frames := 0
	var _long: Array = [] ## the longest frames: [ms, second, what happened in it]
	var _since := 0.0
	var _laid := ""
	var _worst_process := 0.0
	var _worst_physics := 0.0
	var _mesh := [0, 0.0, 0.0] ## chunks drawn again: how many, ms in all, the longest
	var _was_dirty := 0


	func begin(args: Dictionary) -> void:
		super(args)
		main.player.mined.connect(func(r: Dictionary, _where: Vector3) -> void:
			if r.removed if r.has("removed") else r.changed:
				_bit = now()
				_count("bites")
			for id: String in r.drops:
				out[id] = int(out.get(id, 0)) + int(r.drops[id]))
		main.player.died.connect(func() -> void: _count("fell"))
		# after Coop has dealt with it: did a friend's blow count?
		Net.got.connect(func(from: int, what: StringName, data: Variant) -> void:
			if what != &"hit" or not Net.is_host():
				return
			var key := [from, data[0]]
			var at := int(main.coop._hits.get(key, -100000))
			var ms := Time.get_ticks_msec()
			if ms - at <= 3:
				_count("blows of theirs that count")
			elif not main.coop.foes.has(data[0]):
				_count("blows of theirs on somebody who has fallen")
			elif ms - at < 300:
				_count("blows of theirs lost to the rest between two")
			else:
				_count("blows of theirs from too far"))


	func _count(what: String) -> void:
		did[what] = int(did.get(what, 0)) + 1


	func now() -> float:
		return Time.get_ticks_msec() / 1000.0


	func _process(dt: float) -> void:
		var t := Time.get_ticks_usec()
		if _then:
			var ms := (t - _then) / 1000.0
			_frames += 1
			if ms > 40.0:
				var what := "save" if main._since_save < _since else ""
				if not Net.journal.is_empty() and Net.journal[-1] != _laid:
					what += " / " + Net.journal[-1]
				_long.append([snappedf(ms, 0.1), int(now() - begun), what])
				if _long.size() > 400:
					_long.pop_front()
			_worst_process = maxf(_worst_process, Performance.get_monitor(Performance.TIME_PROCESS))
			_worst_physics = maxf(_worst_physics, Performance.get_monitor(Performance.TIME_PHYSICS_PROCESS))
		_then = t
		_since = main._since_save
		_laid = Net.journal[-1] if not Net.journal.is_empty() else ""
		super(dt)
		for i in mini(_flood, _a_frame):
			Net.send(&"nothing", i, 0, _flood_quick)
			_flood -= 1
		if _left > 0:
			_do_again()


	func flood(n: int, a_frame: int, quick: bool) -> void:
		_flood = n
		_a_frame = a_frame
		_flood_quick = quick


	func flooding() -> int:
		return _flood


	# -------------------------------------------------------------- playing

	func play(who: int, seed_: int, pace_: float) -> void:
		role = who
		pace = pace_
		dice.seed = seed_
		begun = now()
		var bag := main.player.bag
		bag.add("itm_bandage", 3)
		main.player.progress.mark("ember")
		for id: String in ["mat_stone", "mat_copper", "mat_coal", "mat_iron"]:
			had[id] = bag.count_of(id)
		out.clear()
		spent.clear()
		_next_menu = now() + 20.0 + 7.0 * who
		_next_line = now() + 8.0 + 5.0 * who
		job = ""
		on()


	func on() -> void:
		on_ = true
		main.player.controls = main.hud.screen == ""


	func rest() -> void:
		on_ = false
		if main.hud.screen != "":
			main.show_screen("")
		_still()


	func _still() -> void:
		Input.action_release("move_forward")
		for a: String in ["attack", "block", "sprint"]:
			if Pad.held(a):
				Pad.send(a, false)


	func _press(a: String) -> void:
		Pad.send(a, true)
		Pad.send(a, false)
		_count(a)


	func _physics_process(dt: float) -> void:
		super(dt)
		var site := main.world.site
		if _was_dirty > 0 or not site._dirty.is_empty():
			_mesh = [_mesh[0] + 1, _mesh[1] + site.last_remesh_ms, maxf(_mesh[2], site.last_remesh_ms)]
		_was_dirty = site._dirty.size()
		if on_:
			_play(dt)


	func _play(dt: float) -> void:
		var p := main.player
		var t := now()
		if p.hp <= 0.0:
			_still()
			job = ""
			return
		if main.hud.screen != "":
			if t > _until:
				_press("pause" if main.hud.screen != "talk" else "dodge")
				if main.hud.screen != "":
					main.show_screen("")
				_next_menu = t + dice.randf_range(12.0, 30.0) / pace
				job = ""
			return
		if not p.controls:
			return
		if t > _next_line:
			_next_line = t + dice.randf_range(9.0, 22.0) / pace
			if Net.write_line(["Hello!", "Come to me.", "Wait for me.", "Follow me.", "Help!", "Ready.", "Well fought.", "Let us dig."][dice.randi() % 8]) == "":
				_count("lines")
		if t > _next_menu:
			_still()
			_press(["bag", "journal", "pause", "talk", "craft"][dice.randi() % 5])
			_until = t + dice.randf_range(1.0, 3.5) / pace
			return
		# both keep to the same round: forty seconds at the hill, forty at the camp and with Cookie
		var turn := "dig" if int((t - begun) * pace / 40.0) % 2 == 0 else "fight"
		if job != turn:
			job = turn
			_begin_job()
		if job == "dig":
			_dig_on(dt)
		else:
			_fight_on(dt)


	func _begin_job() -> void:
		var p := main.player
		_still()
		_count(job)
		if job == "dig":
			if not p.holding_pick():
				_press("swap")
			# every other time in the same hole
			var a := 0.0 if int((now() - begun) * pace / 80.0) % 2 == 0 else (0.5 + role * 1.7 + dice.randf_range(-0.4, 0.4))
			var way := Vector3(cos(a), 0, sin(a))
			_place = HILL
			p.global_position = _on_top(HILL + way * 13.5 + Vector3(0, 0, role * 1.2))
			p.velocity = Vector3.ZERO
			p.face(-way)
		else:
			if p.holding_pick():
				_press("swap")
			var camp: Vector3 = main.story.places.ground(QuestPlaces.CAMP)
			_place = camp
			var at := camp + Vector3(dice.randf_range(-5.0, 5.0), 0.5, 13.0 + role * 2.0)
			if dice.randf() < 0.25 and main.coop.foes.values().any(func(f: SliceFoe) -> bool: return f.boss_id != ""):
				_place = main.world.ring
				at = main.world.ring + Vector3(role * 3.0 - 1.5, 0.3, 9.0)
			p.global_position = at
			p.velocity = Vector3.ZERO
		_stood = p.global_position
		_stuck = 0.0


	func _on_top(at: Vector3) -> Vector3:
		var q := PhysicsRayQueryParameters3D.create(at + Vector3.UP * 14.0, at + Vector3.DOWN * 4.0, 3, [main.player.get_rid()])
		var hit := main.get_world_3d().direct_space_state.intersect_ray(q)
		return hit.position + Vector3.UP * 0.15 if hit else at + Vector3.UP * 0.3


	func _dig_on(dt: float) -> void:
		var p := main.player
		var to := _place - p.global_position
		to.y = 0.0
		if to.length() > 2.0:
			p.face(to.rotated(Vector3.UP, sin(now() * 0.7 + role) * 0.6))
		else:
			_place = HILL + Vector3(dice.randf_range(-9.0, 9.0), 0, dice.randf_range(-9.0, 9.0))
		Input.action_press("move_forward")
		if not Pad.held("attack"):
			Pad.send("attack", true)
		if now() - _bit > 1.5: # nothing gives here: higher, lower, or somewhere else
			_bit = now()
			p._pitch = dice.randf_range(-0.8, 0.35)
			p.arm.rotation.x = p._pitch
		_stuck_rule(dt, 6.0)
		if p.bag.room_for("mat_stone") < 6: # as if it had been worked into something
			for id: String in had:
				var n := p.bag.count_of(id) - int(had[id])
				if n > 0 and p.bag.take(id, n):
					spent[id] = int(spent.get(id, 0)) + n
			_count("spent")


	func _fight_on(dt: float) -> void:
		var p := main.player
		var best: SliceFoe = null
		var far := 45.0
		for f: SliceFoe in main.coop.foes.values():
			var d := f.global_position.distance_to(p.global_position)
			if f.alive() and d < far:
				best = f
				far = d
		if best == null:
			# nobody left here: about, and to the next
			var to := _place + Vector3(sin(now() * 0.3 + role * 2.0), 0, cos(now() * 0.3 + role * 2.0)) * 8.0 - p.global_position
			to.y = 0.0
			p.face(to)
			Input.action_press("move_forward")
			if Pad.held("attack"):
				Pad.send("attack", false)
			_stuck_rule(dt, 3.0)
			return
		var to := best.global_position - p.global_position
		to.y = 0.0
		if p.lock_on == null:
			p.face(to)
			if dice.randf() < 0.01:
				_press("lock")
		if far > 5.0 and far < 13.0 and now() > _next_ember and p.mana >= 12.0:
			_next_ember = now() + dice.randf_range(2.0, 5.0)
			_press("ember")
		var near := to.length() < 1.2 + best.radius
		if near:
			Input.action_release("move_forward")
		else:
			Input.action_press("move_forward")
			_stuck_rule(dt, 3.0)
		var shows := best.state == SliceFoe.TELL
		var guard := shows and best.number % 3 == 0
		if guard != Pad.held("block"):
			Pad.send("block", guard)
			_count("block")
		if shows and best.number % 3 == 1 and dice.randf() < 0.05:
			_press("dodge")
		var hit := near and not guard
		if hit != Pad.held("attack"):
			Pad.send("attack", hit)
		if p.hp < 45.0 and dice.randf() < 0.02:
			_press("heal")


	## Nobody stands before a wall for ever.
	func _stuck_rule(dt: float, patience: float) -> void:
		var p := main.player
		if p.global_position.distance_to(_stood) > 0.7:
			_stood = p.global_position
			_stuck = 0.0
			return
		_stuck += dt
		if _stuck > patience:
			_stuck = 0.0
			_count("stuck")
			if job == "dig":
				_place = HILL + Vector3(dice.randf_range(-9.0, 9.0), 0, dice.randf_range(-9.0, 9.0))
			else:
				p.global_position += Vector3(dice.randf_range(-2.0, 2.0), 0.6, dice.randf_range(-2.0, 2.0))


	# -------------------------------------------------------------- what it can be asked

	func state() -> Dictionary:
		var p := main.player
		var foes := {}
		for n: int in main.coop.foes:
			var f: SliceFoe = main.coop.foes[n]
			foes[n] = [f.hp, f.trail.last if f.puppet else f.global_position]
		foes.sort()
		var ore := {}
		for id: String in had:
			var want := int(had[id]) + int(out.get(id, 0)) - int(spent.get(id, 0))
			if want != p.bag.count_of(id):
				ore[id] = [want, p.bag.count_of(id)]
		var names := Net.roster.values().map(func(r: Dictionary) -> String: return r.name)
		return {"name": Net.my_name, "rock": hash(main.world.site.field.density), "foes": foes, "roster": names, "friends": main.coop.friends.values().map(func(f: Friend) -> String: return f.who),
			"kills": p.progress.kills, "xp": p.progress.xp, "crowns": p.progress.crowns, "quests": p.progress.quests, "ore": ore, "state": Net.state}


	func count() -> Dictionary:
		var c := main.coop
		var lit := 0
		for l: Array in c._lit.values():
			lit += l.size()
		var trails := 0
		for f: Friend in c.friends.values():
			trails += f.trail._at.size()
		var rss := 0
		var open := DirAccess.get_files_at("/proc/self/fd").size() + DirAccess.get_directories_at("/proc/self/fd").size()
		var f := FileAccess.open("/proc/self/statm", FileAccess.READ)
		if f:
			rss = int(f.get_line().get_slice(" ", 1)) * 4096
		var sent := []
		if Net._enet and Net._enet.host:
			for s in [ENetConnection.HOST_TOTAL_SENT_DATA, ENetConnection.HOST_TOTAL_SENT_PACKETS, ENetConnection.HOST_TOTAL_RECEIVED_DATA, ENetConnection.HOST_TOTAL_RECEIVED_PACKETS]:
				sent.append(int(Net._enet.host.pop_statistic(s)))
		var signals := Net.said.get_connections().size() + Net.heard.get_connections().size() + Net.changed.get_connections().size() + Settings.changed.get_connections().size() + Pad.action.get_connections().size()
		var worst := _long.duplicate()
		worst.sort_custom(func(a: Array, b: Array) -> bool: return a[0] > b[0])
		var out_ := {
			"static": int(Performance.get_monitor(Performance.MEMORY_STATIC)), "rss": rss, "objects": int(Performance.get_monitor(Performance.OBJECT_COUNT)),
			"nodes": int(Performance.get_monitor(Performance.OBJECT_NODE_COUNT)), "orphans": int(Performance.get_monitor(Performance.OBJECT_ORPHAN_NODE_COUNT)),
			"resources": int(Performance.get_monitor(Performance.OBJECT_RESOURCE_COUNT)),
			"lists": {"hits": c._hits.size(), "embers": c._embers.size(), "lit": lit, "purse": c._purse.size() + Net._purse.size(), "mended": c._mended.size(), "foes": c.foes.size(), "trails": trails,
				"journal": Net.journal.size(), "lines": Net.lines.size(), "kept": 0, "keys": Net._keys.size(), "wait": Net._waiting.size() + 0, "worlds": Net.finder.worlds.size(), "edits": main.world.site.field.edits.size(),
				"signals": signals, "files": open, "children": main.get_child_count(), "next": c._next},
			"net": sent, "frames": "%d, worst process %.1f physics %.1f ms, %d over 40 ms: %s" % [_frames, _worst_process * 1000.0, _worst_physics * 1000.0, _long.size(), worst.slice(0, 5)] + "; %d chunks drawn, %.1f ms each, %.1f at most" % [_mesh[0], _mesh[1] / maxf(1.0, _mesh[0]), _mesh[2]]}
		_mesh = [0, 0.0, 0.0]
		_frames = 0
		_long.clear()
		_worst_process = 0.0
		_worst_physics = 0.0
		return out_


	func diary() -> String:
		return "did %s; ore %s, spent %s; xp %d, kills %s, crowns %d" % [did, out, spent, main.player.progress.xp, main.player.progress.kills, main.player.progress.crowns]


	# -------------------------------------------------------------- the same thing many times

	func again(what: String, n: int) -> void:
		_again = what
		_left = n
		_tick = 0


	func left() -> int:
		return _left


	func _do_again() -> void:
		_tick += 1
		var p := main.player
		match _again:
			"swaps":
				if _tick % 2 == 0:
					p.swap()
					_left -= 1
			"embers":
				if _tick % 4 == 0:
					p.progress.mark("ember")
					p.mana = 100.0
					p._ember_wait = 0.0
					p._swing = 0.0
					p.cast_ember()
					_left -= 1
			"foes":
				if Net.is_host() and _tick % 2 == 0:
					main._spawn("goblin", Vector3(8 + _left % 7, 0.1, 6 + _left % 5)).take_hit(100000, Vector3.ZERO)
				_left -= 1 if _tick % 2 == 0 else 0
			"camps":
				if Net.is_host() and _tick % 4 == 0:
					main.story._fill = true
					main.story._clear_camp()
					main.story._camp()
				_left -= 1 if _tick % 4 == 0 else 0
			"chat":
				if Net.is_host():
					Net.write_line("line %d" % _left)
				_left -= 1
			"bag", "journal", "pause", "talk", "craft", "together":
				if _tick % 4 == 0:
					if main.hud.screen == "":
						main.show_screen(_again)
					else:
						main.show_screen("")
						_left -= 1
			"digs":
				if _tick % 2 == 0:
					p.mine(HILL + Vector3(11.5 - (_left % 40) * 0.3, 1.3 + (_left / 40) * 0.8, role), Vector3.RIGHT)
					_left -= 1
			"falls":
				if _tick % 6 == 0:
					if p.hp > 0.0:
						p.take_hit(100000, p.global_position + Vector3.FORWARD)
					else:
						p.revive()
						_left -= 1
			"saves":
				if _tick % 4 == 0:
					main.save()
					_left -= 1
			"walks":
				if _tick % 24 == 0:
					# over the hills and back, a hundred metres at a time
					p.global_position = Vector3(90.0 if _left % 2 else -90.0, 0.0, -60.0 - 10.0 * (_left % 5))
					p.global_position = _on_top(p.global_position)
					p.velocity = Vector3.ZERO
					_left -= 1
					if _left == 0:
						p.global_position = p.home
			_:
				_left = 0


	# -------------------------------------------------------------- prices

	## Takes rock away until so many places have changed.
	func hollow(places: int) -> int:
		var f := main.world.site.field
		var at := 0
		while f.edits.size() < places and at < f.density.size():
			if f.density[at] > 0 and f.material[at] != DigField.BEDROCK:
				f.density[at] = 0
				f.edits[at] = 0
			at += 1
		return f.edits.size()


	func price() -> Dictionary:
		var out_ := {"save": [], "kb": 0, "sum": 0.0, "lay": 0}
		for i in 3:
			var t := Time.get_ticks_usec()
			main.save()
			out_.save.append(snappedf((Time.get_ticks_usec() - t) / 1000.0, 0.1))
		out_.kb = FileAccess.get_file_as_bytes(SaveGame.path(1)).size() / 1024
		var t := Time.get_ticks_usec()
		hash(main.world.site.field.density)
		out_.sum = (Time.get_ticks_usec() - t) / 1000.0
		var d := main.world.site.field.to_data()
		t = Time.get_ticks_usec()
		main.world.site.load_data(d)
		out_.lay = (Time.get_ticks_usec() - t) / 1000
		return out_
