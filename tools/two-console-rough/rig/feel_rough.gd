extends RoughBase
## Fighting, digging and seeing each other over a wireless network. Every part plays at the pace of a real hand and
## writes down what each television showed and when; the clock of this machine is the same for both consoles.
##   godot --headless --path . res://tests/rough/feel_rough.tscn -- what=blows net=busy secs=40 foes=2 seed=1
## what: blows, embers, last, tell (with after=0 spread=0.25 run=1 the guest steps out of the blow), walk, dig; several
## with commas. What the televisions showed is kept in out/. With no arguments: a check of what was found, half a minute.

const NETS := {
	"calm": [0.0, 0.0, 0.0, 0.0, 0.0],
	"good": [2.0, 3.0, 0.0, 0.0, 0.0],
	"busy": [6.0, 15.0, 0.01, 120.0, 0.5],
	"poor": [20.0, 40.0, 0.04, 400.0, 0.3],
}
const FIELD := Vector3(-3, 0.1, 0) ## open ground in the middle of the village

## A console that fights, walks and digs by itself.
class Feel:
	extends RoughConsole

	var told: Array = [] ## [when, what, ...]
	var reel := PackedFloat64Array()
	var filming := false
	var watch := 0
	var tireless := false
	var at_foes := false
	var throwing := false
	var plan: Array = [] ## of a walk: [seconds, forward, turn a second, running]
	var leave_after := -1.0
	var leave_run := false
	var leave_spread := 0.0 ## each time a little later, by up to this
	var leave_way := "move_left"
	var strike_when := 0.0
	var dig_from := -1
	var dig_side := 0.0
	var pin := Vector3.INF ## held here: a test's hero would sink into a hill it was put in
	var leap_when := 0.0 ## at this moment it stands at `leap_to`
	var leap_to := Vector3.ZERO
	var credit := {}
	var _tell_at := 0.0
	var _leave_at := 0.0
	var _mark_was := -1
	var _left := false
	var _ticks := 0
	var _plan_at := 0.0

	static func now() -> float:
		return Time.get_unix_time_from_system()

	func begin(args: Dictionary) -> void:
		super(args)
		Net.got.connect(_note)
		main.player.hurt.connect(func(n: int, how: String) -> void: told.append([now(), "hurt", how, n]))
		for f: SliceFoe in main.coop.foes.values():
			_hear_asks(f)
		main.child_entered_tree.connect(func(n: Node) -> void:
			if n is SliceFoe:
				_hear_asks(n))

	func _hear_asks(f: SliceFoe) -> void:
		f.asked.connect(func(foe: SliceFoe, n: int, from: Vector3) -> void:
			told.append([now(), "asked" if from == main.player.global_position else "burnt", foe.number, n]))

	func _note(_from: int, what: StringName, d: Variant) -> void:
		match what:
			&"hit", &"burn":
				var f: SliceFoe = main.coop.foes.get(d[0])
				told.append([now(), "got " + what, d[0], f.hp if f else 0.0])
			&"blow", &"fell", &"parry", &"dig", &"ember", &"sum", &"ground":
				told.append([now(), "got " + what, d[0] if d is Array else d if d is int else 0])
			&"hero":
				told.append([now(), "got hero", d[0], d[2], d[3]])
			&"heroes":
				if d.has(1):
					told.append([now(), "got hero", d[1][0], d[1][2], d[1][3]])
			&"foes":
				if watch and d.has(watch):
					told.append([now(), "got foe", d[watch][0], d[watch][2], d[watch][3], d[watch][4], d[watch][5]])

	func _physics_process(dt: float) -> void:
		super(dt)
		var p := main.player
		_ticks += 1
		if tireless:
			p.stamina = p.progress.max_stamina()
			p.hp = p.progress.max_hp()
			p.mana = 100.0
		if pin.is_finite():
			p.global_position = pin
			p.velocity = Vector3.ZERO
		if at_foes:
			_face_foes()
		if throwing and p._ember_wait <= 0.0 and p._swing <= 0.0:
			if p.cast_ember():
				told.append([now(), "cast"])
		if leap_when > 0.0 and now() >= leap_when:
			leap_when = 0.0
			p.global_position = leap_to
			p.velocity = Vector3.ZERO
			told.append([now(), "leapt"])
		if strike_when > 0.0 and now() >= strike_when:
			strike_when = 0.0
			p.strike()
		if dig_from >= 0 and (_ticks - dig_from) % 26 == 0:
			_dig_once((_ticks - dig_from) / 26)
		if plan:
			_walk_on(dt)
		if leave_after >= 0.0:
			_leave()
		if filming:
			_film()

	func _face_foes() -> void:
		var p := main.player
		var to := Vector3.ZERO
		for f: SliceFoe in main.coop.foes.values():
			var d := f.global_position - p.global_position
			d.y = 0.0
			if d.length() < 5.0:
				to += d.normalized()
		if to.length() > 0.1:
			p.face(to.normalized())

	func _film() -> void:
		var p := main.player
		var f: Friend = main.coop.friends.values()[0] if main.coop.friends else null
		var g: SliceFoe = main.coop.foes.get(watch)
		var row := PackedFloat64Array([now(), p.global_position.x, p.global_position.z, p.body.rotation.y])
		row.append_array([f.global_position.x, f.global_position.z, f._body.rotation.y, f.trail.last.x, f.trail.last.z] if f else [0, 0, 0, 0, 0])
		row.append_array([g.state, g._clock, g.global_position.x, g.global_position.z, g.rotation.y, float(g._mark.visible)] if g else [-1, 0, 0, 0, 0, 0])
		row.append(Engine.get_process_frames())
		reel.append_array(row)

	func _walk_on(_dt: float) -> void:
		var p := main.player
		var s: Array = plan[0]
		if _plan_at == 0.0:
			_plan_at = now()
			told.append([_plan_at, "leg", s[1], s[2], s[3]])
			if s.size() > 4:
				p.global_position = s[4]
				p.velocity = Vector3.ZERO
				p.face(s[5])
			if s[1] > 0.0:
				Input.action_press("move_forward")
			else:
				Input.action_release("move_forward")
			Pad.send("sprint", s[3])
		p.yaw.rotation.y += float(s[2]) * _dt
		if now() - _plan_at >= float(s[0]):
			plan.pop_front()
			_plan_at = 0.0
			if plan.is_empty():
				Input.action_release("move_forward")
				Pad.send("sprint", false)
				told.append([now(), "leg", 0.0, 0.0, false])

	## Steps out of the blow once its mark has been seen for a while, and goes back when it has fallen.
	func _leave() -> void:
		var g: SliceFoe = main.coop.foes.get(watch)
		if g == null:
			return
		var p := main.player
		if g._mark.visible and _mark_was != 1:
			_tell_at = now()
			_leave_at = leave_after + randf() * leave_spread
			_mark_was = 1
			_left = false
		elif not g._mark.visible and _mark_was == 1:
			_mark_was = 0
		if _mark_was == 1 and not _left and now() - _tell_at >= _leave_at:
			_left = true
			Input.action_press(leave_way)
			Pad.send("sprint", leave_run)
			told.append([now(), "leaves"])
		if _left and now() - _tell_at > 1.0:
			_left = false
			Input.action_release(leave_way)
			Pad.send("sprint", false)
			_before(g)

	func _before(g: SliceFoe) -> void:
		var look_ := Vector3.FORWARD.rotated(Vector3.UP, g.rotation.y)
		main.player.global_position = g.global_position + look_ * 1.9
		main.player.velocity = Vector3.ZERO
		main.player.face(-look_)

	func _dig_once(i: int) -> void:
		var hill := GameData.from_web(Hearthfen.DIG_AT.x, Hearthfen.DIG_AT.y)
		var k := i / 3
		var at := hill + Vector3(11.5 - 0.8 * (k % 6), 1.3 + 0.9 * (k / 6 % 2), -1.5 + 1.5 * (k / 12 % 3) + dig_side)
		var spare: Dictionary = main.world.site.field.spare
		var was := spare.duplicate()
		var r := main.player.mine(at, Vector3.RIGHT)
		for m: int in DigField.ORE:
			var id: String = GameData.ores[DigField.ORE[m]].item
			credit[m] = int(credit.get(m, 0)) + int(r.drops.get(id, 0)) * DigField.PER_ITEM + int(spare.get(m, 0)) - int(was.get(m, 0))

	# ---------------------------------------------------------- asked for

	func pull() -> Array:
		var out := [told, reel]
		told = []
		reel = PackedFloat64Array()
		return out

	func put(what: String, v: Variant) -> void:
		set(what, v)

	func film_on(on: bool, n := 0) -> void:
		filming = on
		watch = n

	func fight(on: bool) -> void:
		main.player.controls = on
		tireless = on
		at_foes = on
		Pad.send("attack", on)

	func embers(on: bool) -> void:
		main.player.progress.mark("ember")
		tireless = on
		throwing = on
		at_foes = on

	## Host: only these stay, each where it is told, and none of them falls.
	func dummies(places: Array, hp := 90000.0) -> Array:
		var out := []
		var i := 0
		for n: int in main.coop.foes.keys():
			var f: SliceFoe = main.coop.foes[n]
			if f.kind != "goblin" or i >= places.size() or main.story.camp.has(f):
				if not main.story.camp.has(f):
					main.coop.forget(f)
					f.remove_from_group("foes")
					f.queue_free()
				continue
			f.global_position = places[i]
			f._post = places[i]
			f.max_hp = hp
			f.hp = hp
			f._def = f._def.duplicate(true)
			f._def.leash = 1000.0
			f._hit = f._def.attack
			out.append(n)
			i += 1
		return out

	func rest(n: int, cooldown: float) -> void:
		main.coop.foes[n]._hit.cooldown = cooldown

	## Host: it shows its blow now, to fall in so many seconds. Says when that is.
	func wind_up(n: int, seconds: float) -> float:
		var f: SliceFoe = main.coop.foes[n]
		f._enter(SliceFoe.TELL)
		f._clock = float(f._hit.tell) - seconds
		return now() + seconds

	func place_of(n: int) -> Vector3:
		return main.coop.foes[n].global_position

	func hp_of(n: int) -> float:
		return main.coop.foes[n].hp if main.coop.foes.has(n) else -1.0

	func fresh(at: Vector3, hp: float) -> int:
		var f := main._spawn("goblin", at)
		f.hp = hp
		f.max_hp = maxf(hp, 30.0)
		return f.number

	func has_foe(n: int) -> bool:
		return main.coop.foes.has(n)

	func dig_on(on: bool, side := 0.0) -> void:
		dig_from = _ticks + 1 if on else -1
		dig_side = side

	func field() -> int:
		return hash(main.world.site.field.density)

	## Of each ore: how many points of it are broken in this rock.
	func broken() -> Dictionary:
		var f := main.world.site.field
		var fresh_ := DigField.new()
		var out := {}
		for i: int in f.edits:
			if fresh_.density[i] >= DigField.SURFACE and f.density[i] < DigField.SURFACE and DigField.ORE.has(f.material[i]):
				out[f.material[i]] = int(out.get(f.material[i], 0)) + 1
		return out

	func credited() -> Dictionary:
		return credit

	func xp() -> int:
		return main.player.progress.xp

	func probe() -> Array:
		var p := main.player
		return [p.controls, Pad.held("attack"), p._swing, p.stamina, p._dodge, p.blocking, main.hud.screen, p.bag.equipped("main").get("id"), p.holding_pick(), p.global_position, p.yaw.rotation.y,
			main.coop.foes.values().map(func(f: SliceFoe) -> Array: return [f.number, f.global_position, f.puppet, f.state])]


