class_name TubRide
extends RefCounted
## Riding the spoil tub (web world/seam-ride.ts): you stand on the board at its tail, look where you want to go, and it
## rolls that way to the next stop. Push along the rails to drive it on past, or the other way to brake and turn back; push
## aside, roll or press X to step off. With ore that has not been weighed it goes up to the Lantern Room without a halt.

enum {OFF, UP, ON, DOWN}

static var RIDE: Dictionary = GameData.table("seam_work").seam_ride
static var TAIL: float = RIDE.TAIL
static var BOARD: float = RIDE.BOARD
static var REACH: float = RIDE.REACH
const PUSH := "Push along the rails to drive on past a stop. Push aside to step off."

var hero: Player
var tub: SpoilTub
var mine: Node3D
var say := Callable()
var tell := Callable() ## what is to be had at a stop, in words
var owing := Callable() ## is there ore to be weighed?
var weigh := Callable()
var phase := OFF
var to := 0 ## the stop it makes for

var _t := 0.0
var _way := 1.0
var _end := -1.0
var _rested := 0.0
var _told := false
var _driven := false ## by a push, and so may yet go by the stop
var _cried := -1
var _put := Vector3.ZERO ## where the rider was last put, in the mine's metres
var _other := Vector3.ZERO ## where they came from, or are going to
var _along := 0.0
var _aside := 0.0
var _free := false
var _lean := 0.0
var _leant := 0.0
var _rolled := false


func up() -> bool:
	return phase != OFF


func here() -> Vector3:
	return mine.to_local(hero.global_position)


func near() -> bool:
	var p := here()
	return Vector2(p.x - MineShape.rail_x(tub.z), p.z - tub.z).length() < REACH


func _along_rails() -> Vector2:
	var yaw := MineShape.rail_yaw(tub.z)
	return Vector2(sin(yaw), cos(yaw))


## Which way whoever got on now would go: where they look, or the only way there is.
func heads() -> float:
	if tub.z >= SpoilTub.STOP - 1.0:
		return -1.0
	if tub.z <= SpoilTub.START + 1.0:
		return 1.0
	var look := mine.global_basis.inverse() * hero.aim()
	return 1.0 if Vector2(look.x, look.z).dot(_along_rails()) > 0.0 else -1.0


## Ore is weighed where it comes up, so a tub with any goes the whole way; else it is the next stop.
func bids(way: float) -> int:
	return 0 if way < 0.0 and owing.call() else Haul.halt_from(tub.z, way)


func at_scales() -> bool:
	return phase == OFF and tub.idle() and tub.z < SpoilTub.START + 4.0 and owing.call()


## The stop it is making for, or would for whoever stands by it, or -1.
func bound() -> int:
	if phase in [UP, ON]:
		return to
	return (0 if at_scales() else bids(heads())) if phase == OFF and tub.idle() and near() else -1


## What X does here, or {}.
func offer() -> Dictionary:
	if phase in [UP, ON]:
		return {"label": "Step off · %s" % Haul.HALTS[to].name, "act": alight}
	if phase == DOWN or not tub.idle() or not near():
		return {}
	if at_scales():
		return {"label": "Weigh the haul", "act": weigh}
	var i := bids(heads())
	return {"label": "%s to %s" % ["Haul" if i == 0 and owing.call() else "Ride", Haul.HALTS[i].name], "act": board}


func board() -> void:
	if phase != OFF or not tub.idle() or hero.hp <= 0.0:
		return
	_way = heads()
	_end = -_way
	phase = UP
	_t = 0.0
	_rested = 0.0
	_along = 0.0
	_aside = 0.0
	_leant = 0.0
	_free = false
	_rolled = hero.dodging()
	_other = here()
	_put = _other
	hero.lock_on = null
	tub.foot("wood")
	_cried = -1
	_make(bids(_way))
	tub.drive(Haul.HALTS[to].z, SpoilTub.ROLL)


## Makes for that stop, and says what is to be had there.
func _make(i: int) -> void:
	to = i
	_driven = false
	if i != _cried:
		_cried = i
		say.call("Hauling the ore up to the Lantern Room, to be weighed." if i == 0 and owing.call() else tell.call(i))


## Let go of where they are.
func drop() -> void:
	if phase != OFF:
		phase = OFF
		tub.leave()


func _tail() -> Vector2:
	return Vector2(MineShape.rail_x(tub.z), tub.z) + _along_rails() * _end * TAIL


