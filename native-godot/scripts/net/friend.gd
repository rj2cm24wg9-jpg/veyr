class_name Friend
extends Fighter
## A friend's hero in our land, moved by what their machine tells: a little behind, but smooth. A blow that our foes land
## on it is sent to its owner, whose machine alone says whether it was dodged, blocked or parried.

const BEHIND := 0.12

var cid := ""
var body: Node3D
var hp := 1.0
var max_hp := 1.0
var zone := ""
var action := ""
var _was: Array[Dictionary] = []
var _tag := Label3D.new()
var _shown := ""
var _worn: Dictionary = {}
var _clock := 0.0
var _ahead := NAN


func setup(cid_: String, ch: String, name_: String, look: Dictionary) -> void:
	cid = cid_
	id = ch
	shown_name = name_
	name = "Friend_" + cid_.left(8).validate_node_name()
	if ResourceLoader.exists("res://scripts/core/figure.gd"):
		body = load("res://scripts/core/figure.gd").make(&"hero", look)
	if body == null:
		var m := MeshInstance3D.new()
		var shape := CapsuleMesh.new()
		shape.radius = 0.32
		shape.height = 1.75
		m.mesh = shape
		m.position.y = 0.88
		body = m
	add_child(body)
	_tag.text = name_
	_tag.billboard = BaseMaterial3D.BILLBOARD_ENABLED
	_tag.fixed_size = true
	_tag.pixel_size = 0.0011
	_tag.font_size = 30
	_tag.outline_size = 8
	_tag.modulate = Color("e4d7c3")
	_tag.position.y = 2.15
	add_child(_tag)
	visible = false


func wears(w: Dictionary) -> void:
	_worn = w
	set_meta(&"hound_bell", bool(w.get("bell", false)))
	if not body.has_method("wear"):
		return
	for slot: String in ["head", "chest", "hands", "legs", "feet"]:
		body.wear(StringName(slot), StringName(str(w.get(slot, ""))))
	body.hold(&"hand_r", StringName(str(w.get("main", ""))))
	body.hold(&"shield", StringName(str(w.get("off", ""))))


## [when, zone, x, y, z, yaw, vx, vz, action, dur, count, blocking, dead, downed, riding, hp, max_hp, in a fight]
func hear(s: Array) -> void:
	if s.size() < 18 or not s[2] is float or not s[3] is float or not s[4] is float:
		return
	var at := Vector3(s[2], s[3], s[4])
	if not at.is_finite() or at.length() > 5000.0:
		return
	var when := float(s[0])
	# their clock against ours: the least delay seen is taken as none
	var off := when - _clock
	_ahead = off if is_nan(_ahead) or off > _ahead or absf(off - _ahead) > 1.0 else lerpf(_ahead, off, 0.01)
	if str(s[1]) != zone:
		zone = str(s[1])
		_was.clear()
	if _was and when <= float(_was[-1]["t"]):
		return
	_was.append({"t": when, "at": at, "yaw": float(s[5]), "v": Vector2(s[6], s[7])})
	if _was.size() > 12:
		_was.pop_front()
	velocity_flat = Vector3(s[6], 0, s[7])
	blocking = bool(s[11])
	var fell := bool(s[12]) and not dead
	var rose := dead and not bool(s[12])
	dead = bool(s[12])
	downed = bool(s[13])
	hp = float(s[15])
	max_hp = maxf(1.0, float(s[16]))
	if body.has_method("play_for"):
		if fell:
			body.die(&"stay")
		elif rose:
			body.renew()
		elif not dead:
			body.stance = &"ride" if s[14] else &"block" if blocking and s[8] == "" else &"idle_combat" if s[17] else &"idle"
			var what := "%s %s" % [s[8], s[10]]
			if what != _shown:
				_shown = what
				if s[8] == "":
					body.stop()
				else:
					body.play_for(StringName("guard_break" if s[8] == "hurt" and float(s[9]) > 0.5 else str(s[8])), clampf(float(s[9]), 0.1, 6.0))
	action = str(s[8])


func fair_game() -> bool:
	return super() and zone == Land.zone and visible


func hurt(damage: float, from: Vector3, how: Dictionary = {}) -> bool:
	if not fair_game():
		return false
	var source: Target = how.get("source")
	Net.tell("hurt", {"d": damage, "x": from.x, "z": from.z, "kn": how.get("knock", 1.0), "pa": how.get("parryable", false),
		"ub": how.get("unblockable", false), "m": source.key if source is Target else "", "src": how.get("src", "")}, cid)
	return true


func _process(dt: float) -> void:
	_clock += dt
	visible = zone == Land.zone and not _was.is_empty()
	if not visible:
		return
	var t := _clock + _ahead - BEHIND
	var a := _was[0]
	var b := _was[-1]
	for i in range(_was.size() - 1, 0, -1):
		if float(_was[i - 1]["t"]) <= t:
			a = _was[i - 1]
			b = _was[i]
			break
	var at: Vector3
	if t >= float(b["t"]):
		# nothing newer yet: walks on a moment, then waits
		var on := minf(t - float(b["t"]), 0.25)
		at = b["at"] + Vector3(b["v"].x, 0, b["v"].y) * on
		yaw = b["yaw"]
	else:
		var k := clampf(inverse_lerp(float(a["t"]), float(b["t"]), t), 0.0, 1.0)
		at = a["at"].lerp(b["at"], k)
		yaw = lerp_angle(a["yaw"], b["yaw"], k)
	global_position = at if global_position.distance_squared_to(at) > 36.0 else global_position.lerp(at, 1.0 - exp(-25.0 * dt))
	body.rotation.y = yaw
	if body.has_method("set_move") and not dead:
		body.set_move(velocity_flat.length())