func _init() -> void:
	rough_scene = "res://tests/rough/feel_rough.tscn"


func _ready() -> void:
	var args := {}
	for a in OS.get_cmdline_user_args():
		args[a.get_slice("=", 0)] = a.get_slice("=", 1)
	if args.has("console"):
		var c := Feel.new()
		add_child(c)
		c.begin(args)
		return
	super()


func _rough(args: Dictionary) -> void:
	net._dice.seed = int(args.get("seed", "1"))
	var c := start(["Ash", "Bea"])
	together(c[0], c[1])
	weather(args.get("net", "good"))
	OS.delay_msec(1500)
	for what: String in args.get("what", "check").split(","):
		var t := Time.get_ticks_msec()
		call("_" + what, c[0], c[1], args)
		print("-- %s on %s, %.0f s" % [what, args.get("net", "good"), (Time.get_ticks_msec() - t) / 1000.0])


func weather(name_: String) -> void:
	var n: Array = NETS[name_]
	net.delay = n[0]
	net.jitter = n[1]
	net.loss = n[2]
	net.hold = n[3]
	net.holds = n[4]


func wait(seconds: float) -> void:
	var end := Time.get_ticks_msec() + int(seconds * 1000.0)
	while Time.get_ticks_msec() < end:
		OS.delay_msec(5)


