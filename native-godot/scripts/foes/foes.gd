extends Node
## Autoload. Every foe of the land we are in. They are made as the land arrives, not in a fight, and run from here: those
## near a player each step, those far away a few times a second in turn, so that a full land costs no more than a fight.

## A foe the realm knows fell. Who fought it: `Engage` asks the realm for the reward.
signal slain(foe: Foe, by_us: bool)

const NEAR := 45.0
const FAR := 90.0
const CELL := 10.0

var all: Array[Foe] = []
## Foes stand still: a story scene, a guest whose host moves them.
var held := false

var _cells: Dictionary = {}
var _turn := 0
var _owed := PackedFloat32Array()
var _pack: Array[Foe] = []
var _none: Array[Foe] = []
var _shots: Array[MeshInstance3D] = []
var _shot_i := 0
var _asked: Dictionary = {}
var _figure: GDScript


func _ready() -> void:
	Land.leaving.connect(func(_zone: String) -> void: clear())
	Land.arrived.connect(fill)
	if ResourceLoader.exists("res://scripts/core/figure.gd"):
		_figure = load("res://scripts/core/figure.gd")
	for i in 8:
		var m := MeshInstance3D.new()
		var rod := BoxMesh.new()
		rod.size = Vector3(0.05, 0.05, 1.0)
		var paint := StandardMaterial3D.new()
		paint.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
		rod.material = paint
		m.mesh = rod
		m.visible = false
		add_child(m)
		_shots.append(m)


## Puts a land's foes in their places, less those the world says are dead.
func fill(zone: String) -> void:
	clear()
	for s: Dictionary in GameData.rows("mob_spawns"):
		if s["zone"] == zone:
			var f := add(s["key"], s["kind"], Vector2(s["x"], s["z"]))
			if Game.dead_mobs.has(s["key"]) and Game.dead_mobs[s["key"]] != null:
				f.alive = false
				f.state = Foe.DEAD
				f.dead_for = 9.0
				f.visible = false
				f._again = Foe.LIFE


func add(key: String, kind: String, at: Vector2) -> Foe:
	var f := Foe.new()
	(Land.root if Land.root else self).add_child(f)
	f.setup(key, kind, at)
	f.body = _make_body(f)
	f.add_child(f.body)
	f.fell.connect(_on_fell)
	all.append(f)
	_owed.append(0.0)
	return f


func _make_body(f: Foe) -> Node3D:
	if _figure:
		var made: Node3D = _figure.make(f.kind)
		if made:
			return made
	var m := MeshInstance3D.new()
	var shape := CapsuleMesh.new()
	shape.radius = f.radius * 0.8
	shape.height = maxf(f.height, f.radius * 1.7)
	m.mesh = shape
	m.position.y = shape.height * 0.5
	return m


## One that another foe calls up: the realm does not know it, and it is gone when it falls.
func call_up(by: Foe, kind: String, at: Vector2, delay: float) -> Foe:
	if by.puppet or Land.barred(at.x, at.y):
		return null
	var f := add("%s_%d" % [by.key, Time.get_ticks_usec()], kind, at)
	f.known = false
	f.respawns = false
	f.rouse(delay)
	return f


func clear() -> void:
	for f in all:
		if is_instance_valid(f):
			f.queue_free()
	all.clear()
	_owed.clear()
	_cells.clear()
	_asked.clear()


func by_key(key: String) -> Foe:
	for f in all:
		if f.key == key:
			return f
	return null


func _physics_process(dt: float) -> void:
	if held or all.is_empty() or Land.travelling:
		return
	_turn += 1
	if _turn % 3 == 0 or _cells.is_empty():
		_sort()
	for i in range(all.size() - 1, -1, -1):
		var f := all[i]
		if not f.known and f.state == Foe.DEAD and f.dead_for > 5.0:
			f.queue_free()
			all.remove_at(i)
			_owed.remove_at(i)
			continue
		var d := _nearest(f.global_position)
		var every := 1 if d < NEAR or f.state in [Foe.TELL, Foe.ACTIVE] else 6 if d < FAR else 20
		_owed[i] += dt
		if (_turn + i) % every == 0:
			var owed := minf(_owed[i], 0.5)
			_owed[i] = 0.0
			f.step(owed, _around(f) if f.looks(owed) else _none)
			f.body.visible = d < FAR
			if d < FAR:
				f.pose(owed)


func _sort() -> void:
	for list: Array in _cells.values():
		list.clear()
	for f in all:
		if f.alive and not f.puppet:
			var c := Vector2i((f.flat() / CELL).floor())
			if not _cells.has(c):
				_cells[c] = []
			_cells[c].append(f)


