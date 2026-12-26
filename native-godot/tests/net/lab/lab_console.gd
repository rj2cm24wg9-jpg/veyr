extends TestConsole
## A console of the lab: the test console of net_tests with two things more. It is asked over a Unix socket, because a console
## with a network of its own cannot reach this machine's 127.0.0.1. And it can write down, frame by frame, where everybody
## truly is and where they are drawn; all consoles share this machine's clock, so two such records can be laid together.

const LOW := -7.0 ## metres: the hill's own rock goes down to 9 below the village, but no pick here gets so deep in a minute
const TURN := 0.9 ## radians a second: a walk in a circle of about five metres

var _uds := StreamPeerUDS.new()
var _trace: Dictionary = {} ## what -> PackedFloat64Array of time, x, y, z, state, health
var _tracing := false
var _round := false
var _strikes := 0
var _blows: Array = [] ## when a blow of a foe's reached us
var _heard := 0.0 ## when the other console last said anything
var _watch := 0.0
var _pause := 0.0
var _knock := 0.0
var _limits: Array = []
var _fallen: Array[Vector3] = [] ## where we fell through the land
var _falling := false
var _digging := 0 ## frames of digging on, and the way we faced
var _ahead := 0.0


func begin(args: Dictionary) -> void:
	args.line = 9 # its parent's own line, which nobody answers here
	super(args)
	_line.stream_peer = _uds
	_uds.connect_to_host(args.path)
	Net.entered.connect(_be_patient)
	Net.joined.connect(func(_id: int) -> void: _be_patient())
	Net.got.connect(func(_from: int, what: StringName, data: Variant) -> void:
		_heard = _now()
		if _tracing and what == &"blow" and data is Array:
			_blows.append([_now(), data[0]]))


func _now() -> float:
	return Time.get_unix_time_from_system()


func _process(_dt: float) -> void:
	_uds.poll()
	if _uds.get_status() in [StreamPeerSocket.STATUS_NONE, StreamPeerSocket.STATUS_ERROR]:
		get_tree().quit() # the lab is over, or gone
		return
	if _uds.get_status() == StreamPeerSocket.STATUS_CONNECTED:
		while _line.get_available_packet_count() > 0:
			var ask: Array = _line.get_var()
			_line.put_var(callv(ask[0], ask.slice(1)))
	if _watch > 0.0 and Net.state == Net.GUEST and main.coop.arrived and _now() - _heard > _watch:
		_heard = _now()
		Net.note("LAB: nothing heard for %.1f s, so we knock again" % _watch)
		Net._on_lost()
		Net._again = 0.2
	elif Net.state == Net.JOINING:
		if _pause > 0.0 and Net._again > _pause:
			Net._again = _pause
		if _knock > 0.0 and Net._again <= 0.0 and Net._clock > _knock and Net._clock < Net.JOIN_TIME:
			Net._clock = Net.JOIN_TIME
	if _tracing:
		_write_down()


func _physics_process(dt: float) -> void:
	super(dt)
	var low: bool = main.player.global_position.y < LOW
	if low and not _falling:
		_fallen.append(main.player.global_position.snapped(Vector3.ONE * 0.1))
	_falling = low
	if _digging:
		_digging += 1
		main.player.cam_yaw = _ahead + 0.5 * sin(_digging * 0.012) # from side to side, as anyone widening a tunnel does
	if _round:
		main.player.look(TURN * dt, 0.0)
	if _strikes > 0 and main.player.swing_left() <= 0.0 and main.player.hp > 0.0:
		_strikes -= 1
		main.player.stamina = main.player.max_stamina # a swing as the button makes it, but without the tiredness that ends a long row
		main.player.strike()


func _write_down() -> void:
	var t := _now()
	_row("me", t, main.player.global_position, 0, main.player.hp)
	for f: Friend in main.coop.friends.values():
		_row("friend " + f.who, t, f.global_position, int(f.visible), f.hp)
	for n: int in main.coop.foes:
		var f: SliceFoe = main.coop.foes[n]
		_row("foe %d" % n, t, f.global_position, f.state, f.hp)