## Keeps what both televisions showed, to be looked at again.
func keep(what: String, args: Dictionary, d: Dictionary) -> void:
	var path := "res://tests/rough/out/%s_%s_%s%s.bin" % [what, args.get("net", "good"), args.get("seed", "1"), args.get("tag", "")]
	var f := FileAccess.open(path, FileAccess.WRITE)
	f.store_string(JSON.stringify(d))
	f.close()


## Asked against counted, at the pace of a held button.
func _blows(ash: Console, bea: Console, args: Dictionary) -> void:
	var many := int(args.get("foes", "1"))
	var places := [FIELD + Vector3(0.7 * (many - 1), 0, -1.9), FIELD + Vector3(-0.7, 0, -1.9)].slice(0, many)
	ash.ask(["stand", FIELD + Vector3(0, 0, 14), Vector3.FORWARD])
	bea.ask(["stand", FIELD, Vector3.FORWARD])
	bea.ask(["put", "tireless", true])
	var n: Array = ash.ask(["dummies", places])
	wait(1.0)
	ash.ask(["pull"])
	bea.ask(["pull"])
	bea.ask(["fight", true])
	if args.has("probe"):
		for i in 5:
			wait(0.3)
			print(bea.ask(["probe"]))
	wait(float(args.get("secs", "30")))
	print("at the end: ", bea.ask(["probe"]))
	bea.ask(["fight", false])
	wait(1.5)
	var h: Array = ash.ask(["pull"])[0]
	var g: Array = bea.ask(["pull"])[0]
	for k: int in n:
		_count(k, g, h, "asked", "got hit", args)
	keep("blows%d" % many, args, {"host": h, "guest": g})


