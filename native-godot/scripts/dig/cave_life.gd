class_name CaveLife
extends Node
## Who lives in the land's caves: the web game's own spiders and bats, each where its cave's plan has it (caveSpawns,
## data/cave_layouts.json). They are foes like any other (scripts/foes): `Foes` runs them, a friend's console hears of them,
## the realm pays for them. What is different is told here: under the land a foe asks the rock itself where it can go, so
## it needs nobody near to make the rock solid, and it minds only who is down there with it.

const LEVEL := 4.0 ## metres up or down at which it still minds somebody
const STEP := 0.6 ## as high as it climbs
const DROP := 1.2 ## as deep as it goes down
const LOOK := 250 ## msec before it looks again whether rock stands between
const NEAR := 30.0 ## with nobody so near, rock that is not grown yet is not grown for it
const LOST := 4.0 ## seconds without a step on its way home, and it is there

var main: Main
var land: LandSite
var _all: Dictionary[String, Foe] = {}
var _floors: Dictionary[String, float] = {}
var _saw: Dictionary[String, Array] = {} ## foe and hero -> [msec, whether the way is open]
var _stuck: Dictionary[String, Array] = {} ## foe on its way home -> [where, seconds]
var _wait := 0.0


func _ready() -> void:
	main = get_parent().main
	land = main.world.site.land
	land.replaced.connect(_leave)


## Another rock lies here now: who lived in the old one goes with it.
func _leave() -> void:
	for key in _all:
		if is_instance_valid(_all[key]) and not _all[key].is_queued_for_deletion() and Foes.all.has(_all[key]):
			Foes.forget(_all[key])
	_all.clear()
	_floors.clear()
	_saw.clear()
	_stuck.clear()
	_wait = 0.0


func _physics_process(dt: float) -> void:
	_wait -= dt
	if _wait > 0.0:
		return
	_wait = 0.25
	if not main.coop.visiting: # there the host says who lives here
		_call()
	var below := land.is_below(main.player.global_position)
	for f in Foes.all:
		if f.key.begins_with("cv_") and f.body:
			_show(f, below)
			if f.den:
				_bring_home(f)


## Whoever is missing from the plan's own. One that fell is still among the foes, and stands again by itself.
func _call() -> void:
	for l in land.of_land().rock().net.live:
		for s in l.spawns:
			var f: Variant = _all.get(s.key)
			if is_instance_valid(f) and Foes.all.has(f):
				continue
			_floors[s.key] = s.at.y
			var one := Foes.add(s.key, s.kind, Vector2(s.at.x, s.at.z))
			one.den = self
			one.stand(one.home)
			_all[s.key] = one


## From the grass nobody sees them, and nothing is drawn for them.
func _show(f: Foe, below: bool) -> void:
	for n in f.body.get_children():
		if n is Node3D:
			n.visible = below


# ------------------------------------------------------------------ what a foe asks

## The floor it was put on.
func floor_of(f: Foe) -> float:
	return _floors.get(f.key, f.position.y)


## Whether it has to do with this one at all: on its own level, under the land, and with no rock between when it first sees them.
func minds(f: Foe, who: Fighter) -> bool:
	var to := who.global_position
	var from := f.global_position
	if absf(to.y - from.y) > LEVEL or not land.is_below(to):
		return false
	if not f.unaware():
		return true
	if Vector2(to.x - from.x, to.z - from.z).length() > float(f.def["aggro"]) + 1.0:
		return false
	var id := "%s %s" % [f.key, who.id]
	var now := Time.get_ticks_msec()
	if not _saw.has(id) or now - int(_saw[id][0]) > LOOK:
		_saw[id] = [now, _is_open(from + Vector3.UP, to + Vector3.UP)]
	return _saw[id][1]


func _is_open(a: Vector3, b: Vector3) -> bool:
	var field := land.of_land()
	var n := ceili(a.distance_to(b) / 0.5)
	for i in range(1, n):
		var p := a.lerp(b, float(i) / n)
		if not field.chunks.has(_chunk(p)) or field.solid_at(p):
			return false
	return true


static func _chunk(p: Vector3) -> Vector3i:
	return DeepRock.chunk_of(Vector3i((p / DeepRock.CELL).floor()))


## Where a step takes it: along the wall if one is in the way, over a stone, and not down a hole.
func step(from: Vector3, go: Vector2, r: float) -> Vector3:
	var field := land.of_land()
	if not field.chunks.has(_chunk(from)) and Foes._nearest(from) > NEAR:
		return from
	for way: Vector2 in [go, Vector2(go.x, 0), Vector2(0, go.y)]:
		if way.length_squared() < 1e-8:
			continue
		var to := from + Vector3(way.x, 0, way.y)
		var ahead := Vector3(way.x, 0, way.y).normalized() * r
		var aside := Vector3(-ahead.z, 0, ahead.x) * 0.7
		var up := Vector3.UP * (STEP + 0.05)
		if field.solid_at(to + up) or field.solid_at(to + ahead + up) or field.solid_at(to + ahead * 0.7 + aside + up) or field.solid_at(to + ahead * 0.7 - aside + up):
			continue
		var y := field.floor_at(to + up)
		if y > from.y - DROP:
			return Vector3(to.x, y, to.z)
	# nowhere to go: but the floor may have been dug from under it
	var under := field.floor_at(from + Vector3.UP * 0.3)
	return Vector3(from.x, maxf(under, from.y - 0.3) if is_finite(under) else from.y, from.z)


## The way home is a straight line, and caves are not: one that no longer gets on, with nobody by, is there.
func _bring_home(f: Foe) -> void:
	if f.state != Foe.RETURN:
		_stuck.erase(f.key)
		return
	var was: Array = _stuck.get_or_add(f.key, [f.global_position, 0.0])
	if f.global_position.distance_to(was[0]) > 0.5:
		_stuck[f.key] = [f.global_position, 0.0]
		return
	was[1] += 0.25
	if was[1] >= LOST and Foes._nearest(f.global_position) > float(f.def["aggro"]) * 2.0:
		f.stand(f.home)
