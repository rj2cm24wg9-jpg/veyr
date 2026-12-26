extends Node
## Stone from the bag goes back into the ground: held LB and the D-pad's down lay one at a time where the hero looks, in a cave, a
## tunnel or a hole. One stone is laid and the same one comes out again when it is dug (web systems/earthworks.ts). The rock
## says what may be filled (LandField.may_lay), this asks it, and tells the other consoles.

const OUT := 0.35 ## how far out from the wall a stone's middle is
const SLACK := 2.5 ## metres a friend may have gone on since we last heard where they are
const MOST := 8.0 ## stones a friend may lay at once, and how many more each second
const A_SECOND := 3.0

const NOTHING := "Nothing to set a stone against."
const NO_STONE := "No stone to lay."
const NO_ROOM := "No room for a stone there."

var main: Main
var site: DigLand
var _held := false
var _sent := 0 ## a guest's stones the host has not refused yet
var _purse: Dictionary[int, Array] = {} ## host: friend -> [stones they may still lay, when that was]


func _ready() -> void:
	main = get_parent()
	site = main.world.site
	Pad.action.connect(_on_action)
	Net.got.connect(_on_got)


func _on_action(a: String, down: bool) -> void:
	if a != "earth":
		return
	_held = down and _may()
	if _held:
		lay()


func _may() -> bool:
	return main.hud.screen == "" and main.player.controls and main.player.hp > 0.0 and not main.player.building


## Held down, the next stone follows as soon as the hands are free.
func _physics_process(_dt: float) -> void:
	if _held and not _may():
		_held = false
	if _held and main.player.swing_left() <= 0.0 and _stones() > 0:
		_held = lay()


func lay() -> bool:
	var hero := main.player
	if hero.swing_left() > 0.0:
		return false
	if not hero.may_dig:
		return _no("The rock waits for your friend.")
	if _stones() < 1:
		return _no(NO_STONE)
	var hit: Dictionary = hero.rock_ahead()
	if hit.is_empty():
		return _no(NOTHING)
	var at: Vector3 = hit.position + hit.normal * OUT
	var kept: String = site.keep.call(at) if site.keep.is_valid() else ""
	if kept or site.in_hill(at) or site.in_hill(hit.position):
		return _no(kept if kept else NO_ROOM)
	var f := site.land.of_land()
	if f.land.height(at.x, at.z) - at.y < -LandField.LEVEL:
		return _no(LandField.ON_TOP)
	f.bodies = _bodies()
	var points := f.room_for(at)
	if points.is_empty():
		return _no(NO_ROOM)
	if not hero.reach_down():
		return false
	_pay()
	_fill(points, at)
	if Net.shared():
		if Net.is_guest():
			_sent += 1
			main.systems["digging"].touched()
		Net.send(&"lay", [at, points])
	return true


func _stones() -> int:
	return main.player.bag.count_of("mat_stone")


func _pay() -> void:
	main.player.bag.take("mat_stone", 1)


func _pay_back() -> void:
	main.player.bag.add("mat_stone", 1, true)


func _no(why: String) -> bool:
	main.player.said.emit(why)
	Sound.play(&"deny")
	return false


func _fill(points: PackedInt32Array, at: Vector3) -> void:
	site.land.fill(points)
	Sound.play(&"thud", at)


## Whoever stands about: nobody is walled into a stone.
func _bodies() -> Array[AABB]:
	var out: Array[AABB] = [_body(main.player.global_position)]
	for f: Friend in main.coop.friends.values():
		out.append(_body(f.trail.last))
	for foe in Foes.all:
		if foe.alive:
			out.append(_body(foe.global_position))
	return out


static func _body(at: Vector3) -> AABB:
	return AABB(at - Vector3(0.6, 0.05, 0.6), Vector3(1.2, 2.0, 1.2))


func _on_got(from: int, what: StringName, data: Variant) -> void:
	if what != &"lay":
		return
	if Net.is_host():
		if not main.coop.friends.has(from):
			return
		if _granted(main.coop.friends[from], data):
			_fill(data[1], data[0])
			for other: int in main.coop.friends:
				if other != from:
					Net.send(&"lay", data, other)
		else:
			Net.note("a stone of %s's was refused" % main.coop.friends[from].who)
			Net.send(&"lay", null, from)
	elif Net.is_guest() and main.coop.arrived:
		if data == null:
			if _sent > 0: # it goes back into the bag, and the host's ground is asked for again
				_sent -= 1
				_pay_back()
				Net.send(&"ground", null)
		elif _well_made(data):
			_fill(data[1], data[0])


static func _well_made(data: Variant) -> bool:
	if not (data is Array and data.size() == 2 and data[0] is Vector3 and data[1] is PackedInt32Array):
		return false
	return data[0].is_finite() and data[1].size() % 3 == 0 and data[1].size() in range(3, DeepField.PER_STONE * 3 + 1)


## Host: is it one stone's worth, near who laid it, where there is room for one?
func _granted(f: Friend, data: Variant) -> bool:
	if not _well_made(data):
		return false
	var now := Time.get_ticks_msec() / 1000.0
	var p: Array = _purse.get_or_add(f.id, [MOST, now])
	p[0] = minf(MOST, p[0] + (now - p[1]) * A_SECOND)
	p[1] = now
	var at: Vector3 = data[0]
	if p[0] < 1.0 or at.distance_to(f.trail.last) > GameData.reach + SLACK or site.in_hill(at) or site.keep.is_valid() and site.keep.call(at):
		return false
	p[0] -= 1.0
	var field := site.land.of_land()
	field.bodies = _bodies()
	return field.is_room(data[1], at)