## Down on that side of the rails if there is clear floor there, or else on the other.
func alight(side := 0.0) -> void:
	if phase != ON:
		return
	var from := _tail()
	var r := _along_rails()
	var across := Vector2(r.y, -r.x)
	var pick := 1.0
	for s: float in [side, 1.0, -1.0]:
		if s != 0.0 and _open(from, across * s, s):
			pick = s
			break
	var at := from + across * pick * 1.3
	_other = Vector3(at.x, 0, at.y)
	phase = DOWN
	_t = 0.0
	tub.leave()
	tub.foot("stone")


func _open(from: Vector2, across: Vector2, side: float) -> bool:
	for i in SpoilTub.TIPS.size():
		if SpoilTub.TIPS[i].side == side and absf(from.y - SpoilTub.TIPS[i].z) < 2.0 and tub.heaped(i):
			return false
	return [0.75, 1.0, 1.35].all(func(k: float) -> bool:
		var p := from + across * 1.3 * k
		return MineShape.inside(p.x, p.y))


## Before the tub moves: what the rider is pushing at.
func push(dt: float) -> void:
	if phase == OFF:
		return
	if hero.hp <= 0.0 or here().distance_to(_put) > 3.0: # dead, or sent elsewhere
		drop()
		return
	if not hero.dodging():
		_rolled = false
	if phase != ON:
		return
	var stick := Input.get_vector("move_left", "move_right", "move_forward", "move_back") if hero.controls else Vector2.ZERO
	var want := mine.global_basis.inverse() * Vector3(stick.x, 0, stick.y).rotated(Vector3.UP, hero.yaw.rotation.y)
	var r := _along_rails()
	var a := Vector2(want.x, want.z).dot(r)
	var b := want.x * r.y - want.z * r.x
	if stick.length() < 0.2:
		_along = 0.0
		_aside = 0.0
		_free = true
	elif absf(a) >= absf(b):
		_along += dt
		_aside = 0.0
	elif _free: # whoever walked up to it still has the stick over: aside counts only after letting go
		_aside += dt
		_along = 0.0
	if hero.dodging():
		if not _rolled:
			alight(_lean if _leant > 0.0 else signf(b))
		return
	if absf(b) > 0.2 and absf(b) > absf(a):
		_lean = signf(b)
		_leant = 0.3
	else:
		_leant -= dt
	if _aside > 0.22:
		alight(signf(b))
		return
	if _along > 0.12:
		_way = signf(a)
		_driven = true
		to = 0 if _way < 0.0 and owing.call() else Haul.halt_after(tub.z, _way, tub.v)
		tub.drive(SpoilTub.STOP if _way > 0.0 else SpoilTub.START, RIDE.DRIVE)
	else:
		if _driven and _along == 0.0 and _aside == 0.0 and not tub.still():
			_make(0 if _way < 0.0 and owing.call() else Haul.halt_after(tub.z, _way, tub.v))
		if not _driven:
			tub.drive(Haul.HALTS[to].z, SpoilTub.ROLL)
	if not _told and _t > RIDE.TOLD:
		_told = true
		say.call(PUSH)


## After it has moved: the rider goes with it.
func carry(dt: float) -> void:
	if phase == OFF:
		return
	_t += dt
	if phase == ON:
		_rested = _rested + dt if tub.still() else 0.0
		if _rested > RIDE.REST:
			alight()
	if phase == UP and _t >= RIDE.UP:
		phase = ON
	var k := 1.0
	if phase == UP:
		k = _t / float(RIDE.UP)
	elif phase == DOWN:
		k = maxf(0.0, 1.0 - _t / float(RIDE.DOWN))
	var e := smoothstep(0.0, 1.0, k)
	var on := _tail()
	_put.x = lerpf(_other.x, on.x, e)
	_put.z = lerpf(_other.z, on.y, e)
	_put.y = MineShape.floor_at(_put.x, _put.z) + BOARD * k
	hero.global_position = mine.to_global(_put)
	hero.velocity = Vector3.ZERO
	hero.figure.set_move(0.0)
	if phase != DOWN: # over the load, the way the tub was boarded
		var r := _along_rails() * _end
		var back := mine.global_basis * Vector3(r.x, 0, r.y)
		hero.body.rotation.y = lerp_angle(hero.body.rotation.y, atan2(back.x, back.z), 1.0 - exp(-14.0 * dt))
	if phase == DOWN and _t >= RIDE.DOWN:
		phase = OFF