## Living foes within ten metres of one. The list is used again for the next foe: do not keep it.
func _around(f: Foe) -> Array[Foe]:
	_pack.clear()
	if f.state == Foe.IDLE or f.state == Foe.DEAD:
		return _pack
	var me := f.flat()
	var c := Vector2i((me / CELL).floor())
	for x in range(c.x - 1, c.x + 2):
		for y in range(c.y - 1, c.y + 2):
			for o: Foe in _cells.get(Vector2i(x, y), []):
				if o != f and o.alive and o.flat().distance_squared_to(me) < 100.0:
					_pack.append(o)
	return _pack


static func _nearest(at: Vector3) -> float:
	var d := INF
	for p in Fighter.all:
		d = minf(d, p.global_position.distance_to(at))
	return d


## How many others are in the middle of a blow at this fighter: foes take turns.
func busy_on(p: Fighter, but: Foe) -> int:
	var n := 0
	for f in all:
		if f != but and f.alive and (f.state == Foe.TELL or f.state == Foe.ACTIVE) and not f.def.has("keep") \
				and f.global_position.distance_squared_to(p.global_position) < 49.0:
			n += 1
	return n


## Idle ones close by join in.
func rally(by: Foe) -> void:
	for o in all:
		if o != by and o.alive and o.state == Foe.IDLE and not o.calm and not o.puppet and o.global_position.distance_squared_to(by.global_position) < 64.0:
			o.rouse(0.7 + randf() * 0.9)


func howl(by: Foe) -> void:
	for o in all:
		if o != by and o.alive and o.def.get("family", "") == "hound" and o.global_position.distance_to(by.global_position) < Foe.HOWL_RANGE:
			o.hear_howl()


func dishearten(fallen: Foe) -> void:
	for o in all:
		if o != fallen and o.alive and not o.puppet:
			o.lose_heart(fallen)


## An arrow, a web or a gob of spit on its way: only to be seen, the blow is the foe's own.
func shot(from: Vector3, to: Vector3, what: String) -> void:
	var m := _shots[_shot_i]
	_shot_i = (_shot_i + 1) % _shots.size()
	((m.mesh as BoxMesh).material as StandardMaterial3D).albedo_color = Color("d8c8a0") if what == "arrow" else Color("e8e8f0")
	m.visible = true
	m.global_position = from
	m.look_at(to, Vector3.UP if absf((to - from).normalized().y) < 0.99 else Vector3.RIGHT)
	var fly := create_tween()
	fly.tween_property(m, "global_position", to, clampf(from.distance_to(to) / 38.0, 0.05, 0.5))
	fly.tween_callback(func() -> void: m.visible = false)


# ------------------------------------------------------------------ the realm's part

## Our hero struck this foe: the realm must hear that we are fighting it, once in each of its lives.
func engage(f: Foe) -> void:
	if f.known and not _asked.has(f.key):
		_asked[f.key] = true
		var r := await Game.ask("mob_engage", {"mob": f.key, "x": Zones.world_x(Land.zone, f.global_position.x), "z": f.global_position.z})
		if r.has("error") or not r.get("ok", false):
			_asked.erase(f.key)


func _on_fell(target: Target) -> void:
	var f := target as Foe
	if f.puppet:
		# the machine that runs it tells us once the realm knows
		slain.emit(f, _asked.has(f.key))
		return
	var ours := _asked.has(f.key)
	_asked.erase(f.key)
	slain.emit(f, ours)
	if not f.known:
		return
	var said := await Game.ask("mob_killed", {"mob": f.key, "x": Zones.world_x(Land.zone, f.global_position.x), "z": f.global_position.z})
	if said.get("ok", false):
		Net.tell("kill", {"m": f.key})
		if ours:
			reward(f.key)


## The realm knows it fell, on a friend's word: ours to share in if we struck it.
func fallen(key: String) -> void:
	if _asked.erase(key):
		reward(key)


## This land's foes are ours to move, or a friend's.
func run(ours: bool) -> void:
	for f in all:
		f.puppet = not ours
		if ours:
			f._again = Foe.LIFE if f.respawns else INF


## A friend's foes as they stand now. One we have not met (a brood, a boss's call) is made; one no longer told of is gone.
func show_snaps(list: Array) -> void:
	for s: Variant in list:
		if not s is Array or s.size() < 11 or not s[0] is String:
			continue
		var f := by_key(s[0])
		if f == null:
			if not GameData.table("foes").has(s[1]) or all.size() > 160:
				continue
			f = add(s[0], s[1], Vector2(s[2], s[3]))
			f.known = false
			f.respawns = false
			f.puppet = true
		if f.puppet:
			f.show_snap(s)


## Those worth telling others of: near one of us, or not at rest.
func snaps() -> Array:
	var out: Array = []
	for f in all:
		if (f.alive and (f.state != Foe.IDLE or (_turn + f.get_index()) % 8 == 0) or f.state == Foe.DEAD and f.dead_for < 3.0) and _nearest(f.global_position) < 70.0:
			out.append(f.snap())
	return out


## Asks for our share of a fallen foe and shows it.
func reward(key: String) -> void:
	var r := await Game.ask("mob_reward", {"mob": key})
	if not r.get("ok", false):
		return
	Game.gained(r)