func _row(what: String, t: float, at: Vector3, state: int, hp: float) -> void:
	var rows: PackedFloat64Array = _trace.get_or_add(what, PackedFloat64Array())
	rows.append_array(PackedFloat64Array([t, at.x, at.y, at.z, state, hp]))
	_trace[what] = rows


# ------------------------------------------------------------------ what it can be asked beside

func trace(on: bool) -> Dictionary:
	var out := {"rows": _trace, "blows": _blows}
	_trace = {}
	_blows = []
	_tracing = on
	return {} if on else out


## Walks in a circle until told to stand.
func go_round(on: bool) -> void:
	_round = on
	walk(on)


## So many swings of the blade, one after another, as fast as an arm makes them.
func swing(times: int) -> void:
	_strikes = times


func swings_left() -> int:
	return _strikes


## Holds the trigger and pushes the stick ahead, with the controller's own events, until told to stop.
func dig_on(on: bool) -> void:
	main.player.controls = on
	_ahead = main.player.cam_yaw
	_digging = int(on)
	for a: Array in [[JOY_AXIS_TRIGGER_RIGHT, 1.0], [JOY_AXIS_LEFT_Y, -1.0]]:
		var e := InputEventJoypadMotion.new()
		e.axis = a[0]
		e.axis_value = a[1] if on else 0.0
		Input.parse_input_event(e)


func take_the_pick() -> bool:
	if Game.count("wpn_stone_pick") == 0:
		JourneyAid.give("wpn_stone_pick")
	if not main.player.holding_pick():
		main.player.swap()
	return main.player.holding_pick()


## One swing at a place, from above.
func dig_at(where: Vector3) -> void:
	main.player.mine_at(where, Vector3.UP)


func places_dug() -> int:
	return main.world.site.field.edits.size()


## Where we fell through the land since this was last asked. The game puts a hero who does back in the village, without a word.
func fallen() -> Array:
	var out := _fallen.duplicate()
	_fallen.clear()
	return out


## A foe that takes many blows, stands still and hits nobody: for counting.
func dummy(n: int) -> void:
	var f: SliceFoe = main.coop.foes[n]
	f.max_hp = 1000000.0
	f.hp = f.max_hp
	f._cool = 1000000.0


func foe_hp(n: int) -> float:
	return main.coop.foes[n].hp if main.coop.foes.has(n) else -1.0


## Digs a good part of the hill, as after many evenings: `n` places changed.
func long_dug(n: int) -> int:
	var field := main.world.site.field
	for i in field.density.size():
		if field.edits.size() >= n:
			break
		if field.density[i] > 200:
			field.density[i] = 100
			field.edits[i] = 100
	main.world.site.rebuild_all()
	return field.edits.size()


func world_size() -> int:
	return var_to_bytes(main.world.site.field.to_data()).size()


## What the pages say now, row by row, as a player reads them.
func page() -> Array:
	var out: Array = []
	if main.hud.screen != "together":
		main.show_screen("together")
	for l: Node in main.hud.find_children("*", "Label", true, false) + main.hud.find_children("*", "Button", true, false):
		if (l as Control).is_visible_in_tree() and str(l.get("text")) != "":
			out.append(str(l.get("text")))
	return out


func journal() -> PackedStringArray:
	return Net.journal


func memory() -> int:
	return OS.get_static_memory_usage()


func nodes() -> int:
	return int(Performance.get_monitor(Performance.OBJECT_NODE_COUNT))


## What other numbers would do: how long a silent console is waited for (net.gd, _steady), a guest who knocks again by itself at
## once when it has heard nothing for `watch` seconds, the pause between two knocks, and how long one is waited for. [] and 0 is
## the game as it is.
func be_patient(limits: Array, watch: float, pause: float, knock: float) -> void:
	_limits = limits
	_watch = watch
	_pause = pause
	_knock = knock
	_heard = _now()
	_be_patient()


func _be_patient() -> void:
	_heard = _now()
	if _limits.is_empty() or not Net._enet:
		return
	for id: int in Net.multiplayer.get_peers():
		Net._enet.get_peer(id).set_timeout(_limits[0], _limits[1], _limits[2])