func _embers(ash: Console, bea: Console, args: Dictionary) -> void:
	ash.ask(["stand", FIELD + Vector3(0, 0, 14), Vector3.FORWARD])
	bea.ask(["stand", FIELD, Vector3.FORWARD])
	bea.ask(["put", "tireless", true])
	var n: Array = ash.ask(["dummies", [FIELD + Vector3(0, 0, -2.0)]])
	wait(1.0)
	ash.ask(["pull"])
	bea.ask(["pull"])
	bea.ask(["embers", true])
	wait(float(args.get("secs", "30")))
	bea.ask(["embers", false])
	wait(1.5)
	var h: Array = ash.ask(["pull"])[0]
	var g: Array = bea.ask(["pull"])[0]
	_count(n[0], g, h, "burnt", "got burn", args)
	keep("embers", args, {"host": h, "guest": g})


## Of the blows that struck on the guest's television, how many the host counted, and how close together those came that it did not.
func _count(k: int, g: Array, h: Array, asked: String, got: String, args: Dictionary) -> int:
	var struck := g.filter(func(e: Array) -> bool: return e[1] == asked and e[2] == k)
	var came := h.filter(func(e: Array) -> bool: return e[1] == got and e[2] == k)
	var counted := 0
	var hp := 90000.0
	var close := []
	var last := 0.0
	var shortest := INF
	for e: Array in came:
		if e[3] < hp:
			counted += 1
			hp = e[3]
		else:
			close.append(roundi((e[0] - last) * 1000.0))
		if last > 0.0:
			shortest = minf(shortest, e[0] - last)
		last = e[0]
	var gaps := []
	for i in range(1, struck.size()):
		gaps.append(struck[i][0] - struck[i - 1][0])
	gaps.sort()
	print("COUNT %s net=%s seed=%s foe %d: struck %d, came %d, counted %d, ignored %d (ms after the one before: %s); shortest gap on arrival %d ms; at source %d to %d ms" % [asked, args.get("net", "good"), args.get("seed", "1"), k,
		struck.size(), came.size(), counted, struck.size() - counted, close, roundi(shortest * 1000.0), roundi(gaps[0] * 1000.0) if gaps else -1, roundi(gaps[-1] * 1000.0) if gaps else -1])
	return struck.size() - counted


## Both land the last blow in the same moment.
func _last(ash: Console, bea: Console, args: Dictionary) -> void:
	ash.ask(["dummies", []])
	ash.ask(["put", "tireless", true])
	bea.ask(["put", "tireless", true])
	ash.ask(["stand", FIELD + Vector3(0, 0, 1.2), Vector3.FORWARD])
	bea.ask(["stand", FIELD + Vector3(0, 0, -1.2), Vector3.BACK])
	wait(0.8)
	var rounds := 0
	var wrong := []
	var twice := 0
	var end := Time.get_ticks_msec() + int(float(args.get("secs", "30")) * 1000.0)
	while Time.get_ticks_msec() < end:
		var was := [ash.ask(["xp"]), bea.ask(["xp"])]
		ash.ask(["pull"])
		bea.ask(["pull"])
		var n: int = ash.ask(["fresh", FIELD, 10.0])
		var by := Time.get_ticks_msec() + 5000
		while not bea.ask(["has_foe", n]) and Time.get_ticks_msec() < by:
			OS.delay_msec(5)
		var off := (rounds % 13 - 6) * 0.01
		var t := Time.get_unix_time_from_system() + 0.12
		ash.ask(["put", "strike_when", t + maxf(0.0, off)])
		bea.ask(["put", "strike_when", t + maxf(0.0, -off)])
		by = Time.get_ticks_msec() + 5000
		while (ash.ask(["has_foe", n]) or bea.ask(["has_foe", n])) and Time.get_ticks_msec() < by:
			OS.delay_msec(5)
		wait(0.25 if args.get("net", "good") != "poor" else 0.6)
		var xp := [int(ash.ask(["xp"])) - int(was[0]), int(bea.ask(["xp"])) - int(was[1])]
		var h: Array = ash.ask(["pull"])[0]
		var g: Array = bea.ask(["pull"])[0]
		var struck := g.filter(func(e: Array) -> bool: return e[1] == "asked").size()
		twice += int(struck > 0)
		if xp != [14, 14] or g.filter(func(e: Array) -> bool: return e[1] == "got fell").size() != 1:
			wrong.append([rounds, off, xp, h, g])
		rounds += 1
	print("LAST net=%s seed=%s: %d falls, %d with both blows landed on their own television, %d wrong %s" % [args.get("net", "good"), args.get("seed", "1"), rounds, twice, wrong.size(), wrong.slice(0, 3)])
	ok(wrong.is_empty(), "it falls once and pays both once")


## The guest stands still before a goblin and is struck, again and again.
func _tell(ash: Console, bea: Console, args: Dictionary) -> void:
	ash.ask(["stand", FIELD + Vector3(0, 0, 14), Vector3.FORWARD])
	bea.ask(["stand", FIELD, Vector3.FORWARD])
	ash.ask(["put", "tireless", true])
	bea.ask(["put", "tireless", true])
	var n: Array = ash.ask(["dummies", [FIELD + Vector3(0, 0, -1.9)]])
	ash.ask(["rest", n[0], 0.3])
	if args.has("after"):
		bea.ask(["put", "leave_spread", float(args.get("spread", "0"))])
		bea.ask(["put", "leave_run", args.get("run", "0") == "1"])
		bea.ask(["put", "leave_way", args.get("way", "move_left")])
	wait(1.0)
	ash.ask(["film_on", true, n[0]])
	bea.ask(["film_on", true, n[0]])
	ash.ask(["pull"])
	bea.ask(["pull"])
	if args.has("after"):
		bea.ask(["put", "leave_after", float(args.after)])
		bea.ask(["screen", ""]) # which gives the hero back to the stick
	wait(float(args.get("secs", "30")))
	ash.ask(["film_on", false, 0])
	bea.ask(["film_on", false, 0])
	bea.ask(["put", "leave_after", -1.0])
	var h: Array = ash.ask(["pull"])
	var g: Array = bea.ask(["pull"])
	keep("tell" if not args.has("after") else "leave", args, {"host": h[0], "guest": g[0], "host_reel": Array(h[1]), "guest_reel": Array(g[1])})