## How long ago the other console last said anything.
func quiet_for() -> float:
	return _now() - _heard


# ------------------------------------------------------------------ a home, and ore in the open
# asked for by name, so that the lab still plays a game that has neither

const PLOT := Vector2(120, 68) ## open land far from the village, in the web game's positions


## A floor, a bed, a chest with ten pieces of wood and a bench, by the game's own rules and prices.
func build_home() -> Dictionary:
	var b: Variant = main.get("systems").builder
	var bag: Inventory = main.player.bag
	var there := GameData.from_web(PLOT.x + 3, PLOT.y + 3)
	main.set_down(Vector3(there.x, b.ground(there.x, there.z) + 0.1, there.z), 0.0) # the realm asks that a builder stands by
	JourneyAid.give("mat_wood", 10)
	for p: Dictionary in [main.get("home").snap("floor", PLOT.x, PLOT.y, 0), main.get("home").snap("bed", PLOT.x, PLOT.y + 6, 0), main.get("home").snap("chest", PLOT.x + 6, PLOT.y, 0), main.get("home").snap("bench", PLOT.x + 6, PLOT.y + 6, 0)]:
		for c: Array in main.get("home").price(p.kind):
			JourneyAid.give(c[0], int(c[1]))
		var why: String = main.get("home").place(p, bag, b.view.samples(p))
		if why:
			Net.note("LAB: %s: %s" % [p.kind, why])
	for p: Dictionary in main.get("home").plot.pieces:
		if p.kind == "bed":
			main.get("home").rest(p)
		elif p.kind == "chest":
			main.get("home").move(main.get("home").key(p), "mat_wood", true, bag)
	main.save()
	return homestead()


func homestead() -> Dictionary:
	var b: Variant = main.get("systems").builder
	var floor_: Array = main.get("home").plot.pieces.filter(func(p: Dictionary) -> bool: return p.kind == "floor")
	return {"pieces": main.get("home").plot.pieces.map(func(p: Dictionary) -> String: return p.kind), "shown": b.view.count(),
		"floor": b.view.where(floor_[0]).origin if floor_ else Vector3.ZERO, "kept": _built(main.get("home").to_data())}


## All of a home but the recipes that are known, which grow by themselves.
func _built(d: Dictionary) -> String:
	var all: Dictionary = main.get("home")._whole(d)
	all.erase("rc")
	return JSON.stringify(all, "", true)


## The home as it is on the disk now.
func saved_home() -> String:
	Game.save(true)
	Game._finish_writing()
	return _built(Game._lying(Game.slot).data.homesteads[Game.hero])


func try_to_build() -> Array:
	var b: Variant = main.get("systems").builder
	b.toggle()
	return [b.on, main.hud._line.text == b.ALONE]


func ground_at(where: Vector3) -> float:
	return main.get("systems").builder.ground(where.x, where.z)


## One swing at the ground there, wherever it lies by now. What the pick is told.
func dig_down(where: Vector3) -> String:
	var r: Dictionary = main.player.mine_at(Vector3(where.x, ground_at(where) - 0.1, where.z), Vector3.UP)
	return r.get("why", "")


func seams() -> Array:
	return main.world.site.get("seams").map(func(s: Variant) -> Array: return [s.id, s.ore, s.global_position.snapped(Vector3.ONE * 0.1), s.left])


## Blow after blow at one seam until it breaks, each as long after the last as an arm needs: {left, drops}.
func work_seam(id: String) -> Dictionary:
	var s: Variant = main.world.site.get("seams").filter(func(x: Variant) -> bool: return x.id == id)[0]
	var had := _carried()
	for i in 30:
		if s.left == 0:
			break
		JourneyAid.later(1.0)
		main.player.mine_at(s.global_position + Vector3.UP, Vector3.ZERO)
	var drops := {}
	var now := _carried()
	for what: String in now: # the realm has put it in the bag
		if now[what] > had.get(what, 0):
			drops[what] = now[what] - had.get(what, 0)
	return {"left": s.left, "drops": drops}


func _carried() -> Dictionary:
	var out := {}
	for i: Dictionary in Game.bag:
		out[i.def] = Game.count(i.def)
	return out