## Both sprint, stop, circle and turn; a goblin runs after them.
func _walk(ash: Console, bea: Console, args: Dictionary) -> void:
	var legs := func(x: float) -> Array:
		var out := []
		for i in int(float(args.get("secs", "36")) / 12.0):
			var side := 1.0 if i % 2 == 0 else -1.0
			out.append([4.5, 1.0, 0.0, true, Vector3(x, 0.1, 16.0 * side), Vector3(0, 0, -side)]) # a sprint along the road
			out.append([0.8, 0.0, 0.0, false])
			out.append([3.7, 1.0, 1.5 * side, false]) # a circle
			for k in 4:
				out.append([0.5, 1.0, 3.0 if k % 2 else -3.0, false]) # to and fro
			out.append([1.0, 0.0, 0.0, false])
		return out
	var n: Array = ash.ask(["dummies", [FIELD + Vector3(0, 0, 6)]])
	for x: Console in [ash, bea]:
		x.ask(["put", "tireless", true])
		x.ask(["film_on", true, n[0]])
		x.ask(["pull"])
		x.ask(["put", "plan", legs.call(-1.0 if x == ash else -3.0)])
		x.ask(["screen", ""])
	wait(float(args.get("secs", "36")) + 0.5)
	for x: Console in [ash, bea]:
		x.ask(["film_on", false, 0])
	var h: Array = ash.ask(["pull"])
	var g: Array = bea.ask(["pull"])
	keep("walk", args, {"host": h[0], "guest": g[0], "host_reel": Array(h[1]), "guest_reel": Array(g[1])})


## Both picks in one place for half a minute.
func _dig(ash: Console, bea: Console, args: Dictionary) -> void:
	var hill := GameData.from_web(Hearthfen.DIG_AT.x, Hearthfen.DIG_AT.y)
	ash.ask(["dummies", []])
	for x: Console in [ash, bea]:
		x.ask(["swap"])
		x.ask(["stand", hill + Vector3(12.5, 0.2, -1.0 if x == ash else 1.0), Vector3.LEFT])
		x.ask(["put", "pin", hill + Vector3(12.5, 0.2, -1.0 if x == ash else 1.0)])
	wait(1.0)
	ash.ask(["pull"])
	bea.ask(["pull"])
	ash.ask(["dig_on", true, 0.0])
	wait(float(args.get("off", "0.0")))
	bea.ask(["dig_on", true, float(args.get("side", "0.1"))])
	wait(float(args.get("secs", "30")))
	ash.ask(["dig_on", false])
	bea.ask(["dig_on", false])
	var t := Time.get_ticks_msec()
	while ash.ask(["field"]) != bea.ask(["field"]) and Time.get_ticks_msec() - t < 15000:
		OS.delay_msec(10)
	var took := (Time.get_ticks_msec() - t) / 1000.0
	var alike: bool = ash.ask(["field"]) == bea.ask(["field"])
	var there: Dictionary = ash.ask(["broken"])
	var a: Dictionary = ash.ask(["credited"])
	var b: Dictionary = bea.ask(["credited"])
	var h: Array = ash.ask(["pull"])[0]
	var g: Array = bea.ask(["pull"])[0]
	var mended := g.filter(func(e: Array) -> bool: return e[1] == "got ground").size()
	print("DIG net=%s seed=%s: alike %s after %.2f s; broken in the rock %s; given to the host %s, to the guest %s; %d swings of the host's came, %d of the guest's; rock given again %d times" % [args.get("net", "good"), args.get("seed", "1"), alike, took, there, a, b,
		g.filter(func(e: Array) -> bool: return e[1] == "got dig").size(), h.filter(func(e: Array) -> bool: return e[1] == "got dig").size(), mended])
	ok(alike, "one hole for both")
	for x: Console in [ash, bea]:
		x.ask(["swap"])
		x.ask(["put", "pin", Vector3.INF])


## What was found and cured, each in a way that never hangs on chance: the network is held up at the moment that matters.
func _check(ash: Console, bea: Console, args: Dictionary) -> void:
	net.calm()
	_heaps()
	ash.ask(["stand", FIELD + Vector3(0, 0, 14), Vector3.FORWARD])
	bea.ask(["stand", FIELD, Vector3.FORWARD])
	ash.ask(["put", "tireless", true])
	bea.ask(["put", "tireless", true])
	# blows and embers that the network held up arrive together, and every one of them counts
	var n: int = ash.ask(["dummies", [FIELD + Vector3(0, 0, -1.9)]])[0]
	wait(0.5)
	for part: Array in [["fight", "asked", "got hit", "blow"], ["embers", "burnt", "got burn", "ember"]]:
		var had: float = ash.ask(["hp_of", n])
		ash.ask(["pull"])
		bea.ask(["pull"])
		bea.ask([part[0], true])
		wait(0.6)
		held_up(1400)
		wait(1.4)
		bea.ask([part[0], false])
		wait(1.2)
		var struck := (bea.ask(["pull"])[0] as Array).filter(func(e: Array) -> bool: return e[1] == part[1])
		var lost := had - float(ash.ask(["hp_of", n]))
		var due := 0.0
		for e: Array in struck:
			due += e[3]
		ok(struck.size() >= 2 and is_equal_approx(lost, due), "every %s counts, also those the network held up" % part[3], "%d struck for %d in all, %d counted" % [struck.size(), due, lost])
	# a foe strikes whom it reaches, not where a friend is drawn; and its arm moves when the blow falls
	ash.ask(["rest", n, 1000.0])
	bea.ask(["put", "at_foes", false])
	var at: Vector3 = ash.ask(["place_of", n])
	var stay := at + Vector3(0, 0, 1.9)
	var struck_in := 0
	var struck_out := 0
	var apart := []
	for i in 10:
		var out := i % 2 == 1
		bea.ask(["stand", stay, Vector3.FORWARD])
		wait(0.5)
		bea.ask(["film_on", true, n])
		bea.ask(["pull"])
		var falls: float = ash.ask(["wind_up", n, 0.6])
		if out:
			bea.ask(["put", "leap_to", stay + Vector3(2.4, 0, 0)])
			bea.ask(["put", "leap_when", falls - 0.14])
		wait(0.95)
		var g: Array = bea.ask(["pull"])
		var blows := (g[0] as Array).filter(func(e: Array) -> bool: return e[1] == "got blow")
		if out:
			struck_out += int(not blows.is_empty())
		else:
			struck_in += int(not blows.is_empty())
			for k in range(0, g[1].size(), 16):
				if blows and g[1][k + 9] == SliceFoe.STRIKE:
					apart.append(roundi((g[1][k] - blows[0][0]) * 1000.0))
					break
	bea.ask(["film_on", false, 0])
	apart.sort()
	print("CHECK net=%s: stood in the mark: struck %d of 5; had stepped out of it 0.14 s before: struck %d of 5; its arm moved so long after the blow was felt (ms): %s" % [args.get("net", "calm"), struck_in, struck_out, apart])
	ok(struck_in >= 4, "whoever stays in the mark is struck", struck_in)
	ok(struck_out <= 1, "whoever has stepped out of it is not", struck_out)
	ok(apart.size() >= 4 and absi(apart[apart.size() / 2]) <= 34, "the blow is felt when it is seen", apart)


## Nothing passes for so long, and then it all comes at once.
func held_up(msec: int) -> void:
	net._held = Time.get_ticks_usec() + msec * 1000


## A sprinting friend whose reports were held up twice a second, as drawn sixty times a second. Needs no network.
func _heaps() -> void:
	var dice := RandomNumberGenerator.new()
	dice.seed = 7
	for every: float in [1.0 / 15.0, 0.1]:
		var t := NetTrail.new()
		var sent := 0.0
		var due := 0.0
		var held := 1.0
		var on_the_way: Array = []
		var x := 0.0
		var far := 0.0
		for i in 3600:
			var now := i / 60.0
			if now >= sent + every - 0.001:
				sent = now
				if now > held + 0.12:
					held = now + dice.randf_range(0.2, 0.8)
				due = maxf(due, maxf(now, held + 0.12 if now > held else 0.0) + dice.randf_range(0.006, 0.021))
				on_the_way.append([due, now * 6.4])
			while on_the_way and on_the_way[0][0] <= now:
				t.add(now, Vector3(on_the_way.pop_front()[1], 0, 0), 0.0)
			if not t.is_empty():
				var to: float = t.where(now).pos.x
				if i > 60:
					far = maxf(far, to - x)
				x = to
		print("HEAPS word every %d ms: greatest step in one frame %.2f m, a sprint is 0.11" % [roundi(every * 1000.0), far])
		ok(far < 0.4, "a friend whose word was held up does not leap", far)
